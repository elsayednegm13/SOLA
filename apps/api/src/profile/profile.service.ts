import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { DevicePlatform, FlaggedContentSource, Prisma, ProfileBoostSource } from '@prisma/client';
import { findGovernorateByCityCode, isCityInGovernorate } from '@sola/shared';
import { ArabicContentFilterService } from '../common/content-filter/arabic-content-filter.service';
import { CryptoService } from '../common/crypto/crypto.service';
import { EntitlementsService } from '../common/entitlements/entitlements.service';
import {
  computeActivityPresence,
  getUtcIsoWeekStart,
  getUtcMonthStart,
  getUtcNextIsoWeekStart,
  isProfileBoosted,
  parseProfilePrompts,
} from '../common/utils/presence.util';
import {
  calculateProfileCompletionPct,
  computeProfileStrength,
} from '../common/utils/profile-completion.util';
import { PrismaService } from '../prisma/prisma.service';
import { RegisterDeviceDto, UpdateProfileDto } from './dto/profile.dto';

@Injectable()
export class ProfileService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cryptoService: CryptoService,
    private readonly contentFilter: ArabicContentFilterService,
    private readonly entitlements: EntitlementsService
  ) {}

  async getMe(userId: string) {
    const now = new Date();
    const weekStart = getUtcIsoWeekStart(now);
    const weekResetAt = getUtcNextIsoWeekStart(now);
    const monthStart = getUtcMonthStart(now);

    const [
      user,
      activeSubscription,
      freeLimitConfig,
      weeklySuperLikeAgg,
      monthlyBoostsUsed,
      photosCount,
    ] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: userId },
        include: {
          profile: true,
          privacySettings: true,
          blockedCities: { select: { cityCode: true } },
        },
      }),
      this.prisma.subscription.findFirst({
        where: { userId, status: { in: ['active', 'grace_period'] }, endsAt: { gt: now } },
        orderBy: { endsAt: 'desc' },
      }),
      this.prisma.appRemoteConfig.findUnique({ where: { key: 'free_daily_likes_limit' } }),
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
      this.prisma.userPhoto.count({ where: { userId } }),
    ]);

    if (!user) {
      throw new NotFoundException('User not found.');
    }

    const entitlement = this.entitlements.resolveEffectiveTier(user, activeSubscription);
    const configuredFreeLimit =
      typeof freeLimitConfig?.valueJson === 'number' ? freeLimitConfig.valueJson : undefined;
    const dailyLikesLimit = this.entitlements.getDailyLikesLimit(
      entitlement.effectiveTier,
      configuredFreeLimit
    );
    const superLikesWeeklyLimit = this.entitlements.getWeeklySuperLikesLimit(
      entitlement.effectiveTier
    );
    const superLikesUsedThisWeek = weeklySuperLikeAgg._sum.superLikesUsed ?? 0;

    const boostMonthlyQuota = this.entitlements.getMonthlyBoostsLimit(entitlement.effectiveTier);
    const boosted = isProfileBoosted(user.profile?.boostedUntil, now);
    const boostRemainingSeconds =
      boosted && user.profile?.boostedUntil
        ? Math.max(0, Math.ceil((user.profile.boostedUntil.getTime() - now.getTime()) / 1000))
        : 0;

    const presence = computeActivityPresence(user.lastActiveAt, now);
    const completionPct = calculateProfileCompletionPct(user, user.profile);
    const profileStrength = computeProfileStrength(user, user.profile, photosCount);

    // Explicitly map response to guarantee phoneEncrypted and waliPhoneEncrypted are NEVER leaked
    return {
      user: {
        id: user.id,
        countryCode: user.countryCode,
        gender: user.gender,
        language: user.language,
        status: user.status,
        onboardingCompleted: user.onboardingCompleted,
        seriousnessScore: user.seriousnessScore,
        referralCode: user.referralCode,
        inviteCount: user.inviteCount,
        lastActiveAt: user.lastActiveAt,
        isOnlineNow: presence.isOnlineNow,
        recentlyActive: presence.recentlyActive,
        createdAt: user.createdAt,
      },
      verification: {
        selfieVerified: user.selfieVerified,
        selfieVerifiedAt: user.selfieVerifiedAt,
        idVerified: user.idVerified,
        idStatus: user.idStatus,
      },
      entitlements: {
        effectiveTier: entitlement.effectiveTier,
        isFreeFemalePrivilege: entitlement.isFreeFemalePrivilege,
        dailyLikesLimit,
        superLikes: {
          weeklyQuota: superLikesWeeklyLimit,
          usedThisWeek: superLikesUsedThisWeek,
          remainingThisWeek: Math.max(0, superLikesWeeklyLimit - superLikesUsedThisWeek),
          resetAt: weekResetAt.toISOString(),
        },
        boosts: {
          isActive: boosted,
          expiresAt: boosted ? user.profile?.boostedUntil ?? null : null,
          remainingSeconds: boostRemainingSeconds,
          monthlyQuota: boostMonthlyQuota,
          usedThisMonth: monthlyBoostsUsed,
          remainingThisMonth: Math.max(0, boostMonthlyQuota - monthlyBoostsUsed),
        },
        activeSubscription: activeSubscription
          ? {
              tier: activeSubscription.tier,
              billingCycle: activeSubscription.billingCycle,
              provider: activeSubscription.provider,
              status: activeSubscription.status,
              endsAt: activeSubscription.endsAt,
            }
          : null,
      },
      profile: user.profile
        ? {
            firstName: user.profile.firstName,
            age: user.profile.age,
            governorateCode:
              user.profile.governorateCode ??
              (user.profile.cityCode
                ? (findGovernorateByCityCode(user.profile.cityCode)?.code ?? null)
                : null),
            cityCode: user.profile.cityCode,
            neighborhood: user.profile.neighborhood,
            heightCm: user.profile.heightCm,
            weightKg: user.profile.weightKg,
            skinTone: user.profile.skinTone,
            prayerLevel: user.profile.prayerLevel,
            religiousPractice: user.profile.religiousPractice,
            education: user.profile.education,
            occupation: user.profile.occupation,
            maritalStatus: user.profile.maritalStatus,
            childrenStatus: user.profile.childrenStatus,
            marriageTimeline: user.profile.marriageTimeline,
            bio: user.profile.bio,
            values: user.profile.values,
            interests: user.profile.interests ?? [],
            prompts: parseProfilePrompts(user.profile.promptsJson),
            boostedUntil: boosted ? user.profile.boostedUntil : null,
            isBoosted: boosted,
            hasVoiceBio: Boolean(user.profile.voiceBioKey),
            voiceBioSeconds: user.profile.voiceBioSeconds,
            completionPct,
            quizCompleted: user.profile.quizCompleted,
            updatedAt: user.profile.updatedAt,
          }
        : null,
      profileStrength,
      privacySummary: user.privacySettings
        ? {
            blurMyPhotos: user.privacySettings.blurMyPhotos,
            incognitoMode: user.privacySettings.incognitoMode,
            waliMode: user.privacySettings.waliMode,
            hasWaliContact: Boolean(user.privacySettings.waliPhoneEncrypted),
            travelCityCode: user.privacySettings.travelCityCode,
            dailyRequestCap: user.privacySettings.dailyRequestCap,
            pauseMatchmaking: user.privacySettings.pauseMatchmaking,
            blockedCities: user.blockedCities.map((bc) => bc.cityCode),
          }
        : null,
    };
  }

  async updateProfile(userId: string, dto: UpdateProfileDto) {
    // Validate unique prompt codes before content filtering
    if (dto.prompts) {
      const seenCodes = new Set<string>();
      for (const p of dto.prompts) {
        if (seenCodes.has(p.promptCode)) {
          throw new BadRequestException({
            statusCode: 400,
            error: 'DUPLICATE_PROMPT_CODE',
            message: `Duplicate promptCode "${p.promptCode}" is not allowed.`,
          });
        }
        seenCodes.add(p.promptCode);
      }
    }

    // Filter all free-text fields (including profile prompts) server-side before persistence
    const fieldsToFilter: Array<string | undefined> = [
      dto.firstName,
      dto.bio,
      dto.occupation,
      dto.education,
      dto.neighborhood,
      dto.religiousPractice,
      ...(dto.values ?? []),
      ...(dto.prompts?.map((p) => p.answer) ?? []),
    ];

    for (const value of fieldsToFilter) {
      if (value) {
        await this.contentFilter.assertClean(userId, FlaggedContentSource.bio, value);
      }
    }

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { profile: true },
    });
    if (!user) {
      throw new NotFoundException('User not found.');
    }

    // Validate & infer cascading governorateCode <-> cityCode relationship
    let nextGovernorateCode: string | null =
      user.profile?.governorateCode ??
      (user.profile?.cityCode
        ? (findGovernorateByCityCode(user.profile.cityCode)?.code ?? null)
        : null);
    let nextCityCode = user.profile?.cityCode ?? null;

    if (dto.governorateCode !== undefined && dto.cityCode !== undefined) {
      if (!isCityInGovernorate(dto.cityCode, dto.governorateCode)) {
        throw new BadRequestException({
          statusCode: 400,
          error: 'INVALID_CITY_FOR_GOVERNORATE',
          message: {
            ar: 'المدينة المختارة لا تتبع للمحافظة المحددة.',
            en: 'Selected city does not belong to the specified governorate.',
          },
        });
      }
      nextGovernorateCode = dto.governorateCode;
      nextCityCode = dto.cityCode;
    } else if (dto.cityCode !== undefined) {
      nextCityCode = dto.cityCode;
      nextGovernorateCode = findGovernorateByCityCode(dto.cityCode)?.code ?? nextGovernorateCode;
    } else if (dto.governorateCode !== undefined) {
      nextGovernorateCode = dto.governorateCode;
      if (nextCityCode && !isCityInGovernorate(nextCityCode, dto.governorateCode)) {
        nextCityCode = null;
      }
    }

    const nextInterests =
      dto.interests !== undefined
        ? Array.from(new Set(dto.interests))
        : (user.profile?.interests ?? []);
    const nextPromptsJson =
      dto.prompts !== undefined
        ? dto.prompts.map((p) => ({
            promptCode: p.promptCode,
            answer: p.answer.trim(),
          }))
        : parseProfilePrompts(user.profile?.promptsJson);

    const merged = {
      ...user.profile,
      ...(dto.firstName !== undefined ? { firstName: dto.firstName.trim() } : {}),
      ...(dto.age !== undefined ? { age: dto.age } : {}),
      countryCode: user.countryCode,
      governorateCode: nextGovernorateCode,
      cityCode: nextCityCode,
      ...(dto.neighborhood !== undefined ? { neighborhood: dto.neighborhood.trim() } : {}),
      ...(dto.heightCm !== undefined ? { heightCm: dto.heightCm } : {}),
      ...(dto.weightKg !== undefined ? { weightKg: dto.weightKg } : {}),
      ...(dto.skinTone !== undefined ? { skinTone: dto.skinTone } : {}),
      ...(dto.prayerLevel !== undefined ? { prayerLevel: dto.prayerLevel } : {}),
      ...(dto.religiousPractice !== undefined
        ? { religiousPractice: dto.religiousPractice.trim() }
        : {}),
      ...(dto.education !== undefined ? { education: dto.education.trim() } : {}),
      ...(dto.occupation !== undefined ? { occupation: dto.occupation.trim() } : {}),
      ...(dto.maritalStatus !== undefined ? { maritalStatus: dto.maritalStatus.trim() } : {}),
      ...(dto.childrenStatus !== undefined ? { childrenStatus: dto.childrenStatus.trim() } : {}),
      ...(dto.marriageTimeline !== undefined ? { marriageTimeline: dto.marriageTimeline } : {}),
      ...(dto.bio !== undefined ? { bio: dto.bio.trim() } : {}),
      ...(dto.values !== undefined ? { values: dto.values.map((v) => v.trim()) } : {}),
    };

    const completionPct = calculateProfileCompletionPct(user, merged);

    await this.prisma.$transaction(async (tx) => {
      if (dto.language) {
        await tx.user.update({
          where: { id: userId },
          data: { language: dto.language, lastActiveAt: new Date() },
        });
      }

      await tx.profile.upsert({
        where: { userId },
        update: {
          firstName: merged.firstName ?? null,
          age: merged.age ?? null,
          countryCode: merged.countryCode ?? null,
          governorateCode: merged.governorateCode ?? null,
          cityCode: merged.cityCode ?? null,
          neighborhood: merged.neighborhood ?? null,
          heightCm: merged.heightCm ?? null,
          weightKg: merged.weightKg ?? null,
          skinTone: merged.skinTone ?? null,
          prayerLevel: merged.prayerLevel ?? null,
          religiousPractice: merged.religiousPractice ?? null,
          education: merged.education ?? null,
          occupation: merged.occupation ?? null,
          maritalStatus: merged.maritalStatus ?? null,
          childrenStatus: merged.childrenStatus ?? null,
          marriageTimeline: merged.marriageTimeline ?? null,
          bio: merged.bio ?? null,
          values: merged.values ?? [],
          interests: nextInterests,
          promptsJson: nextPromptsJson as unknown as Prisma.InputJsonValue,
          completionPct,
        },
        create: {
          userId,
          firstName: merged.firstName ?? null,
          age: merged.age ?? null,
          countryCode: merged.countryCode ?? null,
          governorateCode: merged.governorateCode ?? null,
          cityCode: merged.cityCode ?? null,
          neighborhood: merged.neighborhood ?? null,
          heightCm: merged.heightCm ?? null,
          weightKg: merged.weightKg ?? null,
          skinTone: merged.skinTone ?? null,
          prayerLevel: merged.prayerLevel ?? null,
          religiousPractice: merged.religiousPractice ?? null,
          education: merged.education ?? null,
          occupation: merged.occupation ?? null,
          maritalStatus: merged.maritalStatus ?? null,
          childrenStatus: merged.childrenStatus ?? null,
          marriageTimeline: merged.marriageTimeline ?? null,
          bio: merged.bio ?? null,
          values: merged.values ?? [],
          interests: nextInterests,
          promptsJson: nextPromptsJson as unknown as Prisma.InputJsonValue,
          completionPct,
        },
      });
    });

    return this.getMe(userId);
  }

  async registerDevice(userId: string, dto: RegisterDeviceDto) {
    const deviceHash = this.cryptoService.hmacHash(dto.deviceId);
    const device = await this.prisma.userDevice.upsert({
      where: { userId_deviceHash: { userId, deviceHash } },
      update: {
        platform: dto.platform as DevicePlatform,
        pushToken: dto.pushToken ?? undefined,
        appVersion: dto.appVersion ?? undefined,
        lastSeenAt: new Date(),
      },
      create: {
        userId,
        deviceHash,
        platform: dto.platform as DevicePlatform,
        pushToken: dto.pushToken ?? null,
        appVersion: dto.appVersion ?? null,
        lastSeenAt: new Date(),
      },
    });

    return {
      deviceId: device.id,
      platform: device.platform,
      pushTokenRegistered: Boolean(device.pushToken),
      appVersion: device.appVersion,
      lastSeenAt: device.lastSeenAt,
    };
  }

  async getInvites(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { referralCode: true, inviteCount: true },
    });
    if (!user) {
      throw new NotFoundException('User not found.');
    }
    return {
      referralCode: user.referralCode,
      inviteCount: user.inviteCount,
    };
  }
}
