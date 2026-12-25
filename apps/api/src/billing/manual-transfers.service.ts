import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  BillingCycle,
  BillingProvider,
  CountryCode,
  ManualPaymentStatus,
  PaymentChannelType,
  PaymentTransactionStatus,
  PlanTier,
  Prisma,
  SubscriptionStatus,
  SupportMessageSenderType,
  SupportTicketCategory,
  SupportTicketPriority,
  SupportTicketStatus,
} from '@prisma/client';
import * as crypto from 'node:crypto';
import { AdminAuditService } from '../admin-auth/admin-audit.service';
import { AuthenticatedAdmin } from '../admin-auth/guards/admin-jwt.guard';
import { CryptoService } from '../common/crypto/crypto.service';
import { EntitlementsService } from '../common/entitlements/entitlements.service';
import {
  generateUniqueTicketNumber,
  normalizePaymentReference,
} from '../common/utils/billing-support.util';
import { PrismaService } from '../prisma/prisma.service';
import { RealtimeService } from '../realtime/realtime.service';
import { MediaProcessorService } from '../storage/media-processor.service';
import { StorageService } from '../storage/storage.service';
import {
  AdminGrantSubscriptionDto,
  AdminManualTransferDecisionDto,
  AdminManualTransfersQueryDto,
  AdminRevokeSubscriptionDto,
  CreateManualTransferDto,
} from './dto/billing.dto';

const DAYS_MONTHLY = 30;
const DAYS_SIX_MONTHS = 180;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

interface LockedManualTransferRow {
  id: string;
  user_id: string;
  channel_id: string;
  country_code: string;
  tier: string;
  billing_cycle: string;
  amount: string;
  currency_code: string;
  promo_code: string | null;
  discount_amount: string;
  reference_number: string;
  status: string;
}

