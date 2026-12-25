import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  ChatStage,
  CityCode,
  DailySuggestionAction,
  FlaggedContentSource,
  Gender,
  IdVerificationStatus,
  MarriageTimelineCode,
  MatchRequestStatus,
  MessageSenderType,
  PlanTier,
  PrayerLevelCode,
  ProfileBoostSource,
  QuestionKind,
  UserStatus,
} from '@prisma/client';
import {
  BUSINESS_RULES,
  EXPLORE_CATEGORY_CODES,
  EXPLORE_CATEGORY_LOOKUPS,
  findGovernorateByCityCode,
  getCitiesByGovernorate,
  isCityInGovernorate,
  type ExploreCategoryCode,
  type GovernorateCode,
  type LikesFilterCode,
} from '@sola/shared';
import { ArabicContentFilterService } from '../common/content-filter/arabic-content-filter.service';
import { EntitlementsService } from '../common/entitlements/entitlements.service';
import { RedisService } from '../common/redis/redis.service';
import {
  computeActivityPresence,
  getUtcIsoWeekStart,
  getUtcMonthStart,
  getUtcNextIsoWeekStart,
  isProfileBoosted,
  parseProfilePrompts,
} from '../common/utils/presence.util';
import { PhotoAccessService } from '../media/photo-access.service';
import { PrismaService } from '../prisma/prisma.service';
import { RealtimeService } from '../realtime/realtime.service';
import {
  CompatibilityScoringService,
  ScoringUserSnapshot,
} from './compatibility-scoring.service';
import {
  LikeProfileDto,
  PassProfileDto,
  ProposalsQueryDto,
  SubmitQuizDto,
} from './dto/discovery.dto';

const LAST_PASS_REDIS_TTL_SECONDS = 24 * 60 * 60;
const REQUEST_EXPIRY_DAYS = 7;
const DEFAULT_INTRO_SENTENCE =
  'السلام عليكم، أعجبني ملفك الشخصي وأتطلع لتعارف جاد وواضح بنية الزواج بإذن الله.';
const DEFAULT_SUPER_LIKE_INTRO =
  'إعجاب مميز — السلام عليكم، لفتني توافقنا وأتطلع لبداية جادة وموفقة بإذن الله.';

export function getUtcDateOnly(date = new Date()): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

