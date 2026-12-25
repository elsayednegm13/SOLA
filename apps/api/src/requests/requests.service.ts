import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  ChatStage,
  Gender,
  MatchRequestStatus,
  MessageSenderType,
  QuestionKind,
  UserStatus,
} from '@prisma/client';
import { BUSINESS_RULES, findGovernorateByCityCode, type LikesFilterCode } from '@sola/shared';
import {
  computeActivityPresence,
  isProfileBoosted,
  parseProfilePrompts,
} from '../common/utils/presence.util';
import {
  CompatibilityScoringService,
  ScoringUserSnapshot,
} from '../discovery/compatibility-scoring.service';
import { getUtcDateOnly } from '../discovery/discovery.service';
import { PhotoAccessService } from '../media/photo-access.service';
import { PrismaService } from '../prisma/prisma.service';
import { AcceptMatchRequestDto } from './dto/requests.dto';

@Injectable()
export class RequestsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly photoAccess: PhotoAccessService,
    private readonly scoring: CompatibilityScoringService
  ) {}

  private async getConfiguredActiveChatCap(): Promise<number> {
    const cfg = await this.prisma.appRemoteConfig.findUnique({
      where: { key: 'active_chat_cap' },
    });
    return typeof cfg?.valueJson === 'number' && cfg.valueJson > 0
      ? cfg.valueJson
      : BUSINESS_RULES.DEFAULT_MAX_ACTIVE_SERIOUS_CHATS;
  }

  async getIncomingRequests(userId: string, filter: LikesFilterCode = 'all') {
    const now = new Date();
    const todayUtc = getUtcDateOnly(now);

    const [receiver, blocks, quotaRow, pendingRows] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: userId },
        include: {
          profile: true,
          privacySettings: true,
          quizAnswers: { include: { question: { select: { code: true, weight: true } } } },
        },
      }),
      this.prisma.blockedUser.findMany({
        where: { OR: [{ blockerId: userId }, { blockedId: userId }] },
        select: { blockerId: true, blockedId: true },
      }),
      this.prisma.dailyQuotaUsage.findUnique({
        where: { userId_quotaDate: { userId, quotaDate: todayUtc } },
      }),
      this.prisma.matchRequest.findMany({
        where: {
          receiverId: userId,
          status: MatchRequestStatus.pending,
          expiresAt: { gt: now },
          sender: { status: UserStatus.active, deletedAt: null },
        },
        include: {
          sender: {
            include: {
              profile: true,
              privacySettings: { select: { travelCityCode: true } },
              quizAnswers: { include: { question: { select: { code: true, weight: true } } } },
            },
          },
        },
      }),
    ]);

    if (!receiver) throw new NotFoundException('User not found.');

    const blockedSet = new Set(
      blocks.map((b) => (b.blockerId === userId ? b.blockedId : b.blockerId))
    );

    const receiverSnapshot: ScoringUserSnapshot = {
      id: receiver.id,
      countryCode: receiver.countryCode,
      profile: receiver.profile
        ? {
            age: receiver.profile.age,
            cityCode: receiver.profile.cityCode,
            prayerLevel: receiver.profile.prayerLevel,
            marriageTimeline: receiver.profile.marriageTimeline,
            values: receiver.profile.values,
            quizCompleted: receiver.profile.quizCompleted,
          }
        : null,
      privacySettings: receiver.privacySettings
        ? { travelCityCode: receiver.privacySettings.travelCityCode }
        : null,
      quizAnswers: receiver.quizAnswers.map((a) => ({
        questionId: a.questionId,
        questionCode: a.question.code,
        selectedOptionKey: a.selectedOptionKey,
        weight: a.question.weight,
      })),
    };

    const unblocked = pendingRows.filter((r) => !blockedSet.has(r.senderId));
    const receiverEffectiveCity =
      receiver.privacySettings?.travelCityCode ?? receiver.profile?.cityCode ?? null;
    const receiverGov =
      receiver.profile?.governorateCode ??
      (receiverEffectiveCity
        ? (findGovernorateByCityCode(receiverEffectiveCity)?.code ?? null)
        : null);

    const filteredUnblocked = unblocked.filter((req) => {
      if (filter === 'all') return true;
      if (filter === 'verified') return req.sender.idVerified === true;
      if (filter === 'super_like') return req.isSuperLike === true;
      if (filter === 'active_now') {
        return computeActivityPresence(req.sender.lastActiveAt, now).recentlyActive;
      }
      if (filter === 'same_governorate') {
        if (!receiverGov) return false;
        const sCity =
          req.sender.privacySettings?.travelCityCode ?? req.sender.profile?.cityCode ?? null;
        const sGov =
          req.sender.profile?.governorateCode ??
          (sCity ? (findGovernorateByCityCode(sCity)?.code ?? null) : null);
        return sGov === receiverGov;
      }
      return true;
    });

    const scored = filteredUnblocked.map((req) => {
      const s = req.sender;
      const senderSnapshot: ScoringUserSnapshot = {
        id: s.id,
        countryCode: s.countryCode,
        profile: s.profile
          ? {
              age: s.profile.age,
              cityCode: s.profile.cityCode,
              prayerLevel: s.profile.prayerLevel,
              marriageTimeline: s.profile.marriageTimeline,
              values: s.profile.values,
              quizCompleted: s.profile.quizCompleted,
            }
          : null,
        privacySettings: s.privacySettings
          ? { travelCityCode: s.privacySettings.travelCityCode }
          : null,
        quizAnswers: s.quizAnswers.map((a) => ({
          questionId: a.questionId,
          questionCode: a.question.code,
          selectedOptionKey: a.selectedOptionKey,
          weight: a.question.weight,
        })),
      };
      const compat = this.scoring.calculateCompatibility(receiverSnapshot, senderSnapshot);
      return { req, compatibilityScore: compat.overallScore };
    });

    // Mandatory Smart Ranking:
    // isPriority DESC -> isSuperLike DESC -> idVerified DESC -> selfieVerified DESC -> seriousnessScore DESC -> compatibilityScore DESC -> createdAt DESC
    scored.sort((a, b) => {
      if (a.req.isPriority !== b.req.isPriority) {
        return a.req.isPriority ? -1 : 1;
      }
      if (a.req.isSuperLike !== b.req.isSuperLike) {
        return a.req.isSuperLike ? -1 : 1;
      }
      if (a.req.sender.idVerified !== b.req.sender.idVerified) {
        return a.req.sender.idVerified ? -1 : 1;
      }
      if (a.req.sender.selfieVerified !== b.req.sender.selfieVerified) {
        return a.req.sender.selfieVerified ? -1 : 1;
      }
      if (b.req.sender.seriousnessScore !== a.req.sender.seriousnessScore) {
        return b.req.sender.seriousnessScore - a.req.sender.seriousnessScore;
      }
      if (b.compatibilityScore !== a.compatibilityScore) {
        return b.compatibilityScore - a.compatibilityScore;
      }
      return b.req.createdAt.getTime() - a.req.createdAt.getTime();
    });

    const requests = await Promise.all(
      scored.map(async ({ req, compatibilityScore }) => {
        const media = await this.photoAccess.resolveUserPhotosForViewer(userId, req.senderId);
        const presence = computeActivityPresence(req.sender.lastActiveAt, now);
        return {
          requestId: req.id,
          introSentence: req.introSentence,
          isPriority: req.isPriority,
          isSuperLike: req.isSuperLike,
          superLikeNote: req.superLikeNote,
          status: req.status,
          expiresAt: req.expiresAt,
          createdAt: req.createdAt,
          compatibilityScore,
          sender: {
            userId: req.sender.id,
            firstName: req.sender.profile?.firstName ?? null,
            age: req.sender.profile?.age ?? null,
            governorateCode:
              req.sender.profile?.governorateCode ??
              (req.sender.profile?.cityCode
                ? (findGovernorateByCityCode(req.sender.profile.cityCode)?.code ?? null)
                : null),
            cityCode: req.sender.profile?.cityCode ?? null,
            occupation: req.sender.profile?.occupation ?? null,
            education: req.sender.profile?.education ?? null,
            marriageTimeline: req.sender.profile?.marriageTimeline ?? null,
            interests: req.sender.profile?.interests ?? [],
            prompts: parseProfilePrompts(req.sender.profile?.promptsJson),
            selfieVerified: req.sender.selfieVerified,
            idVerified: req.sender.idVerified,
            seriousnessScore: req.sender.seriousnessScore,
            isOnlineNow: presence.isOnlineNow,
            recentlyActive: presence.recentlyActive,
            isBoosted: isProfileBoosted(req.sender.profile?.boostedUntil, now),
            isBlurred: media.isBlurred,
            photos: media.photos,
          },
        };
      })
    );

    const dailyCap =
      receiver.privacySettings?.dailyRequestCap ?? BUSINESS_RULES.DEFAULT_DAILY_REQUEST_CAP;

    return {
      filter,
      dailyCap,
      receivedToday: quotaRow?.requestsReceived ?? 0,
      requests,
    };
  }

  async getOutgoingRequests(userId: string) {
    const rows = await this.prisma.matchRequest.findMany({
      where: { senderId: userId },
      orderBy: { createdAt: 'desc' },
      include: {
        receiver: {
          select: {
            id: true,
            status: true,
            deletedAt: true,
            selfieVerified: true,
            idVerified: true,
            profile: { select: { firstName: true, age: true, cityCode: true } },
          },
        },
      },
    });

    const requests = await Promise.all(
      rows.map(async (r) => {
        let photos: Awaited<ReturnType<PhotoAccessService['resolveUserPhotosForViewer']>>['photos'] =
          [];
        let isBlurred = true;
        if (r.receiver.status === UserStatus.active && !r.receiver.deletedAt) {
          try {
            const media = await this.photoAccess.resolveUserPhotosForViewer(userId, r.receiverId);
            photos = media.photos;
            isBlurred = media.isBlurred;
          } catch {
            // Gracefully mask media if blocked
            photos = [];
          }
        }

        return {
          requestId: r.id,
          introSentence: r.introSentence,
          isPriority: r.isPriority,
          isSuperLike: r.isSuperLike,
          superLikeNote: r.superLikeNote,
          status: r.status,
          selectedQuestionId: r.selectedQuestionId,
          expiresAt: r.expiresAt,
          createdAt: r.createdAt,
          respondedAt: r.respondedAt,
          receiver: {
            userId: r.receiver.id,
            firstName: r.receiver.profile?.firstName ?? null,
            age: r.receiver.profile?.age ?? null,
            cityCode: r.receiver.profile?.cityCode ?? null,
            selfieVerified: r.receiver.selfieVerified,
            idVerified: r.receiver.idVerified,
            isBlurred,
            photos,
          },
        };
      })
    );

    return { requests };
  }

  async getIcebreakerQuestions() {
    const questions = await this.prisma.questionBank.findMany({
      where: { kind: QuestionKind.icebreaker, isActive: true },
      orderBy: { sortOrder: 'asc' },
    });

    return {
      questions: questions.map((q) => ({
        id: q.id,
        code: q.code,
        category: { ar: q.categoryAr, en: q.categoryEn },
        text: { ar: q.textAr, en: q.textEn },
        sortOrder: q.sortOrder,
      })),
    };
  }

  async acceptRequest(userId: string, requestId: string, dto: AcceptMatchRequestDto) {
    const req = await this.prisma.matchRequest.findUnique({
      where: { id: requestId },
      include: {
        sender: { select: { id: true, gender: true, status: true, deletedAt: true } },
        receiver: { select: { id: true, gender: true, status: true, deletedAt: true } },
      },
    });

    if (!req) {
      throw new NotFoundException('Match request not found.');
    }

    if (req.receiverId !== userId) {
      throw new ForbiddenException({
        statusCode: 403,
        error: 'NOT_REQUEST_RECEIVER',
        message: 'Only the request recipient can accept this request.',
      });
    }

    const now = new Date();
    if (req.status !== MatchRequestStatus.pending || req.expiresAt <= now) {
      throw new ConflictException({
        statusCode: 409,
        error: 'REQUEST_EXPIRED_OR_HANDLED',
        message: {
          ar: 'انتهت صلاحية هذا الطلب أو تمت معالجته مسبقاً.',
          en: 'This match request has expired or was already handled.',
        },
      });
    }

    if (req.sender.status !== UserStatus.active || req.sender.deletedAt) {
      throw new ConflictException('Sender account is no longer active.');
    }

    const [block, question, activeChatCap] = await Promise.all([
      this.prisma.blockedUser.findFirst({
        where: {
          OR: [
            { blockerId: req.senderId, blockedId: req.receiverId },
            { blockerId: req.receiverId, blockedId: req.senderId },
          ],
        },
        select: { id: true },
      }),
      this.prisma.questionBank.findFirst({
        where: {
          id: dto.selectedQuestionId,
          kind: QuestionKind.icebreaker,
          isActive: true,
        },
      }),
      this.getConfiguredActiveChatCap(),
    ]);

    if (block) {
      throw new ForbiddenException({ statusCode: 403, error: 'USER_BLOCKED', message: 'User is blocked.' });
    }

    if (!question) {
      throw new BadRequestException({
        statusCode: 400,
        error: 'INVALID_ICEBREAKER_QUESTION',
        message: 'Selected icebreaker question is invalid or inactive.',
      });
    }

    if (
      !req.sender.gender ||
      !req.receiver.gender ||
      req.sender.gender === req.receiver.gender
    ) {
      throw new BadRequestException('Invalid gender pairing for conversation.');
    }

    const maleUserId = req.sender.gender === Gender.male ? req.senderId : req.receiverId;
    const femaleUserId = req.sender.gender === Gender.female ? req.senderId : req.receiverId;

    const outcome = await this.prisma.$transaction(async (tx) => {
      // Enforce Active Serious Chat Cap (default 3 from AppRemoteConfig)
      const activeChatsCount = await tx.conversation.count({
        where: {
          OR: [{ maleUserId: userId }, { femaleUserId: userId }],
          stage: {
            in: [ChatStage.icebreaker, ChatStage.chat, ChatStage.serious_pending],
          },
        },
      });

      if (activeChatsCount >= activeChatCap) {
        throw new ConflictException({
          statusCode: 409,
          error: 'ACTIVE_CHAT_CAP_REACHED',
          maxActiveChats: activeChatCap,
          message: {
            ar: `لديك بالفعل ${activeChatCap} محادثات جادة نشطة. حفاظاً على الجدية، يرجى إغلاق إحداها قبل فتح محادثة جديدة.`,
            en: `You already have ${activeChatCap} active serious conversations. Please close one before starting a new match.`,
          },
        });
      }

      const existingConv = await tx.conversation.findUnique({
        where: { maleUserId_femaleUserId: { maleUserId, femaleUserId } },
      });

      if (existingConv && existingConv.stage !== ChatStage.closed) {
        throw new ConflictException({
          statusCode: 409,
          error: 'CONVERSATION_ALREADY_EXISTS',
          message: 'An active conversation already exists between both members.',
        });
      }

      await tx.matchRequest.update({
        where: { id: req.id },
        data: {
          status: MatchRequestStatus.accepted,
          selectedQuestionId: question.id,
          respondedAt: now,
        },
      });

      const conversation = existingConv
        ? await tx.conversation.update({
            where: { id: existingConv.id },
            data: {
              stage: ChatStage.icebreaker,
              icebreakerQuestionId: question.id,
              maleIcebreakerAnswer: null,
              femaleIcebreakerAnswer: null,
              icebreakerRevealedAt: null,
              lastMessageAt: now,
            },
          })
        : await tx.conversation.create({
            data: {
              maleUserId,
              femaleUserId,
              stage: ChatStage.icebreaker,
              icebreakerQuestionId: question.id,
              lastMessageAt: now,
            },
          });

      await tx.message.create({
        data: {
          conversationId: conversation.id,
          senderType: MessageSenderType.system,
          content: 'تمت المطابقة المتبادلة. أجِب عن سؤال البداية بمعزل عن الآخر لفتح المحادثة المحمية.',
        },
      });

      return conversation;
    });

    return {
      requestId: req.id,
      status: MatchRequestStatus.accepted,
      conversationId: outcome.id,
      stage: outcome.stage,
      icebreakerQuestionId: outcome.icebreakerQuestionId,
    };
  }

  async declineRequest(userId: string, requestId: string) {
    const req = await this.prisma.matchRequest.findUnique({ where: { id: requestId } });
    if (!req) {
      throw new NotFoundException('Match request not found.');
    }
    if (req.receiverId !== userId) {
      throw new ForbiddenException({
        statusCode: 403,
        error: 'NOT_REQUEST_RECEIVER',
        message: 'Only the request recipient can decline this request.',
      });
    }
    if (req.status !== MatchRequestStatus.pending) {
      throw new ConflictException({
        statusCode: 409,
        error: 'REQUEST_EXPIRED_OR_HANDLED',
        message: 'This request was already handled.',
      });
    }

    const updated = await this.prisma.matchRequest.update({
      where: { id: req.id },
      data: {
        status: MatchRequestStatus.declined,
        respondedAt: new Date(),
      },
    });

    return {
      requestId: updated.id,
      status: updated.status,
      respondedAt: updated.respondedAt,
    };
  }
}