@Injectable()
export class ManualTransfersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly entitlements: EntitlementsService,
    private readonly cryptoService: CryptoService,
    private readonly mediaProcessor: MediaProcessorService,
    private readonly storage: StorageService,
    private readonly adminAudit: AdminAuditService,
    private readonly realtime: RealtimeService
  ) {}

  private async assertNotFreeForVerifiedFemale(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, gender: true, selfieVerified: true, idVerified: true, deletedAt: true },
    });
    if (!user || user.deletedAt) throw new NotFoundException('User not found.');

    const entitlement = this.entitlements.resolveEffectiveTier(user, null);
    if (entitlement.isFreeFemalePrivilege) {
      throw new ConflictException({
        statusCode: 409,
        error: 'ALREADY_FREE_FOR_VERIFIED_FEMALE',
        message: {
          ar: 'مزايا الباقة الماسية مجانية بالكامل للفتيات الموثّقات في سولا؛ لا حاجة للدفع.',
          en: 'Diamond privileges are permanently free for verified women on Sola; payment is not required.',
        },
      });
    }

    return user;
  }

  private async evaluatePromoCode(code: string, basePrice: number) {
    const normalized = code.trim().toUpperCase();
    const promo = await this.prisma.promoCode.findUnique({ where: { code: normalized } });
    const now = new Date();

    if (!promo || !promo.isActive) {
      throw new BadRequestException({
        statusCode: 400,
        error: 'INVALID_PROMO_CODE',
        message: 'Promo code is invalid or inactive.',
      });
    }
    if (promo.expiresAt && promo.expiresAt <= now) {
      throw new BadRequestException({
        statusCode: 400,
        error: 'INVALID_PROMO_CODE',
        message: 'Promo code has expired.',
      });
    }
    if (promo.maxUses !== null && promo.currentUses >= promo.maxUses) {
      throw new BadRequestException({
        statusCode: 400,
        error: 'INVALID_PROMO_CODE',
        message: 'Promo code usage limit reached.',
      });
    }

    const discountAmount = Number(((basePrice * promo.discountPercent) / 100).toFixed(2));
    const finalPrice = Number(Math.max(0, basePrice - discountAmount).toFixed(2));
    return { code: promo.code, discountPercent: promo.discountPercent, discountAmount, finalPrice };
  }

  // ===========================================================================
  // USER: SUBMIT INSTANT MANUAL TRANSFER REQUEST
  // ===========================================================================

  async submitManualTransfer(
    userId: string,
    dto: CreateManualTransferDto,
    file?: Express.Multer.File
  ) {
    await this.assertNotFreeForVerifiedFemale(userId);

    const channel = await this.prisma.paymentChannel.findUnique({
      where: { id: dto.channelId },
    });

    if (!channel || !channel.isActive || channel.type !== PaymentChannelType.manual_transfer) {
      throw new BadRequestException({
        statusCode: 400,
        error: 'INVALID_MANUAL_CHANNEL',
        message: {
          ar: 'قناة التحويل اليدوي المختارة غير متاحة حالياً.',
          en: 'Selected manual transfer channel is unavailable.',
        },
      });
    }

    if (dto.tier === 'diamond' && dto.billingCycle !== BillingCycle.monthly) {
      throw new BadRequestException({
        statusCode: 400,
        error: 'INVALID_PLAN_CYCLE',
        message: 'Diamond plan is billed monthly only.',
      });
    }

    if (channel.requiresReceipt && !file) {
      throw new BadRequestException({
        statusCode: 400,
        error: 'RECEIPT_IMAGE_REQUIRED',
        message: {
          ar: 'يرجى إرفاق صورة إيصال التحويل لهذه القناة.',
          en: 'A transfer receipt image is required for this channel.',
        },
      });
    }

    const normalizedRef = normalizePaymentReference(dto.referenceNumber);
    if (channel.requiresReference && normalizedRef.length < 3) {
      throw new BadRequestException({
        statusCode: 400,
        error: 'REFERENCE_NUMBER_REQUIRED',
        message: {
          ar: 'يرجى إدخال رقم عملية أو مرجع تحويل صالح.',
          en: 'A valid transfer reference number is required.',
        },
      });
    }

    // Channel-scoped HMAC hash guarantees zero reuse of the same reference across users
    const referenceHash = this.cryptoService.hmacHash(`${channel.id}:${normalizedRef}`);

    const duplicate = await this.prisma.manualPaymentRequest.findUnique({
      where: { referenceHash },
      select: { id: true },
    });
    if (duplicate) {
      throw new ConflictException({
        statusCode: 409,
        error: 'DUPLICATE_PAYMENT_REFERENCE',
        message: {
          ar: 'رقم عملية التحويل هذا مستخدم مسبقاً. إذا كانت لديك مشكلة يرجى التواصل مع الدعم الفني.',
          en: 'This transfer reference number has already been submitted. Contact support if you need help.',
        },
      });
    }

    const pricing = await this.prisma.countryPricing.findFirst({
      where: { countryCode: channel.countryCode, isActive: true },
    });
    if (!pricing) {
      throw new NotFoundException(`Pricing is not active for ${channel.countryCode}.`);
    }

    const basePrice =
      dto.tier === 'diamond'
        ? Number(pricing.diamondMonthlyPrice)
        : dto.billingCycle === BillingCycle.six_months
        ? Number(pricing.goldSixMonthsPrice)
        : Number(pricing.goldMonthlyPrice);

    let discountAmount = 0;
    let finalAmount = basePrice;
    let appliedPromoCode: string | null = null;

    if (dto.promoCode) {
      const evaluated = await this.evaluatePromoCode(dto.promoCode, basePrice);
      discountAmount = evaluated.discountAmount;
      finalAmount = evaluated.finalPrice;
      appliedPromoCode = evaluated.code;
    }

    const requestId = crypto.randomUUID();
    let receiptObjectKey: string | null = null;

    if (file) {
      // Strip EXIF/GPS/ICC & validate Magic Bytes before uploading to private bucket
      const processed = await this.mediaProcessor.processKycImage(file.buffer);
      receiptObjectKey = `manual-transfers/${userId}/${requestId}.${processed.ext}`;
      await this.storage.putObject({
        bucket: this.storage.bucketPrivateMedia,
        key: receiptObjectKey,
        body: processed.buffer,
        contentType: processed.contentType,
        cacheControl: 'private, no-store',
      });
    }

    try {
      const outcome = await this.prisma.$transaction(async (tx) => {
        const created = await tx.manualPaymentRequest.create({
          data: {
            id: requestId,
            userId,
            channelId: channel.id,
            countryCode: channel.countryCode,
            tier: dto.tier === 'diamond' ? PlanTier.diamond : PlanTier.gold,
            billingCycle: dto.billingCycle,
            amount: finalAmount,
            currencyCode: pricing.currencyCode,
            promoCode: appliedPromoCode,
            discountAmount,
            referenceNumber: normalizedRef,
            referenceHash,
            receiptObjectKey,
            senderNote: dto.senderNote ?? null,
            status: ManualPaymentStatus.pending,
          },
        });

        let ticket: { id: string; ticketNumber: string } | null = null;

        if (dto.openSupportTicket) {
          const ticketNumber = await generateUniqueTicketNumber(tx);
          const now = new Date();
          const createdTicket = await tx.supportTicket.create({
            data: {
              ticketNumber,
              userId,
              category: SupportTicketCategory.billing_activation,
              priority: SupportTicketPriority.high,
              status: SupportTicketStatus.open,
              subject: `تفعيل اشتراك ${dto.tier === 'diamond' ? 'ماسي' : 'ذهبي'} — ${channel.nameAr} (${normalizedRef})`,
              manualPaymentRequestId: created.id,
              unreadByAdmin: 1,
              unreadByUser: 0,
              lastMessageAt: now,
            },
          });

          const msgLines = [
            `تم إرسال طلب تحويل لحظي عبر ${channel.nameAr}.`,
            `الباقة: ${dto.tier} (${dto.billingCycle}) — المبلغ: ${finalAmount} ${pricing.currencyCode}`,
            `رقم العملية: ${normalizedRef}`,
            ...(dto.senderNote ? [`ملاحظة العضو: ${dto.senderNote}`] : []),
          ];

          await tx.supportMessage.create({
            data: {
              ticketId: createdTicket.id,
              senderType: SupportMessageSenderType.user,
              senderUserId: userId,
              content: msgLines.join('\n'),
              attachmentObjectKey: receiptObjectKey,
            },
          });

          ticket = { id: createdTicket.id, ticketNumber: createdTicket.ticketNumber };
        }

        return { created, ticket };
      });

      const receiptUrl = outcome.created.receiptObjectKey
        ? await this.storage.getSignedReadUrl(
            this.storage.bucketPrivateMedia,
            outcome.created.receiptObjectKey,
            this.storage.defaultSignedUrlTtlSeconds
          )
        : null;

      return {
        id: outcome.created.id,
        channelId: outcome.created.channelId,
        channelCode: channel.code,
        channelName: { ar: channel.nameAr, en: channel.nameEn },
        countryCode: outcome.created.countryCode,
        tier: outcome.created.tier,
        billingCycle: outcome.created.billingCycle,
        amount: Number(outcome.created.amount),
        discountAmount: Number(outcome.created.discountAmount),
        currencyCode: outcome.created.currencyCode,
        promoCode: outcome.created.promoCode,
        referenceNumber: outcome.created.referenceNumber,
        senderNote: outcome.created.senderNote,
        status: outcome.created.status,
        receiptUrl,
        supportTicket: outcome.ticket,
        createdAt: outcome.created.createdAt,
      };
    } catch (error) {
      // Clean up uploaded receipt if DB write failed (e.g., concurrent duplicate ref)
      if (receiptObjectKey) {
        await this.storage.deleteObject(this.storage.bucketPrivateMedia, receiptObjectKey).catch(() => {});
      }
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException({
          statusCode: 409,
          error: 'DUPLICATE_PAYMENT_REFERENCE',
          message: {
            ar: 'رقم عملية التحويل هذا مستخدم مسبقاً.',
            en: 'This transfer reference number has already been submitted.',
          },
        });
      }
      throw error;
    }
  }

  async listMyManualTransfers(userId: string) {
    const rows = await this.prisma.manualPaymentRequest.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      include: {
        channel: {
          select: { id: true, code: true, nameAr: true, nameEn: true, provider: true },
        },
        supportTickets: {
          select: { id: true, ticketNumber: true, status: true },
          take: 1,
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    const items = await Promise.all(
      rows.map(async (r) => ({
        id: r.id,
        channel: {
          id: r.channel.id,
          code: r.channel.code,
          provider: r.channel.provider,
          name: { ar: r.channel.nameAr, en: r.channel.nameEn },
        },
        countryCode: r.countryCode,
        tier: r.tier,
        billingCycle: r.billingCycle,
        amount: Number(r.amount),
        discountAmount: Number(r.discountAmount),
        currencyCode: r.currencyCode,
        promoCode: r.promoCode,
        referenceNumber: r.referenceNumber,
        senderNote: r.senderNote,
        status: r.status,
        reviewNote: r.reviewNote,
        reviewedAt: r.reviewedAt,
        receiptUrl: r.receiptObjectKey
          ? await this.storage.getSignedReadUrl(
              this.storage.bucketPrivateMedia,
              r.receiptObjectKey,
              this.storage.defaultSignedUrlTtlSeconds
            )
          : null,
        supportTicket: r.supportTickets[0] ?? null,
        createdAt: r.createdAt,
      }))
    );

    return { requests: items };
  }

  // ===========================================================================
  // ADMIN: LIST & DECIDE MANUAL TRANSFERS (ATOMIC ROW-LOCK + SOCKET.IO PUSH)
  // ===========================================================================

  async listAdminManualTransfers(query: AdminManualTransfersQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const where: Prisma.ManualPaymentRequestWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.countryCode ? { countryCode: query.countryCode } : {}),
    };

    const [total, rows] = await Promise.all([
      this.prisma.manualPaymentRequest.count({ where }),
      this.prisma.manualPaymentRequest.findMany({
        where,
        orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
        include: {
          user: {
            select: {
              id: true,
              gender: true,
              countryCode: true,
              selfieVerified: true,
              idVerified: true,
              profile: { select: { firstName: true } },
            },
          },
          channel: {
            select: {
              id: true,
              code: true,
              nameAr: true,
              nameEn: true,
              provider: true,
              accountIdentifier: true,
            },
          },
          reviewedByAdmin: {
            select: { id: true, fullName: true, email: true },
          },
          supportTickets: {
            select: { id: true, ticketNumber: true, status: true },
            take: 1,
            orderBy: { createdAt: 'desc' },
          },
        },
      }),
    ]);

    const items = await Promise.all(
      rows.map(async (r) => ({
        id: r.id,
        countryCode: r.countryCode,
        tier: r.tier,
        billingCycle: r.billingCycle,
        amount: Number(r.amount),
        discountAmount: Number(r.discountAmount),
        currencyCode: r.currencyCode,
        promoCode: r.promoCode,
        referenceNumber: r.referenceNumber,
        senderNote: r.senderNote,
        status: r.status,
        reviewNote: r.reviewNote,
        reviewedAt: r.reviewedAt,
        subscriptionId: r.subscriptionId,
        transactionId: r.transactionId,
        createdAt: r.createdAt,
        receiptUrl: r.receiptObjectKey
          ? await this.storage.getSignedReadUrl(
              this.storage.bucketPrivateMedia,
              r.receiptObjectKey,
              this.storage.defaultSignedUrlTtlSeconds
            )
          : null,
        user: {
          id: r.user.id,
          firstName: r.user.profile?.firstName ?? null,
          gender: r.user.gender,
          countryCode: r.user.countryCode,
          selfieVerified: r.user.selfieVerified,
          idVerified: r.user.idVerified,
        },
        channel: {
          id: r.channel.id,
          code: r.channel.code,
          provider: r.channel.provider,
          nameAr: r.channel.nameAr,
          nameEn: r.channel.nameEn,
          accountIdentifier: r.channel.accountIdentifier,
        },
        reviewedByAdmin: r.reviewedByAdmin,
        supportTicket: r.supportTickets[0] ?? null,
      }))
    );

    return { page, limit, total, items };
  }

  async decideManualTransfer(
    admin: AuthenticatedAdmin,
    requestId: string,
    dto: AdminManualTransferDecisionDto,
    ipAddress?: string
  ) {
    if (dto.decision === 'rejected' && (!dto.reviewNote || dto.reviewNote.trim().length < 3)) {
      throw new BadRequestException({
        statusCode: 400,
        error: 'REVIEW_NOTE_REQUIRED',
        message: 'A clear reviewNote is required when rejecting a manual transfer.',
      });
    }

    const result = await this.prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<LockedManualTransferRow[]>`
        SELECT
          id,
          user_id,
          channel_id,
          country_code::text AS country_code,
          tier::text AS tier,
          billing_cycle::text AS billing_cycle,
          amount::text AS amount,
          currency_code,
          promo_code,
          discount_amount::text AS discount_amount,
          reference_number,
          status::text AS status
        FROM manual_payment_requests
        WHERE id = ${requestId}::uuid
        FOR UPDATE
      `;

      const row = locked[0];
      if (!row) {
        throw new NotFoundException('Manual payment request not found.');
      }

      if (row.status !== ManualPaymentStatus.pending) {
        throw new ConflictException({
          statusCode: 409,
          error: 'ALREADY_REVIEWED',
          message: 'This manual payment request has already been reviewed.',
        });
      }

      const now = new Date();
      const user = await tx.user.findUniqueOrThrow({
        where: { id: row.user_id },
        select: { id: true, gender: true, selfieVerified: true, idVerified: true },
      });

      const linkedTickets = await tx.supportTicket.findMany({
        where: { manualPaymentRequestId: row.id },
        select: { id: true, ticketNumber: true },
      });

      if (dto.decision === 'approved') {
        const tier = row.tier === PlanTier.diamond ? PlanTier.diamond : PlanTier.gold;
        const billingCycle =
          row.billing_cycle === BillingCycle.six_months
            ? BillingCycle.six_months
            : BillingCycle.monthly;
        const durationDays = billingCycle === BillingCycle.six_months ? DAYS_SIX_MONTHS : DAYS_MONTHLY;
        const endsAt = new Date(now.getTime() + durationDays * MS_PER_DAY);

        // Expire any previous active subscriptions
        await tx.subscription.updateMany({
          where: {
            userId: row.user_id,
            status: { in: [SubscriptionStatus.active, SubscriptionStatus.grace_period] },
          },
          data: { status: SubscriptionStatus.expired },
        });

        const sub = await tx.subscription.create({
          data: {
            userId: row.user_id,
            tier,
            billingCycle,
            provider: BillingProvider.manual_transfer,
            externalSubscriptionId: `MANUAL-${row.id}`,
            status: SubscriptionStatus.active,
            startsAt: now,
            endsAt,
            grantedByAdminId: admin.adminId,
            grantReason: dto.reviewNote ?? `Manual transfer approved (${row.reference_number})`,
          },
        });

        const txn = await tx.paymentTransaction.create({
          data: {
            userId: row.user_id,
            subscriptionId: sub.id,
            provider: BillingProvider.manual_transfer,
            countryCode: row.country_code as CountryCode,
            currencyCode: row.currency_code,
            amount: Number(row.amount),
            discountAmount: Number(row.discount_amount),
            promoCode: row.promo_code,
            status: PaymentTransactionStatus.succeeded,
            externalRef: `MANUAL-${row.id}`,
            rawPayloadJson: {
              manualPaymentRequestId: row.id,
              channelId: row.channel_id,
              referenceNumber: row.reference_number,
              reviewedByAdminId: admin.adminId,
            },
          },
        });

        if (row.promo_code) {
          const promo = await tx.promoCode.findUnique({ where: { code: row.promo_code } });
          if (promo && (promo.maxUses === null || promo.currentUses < promo.maxUses)) {
            await tx.promoCode.update({
              where: { id: promo.id },
              data: { currentUses: { increment: 1 } },
            });
          }
        }

        const updatedReq = await tx.manualPaymentRequest.update({
          where: { id: row.id },
          data: {
            status: ManualPaymentStatus.approved,
            reviewedByAdminId: admin.adminId,
            reviewNote: dto.reviewNote ?? null,
            reviewedAt: now,
            subscriptionId: sub.id,
            transactionId: txn.id,
          },
        });

        const ticketUpdates: Array<{ ticketId: string; messageId: string; content: string }> = [];
        const tierAr = tier === PlanTier.diamond ? 'الماسية' : 'الذهبية';
        const confirmText = `تم التحقق من تحويلك (${row.reference_number}) وتفعيل الباقة ${tierAr} بنجاح حتى ${endsAt.toISOString().slice(0, 10)}.`;

        for (const t of linkedTickets) {
          const sysMsg = await tx.supportMessage.create({
            data: {
              ticketId: t.id,
              senderType: SupportMessageSenderType.system,
              senderAdminId: admin.adminId,
              content: confirmText,
            },
          });
          await tx.supportTicket.update({
            where: { id: t.id },
            data: {
              status: SupportTicketStatus.resolved,
              unreadByUser: { increment: 1 },
              lastMessageAt: now,
            },
          });
          ticketUpdates.push({ ticketId: t.id, messageId: sysMsg.id, content: confirmText });
        }

        await tx.adminAuditLog.create({
          data: {
            adminUserId: admin.adminId,
            action: 'MANUAL_TRANSFER_APPROVED',
            targetType: 'manual_payment_request',
            targetId: row.id,
            metadataJson: {
              userId: row.user_id,
              tier,
              billingCycle,
              amount: Number(row.amount),
              currencyCode: row.currency_code,
              referenceNumber: row.reference_number,
              subscriptionId: sub.id,
              transactionId: txn.id,
            },
            ipAddress: ipAddress ?? null,
          },
        });

        const entitlement = this.entitlements.resolveEffectiveTier(user, sub);
        return {
          decision: 'approved' as const,
          userId: row.user_id,
          request: updatedReq,
          subscription: sub,
          transactionId: txn.id,
          effectiveTier: entitlement.effectiveTier,
          ticketUpdates,
        };
      }

      // REJECTED path
      const updatedReq = await tx.manualPaymentRequest.update({
        where: { id: row.id },
        data: {
          status: ManualPaymentStatus.rejected,
          reviewedByAdminId: admin.adminId,
          reviewNote: dto.reviewNote!,
          reviewedAt: now,
        },
      });

      const ticketUpdates: Array<{ ticketId: string; messageId: string; content: string }> = [];
      const rejectText = `تعذّر اعتماد طلب التحويل (${row.reference_number}). السبب: ${dto.reviewNote}`;

      for (const t of linkedTickets) {
        const sysMsg = await tx.supportMessage.create({
          data: {
            ticketId: t.id,
            senderType: SupportMessageSenderType.system,
            senderAdminId: admin.adminId,
            content: rejectText,
          },
        });
        await tx.supportTicket.update({
          where: { id: t.id },
          data: {
            status: SupportTicketStatus.waiting_user,
            unreadByUser: { increment: 1 },
            lastMessageAt: now,
          },
        });
        ticketUpdates.push({ ticketId: t.id, messageId: sysMsg.id, content: rejectText });
      }

      await tx.adminAuditLog.create({
        data: {
          adminUserId: admin.adminId,
          action: 'MANUAL_TRANSFER_REJECTED',
          targetType: 'manual_payment_request',
          targetId: row.id,
          metadataJson: {
            userId: row.user_id,
            referenceNumber: row.reference_number,
            reviewNote: dto.reviewNote!,
          },
          ipAddress: ipAddress ?? null,
        },
      });

      const activeSub = await tx.subscription.findFirst({
        where: {
          userId: row.user_id,
          status: { in: [SubscriptionStatus.active, SubscriptionStatus.grace_period] },
          endsAt: { gt: now },
        },
        orderBy: { endsAt: 'desc' },
      });
      const entitlement = this.entitlements.resolveEffectiveTier(user, activeSub);

      return {
        decision: 'rejected' as const,
        userId: row.user_id,
        request: updatedReq,
        subscription: null,
        transactionId: null,
        effectiveTier: entitlement.effectiveTier,
        ticketUpdates,
      };
    });

    // Real-time push to the member immediately after DB commit
    this.realtime.emitToUser(result.userId, 'subscription:updated', {
      status: result.decision,
      source: 'manual_transfer',
      manualPaymentRequestId: result.request.id,
      effectiveTier: result.effectiveTier,
      subscriptionId: result.subscription?.id ?? null,
      endsAt: result.subscription?.endsAt ?? null,
      reviewNote: result.request.reviewNote,
    });

    for (const tu of result.ticketUpdates) {
      this.realtime.emitToUser(result.userId, 'support:message.new', {
        ticketId: tu.ticketId,
        messageId: tu.messageId,
        senderType: 'system',
        content: tu.content,
      });
      this.realtime.emitToUser(result.userId, 'support:ticket.updated', {
        ticketId: tu.ticketId,
        status: result.decision === 'approved' ? SupportTicketStatus.resolved : SupportTicketStatus.waiting_user,
      });
    }

    return {
      requestId: result.request.id,
      status: result.request.status,
      reviewNote: result.request.reviewNote,
      reviewedAt: result.request.reviewedAt,
      effectiveTier: result.effectiveTier,
      subscriptionId: result.subscription?.id ?? null,
      transactionId: result.transactionId,
    };
  }

  // ===========================================================================
  // ADMIN: DIRECT SUBSCRIPTION GRANT & REVOKE (REALTIME SOCKET.IO SYNC)
  // ===========================================================================

  async grantUserSubscription(
    admin: AuthenticatedAdmin,
    userId: string,
    dto: AdminGrantSubscriptionDto,
    ipAddress?: string
  ) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, gender: true, selfieVerified: true, idVerified: true, deletedAt: true },
    });
    if (!user || user.deletedAt) {
      throw new NotFoundException('User not found.');
    }

    const now = new Date();
    const endsAt = new Date(now.getTime() + dto.durationDays * MS_PER_DAY);
    const tier = dto.tier === 'diamond' ? PlanTier.diamond : PlanTier.gold;
    const billingCycle =
      dto.durationDays >= 150 ? BillingCycle.six_months : BillingCycle.monthly;

    const sub = await this.prisma.$transaction(async (tx) => {
      await tx.subscription.updateMany({
        where: {
          userId,
          status: { in: [SubscriptionStatus.active, SubscriptionStatus.grace_period] },
        },
        data: { status: SubscriptionStatus.expired },
      });

      const created = await tx.subscription.create({
        data: {
          userId,
          tier,
          billingCycle,
          provider: BillingProvider.grant,
          externalSubscriptionId: `GRANT-${crypto.randomUUID().slice(0, 12)}`,
          status: SubscriptionStatus.active,
          startsAt: now,
          endsAt,
          grantedByAdminId: admin.adminId,
          grantReason: dto.reason,
        },
      });

      return created;
    });

    await this.adminAudit.log({
      adminUserId: admin.adminId,
      action: 'ADMIN_SUBSCRIPTION_GRANTED',
      targetType: 'subscription',
      targetId: sub.id,
      metadata: {
        userId,
        tier: sub.tier,
        durationDays: dto.durationDays,
        endsAt: sub.endsAt.toISOString(),
        reason: dto.reason,
      },
      ipAddress: ipAddress ?? null,
    });

    const entitlement = this.entitlements.resolveEffectiveTier(user, sub);

    this.realtime.emitToUser(userId, 'subscription:updated', {
      status: 'active',
      source: 'admin_grant',
      effectiveTier: entitlement.effectiveTier,
      subscriptionId: sub.id,
      tier: sub.tier,
      endsAt: sub.endsAt,
      reason: dto.reason,
    });

    return {
      granted: true,
      userId,
      effectiveTier: entitlement.effectiveTier,
      isFreeFemalePrivilege: entitlement.isFreeFemalePrivilege,
      subscription: {
        id: sub.id,
        tier: sub.tier,
        billingCycle: sub.billingCycle,
        provider: sub.provider,
        status: sub.status,
        startsAt: sub.startsAt,
        endsAt: sub.endsAt,
        grantedByAdminId: sub.grantedByAdminId,
        grantReason: sub.grantReason,
      },
    };
  }

  async revokeUserSubscription(
    admin: AuthenticatedAdmin,
    userId: string,
    dto: AdminRevokeSubscriptionDto,
    ipAddress?: string
  ) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, gender: true, selfieVerified: true, idVerified: true, deletedAt: true },
    });
    if (!user || user.deletedAt) {
      throw new NotFoundException('User not found.');
    }

    const now = new Date();
    const updatedCount = await this.prisma.subscription.updateMany({
      where: {
        userId,
        status: { in: [SubscriptionStatus.active, SubscriptionStatus.grace_period] },
        endsAt: { gt: now },
      },
      data: {
        status: SubscriptionStatus.cancelled,
        cancelledAt: now,
      },
    });

    await this.adminAudit.log({
      adminUserId: admin.adminId,
      action: 'ADMIN_SUBSCRIPTION_REVOKED',
      targetType: 'user',
      targetId: userId,
      metadata: {
        revokedSubscriptionsCount: updatedCount.count,
        reason: dto.reason,
      },
      ipAddress: ipAddress ?? null,
    });

    // Note: Verified female permanent free privilege is preserved untouched by EntitlementsService
    const entitlement = this.entitlements.resolveEffectiveTier(user, null);

    this.realtime.emitToUser(userId, 'subscription:updated', {
      status: 'revoked',
      source: 'admin_revoke',
      effectiveTier: entitlement.effectiveTier,
      isFreeFemalePrivilege: entitlement.isFreeFemalePrivilege,
      reason: dto.reason,
    });

    return {
      revoked: true,
      revokedCount: updatedCount.count,
      userId,
      effectiveTier: entitlement.effectiveTier,
      isFreeFemalePrivilege: entitlement.isFreeFemalePrivilege,
    };
  }
}
