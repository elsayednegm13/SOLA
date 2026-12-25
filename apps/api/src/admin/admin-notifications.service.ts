import { BadRequestException, Injectable } from '@nestjs/common';
import {
  Gender,
  ManualPaymentStatus,
  ReportStatus,
  SupportMessageSenderType,
  SupportTicketStatus,
  VerificationRequestStatus,
  VerificationRequestType,
} from '@prisma/client';
import type { AdminNotificationCategory } from '@sola/shared';
import { AuthenticatedAdmin } from '../admin-auth/guards/admin-jwt.guard';
import { PrismaService } from '../prisma/prisma.service';
import { buildAdminSupportScopeWhere } from '../support/support.service';

export interface GroupedAdminNotificationItem {
  groupKey: string;
  category: AdminNotificationCategory;
  title: { ar: string; en: string };
  summary: { ar: string; en: string };
  count: number;
  unread: boolean;
  latestActivityAt: string;
  href: string;
  meta?: Record<string, unknown>;
}

@Injectable()
export class AdminNotificationsService {
  constructor(private readonly prisma: PrismaService) {}

  async getNotifications(
    admin: AuthenticatedAdmin,
    category: 'all' | AdminNotificationCategory = 'all'
  ) {
    const perms = new Set(admin.effectivePermissions);
    const canKyc = perms.has('kyc.review');
    const canSupport = perms.has('support.manage');
    const canSafety = perms.has('reports.review');
    const canFinance = perms.has('finance.manage') || perms.has('finance.view');

    const [readRows, kycAgg, safetyAgg, financeAgg, supportTickets] = await Promise.all([
      this.prisma.adminNotificationRead.findMany({
        where: { adminUserId: admin.adminId },
        select: { groupKey: true, lastReadAt: true },
      }),
      canKyc
        ? this.prisma.verificationRequest.aggregate({
            where: {
              type: {
                in: [
                  VerificationRequestType.government_id,
                  VerificationRequestType.live_selfie,
                ],
              },
              status: VerificationRequestStatus.pending,
              // Strict gender isolation: male reviewers NEVER see or count female KYC requests
              ...(admin.gender !== Gender.female ? { user: { gender: Gender.male } } : {}),
            },
            _count: { _all: true },
            _max: { createdAt: true },
          })
        : Promise.resolve(null),
      canSafety
        ? this.prisma.report.aggregate({
            where: {
              status: ReportStatus.open,
              // Strict gender isolation: male reviewers NEVER see or count female-involved reports
              ...(admin.gender !== Gender.female
                ? {
                    reporterGender: Gender.male,
                    reportedUser: { gender: Gender.male },
                  }
                : {}),
            },
            _count: { _all: true },
            _max: { createdAt: true },
          })
        : Promise.resolve(null),
      canFinance
        ? this.prisma.manualPaymentRequest.aggregate({
            where: { status: ManualPaymentStatus.pending },
            _count: { _all: true },
            _max: { createdAt: true },
          })
        : Promise.resolve(null),
      canSupport
        ? this.prisma.supportTicket.findMany({
            where: {
              AND: [
                buildAdminSupportScopeWhere(admin),
                {
                  status: {
                    in: [
                      SupportTicketStatus.open,
                      SupportTicketStatus.in_progress,
                      SupportTicketStatus.waiting_user,
                    ],
                  },
                },
              ],
            },
            orderBy: { lastMessageAt: 'desc' },
            take: 50,
            select: {
              id: true,
              ticketNumber: true,
              subject: true,
              category: true,
              priority: true,
              status: true,
              unreadByAdmin: true,
              lastMessageAt: true,
              messages: {
                orderBy: { createdAt: 'desc' },
                take: 30,
                select: {
                  senderType: true,
                  createdAt: true,
                },
              },
            },
          })
        : Promise.resolve([]),
    ]);

    const readMap = new Map(readRows.map((r) => [r.groupKey, r.lastReadAt]));
    const isUnread = (groupKey: string, latestAt: Date): boolean => {
      const lastRead = readMap.get(groupKey);
      if (!lastRead) return true;
      return latestAt.getTime() > lastRead.getTime();
    };

    const allItems: GroupedAdminNotificationItem[] = [];

    // 1. KYC Grouped Card (single card, zero PII, strictly gender-isolated)
    if (kycAgg && kycAgg._count._all > 0 && kycAgg._max.createdAt) {
      const groupKey = 'kyc:pending';
      const count = kycAgg._count._all;
      const latest = kycAgg._max.createdAt;
      allItems.push({
        groupKey,
        category: 'kyc',
        title: {
          ar: `طلبات توثيق هوية معلّقة (${count})`,
          en: `Pending KYC verifications (${count})`,
        },
        summary: {
          ar: `يوجد ${count} طلب توثيق بانتظار المراجعة ضمن نطاق صلاحيتك.`,
          en: `${count} verification request(s) awaiting review in your scope.`,
        },
        count,
        unread: isUnread(groupKey, latest),
        latestActivityAt: latest.toISOString(),
        href: '/kyc',
      });
    }

    // 2. Support Tickets (one grouped card per active ticket with user replies newer than last admin reply)
    for (const ticket of supportTickets) {
      const latestAdminMsg = ticket.messages.find(
        (m) => m.senderType === SupportMessageSenderType.admin
      );
      const lastAdminMs = latestAdminMsg ? latestAdminMsg.createdAt.getTime() : 0;
      const newerUserMsgs = ticket.messages.filter(
        (m) =>
          m.senderType === SupportMessageSenderType.user &&
          m.createdAt.getTime() > lastAdminMs
      );

      if (newerUserMsgs.length === 0) continue;

      const latestUserAt = newerUserMsgs[0]?.createdAt ?? ticket.lastMessageAt;
      const count = Math.max(newerUserMsgs.length, ticket.unreadByAdmin || 0);
      const groupKey = `support:ticket:${ticket.id}`;

      allItems.push({
        groupKey,
        category: 'support',
        title: {
          ar: `تذكرة ${ticket.ticketNumber} (${count} ${count === 1 ? 'رسالة جديدة' : 'رسائل جديدة'})`,
          en: `Ticket ${ticket.ticketNumber} (${count} new ${count === 1 ? 'message' : 'messages'})`,
        },
        summary: {
          ar: ticket.subject,
          en: ticket.subject,
        },
        count,
        unread: isUnread(groupKey, latestUserAt),
        latestActivityAt: latestUserAt.toISOString(),
        href: `/support?ticketId=${ticket.id}`,
        meta: {
          ticketId: ticket.id,
          ticketNumber: ticket.ticketNumber,
          priority: ticket.priority,
          status: ticket.status,
          ticketCategory: ticket.category,
        },
      });
    }

    // 3. Safety Open Reports Grouped Card (single card, gender-isolated)
    if (safetyAgg && safetyAgg._count._all > 0 && safetyAgg._max.createdAt) {
      const groupKey = 'safety:reports:open';
      const count = safetyAgg._count._all;
      const latest = safetyAgg._max.createdAt;
      allItems.push({
        groupKey,
        category: 'safety',
        title: {
          ar: `بلاغات أمان مفتوحة (${count})`,
          en: `Open safety reports (${count})`,
        },
        summary: {
          ar: `يوجد ${count} بلاغ مفتوح يتطلب المراجعة واتخاذ إجراء.`,
          en: `${count} open safety report(s) requiring moderation review.`,
        },
        count,
        unread: isUnread(groupKey, latest),
        latestActivityAt: latest.toISOString(),
        href: '/reports',
      });
    }

    // 4. Finance Pending Manual Transfers Grouped Card (single card)
    if (financeAgg && financeAgg._count._all > 0 && financeAgg._max.createdAt) {
      const groupKey = 'finance:transfers:pending';
      const count = financeAgg._count._all;
      const latest = financeAgg._max.createdAt;
      allItems.push({
        groupKey,
        category: 'finance',
        title: {
          ar: `تحويلات مالية بانتظار الاعتماد (${count})`,
          en: `Pending manual transfers (${count})`,
        },
        summary: {
          ar: `يوجد ${count} طلب تحويل لحظي بانتظار المراجعة وتفعيل الباقة.`,
          en: `${count} manual payment transfer(s) awaiting financial review.`,
        },
        count,
        unread: isUnread(groupKey, latest),
        latestActivityAt: latest.toISOString(),
        href: '/finance',
      });
    }

    // Sort: unread first, then newest activity first
    allItems.sort((a, b) => {
      if (a.unread !== b.unread) return a.unread ? -1 : 1;
      return new Date(b.latestActivityAt).getTime() - new Date(a.latestActivityAt).getTime();
    });

    const countsByCategory: Record<AdminNotificationCategory, number> = {
      support: 0,
      kyc: 0,
      safety: 0,
      finance: 0,
    };
    let unreadTotal = 0;

    for (const item of allItems) {
      if (item.unread) {
        countsByCategory[item.category] += 1;
        unreadTotal += 1;
      }
    }

    const filteredItems =
      category === 'all' ? allItems : allItems.filter((item) => item.category === category);

    return {
      unreadTotal,
      countsByCategory,
      items: filteredItems,
    };
  }

