import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AdminRole,
  Gender,
  ManualPaymentStatus,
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
import { ManualTransfersService } from '../billing/manual-transfers.service';
import { EntitlementsService } from '../common/entitlements/entitlements.service';
import { generateUniqueTicketNumber } from '../common/utils/billing-support.util';
import { PrismaService } from '../prisma/prisma.service';
import { RealtimeService } from '../realtime/realtime.service';
import { MediaProcessorService } from '../storage/media-processor.service';
import { StorageService } from '../storage/storage.service';
import {
  AdminActivateFromTicketDto,
  AdminSupportTicketsQueryDto,
  AdminUpdateSupportStatusDto,
  CreateSupportMessageDto,
  CreateSupportTicketDto,
} from './dto/support.dto';

export function buildAdminSupportScopeWhere(
  admin: Pick<AuthenticatedAdmin, 'role' | 'gender'> & {
    effectivePermissions?: readonly string[];
  }
): Prisma.SupportTicketWhereInput {
  const perms = admin.effectivePermissions;
  const hasSupportPerm = perms ? perms.includes('support.manage') : admin.role !== AdminRole.kyc_officer;
  if (admin.role !== AdminRole.super_admin && !hasSupportPerm) {
    return { id: '__forbidden__' };
  }

  if (admin.role === AdminRole.super_admin || admin.role === AdminRole.support_agent) {
    return {};
  }

  const hasFinancePerm = perms
    ? perms.includes('finance.view') || perms.includes('finance.manage')
    : admin.role === AdminRole.finance_manager;

  if (admin.role === AdminRole.finance_manager) {
    return { category: SupportTicketCategory.billing_activation };
  }

  if (admin.role === AdminRole.female_moderator) {
    return hasFinancePerm ? {} : { category: { not: SupportTicketCategory.billing_activation } };
  }

  if (admin.role === AdminRole.male_moderator || admin.role === AdminRole.kyc_officer) {
    const clauses: Prisma.SupportTicketWhereInput[] = [];
    if (!hasFinancePerm) {
      clauses.push({ category: { not: SupportTicketCategory.billing_activation } });
    }
    if (admin.gender !== Gender.female) {
      clauses.push({
        NOT: {
          AND: [
            { category: SupportTicketCategory.safety_privacy },
            { user: { gender: Gender.female } },
          ],
        },
      });
    }
    return clauses.length === 0 ? {} : clauses.length === 1 ? clauses[0] : { AND: clauses };
  }

  return { id: '__forbidden__' };
}