@Injectable()
export class DiscoveryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly contentFilter: ArabicContentFilterService,
    private readonly entitlements: EntitlementsService,
    private readonly photoAccess: PhotoAccessService,
    private readonly scoring: CompatibilityScoringService,
    private readonly realtime: RealtimeService
  ) {}

  private async getConfiguredFreeDailyLimit(): Promise<number> {
    const cfg = await this.prisma.appRemoteConfig.findUnique({
      where: { key: 'free_daily_likes_limit' },
    });
    return typeof cfg?.valueJson === 'number' && cfg.valueJson > 0
      ? cfg.valueJson
      : BUSINESS_RULES.FREE_DAILY_PROPOSALS_LIMIT;
  }

  private async getConfiguredActiveChatCap(): Promise<number> {
    const cfg = await this.prisma.appRemoteConfig.findUnique({
      where: { key: 'active_chat_cap' },
    });
    return typeof cfg?.valueJson === 'number' && cfg.valueJson > 0
      ? cfg.valueJson
      : BUSINESS_RULES.DEFAULT_MAX_ACTIVE_SERIOUS_CHATS;
  }

  private async getRequireIcebreakerBeforeChat(): Promise<boolean> {
    const cfg = await this.prisma.appRemoteConfig.findUnique({
      where: { key: 'require_icebreaker_before_chat' },
    });
    return cfg ? cfg.valueJson !== false : true;
  }

  private matchesExploreCategory(
    cand: {
      idVerified: boolean;
      idStatus: IdVerificationStatus;
      lastActiveAt: Date | null;
      createdAt: Date;
      profile: {
        cityCode: CityCode | null;
        marriageTimeline: MarriageTimelineCode | null;
        prayerLevel: PrayerLevelCode | null;
      } | null;
      privacySettings: {
        travelCityCode: CityCode | null;
        waliMode: boolean;
      } | null;
    },
    viewerEffectiveCity: CityCode | null,
    category: ExploreCategoryCode,
    now: Date
  ): boolean {
    const candEffectiveCity =
      cand.privacySettings?.travelCityCode ?? cand.profile?.cityCode ?? null;

    switch (category) {
      case 'ready_soon':
        return cand.profile?.marriageTimeline === MarriageTimelineCode.within_6_months;
      case 'verified_id':
        return cand.idVerified === true && cand.idStatus === IdVerificationStatus.verified;
      case 'same_city':
        return Boolean(viewerEffectiveCity && candEffectiveCity === viewerEffectiveCity);
      case 'active_now':
        return computeActivityPresence(cand.lastActiveAt, now).recentlyActive;
      case 'new_members':
        return (
          now.getTime() - cand.createdAt.getTime() <=
          BUSINESS_RULES.NEW_MEMBER_WINDOW_DAYS * 24 * 60 * 60 * 1000
        );
      case 'family_oriented':
        return Boolean(
          cand.privacySettings?.waliMode === true ||
            cand.profile?.prayerLevel === PrayerLevelCode.five_daily ||
            cand.profile?.prayerLevel === PrayerLevelCode.most_prayers
        );
      default:
        return true;
    }
  }

  private async loadViewerContext(userId: string) {
    const [viewer, activeSubscription, freeLimit] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: userId },
        include: {
          profile: true,
          privacySettings: true,
          blockedCities: { select: { cityCode: true } },
          quizAnswers: {
            include: { question: { select: { code: true, weight: true } } },
          },
        },
      }),
      this.prisma.subscription.findFirst({
        where: {
          userId,
          status: { in: ['active', 'grace_period'] },
          endsAt: { gt: new Date() },
        },
        orderBy: { endsAt: 'desc' },
      }),
      this.getConfiguredFreeDailyLimit(),
    ]);

    if (!viewer || viewer.status !== UserStatus.active || viewer.deletedAt) {
      throw new NotFoundException('User not found.');
    }

    if (!viewer.onboardingCompleted || !viewer.gender) {
      throw new ForbiddenException({
        statusCode: 403,
        error: 'ONBOARDING_REQUIRED',
        message: {
          ar: 'يرجى إكمال خطوات التسجيل الأولية أولاً.',
          en: 'Please complete initial onboarding first.',
        },
      });
    }

    const entitlement = this.entitlements.resolveEffectiveTier(viewer, activeSubscription);
    const dailyLikesLimit = this.entitlements.getDailyLikesLimit(
      entitlement.effectiveTier,
      freeLimit
    );

    const snapshot: ScoringUserSnapshot = {
      id: viewer.id,
      countryCode: viewer.countryCode,
      selfieVerified: viewer.selfieVerified,
      idVerified: viewer.idVerified,
      seriousnessScore: viewer.seriousnessScore,
      profile: viewer.profile
        ? {
            age: viewer.profile.age,
            governorateCode: viewer.profile.governorateCode,
            cityCode: viewer.profile.cityCode,
            prayerLevel: viewer.profile.prayerLevel,
            marriageTimeline: viewer.profile.marriageTimeline,
            values: viewer.profile.values,
            interests: viewer.profile.interests ?? [],
            quizCompleted: viewer.profile.quizCompleted,
          }
        : null,
      privacySettings: viewer.privacySettings
        ? { travelCityCode: viewer.privacySettings.travelCityCode }
        : null,
      quizAnswers: viewer.quizAnswers.map((a) => ({
        questionId: a.questionId,
        questionCode: a.question.code,
        selectedOptionKey: a.selectedOptionKey,
        weight: a.question.weight,
      })),
    };

    const effectiveCity =
      viewer.privacySettings?.travelCityCode ?? viewer.profile?.cityCode ?? null;

    return {
      viewer,
      snapshot,
      effectiveCity,
      blockedCitiesSet: new Set<CityCode>(viewer.blockedCities.map((bc) => bc.cityCode)),
      effectiveTier: entitlement.effectiveTier,
      isFreeFemalePrivilege: entitlement.isFreeFemalePrivilege,
      dailyLikesLimit,
    };
  }

  // ===========================================================================
  // COMPATIBILITY QUIZ (30-Second Quick Quiz)
  // ===========================================================================

  async getCompatibilityQuiz(userId: string) {
    const [questions, answers, profile] = await Promise.all([
      this.prisma.compatibilityQuizQuestion.findMany({
        where: { isActive: true },
        orderBy: { sortOrder: 'asc' },
      }),
      this.prisma.compatibilityQuizAnswer.findMany({
        where: { userId },
        select: { questionId: true, selectedOptionKey: true },
      }),
      this.prisma.profile.findUnique({
        where: { userId },
        select: { quizCompleted: true },
      }),
    ]);

    const answerMap = new Map(answers.map((a) => [a.questionId, a.selectedOptionKey]));

    return {
      quizCompleted: profile?.quizCompleted ?? false,
      questions: questions.map((q) => ({
        id: q.id,
        code: q.code,
        question: { ar: q.questionAr, en: q.questionEn },
        options: q.optionsJson,
        weight: q.weight,
        sortOrder: q.sortOrder,
        selectedOptionKey: answerMap.get(q.id) ?? null,
      })),
    };
  }

  async submitCompatibilityQuiz(userId: string, dto: SubmitQuizDto) {
    const activeQuestions = await this.prisma.compatibilityQuizQuestion.findMany({
      where: { isActive: true },
    });
    const questionById = new Map(activeQuestions.map((q) => [q.id, q]));

    for (const item of dto.answers) {
      const q = questionById.get(item.questionId);
      if (!q) {
        throw new BadRequestException({
          statusCode: 400,
          error: 'INVALID_QUIZ_QUESTION',
          message: `Question ${item.questionId} does not exist or is inactive.`,
        });
      }

      const options = Array.isArray(q.optionsJson)
        ? (q.optionsJson as Array<{ key?: string }>)
        : [];
      const validKeys = new Set(options.map((o) => o.key).filter(Boolean));

      if (!validKeys.has(item.selectedOptionKey)) {
        throw new BadRequestException({
          statusCode: 400,
          error: 'INVALID_QUIZ_OPTION',
          message: `Option "${item.selectedOptionKey}" is not valid for question ${q.code}.`,
        });
      }
    }

    await this.prisma.$transaction(async (tx) => {
      for (const item of dto.answers) {
        await tx.compatibilityQuizAnswer.upsert({
          where: {
            userId_questionId: {
              userId,
              questionId: item.questionId,
            },
          },
          update: { selectedOptionKey: item.selectedOptionKey },
          create: {
            userId,
            questionId: item.questionId,
            selectedOptionKey: item.selectedOptionKey,
          },
        });
      }

      await tx.profile.upsert({
        where: { userId },
        update: { quizCompleted: true },
        create: { userId, quizCompleted: true },
      });
    });

    return {
      quizCompleted: true,
      savedAnswersCount: dto.answers.length,
    };
  }

  // ===========================================================================
  // ELIGIBLE CANDIDATE POOL (Hard Constraints enforced at DB + domain level)
  // ===========================================================================

  private async findEligibleCandidates(
    ctx: Awaited<ReturnType<DiscoveryService['loadViewerContext']>>,
    options?: {
      governorateCode?: GovernorateCode;
      cityCode?: CityCode;
      verifiedOnly?: boolean;
      minAge?: number;
      maxAge?: number;
      exploreCategory?: ExploreCategoryCode;
      excludeUserIds?: Set<string>;
      includeOnlyUserIds?: string[];
    }
  ) {
    const viewerId = ctx.viewer.id;
    const oppositeGender: Gender = ctx.viewer.gender === Gender.male ? Gender.female : Gender.male;
    const now = new Date();

    // Collect excluded user IDs: bidirectional blocks, interacted suggestions,
    // outgoing/accepted match requests (keep pending incoming senders so right-swipe creates Mutual Match!),
    // and existing conversations.
    const [blocks, interactedSuggestions, existingRequests, existingConversations, incomingInterest] =
      await Promise.all([
        this.prisma.blockedUser.findMany({
          where: { OR: [{ blockerId: viewerId }, { blockedId: viewerId }] },
          select: { blockerId: true, blockedId: true },
        }),
        this.prisma.dailySuggestion.findMany({
          where: {
            userId: viewerId,
            action: { in: [DailySuggestionAction.liked, DailySuggestionAction.passed] },
          },
          select: { suggestedUserId: true },
        }),
        this.prisma.matchRequest.findMany({
          where: {
            OR: [
              {
                senderId: viewerId,
                status: { in: [MatchRequestStatus.pending, MatchRequestStatus.accepted] },
              },
              {
                receiverId: viewerId,
                status: MatchRequestStatus.accepted,
              },
            ],
          },
          select: { senderId: true, receiverId: true },
        }),
        this.prisma.conversation.findMany({
          where: { OR: [{ maleUserId: viewerId }, { femaleUserId: viewerId }] },
          select: { maleUserId: true, femaleUserId: true },
        }),
        // Incognito users remain visible ONLY if they previously liked/requested the viewer
        this.prisma.dailySuggestion.findMany({
          where: { suggestedUserId: viewerId, action: DailySuggestionAction.liked },
          select: { userId: true },
        }),
      ]);

    const excludedIds = new Set<string>([viewerId, ...(options?.excludeUserIds ?? [])]);
    for (const b of blocks) {
      excludedIds.add(b.blockerId === viewerId ? b.blockedId : b.blockerId);
    }
    for (const s of interactedSuggestions) excludedIds.add(s.suggestedUserId);
    for (const r of existingRequests) {
      excludedIds.add(r.senderId === viewerId ? r.receiverId : r.senderId);
    }
    for (const c of existingConversations) {
      excludedIds.add(c.maleUserId === viewerId ? c.femaleUserId : c.maleUserId);
    }

    const incognitoAllowedIds = Array.from(new Set(incomingInterest.map((i) => i.userId)));

    // Query candidates enforcing hard constraints at PostgreSQL level
    const candidates = await this.prisma.user.findMany({
      where: {
        ...(options?.includeOnlyUserIds ? { id: { in: options.includeOnlyUserIds } } : {}),
        NOT: { id: { in: Array.from(excludedIds) } },
        gender: oppositeGender,
        status: UserStatus.active,
        deletedAt: null,
        onboardingCompleted: true,
        ...(options?.verifiedOnly ? { idVerified: true } : {}),
        profile: {
          is: {
            ...(options?.minAge !== undefined || options?.maxAge !== undefined
              ? {
                  age: {
                    ...(options.minAge !== undefined ? { gte: options.minAge } : {}),
                    ...(options.maxAge !== undefined ? { lte: options.maxAge } : {}),
                  },
                }
              : {}),
          },
        },
        // Exclude pauseMatchmaking & incognitoMode (unless candidate previously liked viewer)
        AND: [
          {
            OR: [
              { privacySettings: { is: null } },
              { privacySettings: { is: { pauseMatchmaking: false } } },
            ],
          },
          {
            OR: [
              { privacySettings: { is: null } },
              { privacySettings: { is: { incognitoMode: false } } },
              ...(incognitoAllowedIds.length > 0 ? [{ id: { in: incognitoAllowedIds } }] : []),
            ],
          },
          // Exclude any candidate who blocked viewer's effective city
          ...(ctx.effectiveCity
            ? [{ blockedCities: { none: { cityCode: ctx.effectiveCity } } }]
            : []),
        ],
      },
      include: {
        profile: true,
        privacySettings: {
          select: { travelCityCode: true, blurMyPhotos: true, waliMode: true },
        },
        blockedCities: { select: { cityCode: true } },
        quizAnswers: {
          include: { question: { select: { code: true, weight: true } } },
        },
      },
      take: 200,
    });

    // Apply effective-city bidirectional blocked-city filter + optional cityCode/governorateCode + exploreCategory
    const governorateCityCodes =
      options?.governorateCode && !options?.cityCode
        ? new Set<string>(getCitiesByGovernorate(options.governorateCode).map((c) => c.code))
        : null;

    const filtered = candidates.filter((cand) => {
      const candEffectiveCity = cand.privacySettings?.travelCityCode ?? cand.profile?.cityCode ?? null;

      // Viewer blocked candidate's effective city
      if (candEffectiveCity && ctx.blockedCitiesSet.has(candEffectiveCity)) {
        return false;
      }

      // Candidate blocked viewer's effective city (belt-and-suspenders alongside DB filter)
      if (
        ctx.effectiveCity &&
        cand.blockedCities.some((bc) => bc.cityCode === ctx.effectiveCity)
      ) {
        return false;
      }

      // Optional cityCode advanced filter checks effective city
      if (options?.cityCode && candEffectiveCity !== options.cityCode) {
        return false;
      }

      // Optional governorateCode filter (when cityCode is not specified): matches governorate or any city in it
      if (options?.governorateCode && !options?.cityCode) {
        const candGov =
          cand.profile?.governorateCode ??
          (candEffectiveCity ? (findGovernorateByCityCode(candEffectiveCity)?.code ?? null) : null);
        const matchesGov =
          candGov === options.governorateCode ||
          (candEffectiveCity !== null && Boolean(governorateCityCodes?.has(candEffectiveCity)));
        if (!matchesGov) {
          return false;
        }
      }

      // Optional Explore Category filter
      if (
        options?.exploreCategory &&
        !this.matchesExploreCategory(cand, ctx.effectiveCity, options.exploreCategory, now)
      ) {
        return false;
      }

      return true;
    });

    // Score & rank candidates (active 30-min Boost rises to the very top!)
    const scored = filtered.map((cand) => {
      const candSnapshot: ScoringUserSnapshot = {
        id: cand.id,
        countryCode: cand.countryCode,
        selfieVerified: cand.selfieVerified,
        idVerified: cand.idVerified,
        seriousnessScore: cand.seriousnessScore,
        profile: cand.profile
          ? {
              age: cand.profile.age,
              governorateCode: cand.profile.governorateCode,
              cityCode: cand.profile.cityCode,
              prayerLevel: cand.profile.prayerLevel,
              marriageTimeline: cand.profile.marriageTimeline,
              values: cand.profile.values,
              interests: cand.profile.interests ?? [],
              quizCompleted: cand.profile.quizCompleted,
            }
          : null,
        privacySettings: cand.privacySettings
          ? { travelCityCode: cand.privacySettings.travelCityCode }
          : null,
        quizAnswers: cand.quizAnswers.map((a) => ({
          questionId: a.questionId,
          questionCode: a.question.code,
          selectedOptionKey: a.selectedOptionKey,
          weight: a.question.weight,
        })),
      };

      const compat = this.scoring.calculateCompatibility(ctx.snapshot, candSnapshot);
      const compatibilityBreakdown = this.scoring.computeCompatibilityBreakdown(
        ctx.snapshot,
        candSnapshot
      );
      const candEffectiveCity = cand.privacySettings?.travelCityCode ?? cand.profile?.cityCode ?? null;
      const matchesTravelCity =
        Boolean(ctx.viewer.privacySettings?.travelCityCode) &&
        candEffectiveCity === ctx.viewer.privacySettings?.travelCityCode;
      const isBoosted = isProfileBoosted(cand.profile?.boostedUntil, now);

      return {
        candidate: cand,
        compatibilityScore: compat.overallScore,
        compatibilityDetails: compat.details,
        compatibilityBreakdown,
        matchesTravelCity,
        isBoosted,
      };
    });

    scored.sort((a, b) => {
      if (a.isBoosted !== b.isBoosted) return a.isBoosted ? -1 : 1;
      if (a.matchesTravelCity !== b.matchesTravelCity) return a.matchesTravelCity ? -1 : 1;
      if (b.compatibilityScore !== a.compatibilityScore) {
        return b.compatibilityScore - a.compatibilityScore;
      }
      if (a.candidate.idVerified !== b.candidate.idVerified) {
        return a.candidate.idVerified ? -1 : 1;
      }
      return b.candidate.seriousnessScore - a.candidate.seriousnessScore;
    });

    return scored;
  }

  private async formatCandidateProposal(
    viewerId: string,
    item: Awaited<ReturnType<DiscoveryService['findEligibleCandidates']>>[number]
  ) {
    const c = item.candidate;
    const now = new Date();
    const media = await this.photoAccess.resolveUserPhotosForViewer(viewerId, c.id);
    const effectiveCity = c.privacySettings?.travelCityCode ?? c.profile?.cityCode ?? null;
    const presence = computeActivityPresence(c.lastActiveAt, now);
    const boosted = isProfileBoosted(c.profile?.boostedUntil, now);

    return {
      userId: c.id,
      gender: c.gender,
      countryCode: c.countryCode,
      firstName: c.profile?.firstName ?? null,
      age: c.profile?.age ?? null,
      governorateCode:
        c.profile?.governorateCode ??
        (c.profile?.cityCode ? (findGovernorateByCityCode(c.profile.cityCode)?.code ?? null) : null),
      cityCode: c.profile?.cityCode ?? null,
      effectiveCityCode: effectiveCity,
      neighborhood: c.profile?.neighborhood ?? null,
      heightCm: c.profile?.heightCm ?? null,
      weightKg: c.profile?.weightKg ?? null,
      skinTone: c.profile?.skinTone ?? null,
      prayerLevel: c.profile?.prayerLevel ?? null,
      religiousPractice: c.profile?.religiousPractice ?? null,
      education: c.profile?.education ?? null,
      occupation: c.profile?.occupation ?? null,
      maritalStatus: c.profile?.maritalStatus ?? null,
      childrenStatus: c.profile?.childrenStatus ?? null,
      marriageTimeline: c.profile?.marriageTimeline ?? null,
      bio: c.profile?.bio ?? null,
      values: c.profile?.values ?? [],
      interests: c.profile?.interests ?? [],
      prompts: parseProfilePrompts(c.profile?.promptsJson),
      selfieVerified: c.selfieVerified,
      idVerified: c.idVerified,
      seriousnessScore: c.seriousnessScore,
      compatibilityScore: item.compatibilityScore,
      compatibility: item.compatibilityBreakdown,
      isOnlineNow: presence.isOnlineNow,
      recentlyActive: presence.recentlyActive,
      isBoosted: boosted,
      boostedUntil: boosted ? c.profile?.boostedUntil ?? null : null,
      isBlurred: media.isBlurred,
      revealStatus: media.revealStatus,
      photos: media.photos,
      voiceBio: media.voiceBio,
    };
  }

  // ===========================================================================
  // DISCOVERY ENDPOINTS (PROPOSALS, EXPLORE CATEGORIES, BOOST, SHORTLIST, ADMIRERS)
  // ===========================================================================

  async getProposals(userId: string, query: ProposalsQueryDto) {
    const ctx = await this.loadViewerContext(userId);

    if (
      query.governorateCode !== undefined &&
      query.cityCode !== undefined &&
      !isCityInGovernorate(query.cityCode, query.governorateCode)
    ) {
      throw new BadRequestException({
        statusCode: 400,
        error: 'INVALID_CITY_FOR_GOVERNORATE',
        message: {
          ar: 'المدينة المختارة لا تتبع للمحافظة المحددة.',
          en: 'Selected city does not belong to the specified governorate.',
        },
      });
    }

    const usesAdvancedFilters =
      query.governorateCode !== undefined ||
      query.cityCode !== undefined ||
      query.verifiedOnly === true ||
      query.minAge !== undefined ||
      query.maxAge !== undefined;

    if (usesAdvancedFilters && ctx.effectiveTier === PlanTier.free) {
      throw new ForbiddenException({
        statusCode: 403,
        error: 'UPGRADE_REQUIRED',
        message: {
          ar: 'فلاتر البحث المتقدمة متاحة في الباقة الذهبية أو الماسية (ومجاناً للفتيات الموثّقات).',
          en: 'Advanced discovery filters require Gold/Diamond tier (free for verified women).',
        },
      });
    }

    const now = new Date();
    const todayUtc = getUtcDateOnly(now);
    const weekStart = getUtcIsoWeekStart(now);
    const weekResetAt = getUtcNextIsoWeekStart(now);
    const monthStart = getUtcMonthStart(now);
    const limit = query.limit ?? 10;

    const [scored, quotaRow, weeklySuperLikeAgg, monthlyBoostsUsed] = await Promise.all([
      this.findEligibleCandidates(ctx, {
        governorateCode: query.governorateCode,
        cityCode: query.cityCode,
        verifiedOnly: query.verifiedOnly,
        minAge: query.minAge,
        maxAge: query.maxAge,
        exploreCategory: query.exploreCategory,
      }),
      this.prisma.dailyQuotaUsage.findUnique({
        where: { userId_quotaDate: { userId, quotaDate: todayUtc } },
      }),
      this.prisma.dailyQuotaUsage.aggregate({
        where: { userId, quotaDate: { gte: weekStart } },
        _sum: { superLikesUsed: true },
      }),
      this.prisma.profileBoostLog.count({
        where: {
          userId,
          source: ProfileBoostSource.tier_quota,
          startedAt: { gte: monthStart },
        },
      }),
    ]);

    const selected = scored.slice(0, limit);
    const proposals = await Promise.all(
      selected.map((item) => this.formatCandidateProposal(userId, item))
    );

    const likesUsed = quotaRow?.likesUsed ?? 0;
    const remainingLikes = Math.max(0, ctx.dailyLikesLimit - likesUsed);
    const superLikesWeeklyLimit = this.entitlements.getWeeklySuperLikesLimit(ctx.effectiveTier);
    const superLikesUsedThisWeek = weeklySuperLikeAgg._sum.superLikesUsed ?? 0;
    const boostMonthlyQuota = this.entitlements.getMonthlyBoostsLimit(ctx.effectiveTier);
    const boosted = isProfileBoosted(ctx.viewer.profile?.boostedUntil, now);

    return {
      effectiveTier: ctx.effectiveTier,
      exploreCategory: query.exploreCategory ?? null,
      quota: {
        likesUsed,
        likesLimit: ctx.dailyLikesLimit,
        remainingLikes,
        superLikes: {
          weeklyQuota: superLikesWeeklyLimit,
          usedThisWeek: superLikesUsedThisWeek,
          remainingThisWeek: Math.max(0, superLikesWeeklyLimit - superLikesUsedThisWeek),
          resetAt: weekResetAt.toISOString(),
        },
        boosts: {
          isActive: boosted,
          expiresAt: boosted ? ctx.viewer.profile?.boostedUntil ?? null : null,
          monthlyQuota: boostMonthlyQuota,
          usedThisMonth: monthlyBoostsUsed,
          remainingThisMonth: Math.max(0, boostMonthlyQuota - monthlyBoostsUsed),
        },
      },
      proposals,
    };
  }

  async getTopPicks(userId: string) {
    const ctx = await this.loadViewerContext(userId);
    const now = new Date();
    const resetsAt = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1)
    ).toISOString();

    const eligible = await this.findEligibleCandidates(ctx);

    const ranked = [...eligible].sort((a, b) => {
      const scoreItem = (entry: (typeof eligible)[number]) => {
        const presence = computeActivityPresence(entry.candidate.lastActiveAt, now);
        return (
          entry.compatibilityScore +
          (entry.candidate.idVerified ? 15 : 0) +
          (entry.candidate.selfieVerified ? 6 : 0) +
          (presence.isOnlineNow ? 10 : presence.recentlyActive ? 5 : 0) +
          (entry.isBoosted ? 8 : 0) +
          entry.candidate.seriousnessScore * 0.1
        );
      };
      return scoreItem(b) - scoreItem(a);
    });

    const selected = ranked.slice(0, 6);
    const picks = await Promise.all(
      selected.map((item) => this.formatCandidateProposal(userId, item))
    );

    return {
      count: picks.length,
      resetsAt,
      picks,
    };
  }

  async getExploreCategories(userId: string) {
    const ctx = await this.loadViewerContext(userId);
    const now = new Date();
    const eligible = await this.findEligibleCandidates(ctx);

    const categories = EXPLORE_CATEGORY_CODES.map((code) => {
      const meta = EXPLORE_CATEGORY_LOOKUPS[code];
      let count = 0;
      for (const item of eligible) {
        if (this.matchesExploreCategory(item.candidate, ctx.effectiveCity, code, now)) {
          count += 1;
        }
      }
      return {
        code: meta.code,
        title: meta.title,
        description: meta.description,
        icon: meta.icon,
        count,
      };
    });

    return { categories };
  }

  async getBoostStatus(userId: string) {
    const ctx = await this.loadViewerContext(userId);
    const now = new Date();
    const monthStart = getUtcMonthStart(now);
    const monthlyQuota = this.entitlements.getMonthlyBoostsLimit(ctx.effectiveTier);

    const usedThisMonth = await this.prisma.profileBoostLog.count({
      where: {
        userId,
        source: ProfileBoostSource.tier_quota,
        startedAt: { gte: monthStart },
      },
    });

    const expiresAt = ctx.viewer.profile?.boostedUntil ?? null;
    const isActive = isProfileBoosted(expiresAt, now);
    const remainingSeconds =
      isActive && expiresAt ? Math.max(0, Math.ceil((expiresAt.getTime() - now.getTime()) / 1000)) : 0;

    return {
      isActive,
      expiresAt: isActive ? expiresAt : null,
      remainingSeconds,
      monthlyQuota,
      usedThisMonth,
      remainingThisMonth: Math.max(0, monthlyQuota - usedThisMonth),
    };
  }

  async activateBoost(userId: string) {
    const ctx = await this.loadViewerContext(userId);
    const monthlyQuota = this.entitlements.getMonthlyBoostsLimit(ctx.effectiveTier);

    if (monthlyQuota <= 0) {
      throw new ForbiddenException({
        statusCode: 403,
        error: 'UPGRADE_REQUIRED',
        message: {
          ar: 'ميزة تعزيز الظهور لمدة 30 دقيقة متاحة في الباقة الذهبية أو الماسية (ومجاناً للفتيات الموثّقات).',
          en: '30-minute Profile Boost requires Gold or Diamond tier (free for verified women).',
        },
      });
    }

    const now = new Date();
    const monthStart = getUtcMonthStart(now);
    const durationSeconds = BUSINESS_RULES.BOOST_DURATION_MINUTES * 60;
    const expiresAt = new Date(now.getTime() + durationSeconds * 1000);

    const result = await this.prisma.$transaction(async (tx) => {
      const profile = await tx.profile.findUnique({
        where: { userId },
        select: { boostedUntil: true },
      });

      if (isProfileBoosted(profile?.boostedUntil, now)) {
        throw new ConflictException({
          statusCode: 409,
          error: 'BOOST_ALREADY_ACTIVE',
          expiresAt: profile!.boostedUntil,
          message: {
            ar: 'تعزيز الظهور نشط بالفعل على ملفك حالياً.',
            en: 'A Profile Boost is already active on your account.',
          },
        });
      }

      const usedThisMonth = await tx.profileBoostLog.count({
        where: {
          userId,
          source: ProfileBoostSource.tier_quota,
          startedAt: { gte: monthStart },
        },
      });

      if (usedThisMonth >= monthlyQuota) {
        throw new HttpException(
          {
            statusCode: HttpStatus.TOO_MANY_REQUESTS,
            error: 'BOOST_LIMIT_REACHED',
            monthlyQuota,
            usedThisMonth,
            message: {
              ar: 'استنفدت حصتك الشهرية من تعزيز الظهور. تتجدد الحصة بداية الشهر القادم.',
              en: 'You have used your monthly Profile Boost quota. It resets next month.',
            },
          },
          HttpStatus.TOO_MANY_REQUESTS
        );
      }

      await tx.profile.upsert({
        where: { userId },
        update: { boostedUntil: expiresAt },
        create: { userId, boostedUntil: expiresAt },
      });

      const log = await tx.profileBoostLog.create({
        data: {
          userId,
          startedAt: now,
          expiresAt,
          source: ProfileBoostSource.tier_quota,
        },
      });

      return { log, usedThisMonth: usedThisMonth + 1 };
    });

    return {
      boostId: result.log.id,
      isActive: true,
      startedAt: result.log.startedAt,
      expiresAt: result.log.expiresAt,
      remainingSeconds: durationSeconds,
      monthlyQuota,
      usedThisMonth: result.usedThisMonth,
      remainingThisMonth: Math.max(0, monthlyQuota - result.usedThisMonth),
    };
  }

  async getWeeklyShortlist(userId: string) {
    const ctx = await this.loadViewerContext(userId);

    if (ctx.effectiveTier !== PlanTier.diamond) {
      throw new ForbiddenException({
        statusCode: 403,
        error: 'UPGRADE_REQUIRED',
        message: {
          ar: 'الترشيح الأسبوعي المنتقى (3 مطابقات) حصري للباقة الماسية والفتيات الموثّقات.',
          en: 'Weekly Curated Shortlist (3 matches) requires Diamond tier (free for verified women).',
        },
      });
    }

    const weekStart = getUtcIsoWeekStart();
    const todayUtc = getUtcDateOnly();
    const maxShortlist = BUSINESS_RULES.DIAMOND_WEEKLY_SHORTLIST_SIZE; // 3

    // Check existing VIP picks recorded for this week (including already acted on, to avoid repeating)
    const existingWeekVip = await this.prisma.dailySuggestion.findMany({
      where: {
        userId,
        isWeeklyVip: true,
        suggestionDate: { gte: weekStart },
      },
      orderBy: { compatibilityScore: 'desc' },
    });

    const alreadyPickedIds = new Set(existingWeekVip.map((e) => e.suggestedUserId));
    const pendingExistingIds = existingWeekVip
      .filter((e) => e.action === DailySuggestionAction.pending)
      .map((e) => e.suggestedUserId);

    // Load still-eligible existing pending VIP picks
    const preserved =
      pendingExistingIds.length > 0
        ? await this.findEligibleCandidates(ctx, { includeOnlyUserIds: pendingExistingIds })
        : [];

    const needed = Math.max(0, maxShortlist - existingWeekVip.length);
    const freshPicks =
      needed > 0
        ? (await this.findEligibleCandidates(ctx, { excludeUserIds: alreadyPickedIds })).slice(
            0,
            needed
          )
        : [];

    // Persist new weekly VIP picks so the shortlist remains stable for the week
    for (const pick of freshPicks) {
      await this.prisma.dailySuggestion.upsert({
        where: {
          userId_suggestedUserId_suggestionDate: {
            userId,
            suggestedUserId: pick.candidate.id,
            suggestionDate: todayUtc,
          },
        },
        update: {
          compatibilityScore: pick.compatibilityScore,
          isWeeklyVip: true,
        },
        create: {
          userId,
          suggestedUserId: pick.candidate.id,
          suggestionDate: todayUtc,
          compatibilityScore: pick.compatibilityScore,
          action: DailySuggestionAction.pending,
          isWeeklyVip: true,
        },
      });
    }

    const combined = [...preserved, ...freshPicks].slice(0, maxShortlist);
    const shortlist = await Promise.all(
      combined.map((item) => this.formatCandidateProposal(userId, item))
    );

    return {
      weekStart: weekStart.toISOString().slice(0, 10),
      count: shortlist.length,
      shortlist,
    };
  }

  async getAdmirers(userId: string, filter: LikesFilterCode = 'all') {
    const ctx = await this.loadViewerContext(userId);
    const now = new Date();
    const viewerGov =
      ctx.viewer.profile?.governorateCode ??
      (ctx.effectiveCity ? (findGovernorateByCityCode(ctx.effectiveCity)?.code ?? null) : null);

    const blocks = await this.prisma.blockedUser.findMany({
      where: { OR: [{ blockerId: userId }, { blockedId: userId }] },
      select: { blockerId: true, blockedId: true },
    });
    const blockedIds = blocks.map((b) => (b.blockerId === userId ? b.blockedId : b.blockerId));

    const pendingIncoming = await this.prisma.matchRequest.findMany({
      where: {
        receiverId: userId,
        status: MatchRequestStatus.pending,
        expiresAt: { gt: now },
        ...(blockedIds.length > 0 ? { senderId: { notIn: blockedIds } } : {}),
        sender: { status: UserStatus.active, deletedAt: null },
      },
      include: {
        sender: {
          include: {
            profile: true,
            privacySettings: { select: { travelCityCode: true } },
            quizAnswers: {
              include: { question: { select: { code: true, weight: true } } },
            },
          },
        },
      },
      orderBy: [{ isPriority: 'desc' }, { isSuperLike: 'desc' }, { createdAt: 'desc' }],
    });

    const isLocked = ctx.effectiveTier === PlanTier.free;

    if (isLocked) {
      const masked = await Promise.all(
        pendingIncoming.map(async (req) => {
          const media = await this.photoAccess.resolveUserPhotosForViewer(userId, req.senderId);
          return {
            isLocked: true,
            isPriority: req.isPriority,
            isSuperLike: req.isSuperLike,
            firstName: null,
            age: null,
            blurredUrl: media.photos[0]?.blurredUrl ?? null,
            receivedAt: req.createdAt,
          };
        })
      );

      return {
        isLocked: true,
        filter,
        totalCount: masked.length,
        admirers: masked,
      };
    }

    const filteredIncoming = pendingIncoming.filter((req) => {
      if (filter === 'all') return true;
      if (filter === 'verified') return req.sender.idVerified === true;
      if (filter === 'super_like') return req.isSuperLike === true;
      if (filter === 'active_now') {
        return computeActivityPresence(req.sender.lastActiveAt, now).recentlyActive;
      }
      if (filter === 'same_governorate') {
        if (!viewerGov) return false;
        const sCity = req.sender.privacySettings?.travelCityCode ?? req.sender.profile?.cityCode ?? null;
        const sGov =
          req.sender.profile?.governorateCode ??
          (sCity ? (findGovernorateByCityCode(sCity)?.code ?? null) : null);
        return sGov === viewerGov;
      }
      return true;
    });

    const unlocked = await Promise.all(
      filteredIncoming.map(async (req) => {
        const sender = req.sender;
        const senderSnapshot: ScoringUserSnapshot = {
          id: sender.id,
          countryCode: sender.countryCode,
          selfieVerified: sender.selfieVerified,
          idVerified: sender.idVerified,
          seriousnessScore: sender.seriousnessScore,
          profile: sender.profile
            ? {
                age: sender.profile.age,
                governorateCode: sender.profile.governorateCode,
                cityCode: sender.profile.cityCode,
                prayerLevel: sender.profile.prayerLevel,
                marriageTimeline: sender.profile.marriageTimeline,
                values: sender.profile.values,
                interests: sender.profile.interests ?? [],
                quizCompleted: sender.profile.quizCompleted,
              }
            : null,
          privacySettings: sender.privacySettings
            ? { travelCityCode: sender.privacySettings.travelCityCode }
            : null,
          quizAnswers: sender.quizAnswers.map((a) => ({
            questionId: a.questionId,
            questionCode: a.question.code,
            selectedOptionKey: a.selectedOptionKey,
            weight: a.question.weight,
          })),
        };
        const compat = this.scoring.calculateCompatibility(ctx.snapshot, senderSnapshot);
        const media = await this.photoAccess.resolveUserPhotosForViewer(userId, sender.id);
        const presence = computeActivityPresence(sender.lastActiveAt, now);

        return {
          isLocked: false,
          isPriority: req.isPriority,
          isSuperLike: req.isSuperLike,
          superLikeNote: req.superLikeNote,
          requestId: req.id,
          userId: sender.id,
          firstName: sender.profile?.firstName ?? null,
          age: sender.profile?.age ?? null,
          governorateCode:
            sender.profile?.governorateCode ??
            (sender.profile?.cityCode
              ? (findGovernorateByCityCode(sender.profile.cityCode)?.code ?? null)
              : null),
          cityCode: sender.profile?.cityCode ?? null,
          selfieVerified: sender.selfieVerified,
          idVerified: sender.idVerified,
          seriousnessScore: sender.seriousnessScore,
          compatibilityScore: compat.overallScore,
          introSentence: req.introSentence,
          interests: sender.profile?.interests ?? [],
          prompts: parseProfilePrompts(sender.profile?.promptsJson),
          isOnlineNow: presence.isOnlineNow,
          recentlyActive: presence.recentlyActive,
          isBoosted: isProfileBoosted(sender.profile?.boostedUntil, now),
          isBlurred: media.isBlurred,
          photos: media.photos,
          receivedAt: req.createdAt,
        };
      })
    );

    return {
      isLocked: false,
      filter,
      totalCount: unlocked.length,
      admirers: unlocked,
    };
  }

  async getCompatibilityReport(userId: string, targetUserId: string) {
    const ctx = await this.loadViewerContext(userId);

    if (ctx.effectiveTier === PlanTier.free) {
      throw new ForbiddenException({
        statusCode: 403,
        error: 'UPGRADE_REQUIRED',
        message: {
          ar: 'تقرير التوافق المفصّل متاح في الباقة الذهبية أو الماسية (ومجاناً للفتيات الموثّقات).',
          en: 'Detailed compatibility report requires Gold/Diamond tier (free for verified women).',
        },
      });
    }

    const block = await this.prisma.blockedUser.findFirst({
      where: {
        OR: [
          { blockerId: userId, blockedId: targetUserId },
          { blockerId: targetUserId, blockedId: userId },
        ],
      },
      select: { id: true },
    });
    if (block) {
      throw new ForbiddenException({ statusCode: 403, error: 'USER_BLOCKED', message: 'User is blocked.' });
    }

    const target = await this.prisma.user.findUnique({
      where: { id: targetUserId },
      include: {
        profile: true,
        privacySettings: { select: { travelCityCode: true } },
        quizAnswers: {
          include: { question: { select: { code: true, weight: true } } },
        },
      },
    });

    if (!target || target.status !== UserStatus.active || target.deletedAt) {
      throw new NotFoundException('Target user not found.');
    }

    const targetSnapshot: ScoringUserSnapshot = {
      id: target.id,
      countryCode: target.countryCode,
      selfieVerified: target.selfieVerified,
      idVerified: target.idVerified,
      seriousnessScore: target.seriousnessScore,
      profile: target.profile
        ? {
            age: target.profile.age,
            governorateCode: target.profile.governorateCode,
            cityCode: target.profile.cityCode,
            prayerLevel: target.profile.prayerLevel,
            marriageTimeline: target.profile.marriageTimeline,
            values: target.profile.values,
            interests: target.profile.interests ?? [],
            quizCompleted: target.profile.quizCompleted,
          }
        : null,
      privacySettings: target.privacySettings
        ? { travelCityCode: target.privacySettings.travelCityCode }
        : null,
      quizAnswers: target.quizAnswers.map((a) => ({
        questionId: a.questionId,
        questionCode: a.question.code,
        selectedOptionKey: a.selectedOptionKey,
        weight: a.question.weight,
      })),
    };

    const result = this.scoring.calculateCompatibility(ctx.snapshot, targetSnapshot);
    const breakdown = this.scoring.computeCompatibilityBreakdown(ctx.snapshot, targetSnapshot);
    return {
      targetUserId,
      ...result,
      breakdown,
    };
  }

  // ===========================================================================
  // INTERACTIONS: LIKE / SUPER LIKE / MUTUAL INSTANT MATCH, PASS, UNDO
  // ===========================================================================

  async likeProfile(userId: string, dto: LikeProfileDto) {
    if (userId === dto.targetUserId) {
      throw new BadRequestException('Cannot like your own profile.');
    }

    const ctx = await this.loadViewerContext(userId);
    const isSuperLike = Boolean(dto.isSuperLike);
    const isPriority = ctx.effectiveTier === PlanTier.diamond;
    const superLikeNote = dto.superLikeNote?.trim() || null;

    if (superLikeNote && !isSuperLike) {
      throw new BadRequestException({
        statusCode: 400,
        error: 'SUPER_LIKE_NOTE_REQUIRES_SUPER_LIKE',
        message: {
          ar: 'يمكن إرفاق تعليق Super Like عند إرسال إعجاب مميز فقط.',
          en: 'A Super Like note can only be attached when isSuperLike is true.',
        },
      });
    }

    const introSentence = dto.introSentence?.trim()
      ? dto.introSentence.trim()
      : isSuperLike
      ? DEFAULT_SUPER_LIKE_INTRO
      : DEFAULT_INTRO_SENTENCE;

    // Filter custom intro sentence and Super Like note via Arabic content filter BEFORE transaction
    if (dto.introSentence) {
      await this.contentFilter.assertClean(userId, FlaggedContentSource.intro, introSentence);
    }
    if (superLikeNote) {
      await this.contentFilter.assertClean(userId, FlaggedContentSource.intro, superLikeNote);
    }

    const [target, block, existingConvo] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: dto.targetUserId },
        include: {
          profile: true,
          privacySettings: true,
          quizAnswers: { include: { question: { select: { code: true, weight: true } } } },
        },
      }),
      this.prisma.blockedUser.findFirst({
        where: {
          OR: [
            { blockerId: userId, blockedId: dto.targetUserId },
            { blockerId: dto.targetUserId, blockedId: userId },
          ],
        },
        select: { id: true },
      }),
      this.prisma.conversation.findFirst({
        where: {
          OR: [
            { maleUserId: userId, femaleUserId: dto.targetUserId },
            { maleUserId: dto.targetUserId, femaleUserId: userId },
          ],
          stage: { not: 'closed' },
        },
        select: { id: true },
      }),
    ]);

    if (!target || target.status !== UserStatus.active || target.deletedAt || !target.onboardingCompleted) {
      throw new NotFoundException('Target user not available.');
    }

    if (block) {
      throw new ForbiddenException({ statusCode: 403, error: 'USER_BLOCKED', message: 'User is blocked.' });
    }

    if (target.gender === ctx.viewer.gender) {
      throw new ForbiddenException({
        statusCode: 403,
        error: 'OPPOSITE_GENDER_REQUIRED',
        message: 'Requests are only permitted between opposite genders.',
      });
    }

    if (target.privacySettings?.pauseMatchmaking) {
      throw new ConflictException({
        statusCode: 409,
        error: 'TARGET_PAUSED_MATCHMAKING',
        message: 'This member has temporarily paused matchmaking.',
      });
    }

    if (existingConvo) {
      throw new ConflictException({
        statusCode: 409,
        error: 'CONVERSATION_ALREADY_EXISTS',
        message: 'An active conversation already exists with this member.',
      });
    }

    const now = new Date();
    const todayUtc = getUtcDateOnly(now);
    const weekStart = getUtcIsoWeekStart(now);
    const weekResetAt = getUtcNextIsoWeekStart(now);
    const superLikesWeeklyLimit = this.entitlements.getWeeklySuperLikesLimit(ctx.effectiveTier);

    // Check existing requests in either direction
    const existingReqs = await this.prisma.matchRequest.findMany({
      where: {
        OR: [
          { senderId: userId, receiverId: dto.targetUserId },
          { senderId: dto.targetUserId, receiverId: userId },
        ],
      },
    });

    let incomingPendingReq: (typeof existingReqs)[number] | null = null;

    for (const r of existingReqs) {
      if (r.senderId === userId && r.status !== MatchRequestStatus.expired) {
        throw new ConflictException({
          statusCode: 409,
          error: 'MATCH_REQUEST_ALREADY_EXISTS',
          message: 'You have already sent a request to this member.',
        });
      }
      if (r.senderId === dto.targetUserId && r.status === MatchRequestStatus.accepted) {
        throw new ConflictException({
          statusCode: 409,
          error: 'CONVERSATION_ALREADY_EXISTS',
          message: 'An accepted match already exists with this member.',
        });
      }
      if (
        r.senderId === dto.targetUserId &&
        r.status === MatchRequestStatus.pending &&
        r.expiresAt > now
      ) {
        incomingPendingReq = r;
      }
    }

    const targetSnapshot: ScoringUserSnapshot = {
      id: target.id,
      countryCode: target.countryCode,
      profile: target.profile
        ? {
            age: target.profile.age,
            cityCode: target.profile.cityCode,
            prayerLevel: target.profile.prayerLevel,
            marriageTimeline: target.profile.marriageTimeline,
            values: target.profile.values,
            quizCompleted: target.profile.quizCompleted,
          }
        : null,
      privacySettings: target.privacySettings
        ? { travelCityCode: target.privacySettings.travelCityCode }
        : null,
      quizAnswers: target.quizAnswers.map((a) => ({
        questionId: a.questionId,
        questionCode: a.question.code,
        selectedOptionKey: a.selectedOptionKey,
        weight: a.question.weight,
      })),
    };
    const compat = this.scoring.calculateCompatibility(ctx.snapshot, targetSnapshot);

    // =========================================================================
    // PATH A: MUTUAL INSTANT MATCH (Target already sent a pending request!)
    // =========================================================================
    if (incomingPendingReq) {
      const [activeChatCap, requireIcebreaker, defaultQuestion] = await Promise.all([
        this.getConfiguredActiveChatCap(),
        this.getRequireIcebreakerBeforeChat(),
        this.prisma.questionBank.findFirst({
          where: { kind: QuestionKind.icebreaker, isActive: true },
          orderBy: { sortOrder: 'asc' },
        }),
      ]);

      if (!defaultQuestion) {
        throw new BadRequestException('No active icebreaker question configured.');
      }

      const maleUserId = ctx.viewer.gender === Gender.male ? userId : dto.targetUserId;
      const femaleUserId = ctx.viewer.gender === Gender.female ? userId : dto.targetUserId;
      const initialStage = requireIcebreaker ? ChatStage.icebreaker : ChatStage.chat;

      const mutualOutcome = await this.prisma.$transaction(async (tx) => {
        // 1. Check sender daily likes quota
        const senderQuota = await tx.dailyQuotaUsage.upsert({
          where: { userId_quotaDate: { userId, quotaDate: todayUtc } },
          update: {},
          create: { userId, quotaDate: todayUtc, likesUsed: 0, superLikesUsed: 0, requestsReceived: 0 },
        });

        if (senderQuota.likesUsed >= ctx.dailyLikesLimit) {
          throw new HttpException(
            {
              statusCode: HttpStatus.TOO_MANY_REQUESTS,
              error: 'DAILY_LIMIT_REACHED',
              message: {
                ar: 'بلغت الحد اليومي للمقترحات في الباقة المجانية (5 يومياً). يمكنك الترقية أو العودة غداً.',
                en: 'You reached your daily proposal limit (5/day on Free tier). Upgrade or return tomorrow.',
              },
            },
            HttpStatus.TOO_MANY_REQUESTS
          );
        }

        // 2. Check weekly Super Like quota if requested
        const weeklyAgg = await tx.dailyQuotaUsage.aggregate({
          where: { userId, quotaDate: { gte: weekStart } },
          _sum: { superLikesUsed: true },
        });
        const usedThisWeek = weeklyAgg._sum.superLikesUsed ?? 0;
        if (isSuperLike && usedThisWeek >= superLikesWeeklyLimit) {
          throw new HttpException(
            {
              statusCode: HttpStatus.TOO_MANY_REQUESTS,
              error: 'SUPER_LIKE_LIMIT_REACHED',
              resetAt: weekResetAt.toISOString(),
              weeklyQuota: superLikesWeeklyLimit,
              usedThisWeek,
              message: {
                ar: 'استنفدت حصتك الأسبوعية من الإعجاب المميز (Super Like).',
                en: 'You reached your weekly Super Like quota.',
              },
            },
            HttpStatus.TOO_MANY_REQUESTS
          );
        }

        // 3. Enforce active_chat_cap for BOTH users
        const [viewerActiveChats, targetActiveChats] = await Promise.all([
          tx.conversation.count({
            where: {
              OR: [{ maleUserId: userId }, { femaleUserId: userId }],
              stage: { in: [ChatStage.icebreaker, ChatStage.chat, ChatStage.serious_pending] },
            },
          }),
          tx.conversation.count({
            where: {
              OR: [{ maleUserId: dto.targetUserId }, { femaleUserId: dto.targetUserId }],
              stage: { in: [ChatStage.icebreaker, ChatStage.chat, ChatStage.serious_pending] },
            },
          }),
        ]);

        if (viewerActiveChats >= activeChatCap || targetActiveChats >= activeChatCap) {
          throw new ConflictException({
            statusCode: 409,
            error: 'ACTIVE_CHAT_CAP_REACHED',
            maxActiveChats: activeChatCap,
            message: {
              ar: `بلغ أحد الطرفين الحد الأقصى للمحادثات الجادة النشطة (${activeChatCap}).`,
              en: `One of the members reached the active serious conversations cap (${activeChatCap}).`,
            },
          });
        }

        // 4. Increment sender quotas
        const updatedSenderQuota = await tx.dailyQuotaUsage.update({
          where: { id: senderQuota.id },
          data: {
            likesUsed: { increment: 1 },
            ...(isSuperLike ? { superLikesUsed: { increment: 1 } } : {}),
          },
        });

        // 5. Accept incoming MatchRequest atomically
        await tx.matchRequest.update({
          where: { id: incomingPendingReq!.id },
          data: {
            status: MatchRequestStatus.accepted,
            selectedQuestionId: defaultQuestion.id,
            respondedAt: now,
          },
        });

        // 6. Record viewer's DailySuggestion as liked
        await tx.dailySuggestion.upsert({
          where: {
            userId_suggestedUserId_suggestionDate: {
              userId,
              suggestedUserId: dto.targetUserId,
              suggestionDate: todayUtc,
            },
          },
          update: {
            action: DailySuggestionAction.liked,
            actedAt: now,
            compatibilityScore: compat.overallScore,
          },
          create: {
            userId,
            suggestedUserId: dto.targetUserId,
            suggestionDate: todayUtc,
            compatibilityScore: compat.overallScore,
            action: DailySuggestionAction.liked,
            actedAt: now,
          },
        });

        // 7. Create or reopen Conversation on configured initialStage (icebreaker vs direct chat)
        const existingConvRecord = await tx.conversation.findUnique({
          where: { maleUserId_femaleUserId: { maleUserId, femaleUserId } },
        });

        const conversation = existingConvRecord
          ? await tx.conversation.update({
              where: { id: existingConvRecord.id },
              data: {
                stage: initialStage,
                icebreakerQuestionId: defaultQuestion.id,
                maleIcebreakerAnswer: null,
                femaleIcebreakerAnswer: null,
                icebreakerRevealedAt: requireIcebreaker ? null : now,
                lastMessageAt: now,
              },
            })
          : await tx.conversation.create({
              data: {
                maleUserId,
                femaleUserId,
                stage: initialStage,
                icebreakerQuestionId: defaultQuestion.id,
                icebreakerRevealedAt: requireIcebreaker ? null : now,
                lastMessageAt: now,
              },
            });

        await tx.message.create({
          data: {
            conversationId: conversation.id,
            senderType: MessageSenderType.system,
            content: requireIcebreaker
              ? 'تطابق متبادل فوري! أجِب عن سؤال البداية بمعزل عن الآخر لفتح المحادثة المحمية.'
              : 'تطابق متبادل فوري! المحادثة المحمية مفتوحة الآن، نتمنى لكما بداية طيبة وموفقة.',
          },
        });

        return {
          conversation,
          likesUsed: updatedSenderQuota.likesUsed,
          superLikesUsedThisWeek: usedThisWeek + (isSuperLike ? 1 : 0),
        };
      });

      // Resolve safe PhotoAccessService-protected partner previews for BOTH users
      const [targetMediaForViewer, viewerMediaForTarget] = await Promise.all([
        this.photoAccess.resolveUserPhotosForViewer(userId, dto.targetUserId),
        this.photoAccess.resolveUserPhotosForViewer(dto.targetUserId, userId),
      ]);

      const partnerPreviewForViewer = {
        userId: target.id,
        firstName: target.profile?.firstName ?? null,
        age: target.profile?.age ?? null,
        cityCode: target.profile?.cityCode ?? null,
        selfieVerified: target.selfieVerified,
        idVerified: target.idVerified,
        isBlurred: targetMediaForViewer.isBlurred,
        photos: targetMediaForViewer.photos,
      };

      const partnerPreviewForTarget = {
        userId: ctx.viewer.id,
        firstName: ctx.viewer.profile?.firstName ?? null,
        age: ctx.viewer.profile?.age ?? null,
        cityCode: ctx.viewer.profile?.cityCode ?? null,
        selfieVerified: ctx.viewer.selfieVerified,
        idVerified: ctx.viewer.idVerified,
        isBlurred: viewerMediaForTarget.isBlurred,
        photos: viewerMediaForTarget.photos,
      };

      this.realtime.emitToUser(userId, 'match:mutual', {
        conversationId: mutualOutcome.conversation.id,
        stage: mutualOutcome.conversation.stage,
        isSuperLike: isSuperLike || incomingPendingReq.isSuperLike,
        compatibilityScore: compat.overallScore,
        partnerPreview: partnerPreviewForViewer,
      });

      this.realtime.emitToUser(dto.targetUserId, 'match:mutual', {
        conversationId: mutualOutcome.conversation.id,
        stage: mutualOutcome.conversation.stage,
        isSuperLike: isSuperLike || incomingPendingReq.isSuperLike,
        compatibilityScore: compat.overallScore,
        partnerPreview: partnerPreviewForTarget,
      });

      return {
        matched: true,
        isMutualMatch: true,
        isSuperLike,
        requestId: incomingPendingReq.id,
        status: MatchRequestStatus.accepted,
        conversationId: mutualOutcome.conversation.id,
        stage: mutualOutcome.conversation.stage,
        compatibilityScore: compat.overallScore,
        partnerPreview: partnerPreviewForViewer,
        quota: {
          likesUsed: mutualOutcome.likesUsed,
          likesLimit: ctx.dailyLikesLimit,
          remainingLikes: Math.max(0, ctx.dailyLikesLimit - mutualOutcome.likesUsed),
          superLikesUsedThisWeek: mutualOutcome.superLikesUsedThisWeek,
          superLikesWeeklyLimit,
          remainingSuperLikesThisWeek: Math.max(
            0,
            superLikesWeeklyLimit - mutualOutcome.superLikesUsedThisWeek
          ),
        },
      };
    }

    // =========================================================================
    // PATH B: STANDARD OUTGOING MATCH REQUEST (WITH OPTIONAL SUPER LIKE)
    // =========================================================================
    const expiresAt = new Date(now.getTime() + REQUEST_EXPIRY_DAYS * 24 * 60 * 60 * 1000);
    const receiverCap =
      target.privacySettings?.dailyRequestCap ?? BUSINESS_RULES.DEFAULT_DAILY_REQUEST_CAP;

    const outcome = await this.prisma.$transaction(async (tx) => {
      // 1. Ensure & check sender's daily quota
      const senderQuota = await tx.dailyQuotaUsage.upsert({
        where: { userId_quotaDate: { userId, quotaDate: todayUtc } },
        update: {},
        create: { userId, quotaDate: todayUtc, likesUsed: 0, superLikesUsed: 0, requestsReceived: 0 },
      });

      if (senderQuota.likesUsed >= ctx.dailyLikesLimit) {
        throw new HttpException(
          {
            statusCode: HttpStatus.TOO_MANY_REQUESTS,
            error: 'DAILY_LIMIT_REACHED',
            message: {
              ar: 'بلغت الحد اليومي للمقترحات في الباقة المجانية (5 يومياً). يمكنك الترقية أو العودة غداً.',
              en: 'You reached your daily proposal limit (5/day on Free tier). Upgrade or return tomorrow.',
            },
          },
          HttpStatus.TOO_MANY_REQUESTS
        );
      }

      // 2. Check weekly Super Like quota if requested
      const weeklyAgg = await tx.dailyQuotaUsage.aggregate({
        where: { userId, quotaDate: { gte: weekStart } },
        _sum: { superLikesUsed: true },
      });
      const usedThisWeek = weeklyAgg._sum.superLikesUsed ?? 0;

      if (isSuperLike && usedThisWeek >= superLikesWeeklyLimit) {
        throw new HttpException(
          {
            statusCode: HttpStatus.TOO_MANY_REQUESTS,
            error: 'SUPER_LIKE_LIMIT_REACHED',
            resetAt: weekResetAt.toISOString(),
            weeklyQuota: superLikesWeeklyLimit,
            usedThisWeek,
            message: {
              ar: 'استنفدت حصتك الأسبوعية من الإعجاب المميز (Super Like).',
              en: 'You reached your weekly Super Like quota.',
            },
          },
          HttpStatus.TOO_MANY_REQUESTS
        );
      }

      // 3. Ensure & check receiver's daily incoming comfort cap
      const receiverQuota = await tx.dailyQuotaUsage.upsert({
        where: { userId_quotaDate: { userId: dto.targetUserId, quotaDate: todayUtc } },
        update: {},
        create: {
          userId: dto.targetUserId,
          quotaDate: todayUtc,
          likesUsed: 0,
          superLikesUsed: 0,
          requestsReceived: 0,
        },
      });

      if (receiverQuota.requestsReceived >= receiverCap) {
        throw new ConflictException({
          statusCode: 409,
          error: 'RECEIVER_DAILY_CAP_REACHED',
          message: {
            ar: 'وصل هذا العضو للحد اليومي للطلبات الواردة اليوم. يمكنك المحاولة غداً.',
            en: 'This member has reached their daily incoming request comfort cap for today.',
          },
        });
      }

      // 4. Increment quotas atomically
      const updatedSenderQuota = await tx.dailyQuotaUsage.update({
        where: { id: senderQuota.id },
        data: {
          likesUsed: { increment: 1 },
          ...(isSuperLike ? { superLikesUsed: { increment: 1 } } : {}),
        },
      });

      await tx.dailyQuotaUsage.update({
        where: { id: receiverQuota.id },
        data: { requestsReceived: { increment: 1 } },
      });

      // 5. Record DailySuggestion action = 'liked'
      await tx.dailySuggestion.upsert({
        where: {
          userId_suggestedUserId_suggestionDate: {
            userId,
            suggestedUserId: dto.targetUserId,
            suggestionDate: todayUtc,
          },
        },
        update: {
          action: DailySuggestionAction.liked,
          actedAt: now,
          compatibilityScore: compat.overallScore,
        },
        create: {
          userId,
          suggestedUserId: dto.targetUserId,
          suggestionDate: todayUtc,
          compatibilityScore: compat.overallScore,
          action: DailySuggestionAction.liked,
          actedAt: now,
        },
      });

      // 6. Create (or refresh if previously expired) MatchRequest
      const matchReq = await tx.matchRequest.upsert({
        where: { senderId_receiverId: { senderId: userId, receiverId: dto.targetUserId } },
        update: {
          introSentence,
          isSuperLike,
          isPriority,
          superLikeNote: isSuperLike ? superLikeNote : null,
          status: MatchRequestStatus.pending,
          selectedQuestionId: null,
          expiresAt,
          respondedAt: null,
          createdAt: now,
        },
        create: {
          senderId: userId,
          receiverId: dto.targetUserId,
          introSentence,
          isSuperLike,
          isPriority,
          superLikeNote: isSuperLike ? superLikeNote : null,
          status: MatchRequestStatus.pending,
          expiresAt,
        },
      });

      return {
        matchReq,
        likesUsed: updatedSenderQuota.likesUsed,
        superLikesUsedThisWeek: usedThisWeek + (isSuperLike ? 1 : 0),
      };
    });

    this.realtime.emitToUser(dto.targetUserId, 'request:incoming', {
      requestId: outcome.matchReq.id,
      senderId: userId,
      isSuperLike,
      isPriority,
      superLikeNote: outcome.matchReq.superLikeNote,
      compatibilityScore: compat.overallScore,
      expiresAt: outcome.matchReq.expiresAt,
      createdAt: outcome.matchReq.createdAt,
    });

    return {
      matched: false,
      isMutualMatch: false,
      isSuperLike,
      isPriority,
      superLikeNote: outcome.matchReq.superLikeNote,
      requestId: outcome.matchReq.id,
      status: outcome.matchReq.status,
      expiresAt: outcome.matchReq.expiresAt,
      compatibilityScore: compat.overallScore,
      quota: {
        likesUsed: outcome.likesUsed,
        likesLimit: ctx.dailyLikesLimit,
        remainingLikes: Math.max(0, ctx.dailyLikesLimit - outcome.likesUsed),
        superLikesUsedThisWeek: outcome.superLikesUsedThisWeek,
        superLikesWeeklyLimit,
        remainingSuperLikesThisWeek: Math.max(
          0,
          superLikesWeeklyLimit - outcome.superLikesUsedThisWeek
        ),
      },
    };
  }

  async passProfile(userId: string, dto: PassProfileDto) {
    if (userId === dto.targetUserId) {
      throw new BadRequestException('Cannot pass your own profile.');
    }

    const ctx = await this.loadViewerContext(userId);
    const target = await this.prisma.user.findUnique({
      where: { id: dto.targetUserId },
      select: { id: true, gender: true, status: true, deletedAt: true },
    });

    if (!target || target.status !== UserStatus.active || target.deletedAt) {
      throw new NotFoundException('Target user not found.');
    }
    if (target.gender === ctx.viewer.gender) {
      throw new ForbiddenException('Opposite gender required.');
    }

    const todayUtc = getUtcDateOnly();
    const now = new Date();

    const suggestion = await this.prisma.dailySuggestion.upsert({
      where: {
        userId_suggestedUserId_suggestionDate: {
          userId,
          suggestedUserId: dto.targetUserId,
          suggestionDate: todayUtc,
        },
      },
      update: {
        action: DailySuggestionAction.passed,
        actedAt: now,
      },
      create: {
        userId,
        suggestedUserId: dto.targetUserId,
        suggestionDate: todayUtc,
        compatibilityScore: 0,
        action: DailySuggestionAction.passed,
        actedAt: now,
      },
    });

    await this.redis.set(
      `discovery:last_pass:${userId}`,
      suggestion.id,
      LAST_PASS_REDIS_TTL_SECONDS
    );

    return {
      passed: true,
      targetUserId: dto.targetUserId,
    };
  }

  async undoLastPass(userId: string) {
    const ctx = await this.loadViewerContext(userId);

    if (ctx.effectiveTier === PlanTier.free) {
      throw new ForbiddenException({
        statusCode: 403,
        error: 'UPGRADE_REQUIRED',
        message: {
          ar: 'التراجع عن آخر تمرير متاح في الباقة الذهبية أو الماسية (ومجاناً للفتيات الموثّقات).',
          en: 'Undo last pass requires Gold/Diamond tier (free for verified women).',
        },
      });
    }

    const redisKey = `discovery:last_pass:${userId}`;
    const suggestionId = await this.redis.get(redisKey);
    if (!suggestionId) {
      throw new NotFoundException({
        statusCode: 404,
        error: 'NO_RECENT_PASS',
        message: 'No recent pass found within the last 24 hours.',
      });
    }

    const suggestion = await this.prisma.dailySuggestion.findFirst({
      where: { id: suggestionId, userId, action: DailySuggestionAction.passed },
    });

    await this.redis.del(redisKey);

    if (!suggestion) {
      throw new NotFoundException({
        statusCode: 404,
        error: 'NO_RECENT_PASS',
        message: 'Last passed suggestion is no longer restorable.',
      });
    }

    await this.prisma.dailySuggestion.delete({ where: { id: suggestion.id } });

    return {
      restored: true,
      restoredUserId: suggestion.suggestedUserId,
    };
  }
}