  async markRead(
    admin: AuthenticatedAdmin,
    params: { groupKey?: string; markAll?: boolean }
  ) {
    const now = new Date();

    if (params.markAll) {
      const current = await this.getNotifications(admin, 'all');
      const keys = new Set<string>(current.items.map((i) => i.groupKey));
      if (keys.size > 0) {
        await this.prisma.$transaction(
          Array.from(keys).map((groupKey) =>
            this.prisma.adminNotificationRead.upsert({
              where: {
                adminUserId_groupKey: {
                  adminUserId: admin.adminId,
                  groupKey,
                },
              },
              update: { lastReadAt: now },
              create: {
                adminUserId: admin.adminId,
                groupKey,
                lastReadAt: now,
              },
            })
          )
        );
      }

      return {
        ok: true,
        markedCount: keys.size,
        readAt: now.toISOString(),
      };
    }

    const cleanKey = params.groupKey?.trim();
    if (!cleanKey) {
      throw new BadRequestException('Either groupKey or markAll=true must be provided.');
    }

    await this.prisma.adminNotificationRead.upsert({
      where: {
        adminUserId_groupKey: {
          adminUserId: admin.adminId,
          groupKey: cleanKey,
        },
      },
      update: { lastReadAt: now },
      create: {
        adminUserId: admin.adminId,
        groupKey: cleanKey,
        lastReadAt: now,
      },
    });

    return {
      ok: true,
      markedCount: 1,
      groupKey: cleanKey,
      readAt: now.toISOString(),
    };
  }
}