@Injectable()
export class SupportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly mediaProcessor: MediaProcessorService,
    private readonly storage: StorageService,
    private readonly entitlements: EntitlementsService,
    private readonly adminAudit: AdminAuditService,
    private readonly realtime: RealtimeService,
    private readonly manualTransfers: ManualTransfersService
  ) {}

  private assertAdminTicketAccess(
    admin: AuthenticatedAdmin,
    ticket: {
      category: SupportTicketCategory;
      user: { gender: Gender | null };
    }
  ): void {
    if (admin.role === AdminRole.super_admin || admin.role === AdminRole.support_agent) {
      return;
    }

    if (admin.role === AdminRole.finance_manager) {
      if (ticket.category !== SupportTicketCategory.billing_activation) {
        throw new ForbiddenException({
          statusCode: 403,
          error: 'FINANCE_CATEGORY_ONLY',
          message: 'Finance managers may only access billing_activation support tickets.',
        });
      }
      return;
    }

    if (
      admin.role === AdminRole.female_moderator ||
      admin.role === AdminRole.male_moderator ||
      admin.role === AdminRole.kyc_officer
    ) {
      const hasFinancePerm =
        admin.effectivePermissions.includes('finance.view') ||
        admin.effectivePermissions.includes('finance.manage');
      if (!hasFinancePerm && ticket.category === SupportTicketCategory.billing_activation) {
        throw new ForbiddenException({
          statusCode: 403,
          error: 'MODERATOR_CATEGORY_FORBIDDEN',
          message: 'Moderators cannot access billing_activation support tickets.',
        });
      }

      if (
        admin.gender !== Gender.female &&
        ticket.category === SupportTicketCategory.safety_privacy &&
        ticket.user.gender === Gender.female
      ) {
        throw new ForbiddenException({
          statusCode: 403,
          error: 'FEMALE_MODERATOR_REQUIRED',
          message: {
            ar: 'تذاكر الأمان والخصوصية الخاصة بالفتيات محصورة حصرياً بالمشرفات النسائيات.',
            en: 'Female safety and privacy tickets are strictly restricted to female moderators.',
          },
        });
      }
      return;
    }

    throw new ForbiddenException({
      statusCode: 403,
      error: 'SUPPORT_ACCESS_DENIED',
      message: 'Your admin role does not have access to support tickets.',
    });
  }

  private async uploadAttachment(
    ticketId: string,
    messageId: string,
    file: Express.Multer.File
  ): Promise<string> {
    const processed = await this.mediaProcessor.processKycImage(file.buffer);
    const key = `support/${ticketId}/${messageId}.${processed.ext}`;
    await this.storage.putObject({
      bucket: this.storage.bucketPrivateMedia,
      key,
      body: processed.buffer,
      contentType: processed.contentType,
      cacheControl: 'private, no-store',
    });
    return key;
  }

  private async signPrivateKey(key: string | null | undefined): Promise<string | null> {
    if (!key) return null;
    return this.storage.getSignedReadUrl(
      this.storage.bucketPrivateMedia,
      key,
      this.storage.defaultSignedUrlTtlSeconds
    );
  }

  // ===========================================================================
  // USER SUPPORT TICKETS
  // ===========================================================================

  async createTicket(
    userId: string,
    dto: CreateSupportTicketDto,
    file?: Express.Multer.File
  ) {
    if (dto.manualPaymentRequestId) {
      const mpr = await this.prisma.manualPaymentRequest.findUnique({
        where: { id: dto.manualPaymentRequestId },
        select: { id: true, userId: true },
      });
      if (!mpr) {
        throw new NotFoundException('Linked manual payment request not found.');
      }
      if (mpr.userId !== userId) {
        throw new ForbiddenException({
          statusCode: 403,
          error: 'FORBIDDEN',
          message: 'You cannot link another user manual payment request.',
        });
      }
    }

    const ticketId = crypto.randomUUID();
    const messageId = crypto.randomUUID();
    let attachmentObjectKey: string | null = null;

    if (file) {
      attachmentObjectKey = await this.uploadAttachment(ticketId, messageId, file);
    }

    try {
      const priority =
        dto.priority ??
        (dto.category === SupportTicketCategory.billing_activation ||
        dto.category === SupportTicketCategory.safety_privacy
          ? SupportTicketPriority.high
          : SupportTicketPriority.normal);

      const now = new Date();
      const created = await this.prisma.$transaction(async (tx) => {
        const ticketNumber = await generateUniqueTicketNumber(tx);
        const ticket = await tx.supportTicket.create({
          data: {
            id: ticketId,
            ticketNumber,
            userId,
            category: dto.category,
            priority,
            status: SupportTicketStatus.open,
            subject: dto.subject,
            manualPaymentRequestId: dto.manualPaymentRequestId ?? null,
            unreadByAdmin: 1,
            unreadByUser: 0,
            lastMessageAt: now,
          },
        });

        const firstMsg = await tx.supportMessage.create({
          data: {
            id: messageId,
            ticketId: ticket.id,
            senderType: SupportMessageSenderType.user,
            senderUserId: userId,
            content: dto.message,
            attachmentObjectKey,
          },
        });

        return { ticket, firstMsg };
      });

      const attachmentUrl = await this.signPrivateKey(created.firstMsg.attachmentObjectKey);

      return {
        id: created.ticket.id,
        ticketNumber: created.ticket.ticketNumber,
        category: created.ticket.category,
        priority: created.ticket.priority,
        status: created.ticket.status,
        subject: created.ticket.subject,
        manualPaymentRequestId: created.ticket.manualPaymentRequestId,
        unreadByUser: created.ticket.unreadByUser,
        lastMessageAt: created.ticket.lastMessageAt,
        createdAt: created.ticket.createdAt,
        firstMessage: {
          id: created.firstMsg.id,
          senderType: created.firstMsg.senderType,
          content: created.firstMsg.content,
          attachmentUrl,
          createdAt: created.firstMsg.createdAt,
        },
      };
    } catch (error) {
      if (attachmentObjectKey) {
        await this.storage
          .deleteObject(this.storage.bucketPrivateMedia, attachmentObjectKey)
          .catch(() => {});
      }
      throw error;
    }
  }

  async listMyTickets(userId: string) {
    const rows = await this.prisma.supportTicket.findMany({
      where: { userId },
      orderBy: { lastMessageAt: 'desc' },
      include: {
        manualPaymentRequest: {
          select: {
            id: true,
            status: true,
            tier: true,
            billingCycle: true,
            amount: true,
            currencyCode: true,
            referenceNumber: true,
          },
        },
        messages: {
          orderBy: { createdAt: 'desc' },
          take: 1,
          select: { content: true, senderType: true, createdAt: true },
        },
        _count: { select: { messages: true } },
      },
    });

    return {
      tickets: rows.map((t) => ({
        id: t.id,
        ticketNumber: t.ticketNumber,
        category: t.category,
        priority: t.priority,
        status: t.status,
        subject: t.subject,
        unreadByUser: t.unreadByUser,
        messageCount: t._count.messages,
        lastMessage: t.messages[0] ?? null,
        manualPaymentRequest: t.manualPaymentRequest
          ? {
              ...t.manualPaymentRequest,
              amount: Number(t.manualPaymentRequest.amount),
            }
          : null,
        lastMessageAt: t.lastMessageAt,
        closedAt: t.closedAt,
        createdAt: t.createdAt,
      })),
    };
  }

  async getMyTicketDetails(userId: string, ticketId: string) {
    const ticket = await this.prisma.supportTicket.findUnique({
      where: { id: ticketId },
      include: {
        manualPaymentRequest: {
          include: {
            channel: { select: { code: true, nameAr: true, nameEn: true } },
          },
        },
        messages: {
          orderBy: { createdAt: 'asc' },
          include: {
            senderAdmin: { select: { fullName: true, role: true } },
          },
        },
      },
    });

    if (!ticket) {
      throw new NotFoundException('Support ticket not found.');
    }

    if (ticket.userId !== userId) {
      throw new ForbiddenException({
        statusCode: 403,
        error: 'NOT_TICKET_OWNER',
        message: 'You do not have permission to access this support ticket.',
      });
    }

    if (ticket.unreadByUser > 0) {
      await this.prisma.supportTicket.update({
        where: { id: ticket.id },
        data: { unreadByUser: 0 },
      });
    }

    const messages = await Promise.all(
      ticket.messages.map(async (m) => ({
        id: m.id,
        senderType: m.senderType,
        senderName:
          m.senderType === SupportMessageSenderType.admin
            ? m.senderAdmin?.fullName ?? 'فريق دعم سولا'
            : null,
        content: m.content,
        attachmentUrl: await this.signPrivateKey(m.attachmentObjectKey),
        createdAt: m.createdAt,
      }))
    );

    const linkedManualTransfer = ticket.manualPaymentRequest
      ? {
          id: ticket.manualPaymentRequest.id,
          status: ticket.manualPaymentRequest.status,
          tier: ticket.manualPaymentRequest.tier,
          billingCycle: ticket.manualPaymentRequest.billingCycle,
          amount: Number(ticket.manualPaymentRequest.amount),
          currencyCode: ticket.manualPaymentRequest.currencyCode,
          referenceNumber: ticket.manualPaymentRequest.referenceNumber,
          reviewNote: ticket.manualPaymentRequest.reviewNote,
          channel: {
            code: ticket.manualPaymentRequest.channel.code,
            name: {
              ar: ticket.manualPaymentRequest.channel.nameAr,
              en: ticket.manualPaymentRequest.channel.nameEn,
            },
          },
          receiptUrl: await this.signPrivateKey(ticket.manualPaymentRequest.receiptObjectKey),
        }
      : null;

    return {
      id: ticket.id,
      ticketNumber: ticket.ticketNumber,
      category: ticket.category,
      priority: ticket.priority,
      status: ticket.status,
      subject: ticket.subject,
      unreadByUser: 0,
      lastMessageAt: ticket.lastMessageAt,
      closedAt: ticket.closedAt,
      createdAt: ticket.createdAt,
      manualPaymentRequest: linkedManualTransfer,
      messages,
    };
  }

  async replyAsUser(
    userId: string,
    ticketId: string,
    dto: CreateSupportMessageDto,
    file?: Express.Multer.File
  ) {
    const ticket = await this.prisma.supportTicket.findUnique({
      where: { id: ticketId },
      select: { id: true, userId: true, status: true, ticketNumber: true },
    });

    if (!ticket) {
      throw new NotFoundException('Support ticket not found.');
    }

    if (ticket.userId !== userId) {
      throw new ForbiddenException({
        statusCode: 403,
        error: 'NOT_TICKET_OWNER',
        message: 'You do not have permission to reply to this support ticket.',
      });
    }

    if (ticket.status === SupportTicketStatus.closed) {
      throw new ConflictException({
        statusCode: 409,
        error: 'TICKET_CLOSED',
        message: {
          ar: 'هذه التذكرة مغلقة ولا يمكن إرسال ردود جديدة عليها.',
          en: 'This support ticket is closed and can no longer receive replies.',
        },
      });
    }

    const messageId = crypto.randomUUID();
    let attachmentObjectKey: string | null = null;
    if (file) {
      attachmentObjectKey = await this.uploadAttachment(ticketId, messageId, file);
    }

    try {
      const now = new Date();
      const nextStatus =
        ticket.status === SupportTicketStatus.waiting_user ||
        ticket.status === SupportTicketStatus.resolved
          ? SupportTicketStatus.open
          : ticket.status;

      const msg = await this.prisma.$transaction(async (tx) => {
        const created = await tx.supportMessage.create({
          data: {
            id: messageId,
            ticketId,
            senderType: SupportMessageSenderType.user,
            senderUserId: userId,
            content: dto.content,
            attachmentObjectKey,
          },
        });

        await tx.supportTicket.update({
          where: { id: ticketId },
          data: {
            status: nextStatus,
            unreadByAdmin: { increment: 1 },
            lastMessageAt: now,
          },
        });

        return created;
      });

      return {
        id: msg.id,
        ticketId,
        ticketStatus: nextStatus,
        senderType: msg.senderType,
        content: msg.content,
        attachmentUrl: await this.signPrivateKey(msg.attachmentObjectKey),
        createdAt: msg.createdAt,
      };
    } catch (error) {
      if (attachmentObjectKey) {
        await this.storage
          .deleteObject(this.storage.bucketPrivateMedia, attachmentObjectKey)
          .catch(() => {});
      }
      throw error;
    }
  }

  // ===========================================================================
  // ADMIN SUPPORT QUEUE, STRICT RBAC & ONE-CLICK SUBSCRIPTION ACTIVATION
  // ===========================================================================

  async listAdminTickets(admin: AuthenticatedAdmin, query: AdminSupportTicketsQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const scopeWhere = buildAdminSupportScopeWhere(admin);

    const filters: Prisma.SupportTicketWhereInput[] = [scopeWhere];
    if (query.status) filters.push({ status: query.status });
    if (query.category) filters.push({ category: query.category });
    if (query.countryCode) filters.push({ user: { countryCode: query.countryCode } });
    if (query.search) {
      filters.push({
        OR: [
          { ticketNumber: { contains: query.search, mode: 'insensitive' } },
          { subject: { contains: query.search, mode: 'insensitive' } },
          { user: { profile: { firstName: { contains: query.search, mode: 'insensitive' } } } },
        ],
      });
    }

    const where: Prisma.SupportTicketWhereInput = { AND: filters };

    const [total, rows, openCount, inProgressCount, waitingUserCount] = await Promise.all([
      this.prisma.supportTicket.count({ where }),
      this.prisma.supportTicket.findMany({
        where,
        orderBy: [{ unreadByAdmin: 'desc' }, { lastMessageAt: 'desc' }],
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
          assignedAdmin: { select: { id: true, fullName: true, role: true } },
          manualPaymentRequest: {
            select: {
              id: true,
              status: true,
              tier: true,
              billingCycle: true,
              amount: true,
              currencyCode: true,
              referenceNumber: true,
            },
          },
          _count: { select: { messages: true } },
        },
      }),
      this.prisma.supportTicket.count({
        where: { AND: [scopeWhere, { status: SupportTicketStatus.open }] },
      }),
      this.prisma.supportTicket.count({
        where: { AND: [scopeWhere, { status: SupportTicketStatus.in_progress }] },
      }),
      this.prisma.supportTicket.count({
        where: { AND: [scopeWhere, { status: SupportTicketStatus.waiting_user }] },
      }),
    ]);

    return {
      page,
      limit,
      total,
      summary: {
        openCount,
        inProgressCount,
        waitingUserCount,
        activeTotal: openCount + inProgressCount + waitingUserCount,
      },
      items: rows.map((t) => ({
        id: t.id,
        ticketNumber: t.ticketNumber,
        category: t.category,
        priority: t.priority,
        status: t.status,
        subject: t.subject,
        unreadByAdmin: t.unreadByAdmin,
        messageCount: t._count.messages,
        lastMessageAt: t.lastMessageAt,
        createdAt: t.createdAt,
        assignedAdmin: t.assignedAdmin,
        user: {
          id: t.user.id,
          firstName: t.user.profile?.firstName ?? null,
          gender: t.user.gender,
          countryCode: t.user.countryCode,
          selfieVerified: t.user.selfieVerified,
          idVerified: t.user.idVerified,
        },
        manualPaymentRequest: t.manualPaymentRequest
          ? {
              ...t.manualPaymentRequest,
              amount: Number(t.manualPaymentRequest.amount),
            }
          : null,
      })),
    };
  }

  async getAdminTicketDetails(admin: AuthenticatedAdmin, ticketId: string) {
    const ticket = await this.prisma.supportTicket.findUnique({
      where: { id: ticketId },
      include: {
        user: {
          select: {
            id: true,
            gender: true,
            countryCode: true,
            status: true,
            selfieVerified: true,
            idVerified: true,
            idStatus: true,
            createdAt: true,
            profile: { select: { firstName: true, cityCode: true } },
          },
        },
        assignedAdmin: { select: { id: true, fullName: true, email: true, role: true } },
        manualPaymentRequest: {
          include: {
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
          },
        },
        messages: {
          orderBy: { createdAt: 'asc' },
          include: {
            senderAdmin: { select: { id: true, fullName: true, role: true } },
          },
        },
      },
    });

    if (!ticket) {
      throw new NotFoundException('Support ticket not found.');
    }

    this.assertAdminTicketAccess(admin, ticket);

    const now = new Date();
    const [activeSub] = await Promise.all([
      this.prisma.subscription.findFirst({
        where: {
          userId: ticket.userId,
          status: { in: [SubscriptionStatus.active, SubscriptionStatus.grace_period] },
          endsAt: { gt: now },
        },
        orderBy: { endsAt: 'desc' },
      }),
      ticket.unreadByAdmin > 0
        ? this.prisma.supportTicket.update({
            where: { id: ticket.id },
            data: { unreadByAdmin: 0 },
          })
        : Promise.resolve(null),
    ]);

    const entitlement = this.entitlements.resolveEffectiveTier(ticket.user, activeSub);

    const messages = await Promise.all(
      ticket.messages.map(async (m) => ({
        id: m.id,
        senderType: m.senderType,
        senderAdmin: m.senderAdmin,
        content: m.content,
        attachmentUrl: await this.signPrivateKey(m.attachmentObjectKey),
        createdAt: m.createdAt,
      }))
    );

    const manualPaymentRequest = ticket.manualPaymentRequest
      ? {
          id: ticket.manualPaymentRequest.id,
          status: ticket.manualPaymentRequest.status,
          tier: ticket.manualPaymentRequest.tier,
          billingCycle: ticket.manualPaymentRequest.billingCycle,
          amount: Number(ticket.manualPaymentRequest.amount),
          discountAmount: Number(ticket.manualPaymentRequest.discountAmount),
          currencyCode: ticket.manualPaymentRequest.currencyCode,
          promoCode: ticket.manualPaymentRequest.promoCode,
          referenceNumber: ticket.manualPaymentRequest.referenceNumber,
          senderNote: ticket.manualPaymentRequest.senderNote,
          reviewNote: ticket.manualPaymentRequest.reviewNote,
          reviewedAt: ticket.manualPaymentRequest.reviewedAt,
          channel: ticket.manualPaymentRequest.channel,
          receiptUrl: await this.signPrivateKey(ticket.manualPaymentRequest.receiptObjectKey),
          createdAt: ticket.manualPaymentRequest.createdAt,
        }
      : null;

    return {
      id: ticket.id,
      ticketNumber: ticket.ticketNumber,
      category: ticket.category,
      priority: ticket.priority,
      status: ticket.status,
      subject: ticket.subject,
      unreadByAdmin: 0,
      unreadByUser: ticket.unreadByUser,
      lastMessageAt: ticket.lastMessageAt,
      closedAt: ticket.closedAt,
      createdAt: ticket.createdAt,
      assignedAdmin: ticket.assignedAdmin,
      // Safe non-PII user context (zero phone / zero Wali phone / zero original profile photos)
      userContext: {
        id: ticket.user.id,
        firstName: ticket.user.profile?.firstName ?? null,
        cityCode: ticket.user.profile?.cityCode ?? null,
        gender: ticket.user.gender,
        countryCode: ticket.user.countryCode,
        accountStatus: ticket.user.status,
        selfieVerified: ticket.user.selfieVerified,
        idVerified: ticket.user.idVerified,
        idStatus: ticket.user.idStatus,
        effectiveTier: entitlement.effectiveTier,
        isFreeFemalePrivilege: entitlement.isFreeFemalePrivilege,
        activeSubscription: activeSub
          ? {
              id: activeSub.id,
              tier: activeSub.tier,
              billingCycle: activeSub.billingCycle,
              provider: activeSub.provider,
              status: activeSub.status,
              endsAt: activeSub.endsAt,
            }
          : null,
        createdAt: ticket.user.createdAt,
      },
      manualPaymentRequest,
      messages,
    };
  }

  async replyAsAdmin(
    admin: AuthenticatedAdmin,
    ticketId: string,
    dto: CreateSupportMessageDto,
    file?: Express.Multer.File,
    ipAddress?: string
  ) {
    const ticket = await this.prisma.supportTicket.findUnique({
      where: { id: ticketId },
      include: { user: { select: { id: true, gender: true } } },
    });

    if (!ticket) {
      throw new NotFoundException('Support ticket not found.');
    }

    this.assertAdminTicketAccess(admin, ticket);

    if (ticket.status === SupportTicketStatus.closed) {
      throw new ConflictException({
        statusCode: 409,
        error: 'TICKET_CLOSED',
        message: 'Cannot reply to a closed support ticket.',
      });
    }

    const messageId = crypto.randomUUID();
    let attachmentObjectKey: string | null = null;
    if (file) {
      attachmentObjectKey = await this.uploadAttachment(ticketId, messageId, file);
    }

    try {
      const now = new Date();
      const nextStatus =
        ticket.status === SupportTicketStatus.open
          ? SupportTicketStatus.waiting_user
          : ticket.status;

      const msg = await this.prisma.$transaction(async (tx) => {
        const created = await tx.supportMessage.create({
          data: {
            id: messageId,
            ticketId,
            senderType: SupportMessageSenderType.admin,
            senderAdminId: admin.adminId,
            content: dto.content,
            attachmentObjectKey,
          },
        });

        await tx.supportTicket.update({
          where: { id: ticketId },
          data: {
            status: nextStatus,
            assignedAdminId: ticket.assignedAdminId ?? admin.adminId,
            unreadByUser: { increment: 1 },
            unreadByAdmin: 0,
            lastMessageAt: now,
          },
        });

        return created;
      });

      await this.adminAudit.log({
        adminUserId: admin.adminId,
        action: 'SUPPORT_TICKET_REPLIED',
        targetType: 'support_ticket',
        targetId: ticketId,
        metadata: {
          ticketNumber: ticket.ticketNumber,
          messageId: msg.id,
          nextStatus,
        },
        ipAddress: ipAddress ?? null,
      });

      const attachmentUrl = await this.signPrivateKey(msg.attachmentObjectKey);

      this.realtime.emitToUser(ticket.userId, 'support:message.new', {
        ticketId: ticket.id,
        ticketNumber: ticket.ticketNumber,
        messageId: msg.id,
        senderType: 'admin',
        adminName: admin.fullName,
        content: msg.content,
        attachmentUrl,
        createdAt: msg.createdAt,
      });

      this.realtime.emitToUser(ticket.userId, 'support:ticket.updated', {
        ticketId: ticket.id,
        ticketNumber: ticket.ticketNumber,
        status: nextStatus,
      });

      return {
        id: msg.id,
        ticketId: ticket.id,
        ticketNumber: ticket.ticketNumber,
        ticketStatus: nextStatus,
        senderType: msg.senderType,
        content: msg.content,
        attachmentUrl,
        createdAt: msg.createdAt,
      };
    } catch (error) {
      if (attachmentObjectKey) {
        await this.storage
          .deleteObject(this.storage.bucketPrivateMedia, attachmentObjectKey)
          .catch(() => {});
      }
      throw error;
    }
  }

  async updateTicketStatus(
    admin: AuthenticatedAdmin,
    ticketId: string,
    dto: AdminUpdateSupportStatusDto,
    ipAddress?: string
  ) {
    const ticket = await this.prisma.supportTicket.findUnique({
      where: { id: ticketId },
      include: { user: { select: { id: true, gender: true } } },
    });

    if (!ticket) {
      throw new NotFoundException('Support ticket not found.');
    }

    this.assertAdminTicketAccess(admin, ticket);

    if (dto.assignedAdminId) {
      const targetAdmin = await this.prisma.adminUser.findUnique({
        where: { id: dto.assignedAdminId },
        select: { id: true, isActive: true },
      });
      if (!targetAdmin || !targetAdmin.isActive) {
        throw new BadRequestException('Assigned admin user not found or inactive.');
      }
    }

    const now = new Date();
    const updated = await this.prisma.supportTicket.update({
      where: { id: ticketId },
      data: {
        status: dto.status,
        ...(dto.priority !== undefined ? { priority: dto.priority } : {}),
        ...(dto.assignedAdminId !== undefined ? { assignedAdminId: dto.assignedAdminId } : {}),
        closedAt: dto.status === SupportTicketStatus.closed ? now : null,
      },
    });

    await this.adminAudit.log({
      adminUserId: admin.adminId,
      action: 'SUPPORT_TICKET_STATUS_UPDATED',
      targetType: 'support_ticket',
      targetId: ticketId,
      metadata: {
        ticketNumber: ticket.ticketNumber,
        previousStatus: ticket.status,
        newStatus: updated.status,
        priority: updated.priority,
        assignedAdminId: updated.assignedAdminId,
      },
      ipAddress: ipAddress ?? null,
    });

    this.realtime.emitToUser(ticket.userId, 'support:ticket.updated', {
      ticketId: updated.id,
      ticketNumber: updated.ticketNumber,
      status: updated.status,
      priority: updated.priority,
      closedAt: updated.closedAt,
    });

    return {
      id: updated.id,
      ticketNumber: updated.ticketNumber,
      status: updated.status,
      priority: updated.priority,
      assignedAdminId: updated.assignedAdminId,
      closedAt: updated.closedAt,
      updatedAt: updated.updatedAt,
    };
  }

  async activateSubscriptionFromTicket(
    admin: AuthenticatedAdmin,
    ticketId: string,
    dto: AdminActivateFromTicketDto,
    ipAddress?: string
  ) {
    const ticket = await this.prisma.supportTicket.findUnique({
      where: { id: ticketId },
      include: {
        user: { select: { id: true, gender: true } },
        manualPaymentRequest: true,
      },
    });

    if (!ticket) {
      throw new NotFoundException('Support ticket not found.');
    }

    this.assertAdminTicketAccess(admin, ticket);

    // Path 1: Approve linked pending ManualPaymentRequest atomically (also posts system confirmation & resolves ticket)
    if (
      ticket.manualPaymentRequest &&
      ticket.manualPaymentRequest.status === ManualPaymentStatus.pending
    ) {
      const decisionResult = await this.manualTransfers.decideManualTransfer(
        admin,
        ticket.manualPaymentRequest.id,
        {
          decision: 'approved',
          reviewNote: dto.reason ?? `تم التحقق والتفعيل عبر التذكرة ${ticket.ticketNumber}`,
        },
        ipAddress
      );

      return {
        activated: true,
        mode: 'manual_transfer_approved' as const,
        ticketId: ticket.id,
        ticketNumber: ticket.ticketNumber,
        ...decisionResult,
      };
    }

    // Path 2: Direct admin subscription grant linked to the support ticket
    if (!dto.tier || !dto.durationDays || !dto.reason) {
      throw new BadRequestException({
        statusCode: 400,
        error: 'ACTIVATION_DETAILS_REQUIRED',
        message:
          'tier, durationDays, and reason are required when the ticket has no pending manual transfer request.',
      });
    }

    const grantResult = await this.manualTransfers.grantUserSubscription(
      admin,
      ticket.userId,
      {
        tier: dto.tier,
        durationDays: dto.durationDays,
        reason: `[${ticket.ticketNumber}] ${dto.reason}`,
      },
      ipAddress
    );

    const now = new Date();
    const tierAr = dto.tier === 'diamond' ? 'الماسية' : 'الذهبية';
    const confirmText = `تم تفعيل الباقة ${tierAr} لحسابك لمدة ${dto.durationDays} يوماً عبر تذكرة الدعم (${ticket.ticketNumber}).`;

    const sysMsg = await this.prisma.$transaction(async (tx) => {
      const msg = await tx.supportMessage.create({
        data: {
          ticketId: ticket.id,
          senderType: SupportMessageSenderType.system,
          senderAdminId: admin.adminId,
          content: confirmText,
        },
      });
      await tx.supportTicket.update({
        where: { id: ticket.id },
        data: {
          status: SupportTicketStatus.resolved,
          assignedAdminId: ticket.assignedAdminId ?? admin.adminId,
          unreadByUser: { increment: 1 },
          lastMessageAt: now,
        },
      });
      return msg;
    });

    this.realtime.emitToUser(ticket.userId, 'support:message.new', {
      ticketId: ticket.id,
      ticketNumber: ticket.ticketNumber,
      messageId: sysMsg.id,
      senderType: 'system',
      content: confirmText,
      createdAt: sysMsg.createdAt,
    });

    this.realtime.emitToUser(ticket.userId, 'support:ticket.updated', {
      ticketId: ticket.id,
      ticketNumber: ticket.ticketNumber,
      status: SupportTicketStatus.resolved,
    });

    return {
      activated: true,
      mode: 'direct_grant' as const,
      ticketId: ticket.id,
      ticketNumber: ticket.ticketNumber,
      ...grantResult,
    };
  }
}
