import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  ChatStage,
  FlaggedContentSource,
  Message,
  MessageReaction,
  MessageSenderType,
  Prisma,
  QuestionKind,
} from '@prisma/client';
import { MESSAGE_REACTION_EMOJIS, type MessageReactionEmoji } from '@sola/shared';
import * as crypto from 'node:crypto';
import { ArabicContentFilterService } from '../common/content-filter/arabic-content-filter.service';
import { CryptoService } from '../common/crypto/crypto.service';
import { computeActivityPresence, isProfileBoosted } from '../common/utils/presence.util';
import { PhotoAccessService } from '../media/photo-access.service';
import { PrismaService } from '../prisma/prisma.service';
import { RealtimeService } from '../realtime/realtime.service';
import { MediaProcessorService } from '../storage/media-processor.service';
import { StorageService } from '../storage/storage.service';
import {
  BehaviorRatingDto,
  GetMessagesQueryDto,
  ListConversationsQueryDto,
  SendMessageDto,
  SetMessageReactionDto,
} from './dto/chat.dto';

interface LockedSeriousnessRow {
  id: string;
  stage: string;
  male_user_id: string;
  female_user_id: string;
  male_serious_confirmed: boolean;
  female_serious_confirmed: boolean;
  serious_confirmed_at: Date | null;
  family_step_unlocked_at: Date | null;
}

interface LockedDailyQuestionRow {
  id: string;
  stage: string;
  male_user_id: string;
  female_user_id: string;
  daily_question_index: number;
  daily_question_answered_by_male: boolean;
  daily_question_answered_by_female: boolean;
}

const RATING_SCORE_DELTAS: Record<number, number> = {
  5: 3,
  4: 1,
  3: 0,
  2: -3,
  1: -6,
};

