import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ChatStage, FlaggedContentSource, MessageSenderType } from '@prisma/client';
import { ArabicContentFilterService } from '../common/content-filter/arabic-content-filter.service';
import { PhotoAccessService } from '../media/photo-access.service';
import { PrismaService } from '../prisma/prisma.service';
import { RealtimeService } from '../realtime/realtime.service';
import { SubmitIcebreakerAnswerDto } from './dto/icebreaker.dto';

interface LockedConversationRow {
  id: string;
  stage: string;
  male_user_id: string;
  female_user_id: string;
  male_icebreaker_answer: string | null;
  female_icebreaker_answer: string | null;
  icebreaker_revealed_at: Date | null;
}

@Injectable()
export class IcebreakerService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly contentFilter: ArabicContentFilterService,
    private readonly photoAccess: PhotoAccessService,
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
        message: 'Access denied due to an active block.',
      });
    }
  }

  async getIcebreakerVault(userId: string, conversationId: string) {
    const conv = await this.prisma.conversation.findUnique({
      where: { id: conversationId },
      include: {
        icebreakerQuestion: true,
        maleUser: {
          select: {
            id: true,
            selfieVerified: true,
            idVerified: true,
            profile: { select: { firstName: true, age: true, cityCode: true } },
          },
        },
        femaleUser: {
          select: {
            id: true,
            selfieVerified: true,
            idVerified: true,
            profile: { select: { firstName: true, age: true, cityCode: true } },
          },
        },
      },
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

    const partner = isMale ? conv.femaleUser : conv.maleUser;
    await this.assertNotBlocked(userId, partner.id);

    const myAnswer = isMale ? conv.maleIcebreakerAnswer : conv.femaleIcebreakerAnswer;
    const rawPartnerAnswer = isMale ? conv.femaleIcebreakerAnswer : conv.maleIcebreakerAnswer;

    // ZERO-LEAK VAULT INVARIANT: partnerAnswer is ALWAYS null until BOTH parties have answered
    const isRevealed = Boolean(
      conv.icebreakerRevealedAt && conv.maleIcebreakerAnswer && conv.femaleIcebreakerAnswer
    );

    const partnerMedia = await this.photoAccess.resolveUserPhotosForViewer(userId, partner.id);

    return {
      conversationId: conv.id,
      stage: conv.stage,
      question: {
        id: conv.icebreakerQuestion.id,
        code: conv.icebreakerQuestion.code,
        category: {
          ar: conv.icebreakerQuestion.categoryAr,
          en: conv.icebreakerQuestion.categoryEn,
        },
        text: {
          ar: conv.icebreakerQuestion.textAr,
          en: conv.icebreakerQuestion.textEn,
        },
      },
      isRevealed,
      revealedAt: isRevealed ? conv.icebreakerRevealedAt : null,
      myAnswer: myAnswer ?? null,
      partnerHasAnswered: Boolean(rawPartnerAnswer),
      partnerAnswer: isRevealed ? rawPartnerAnswer : null,
      partner: {
        userId: partner.id,
        firstName: partner.profile?.firstName ?? null,
        age: partner.profile?.age ?? null,
        cityCode: partner.profile?.cityCode ?? null,
        selfieVerified: partner.selfieVerified,
        idVerified: partner.idVerified,
        isBlurred: partnerMedia.isBlurred,
        photos: partnerMedia.photos,
      },
    };
  }

  /**
   * Concurrency-safe atomic submission using PostgreSQL row-level locking (SELECT ... FOR UPDATE).
   * Prevents race conditions when both users submit simultaneously.
   */
  async submitAnswer(userId: string, conversationId: string, dto: SubmitIcebreakerAnswerDto) {
    // Fast pre-check for membership & block before running filter / lock
    const meta = await this.prisma.conversation.findUnique({
      where: { id: conversationId },
      select: { id: true, maleUserId: true, femaleUserId: true },
    });

    if (!meta) {
      throw new NotFoundException('Conversation not found.');
    }
    if (meta.maleUserId !== userId && meta.femaleUserId !== userId) {
      throw new ForbiddenException({
        statusCode: 403,
        error: 'NOT_A_PARTICIPANT',
        message: 'You are not a participant in this conversation.',
      });
    }

    const partnerId = meta.maleUserId === userId ? meta.femaleUserId : meta.maleUserId;
    await this.assertNotBlocked(userId, partnerId);

    // Filter answer for profanity, phones, links, external apps BEFORE acquiring DB row lock
    const trimmedAnswer = dto.answer.trim();
    await this.contentFilter.assertClean(userId, FlaggedContentSource.icebreaker, trimmedAnswer);

    const result = await this.prisma.$transaction(async (tx) => {
      // Acquire row-level lock on this conversation to serialize simultaneous submissions cleanly
      const lockedRows = await tx.$queryRaw<LockedConversationRow[]>`
        SELECT
          id,
          stage::text AS stage,
          male_user_id,
          female_user_id,
          male_icebreaker_answer,
          female_icebreaker_answer,
          icebreaker_revealed_at
        FROM conversations
        WHERE id = ${conversationId}::uuid
        FOR UPDATE
      `;

      const row = lockedRows[0];
      if (!row) {
        throw new NotFoundException('Conversation not found.');
      }

      const isMale = row.male_user_id === userId;
      const isFemale = row.female_user_id === userId;
      if (!isMale && !isFemale) {
        throw new ForbiddenException('Not a participant.');
      }

      if (row.stage !== ChatStage.icebreaker) {
        throw new ConflictException({
          statusCode: 409,
          error: 'STAGE_NOT_ICEBREAKER',
          message: 'This conversation is no longer in the icebreaker stage.',
        });
      }

      const existingOwnAnswer = isMale ? row.male_icebreaker_answer : row.female_icebreaker_answer;
      if (existingOwnAnswer) {
        throw new ConflictException({
          statusCode: 409,
          error: 'ALREADY_ANSWERED',
          message: {
            ar: 'لقد أرسلت إجابتك مسبقاً؛ بانتظار إجابة الطرف الآخر.',
            en: 'You have already submitted your answer; awaiting partner response.',
          },
        });
      }

      const partnerAnswer = isMale ? row.female_icebreaker_answer : row.male_icebreaker_answer;
      const bothAnswered = Boolean(trimmedAnswer && partnerAnswer);
      const now = new Date();

      const updated = await tx.conversation.update({
        where: { id: conversationId },
        data: {
          ...(isMale
            ? { maleIcebreakerAnswer: trimmedAnswer }
            : { femaleIcebreakerAnswer: trimmedAnswer }),
          ...(bothAnswered
            ? {
                stage: ChatStage.chat,
                icebreakerRevealedAt: now,
                lastMessageAt: now,
              }
            : {}),
        },
      });

      if (bothAnswered) {
        await tx.message.create({
          data: {
            conversationId,
            senderType: MessageSenderType.system,
            content: 'اكتملت إجابات سؤال البداية وتم فتح المحادثة المحمية بموافقة الطرفين.',
          },
        });
      }

      return {
        response: {
          conversationId: updated.id,
          stage: updated.stage,
          isRevealed: bothAnswered,
          revealedAt: bothAnswered ? updated.icebreakerRevealedAt : null,
          myAnswer: trimmedAnswer,
          partnerHasAnswered: Boolean(partnerAnswer),
          partnerAnswer: bothAnswered ? partnerAnswer : null,
        },
        maleUserId: row.male_user_id,
        femaleUserId: row.female_user_id,
      };
    });

    if (result.response.isRevealed) {
      this.realtime.emitToRooms(
        [
          `conv:${conversationId}`,
          `user:${result.maleUserId}`,
          `user:${result.femaleUserId}`,
        ],
        'icebreaker:revealed',
        {
          conversationId,
          stage: result.response.stage,
          revealedAt: result.response.revealedAt,
        }
      );
    }

    return result.response;
  }
}