@Injectable()
export class ChatService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly mediaProcessor: MediaProcessorService,
    private readonly photoAccess: PhotoAccessService,
    private readonly contentFilter: ArabicContentFilterService,
    private readonly cryptoService: CryptoService,
    private readonly realtime: RealtimeService
  ) {}

  private async assertNotBlocked(userA: string, userB: string): Promise<void> {
    const block = await this.prisma.blockedUser.findFirst({
      where: {
        OR: [
          { blockerId: userA, blockedId: userB },
          { blockerId: userB, blockedId: userA },
        ],
      },
      select: { id: true },
    });
    if (block) {
      throw new ForbiddenException({
        statusCode: 403,
        error: 'USER_BLOCKED',
        message: {
          ar: 'لا يمكن الوصول إلى هذه المحادثة بسبب وجود حظر نشط.',
          en: 'Access to this conversation is denied due to an active block.',
        },
      });
    }
  }

  private async getConversationForParticipant(userId: string, conversationId: string) {
    const conv = await this.prisma.conversation.findUnique({
      where: { id: conversationId },
    });

    if (!conv) {
      throw new NotFoundException('Conversation not found.');
    }

    const isMale = conv.maleUserId === userId;
    const isFemale = conv.femaleUserId === userId;
    if (!isMale && !isFemale) {
      throw new ForbiddenException({
        statusCode: 403,
        error: 'NOT_A_PARTICIPANT',
        message: 'You are not a participant in this conversation.',
      });
    }

    const partnerId = isMale ? conv.femaleUserId : conv.maleUserId;
    await this.assertNotBlocked(userId, partnerId);

    return { conv, isMale, isFemale, partnerId };
  }

  private assertActiveChatStage(stage: ChatStage | string): void {
    if (stage === ChatStage.icebreaker) {
      throw new ConflictException({
        statusCode: 409,
        error: 'ICEBREAKER_NOT_COMPLETED',
        message: {
          ar: 'يجب إتمام إجابات سؤال البداية من الطرفين قبل بدء المحادثة.',
          en: 'Both parties must complete the Starter Vault icebreaker before chatting.',
        },
      });
    }
    if (stage === ChatStage.closed) {
      throw new ConflictException({
        statusCode: 409,
        error: 'CONVERSATION_CLOSED',
        message: {
          ar: 'تم إغلاق هذه المحادثة ولا يمكن إرسال رسائل جديدة.',
          en: 'This conversation is closed and no new messages can be sent.',
        },
      });
    }
  }

  private async assertSelfieVerified(userId: string): Promise<void> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, selfieVerified: true },
    });

    if (!user?.selfieVerified) {
      throw new ForbiddenException({
        statusCode: 403,
        error: 'SELFIE_VERIFICATION_REQUIRED',
        message: {
          ar: 'يجب إتمام التوثيق بالسيلفي الحي قبل إرسال الرسائل أو تأكيد الجدية حفاظاً على أمان الأعضاء.',
          en: 'Live selfie verification is required before sending messages or confirming seriousness.',
        },
      });
    }
  }

  private summarizeReactions(
    rows: Pick<MessageReaction, 'userId' | 'emoji'>[],
    viewerId: string
  ): Array<{ emoji: MessageReactionEmoji; count: number; reactedByMe: boolean }> {
    if (rows.length === 0) return [];
    const grouped = new Map<MessageReactionEmoji, { count: number; reactedByMe: boolean }>();
    for (const r of rows) {
      if (!(MESSAGE_REACTION_EMOJIS as readonly string[]).includes(r.emoji)) continue;
      const emoji = r.emoji as MessageReactionEmoji;
      const prev = grouped.get(emoji) ?? { count: 0, reactedByMe: false };
      prev.count += 1;
      if (r.userId === viewerId) prev.reactedByMe = true;
      grouped.set(emoji, prev);
    }
    return MESSAGE_REACTION_EMOJIS.filter((e) => grouped.has(e)).map((emoji) => ({
      emoji,
      count: grouped.get(emoji)!.count,
      reactedByMe: grouped.get(emoji)!.reactedByMe,
    }));
  }

  /**
   * Formats a Message record for a specific viewer.
   * ZERO-LEAK INVARIANT: never returns mediaOriginalKey; returns mediaOriginalUrl ONLY
   * when mediaRevealed === true OR viewerId === message.senderId.
   */
  private async formatMessageForViewer(
    msg: Message,
    viewerId: string,
    reactionRows: Pick<MessageReaction, 'userId' | 'emoji'>[] = []
  ) {
    const hasMedia = Boolean(msg.mediaBlurredKey || msg.mediaOriginalKey);
    const mediaBlurredUrl = msg.mediaBlurredKey
      ? this.storage.getPublicBlurredUrl(msg.mediaBlurredKey)
      : null;

    const canSeeOriginal = Boolean(
      msg.mediaOriginalKey && (msg.mediaRevealed || msg.senderId === viewerId)
    );

    const mediaOriginalUrl = canSeeOriginal
      ? await this.storage.getSignedReadUrl(
          this.storage.bucketPrivateMedia,
          msg.mediaOriginalKey!,
          this.storage.defaultSignedUrlTtlSeconds
        )
      : null;

    return {
      id: msg.id,
      conversationId: msg.conversationId,
      senderId: msg.senderId,
      senderType: msg.senderType,
      content: msg.content,
      isDailyAnswer: msg.isDailyAnswer,
      hasMedia,
      mediaRevealed: msg.mediaRevealed,
      mediaBlurredUrl,
      mediaOriginalUrl,
      readAt: msg.readAt,
      reactions: this.summarizeReactions(reactionRows, viewerId),
      createdAt: msg.createdAt,
    };
  }

  // ===========================================================================
  // 1. LIST CONVERSATIONS
  // ===========================================================================

  async listConversations(userId: string, query: ListConversationsQueryDto) {
    const filter = query.filter ?? 'all';
    let stageFilter: ChatStage[] | undefined;

    if (filter === 'icebreaker') {
      stageFilter = [ChatStage.icebreaker];
    } else if (filter === 'chat') {
      stageFilter = [ChatStage.chat];
    } else if (filter === 'serious') {
      stageFilter = [ChatStage.serious_pending, ChatStage.serious_confirmed];
    }

    const [blocks, conversations] = await Promise.all([
      this.prisma.blockedUser.findMany({
        where: { OR: [{ blockerId: userId }, { blockedId: userId }] },
        select: { blockerId: true, blockedId: true },
      }),
      this.prisma.conversation.findMany({
        where: {
          OR: [{ maleUserId: userId }, { femaleUserId: userId }],
          ...(stageFilter ? { stage: { in: stageFilter } } : {}),
        },
        orderBy: [{ lastMessageAt: { sort: 'desc', nulls: 'last' } }, { createdAt: 'desc' }],
        include: {
          maleUser: {
            select: {
              id: true,
              selfieVerified: true,
              idVerified: true,
              seriousnessScore: true,
              lastActiveAt: true,
              profile: { select: { firstName: true, age: true, cityCode: true, boostedUntil: true } },
            },
          },
          femaleUser: {
            select: {
              id: true,
              selfieVerified: true,
              idVerified: true,
              seriousnessScore: true,
              lastActiveAt: true,
              privacySettings: { select: { waliMode: true } },
              profile: { select: { firstName: true, age: true, cityCode: true, boostedUntil: true } },
            },
          },
          messages: {
            orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
            take: 1,
          },
        },
      }),
    ]);

    const blockedSet = new Set(
      blocks.map((b) => (b.blockerId === userId ? b.blockedId : b.blockerId))
    );

    const visible = conversations.filter((c) => {
      const partnerId = c.maleUserId === userId ? c.femaleUserId : c.maleUserId;
      return !blockedSet.has(partnerId);
    });

    const convIds = visible.map((c) => c.id);
    const unreadGroups =
      convIds.length > 0
        ? await this.prisma.message.groupBy({
            by: ['conversationId'],
            where: {
              conversationId: { in: convIds },
              senderType: MessageSenderType.user,
              senderId: { not: userId },
              readAt: null,
            },
            _count: { _all: true },
          })
        : [];

    const unreadMap = new Map(unreadGroups.map((g) => [g.conversationId, g._count._all]));

    const now = new Date();
    const items = await Promise.all(
      visible.map(async (conv) => {
        const isMale = conv.maleUserId === userId;
        const partner = isMale ? conv.femaleUser : conv.maleUser;
        const media = await this.photoAccess.resolveUserPhotosForViewer(userId, partner.id);
        const latestMsg = conv.messages[0]
          ? await this.formatMessageForViewer(conv.messages[0], userId)
          : null;
        const presence = computeActivityPresence(partner.lastActiveAt, now);

        const myDailyAnswered = isMale
          ? conv.dailyQuestionAnsweredByMale
          : conv.dailyQuestionAnsweredByFemale;

        const isActiveChat =
          conv.stage === ChatStage.chat ||
          conv.stage === ChatStage.serious_pending ||
          conv.stage === ChatStage.serious_confirmed;

        return {
          conversationId: conv.id,
          stage: conv.stage,
          lastMessage: latestMsg,
          unreadCount: unreadMap.get(conv.id) ?? 0,
          waliModeActive: Boolean(conv.femaleUser.privacySettings?.waliMode),
          dailyQuestionPending: isActiveChat && !myDailyAnswered,
          mySeriousConfirmed: isMale ? conv.maleSeriousConfirmed : conv.femaleSeriousConfirmed,
          theirSeriousConfirmed: isMale ? conv.femaleSeriousConfirmed : conv.maleSeriousConfirmed,
          familyStepUnlocked: Boolean(conv.familyStepUnlockedAt),
          waliContactShared: Boolean(conv.waliContactSharedAt),
          lastMessageAt: conv.lastMessageAt,
          createdAt: conv.createdAt,
          partner: {
            userId: partner.id,
            firstName: partner.profile?.firstName ?? null,
            age: partner.profile?.age ?? null,
            cityCode: partner.profile?.cityCode ?? null,
            selfieVerified: partner.selfieVerified,
            idVerified: partner.idVerified,
            seriousnessScore: partner.seriousnessScore,
            isOnlineNow: presence.isOnlineNow,
            recentlyActive: presence.recentlyActive,
            isBoosted: isProfileBoosted(partner.profile?.boostedUntil, now),
            isBlurred: media.isBlurred,
            photos: media.photos,
          },
        };
      })
    );

    return { conversations: items };
  }

  // ===========================================================================
  // 2. GET MESSAGES (CURSOR PAGINATION + DAILY QUESTION)
  // ===========================================================================

  async getMessages(userId: string, conversationId: string, query: GetMessagesQueryDto) {
    const { conv, isMale } = await this.getConversationForParticipant(userId, conversationId);
    const limit = query.limit ?? 30;

    if (query.cursor) {
      const cursorRow = await this.prisma.message.findFirst({
        where: { id: query.cursor, conversationId },
        select: { id: true },
      });
      if (!cursorRow) {
        throw new BadRequestException({
          statusCode: 400,
          error: 'INVALID_CURSOR',
          message: 'Cursor does not belong to this conversation.',
        });
      }
    }

    const [rawMessages, dailyQuestions] = await Promise.all([
      this.prisma.message.findMany({
        where: { conversationId },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: limit + 1,
        ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
      }),
      this.prisma.questionBank.findMany({
        where: { kind: QuestionKind.daily, isActive: true },
        orderBy: { sortOrder: 'asc' },
      }),
    ]);

    const hasMore = rawMessages.length > limit;
    const pageRows = rawMessages.slice(0, limit);
    const nextCursor = hasMore ? pageRows[pageRows.length - 1].id : null;

    const pageIds = pageRows.map((m) => m.id);
    const reactionRows =
      pageIds.length > 0
        ? await this.prisma.messageReaction.findMany({
            where: { messageId: { in: pageIds } },
            select: { messageId: true, userId: true, emoji: true },
          })
        : [];
    const reactionsByMsg = new Map<string, Pick<MessageReaction, 'userId' | 'emoji'>[]>();
    for (const r of reactionRows) {
      const list = reactionsByMsg.get(r.messageId) ?? [];
      list.push(r);
      reactionsByMsg.set(r.messageId, list);
    }

    // Return chronologically (oldest -> newest) within page for smooth chat rendering
    const formattedMessages = await Promise.all(
      pageRows
        .reverse()
        .map((m) => this.formatMessageForViewer(m, userId, reactionsByMsg.get(m.id) ?? []))
    );

    const activeDaily =
      dailyQuestions.length > 0
        ? dailyQuestions[conv.dailyQuestionIndex % dailyQuestions.length]
        : null;

    const dailyQuestion = activeDaily
      ? {
          id: activeDaily.id,
          code: activeDaily.code,
          index: conv.dailyQuestionIndex,
          category: { ar: activeDaily.categoryAr, en: activeDaily.categoryEn },
          text: { ar: activeDaily.textAr, en: activeDaily.textEn },
          myAnswered: isMale
            ? conv.dailyQuestionAnsweredByMale
            : conv.dailyQuestionAnsweredByFemale,
          partnerAnswered: isMale
            ? conv.dailyQuestionAnsweredByFemale
            : conv.dailyQuestionAnsweredByMale,
        }
      : null;

    return {
      conversationId: conv.id,
      stage: conv.stage,
      dailyQuestion,
      nextCursor,
      hasMore,
      messages: formattedMessages,
    };
  }

  async setMessageReaction(
    userId: string,
    conversationId: string,
    messageId: string,
    dto: SetMessageReactionDto
  ) {
    const { partnerId } = await this.getConversationForParticipant(userId, conversationId);

    const message = await this.prisma.message.findFirst({
      where: { id: messageId, conversationId },
      select: { id: true, senderType: true },
    });

    if (!message) {
      throw new NotFoundException('Message not found in this conversation.');
    }

    if (message.senderType === MessageSenderType.system) {
      throw new BadRequestException({
        statusCode: 400,
        error: 'CANNOT_REACT_TO_SYSTEM_MESSAGE',
        message: {
          ar: 'لا يمكن إضافة تفاعل على رسائل النظام.',
          en: 'Cannot react to system messages.',
        },
      });
    }

    const emoji = dto.emoji ?? null;
    if (emoji === null) {
      await this.prisma.messageReaction.deleteMany({
        where: { messageId, userId },
      });
    } else {
      await this.prisma.messageReaction.upsert({
        where: { messageId_userId: { messageId, userId } },
        update: { emoji },
        create: { messageId, userId, emoji },
      });
    }

    const allRows = await this.prisma.messageReaction.findMany({
      where: { messageId },
      select: { userId: true, emoji: true },
    });

    const viewerReactions = this.summarizeReactions(allRows, userId);
    const partnerReactions = this.summarizeReactions(allRows, partnerId);

    this.realtime.emitToUser(userId, 'chat:message.reaction', {
      conversationId,
      messageId,
      actorUserId: userId,
      emoji,
      reactions: viewerReactions,
    });
    this.realtime.emitToUser(partnerId, 'chat:message.reaction', {
      conversationId,
      messageId,
      actorUserId: userId,
      emoji,
      reactions: partnerReactions,
    });

    return {
      conversationId,
      messageId,
      emoji,
      reactions: viewerReactions,
    };
  }

  // ===========================================================================
  // 3. SEND TEXT MESSAGE (SELFIE GATE + ARABIC FILTER + DAILY QUESTION)
  // ===========================================================================

  async sendTextMessage(userId: string, conversationId: string, dto: SendMessageDto) {
    const { conv, isMale, partnerId } = await this.getConversationForParticipant(
      userId,
      conversationId
    );

    this.assertActiveChatStage(conv.stage);
    await this.assertSelfieVerified(userId);
    await this.contentFilter.assertClean(userId, FlaggedContentSource.chat, dto.text);

    const now = new Date();
    const isDailyAnswer = Boolean(dto.isDailyAnswer);

    const { message, dailyQuestionRotated } = await this.prisma.$transaction(async (tx) => {
      let rotated = false;

      if (isDailyAnswer) {
        const lockedRows = await tx.$queryRaw<LockedDailyQuestionRow[]>`
          SELECT
            id,
            stage::text AS stage,
            male_user_id,
            female_user_id,
            daily_question_index,
            daily_question_answered_by_male,
            daily_question_answered_by_female
          FROM conversations
          WHERE id = ${conversationId}::uuid
          FOR UPDATE
        `;
        const row = lockedRows[0];
        if (!row) throw new NotFoundException('Conversation not found.');
        this.assertActiveChatStage(row.stage);

        const nextMaleAnswered = isMale ? true : row.daily_question_answered_by_male;
        const nextFemaleAnswered = !isMale ? true : row.daily_question_answered_by_female;

        if (nextMaleAnswered && nextFemaleAnswered) {
          rotated = true;
          await tx.conversation.update({
            where: { id: conversationId },
            data: {
              lastMessageAt: now,
              dailyQuestionIndex: { increment: 1 },
              dailyQuestionAnsweredByMale: false,
              dailyQuestionAnsweredByFemale: false,
            },
          });
        } else {
          await tx.conversation.update({
            where: { id: conversationId },
            data: {
              lastMessageAt: now,
              dailyQuestionAnsweredByMale: nextMaleAnswered,
              dailyQuestionAnsweredByFemale: nextFemaleAnswered,
            },
          });
        }
      } else {
        await tx.conversation.update({
          where: { id: conversationId },
          data: { lastMessageAt: now },
        });
      }

      const created = await tx.message.create({
        data: {
          conversationId,
          senderId: userId,
          senderType: MessageSenderType.user,
          content: dto.text,
          isDailyAnswer,
        },
      });

      return { message: created, dailyQuestionRotated: rotated };
    });

    const formatted = await this.formatMessageForViewer(message, userId);

    this.realtime.emitToRooms(
      [`conv:${conversationId}`, `user:${partnerId}`],
      'chat:message.new',
      {
        conversationId,
        message: formatted,
        dailyQuestionRotated,
      }
    );

    return {
      message: formatted,
      dailyQuestionRotated,
    };
  }

  // ===========================================================================
  // 4. SEND BLURRED CHAT IMAGE (EXIF STRIPPED + ZERO-LEAK BROADCAST)
  // ===========================================================================

  async sendImageMessage(
    userId: string,
    conversationId: string,
    file: Express.Multer.File | undefined
  ) {
    if (!file) {
      throw new BadRequestException('Image file (field "image") is required.');
    }

    const { conv, partnerId } = await this.getConversationForParticipant(userId, conversationId);
    this.assertActiveChatStage(conv.stage);
    await this.assertSelfieVerified(userId);

    const processed = await this.mediaProcessor.processProfilePhoto(file.buffer);
    const messageId = crypto.randomUUID();
    const originalObjectKey = `conversations/${conversationId}/messages/${messageId}.${processed.ext}`;
    const blurredObjectKey = `conversations/${conversationId}/messages/${messageId}_blur.${processed.ext}`;

    await Promise.all([
      this.storage.putObject({
        bucket: this.storage.bucketPrivateMedia,
        key: originalObjectKey,
        body: processed.originalBuffer,
        contentType: processed.contentType,
        cacheControl: 'private, no-store',
      }),
      this.storage.putObject({
        bucket: this.storage.bucketPublicBlurred,
        key: blurredObjectKey,
        body: processed.blurredBuffer,
        contentType: processed.contentType,
        cacheControl: 'public, max-age=86400, immutable',
      }),
    ]);

    const now = new Date();
    const message = await this.prisma.$transaction(async (tx) => {
      await tx.conversation.update({
        where: { id: conversationId },
        data: { lastMessageAt: now },
      });

      return tx.message.create({
        data: {
          id: messageId,
          conversationId,
          senderId: userId,
          senderType: MessageSenderType.user,
          mediaOriginalKey: originalObjectKey,
          mediaBlurredKey: blurredObjectKey,
          mediaRevealed: false,
        },
      });
    });

    const blurredUrl = this.storage.getPublicBlurredUrl(blurredObjectKey);

    // ZERO-LEAK BROADCAST: WebSocket payload NEVER contains mediaOriginalUrl or mediaOriginalKey
    const safeBroadcastMessage = {
      id: message.id,
      conversationId: message.conversationId,
      senderId: message.senderId,
      senderType: message.senderType,
      content: null,
      isDailyAnswer: false,
      hasMedia: true,
      mediaRevealed: false,
      mediaBlurredUrl: blurredUrl,
      mediaOriginalUrl: null,
      readAt: null,
      createdAt: message.createdAt,
    };

    this.realtime.emitToRooms(
      [`conv:${conversationId}`, `user:${partnerId}`],
      'chat:message.new',
      {
        conversationId,
        message: safeBroadcastMessage,
      }
    );

    const senderResponseMessage = await this.formatMessageForViewer(message, userId);

    return {
      message: senderResponseMessage,
    };
  }

  // ===========================================================================
  // 5. REVEAL BLURRED CHAT IMAGE (RECEIVER-ONLY EXPLICIT CONSENT)
  // ===========================================================================

  async revealImageMessage(userId: string, conversationId: string, messageId: string) {
    const { partnerId } = await this.getConversationForParticipant(userId, conversationId);

    const message = await this.prisma.message.findFirst({
      where: { id: messageId, conversationId },
    });

    if (!message) {
      throw new NotFoundException('Message not found in this conversation.');
    }

    if (!message.mediaOriginalKey) {
      throw new BadRequestException({
        statusCode: 400,
        error: 'MESSAGE_HAS_NO_IMAGE',
        message: 'This message does not contain an image.',
      });
    }

    if (message.senderId === userId) {
      throw new BadRequestException({
        statusCode: 400,
        error: 'ONLY_RECEIVER_CAN_REVEAL',
        message: 'Only the recipient of a blurred chat image can reveal it.',
      });
    }

    const updated = message.mediaRevealed
      ? message
      : await this.prisma.message.update({
          where: { id: message.id },
          data: { mediaRevealed: true },
        });

    const mediaOriginalUrl = await this.storage.getSignedReadUrl(
      this.storage.bucketPrivateMedia,
      updated.mediaOriginalKey!,
      this.storage.defaultSignedUrlTtlSeconds
    );
    const mediaBlurredUrl = updated.mediaBlurredKey
      ? this.storage.getPublicBlurredUrl(updated.mediaBlurredKey)
      : null;

    const payload = {
      conversationId,
      messageId: updated.id,
      revealedBy: userId,
      mediaRevealed: true,
      mediaBlurredUrl,
      mediaOriginalUrl,
    };

    this.realtime.emitToRooms(
      [`conv:${conversationId}`, `user:${partnerId}`],
      'chat:image.revealed',
      payload
    );

    return payload;
  }

  // ===========================================================================
  // 6. MARK CONVERSATION AS READ
  // ===========================================================================

  async markAsRead(userId: string, conversationId: string) {
    const { partnerId } = await this.getConversationForParticipant(userId, conversationId);
    const now = new Date();

    const result = await this.prisma.message.updateMany({
      where: {
        conversationId,
        senderType: MessageSenderType.user,
        senderId: { not: userId },
        readAt: null,
      },
      data: { readAt: now },
    });

    const payload = {
      conversationId,
      readerId: userId,
      readAt: now.toISOString(),
      updatedCount: result.count,
    };

    this.realtime.emitToRooms(
      [`conv:${conversationId}`, `user:${partnerId}`],
      'chat:message.read',
      payload
    );

    return payload;
  }

  // ===========================================================================
  // 7. CLOSE CONVERSATION RESPECTFULLY (FREES active_chat_cap IMMEDIATELY)
  // ===========================================================================

  async closeConversation(userId: string, conversationId: string) {
    const { conv, partnerId } = await this.getConversationForParticipant(userId, conversationId);
    const now = new Date();

    if (conv.stage === ChatStage.closed) {
      return {
        conversationId,
        stage: ChatStage.closed,
        alreadyClosed: true,
      };
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.conversation.update({
        where: { id: conversationId },
        data: {
          stage: ChatStage.closed,
          lastMessageAt: now,
        },
      });

      await tx.message.create({
        data: {
          conversationId,
          senderType: MessageSenderType.system,
          content: 'تم إنهاء المحادثة باحترام. نتمنى لكما كل التوفيق والسكينة.',
        },
      });
    });

    const payload = {
      conversationId,
      stage: ChatStage.closed,
      closedBy: userId,
      closedAt: now.toISOString(),
    };

    this.realtime.emitToRooms(
      [`conv:${conversationId}`, `user:${partnerId}`],
      'chat:closed',
      payload
    );

    return payload;
  }

  // ===========================================================================
  // 8. SERIOUSNESS CONFIRMATION (ATOMIC ROW-LOCKED CONCURRENCY-SAFE)
  // ===========================================================================

  async confirmSeriousness(userId: string, conversationId: string) {
    const { partnerId } = await this.getConversationForParticipant(userId, conversationId);
    await this.assertSelfieVerified(userId);

    const outcome = await this.prisma.$transaction(async (tx) => {
      const lockedRows = await tx.$queryRaw<LockedSeriousnessRow[]>`
        SELECT
          id,
          stage::text AS stage,
          male_user_id,
          female_user_id,
          male_serious_confirmed,
          female_serious_confirmed,
          serious_confirmed_at,
          family_step_unlocked_at
        FROM conversations
        WHERE id = ${conversationId}::uuid
        FOR UPDATE
      `;

      const row = lockedRows[0];
      if (!row) throw new NotFoundException('Conversation not found.');

      if (row.stage === ChatStage.icebreaker) {
        throw new ConflictException({
          statusCode: 409,
          error: 'ICEBREAKER_NOT_COMPLETED',
          message: 'Complete the Starter Vault icebreaker before confirming seriousness.',
        });
      }

      if (row.stage === ChatStage.closed) {
        throw new ConflictException({
          statusCode: 409,
          error: 'CONVERSATION_CLOSED',
          message: 'Cannot confirm seriousness on a closed conversation.',
        });
      }

      if (row.stage === ChatStage.serious_confirmed) {
        return {
          conversationId: row.id,
          stage: ChatStage.serious_confirmed,
          maleSeriousConfirmed: true,
          femaleSeriousConfirmed: true,
          seriousConfirmedAt: row.serious_confirmed_at,
          familyStepUnlocked: Boolean(row.family_step_unlocked_at),
          familyStepUnlockedAt: row.family_step_unlocked_at,
          newlyUnlocked: false,
        };
      }

      const isMale = row.male_user_id === userId;
      const nextMale = isMale ? true : row.male_serious_confirmed;
      const nextFemale = !isMale ? true : row.female_serious_confirmed;
      const bothConfirmed = nextMale && nextFemale;
      const now = new Date();

      const updated = await tx.conversation.update({
        where: { id: conversationId },
        data: {
          maleSeriousConfirmed: nextMale,
          femaleSeriousConfirmed: nextFemale,
          stage: bothConfirmed ? ChatStage.serious_confirmed : ChatStage.serious_pending,
          ...(bothConfirmed
            ? {
                seriousConfirmedAt: now,
                familyStepUnlockedAt: now,
                lastMessageAt: now,
              }
            : {}),
        },
      });

      if (bothConfirmed) {
        await tx.message.create({
          data: {
            conversationId,
            senderType: MessageSenderType.system,
            content:
              'تأكّد التوافق والجدية من الطرفين! تم فتح مرحلة «خطوة الأهل» لإشراك ولي الأمر بموافقة صريحة.',
          },
        });
      }

      return {
        conversationId: updated.id,
        stage: updated.stage,
        maleSeriousConfirmed: updated.maleSeriousConfirmed,
        femaleSeriousConfirmed: updated.femaleSeriousConfirmed,
        seriousConfirmedAt: updated.seriousConfirmedAt,
        familyStepUnlocked: Boolean(updated.familyStepUnlockedAt),
        familyStepUnlockedAt: updated.familyStepUnlockedAt,
        newlyUnlocked: bothConfirmed,
      };
    });

    this.realtime.emitToRooms(
      [`conv:${conversationId}`, `user:${partnerId}`],
      'seriousness:updated',
      outcome
    );

    return outcome;
  }

  // ===========================================================================
  // 9. WALI CONTACT EXPLICIT SHARE (FEMALE-ONLY FINAL CONSENT)
  // ===========================================================================

  async shareWaliContact(userId: string, conversationId: string) {
    const { conv } = await this.getConversationForParticipant(userId, conversationId);

    if (conv.femaleUserId !== userId) {
      throw new ForbiddenException({
        statusCode: 403,
        error: 'ONLY_FEMALE_CAN_SHARE_WALI',
        message: {
          ar: 'مشاركة بيانات ولي الأمر قرار حصري للفتاة فقط بموافقتها الصريحة.',
          en: 'Sharing Wali contact details is exclusively controlled by the female member.',
        },
      });
    }

    if (conv.stage !== ChatStage.serious_confirmed) {
      throw new ConflictException({
        statusCode: 409,
        error: 'SERIOUSNESS_NOT_CONFIRMED',
        message: {
          ar: 'يجب تأكيد الجدية من الطرفين أولاً قبل مشاركة بيانات ولي الأمر.',
          en: 'Both parties must confirm seriousness before sharing Wali contact details.',
        },
      });
    }

    const privacy = await this.prisma.privacySettings.findUnique({
      where: { userId },
      select: { waliMode: true, waliPhoneEncrypted: true },
    });

    if (!privacy?.waliMode || !privacy.waliPhoneEncrypted) {
      throw new BadRequestException({
        statusCode: 400,
        error: 'WALI_NOT_CONFIGURED',
        message: {
          ar: 'يرجى تفعيل وضع ولي الأمر وإدخال بيانات ولي الأمر في إعدادات الخصوصية أولاً.',
          en: 'Please enable Wali Mode and configure Wali details in privacy settings first.',
        },
      });
    }

    const now = new Date();
    const sharedAt = conv.waliContactSharedAt ?? now;

    if (!conv.waliContactSharedAt) {
      await this.prisma.$transaction(async (tx) => {
        await tx.conversation.update({
          where: { id: conversationId },
          data: {
            waliContactSharedAt: sharedAt,
            lastMessageAt: now,
          },
        });

        await tx.message.create({
          data: {
            conversationId,
            senderType: MessageSenderType.system,
            content: 'وافقت الفتاة بصراحة على مشاركة بيانات ولي الأمر لإتمام خطوة التواصل العائلي.',
          },
        });
      });
    }

    // Security: broadcast state unlock ONLY — never broadcast decrypted phone over WS
    const eventPayload = {
      conversationId,
      waliContactShared: true,
      waliContactSharedAt: sharedAt.toISOString(),
    };

    this.realtime.emitToRooms(
      [`conv:${conversationId}`, `user:${conv.maleUserId}`, `user:${conv.femaleUserId}`],
      'family_step:unlocked',
      eventPayload
    );

    return eventPayload;
  }

  // ===========================================================================
  // 10. FAMILY STEP VIEW (ZERO-LEAK WALI CONTACT INVARIANT)
  // ===========================================================================

  async getFamilyStep(userId: string, conversationId: string) {
    const { conv, isFemale } = await this.getConversationForParticipant(userId, conversationId);

    if (conv.stage !== ChatStage.serious_confirmed) {
      throw new ConflictException({
        statusCode: 409,
        error: 'SERIOUSNESS_NOT_CONFIRMED',
        message: {
          ar: 'مرحلة خطوة الأهل متاحة فقط بعد تأكيد الجدية من الطرفين.',
          en: 'Family Step is available only after both parties confirm seriousness.',
        },
      });
    }

    const femalePrivacy = await this.prisma.privacySettings.findUnique({
      where: { userId: conv.femaleUserId },
      select: {
        waliMode: true,
        waliNameEncrypted: true,
        waliPhoneEncrypted: true,
      },
    });

    const waliModeEnabled = Boolean(femalePrivacy?.waliMode);
    const waliConfigured = Boolean(waliModeEnabled && femalePrivacy?.waliPhoneEncrypted);
    const waliContactShared = Boolean(conv.waliContactSharedAt);

    const decryptWali = () =>
      waliConfigured && femalePrivacy?.waliPhoneEncrypted
        ? {
            name: femalePrivacy.waliNameEncrypted
              ? this.cryptoService.decrypt(femalePrivacy.waliNameEncrypted)
              : null,
            phone: this.cryptoService.decrypt(femalePrivacy.waliPhoneEncrypted),
          }
        : null;

    if (isFemale) {
      const preview = decryptWali();
      return {
        conversationId: conv.id,
        stage: conv.stage,
        familyStepUnlocked: true,
        familyStepUnlockedAt: conv.familyStepUnlockedAt,
        waliModeEnabled,
        waliConfigured,
        waliContactShared,
        waliContactSharedAt: conv.waliContactSharedAt,
        waliContact: waliContactShared ? preview : null,
        waliPreview: preview,
      };
    }

    // ZERO-LEAK INVARIANT FOR MALE VIEWER:
    // Never decrypt or expose waliName/waliPhone unless female explicitly shared (waliContactSharedAt != null)
    const waliContact = waliContactShared ? decryptWali() : null;

    return {
      conversationId: conv.id,
      stage: conv.stage,
      familyStepUnlocked: true,
      familyStepUnlockedAt: conv.familyStepUnlockedAt,
      waliModeEnabled,
      waliContactShared,
      waliContactSharedAt: conv.waliContactSharedAt,
      waliContact,
    };
  }

  // ===========================================================================
  // 11. CONFIDENTIAL BEHAVIOR RATING (FEMALE-ONLY)
  // ===========================================================================

  async submitBehaviorRating(userId: string, conversationId: string, dto: BehaviorRatingDto) {
    const { conv } = await this.getConversationForParticipant(userId, conversationId);

    if (conv.femaleUserId !== userId) {
      throw new ForbiddenException({
        statusCode: 403,
        error: 'FEMALE_ONLY_RATING',
        message: {
          ar: 'تقييم السلوك السري متاح للفتاة فقط.',
          en: 'Confidential behavior rating is available to the female member only.',
        },
      });
    }

    if (conv.stage === ChatStage.icebreaker) {
      throw new ConflictException({
        statusCode: 409,
        error: 'ICEBREAKER_NOT_COMPLETED',
        message: 'Behavior rating is available once the conversation reaches chat stage.',
      });
    }

    const existing = await this.prisma.behaviorRating.findUnique({
      where: {
        conversationId_raterUserId: {
          conversationId,
          raterUserId: userId,
        },
      },
      select: { id: true },
    });

    if (existing) {
      throw new ConflictException({
        statusCode: 409,
        error: 'ALREADY_RATED',
        message: {
          ar: 'تم إرسال تقييم السلوك لهذه المحادثة مسبقاً.',
          en: 'You have already submitted a behavior rating for this conversation.',
        },
      });
    }

    const delta = RATING_SCORE_DELTAS[dto.stars] ?? 0;

    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.behaviorRating.create({
          data: {
            conversationId,
            raterUserId: userId,
            ratedUserId: conv.maleUserId,
            stars: dto.stars,
          },
        });

        const maleUser = await tx.user.findUnique({
          where: { id: conv.maleUserId },
          select: { seriousnessScore: true },
        });

        if (maleUser) {
          const nextScore = Math.max(0, Math.min(100, maleUser.seriousnessScore + delta));
          await tx.user.update({
            where: { id: conv.maleUserId },
            data: { seriousnessScore: nextScore },
          });
        }
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException({
          statusCode: 409,
          error: 'ALREADY_RATED',
          message: 'You have already submitted a behavior rating for this conversation.',
        });
      }
      throw error;
    }

    return {
      rated: true,
      conversationId,
    };
  }

  // ===========================================================================
  // 12. SCREENSHOT DETECTION ALERT
  // ===========================================================================

  async recordScreenshotEvent(userId: string, conversationId: string) {
    const { partnerId } = await this.getConversationForParticipant(userId, conversationId);
    const now = new Date();

    const { nextScore } = await this.prisma.$transaction(async (tx) => {
      await tx.flaggedContentLog.create({
        data: {
          userId,
          source: FlaggedContentSource.chat,
          originalText: 'SCREENSHOT_ATTEMPT',
          matchedRule: 'SCREENSHOT_ATTEMPT',
        },
      });

      const capturer = await tx.user.findUnique({
        where: { id: userId },
        select: { seriousnessScore: true },
      });

      const updatedScore = Math.max(0, (capturer?.seriousnessScore ?? 50) - 3);
      await tx.user.update({
        where: { id: userId },
        data: { seriousnessScore: updatedScore },
      });

      await tx.message.create({
        data: {
          conversationId,
          senderType: MessageSenderType.system,
          content:
            'تنبيه أمان: تم رصد محاولة التقاط شاشة داخل المحادثة. نحرص في سولا على خصوصية وأمان الطرفين.',
        },
      });

      await tx.conversation.update({
        where: { id: conversationId },
        data: { lastMessageAt: now },
      });

      return { nextScore: updatedScore };
    });

    this.realtime.emitToUser(partnerId, 'safety:screenshot.alert', {
      conversationId,
      detectedUserId: userId,
      detectedAt: now.toISOString(),
      message: {
        ar: 'تنبيه أمان: قام الطرف الآخر بمحاولة التقاط لقطة شاشة داخل المحادثة.',
        en: 'Safety Alert: The other participant attempted to capture a screenshot in this chat.',
      },
    });

    return {
      recorded: true,
      conversationId,
      seriousnessScore: nextScore,
      detectedAt: now,
    };
  }
}
