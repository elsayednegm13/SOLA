import { Injectable } from '@nestjs/common';
import {
  ChatStage,
  CityCode as PrismaCityCode,
  Gender,
  ManualPaymentStatus,
  PaymentTransactionStatus,
  ReportStatus,
  SubscriptionStatus,
  SupportTicketStatus,
  UserStatus,
  VerificationRequestStatus,
  VerificationRequestType,
} from '@prisma/client';
import { BUSINESS_RULES, CITY_LOOKUPS, normalizeArabicText } from '@sola/shared';
import { AuthenticatedAdmin } from '../admin-auth/guards/admin-jwt.guard';
import { PrismaService } from '../prisma/prisma.service';
import { buildAdminSupportScopeWhere } from '../support/support.service';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function formatUtcDateKey(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function calcGrowthPct(current: number, previous: number): number {
  if (previous <= 0) {
    return current > 0 ? 100 : 0;
  }
  return Math.round(((current - previous) / previous) * 1000) / 10;
}

@Injectable()
export class AdminDashboardService {
  constructor(private readonly prisma: PrismaService) {}

  private canViewFinance(admin: AuthenticatedAdmin): boolean {
    return (
      admin.effectivePermissions.includes('finance.view') ||
      admin.effectivePermissions.includes('finance.manage')
    );
  }

  private canViewSupport(admin: AuthenticatedAdmin): boolean {
    return admin.effectivePermissions.includes('support.manage');
  }

  async getOverview(admin: AuthenticatedAdmin) {
    const now = new Date();
    const onlineSince = new Date(
      now.getTime() - BUSINESS_RULES.ONLINE_NOW_WINDOW_MINUTES * 60 * 1000
    );
    const isFemaleAdmin = admin.gender === Gender.female;
    const canViewFinance = this.canViewFinance(admin);
    const canViewSupport = this.canViewSupport(admin);
    const supportScopeWhere = buildAdminSupportScopeWhere(admin);

    const [
      totalUsers,
      usersByGenderRows,
      usersByCountryRows,
      selfieVerifiedCount,
      idVerifiedCount,
      suspendedUsersCount,
      bannedUsersCount,
      matchRequestsTotal,
      totalSuperLikes,
      activeBoosts,
      totalBoosts,
      onlineNowUsers,
      convStageRows,
      familyStepUnlockedCount,
      waliContactSharedCount,
      openReportsCount,
      inReviewReportsCount,
      pendingKycCount,
      openSupportTicketsCount,
      activeSubscriptionsCount,
      pendingManualTransfersCount,
      revenueRows,
    ] = await Promise.all([
      this.prisma.user.count({ where: { deletedAt: null } }),
      this.prisma.user.groupBy({
        by: ['gender'],
        where: { deletedAt: null },
        _count: { _all: true },
      }),
      this.prisma.user.groupBy({
        by: ['countryCode'],
        where: { deletedAt: null },
        _count: { _all: true },
      }),
      this.prisma.user.count({ where: { deletedAt: null, selfieVerified: true } }),
      this.prisma.user.count({ where: { deletedAt: null, idVerified: true } }),
      this.prisma.user.count({ where: { status: UserStatus.suspended } }),
      this.prisma.user.count({ where: { status: UserStatus.banned } }),
      this.prisma.matchRequest.count(),
      this.prisma.matchRequest.count({ where: { isSuperLike: true } }),
      this.prisma.profile.count({
        where: { boostedUntil: { gt: now }, user: { deletedAt: null } },
      }),
      this.prisma.profileBoostLog.count(),
      this.prisma.user.count({
        where: { deletedAt: null, lastActiveAt: { gte: onlineSince } },
      }),
      this.prisma.conversation.groupBy({
        by: ['stage'],
        _count: { _all: true },
      }),
      this.prisma.conversation.count({ where: { familyStepUnlockedAt: { not: null } } }),
      this.prisma.conversation.count({ where: { waliContactSharedAt: { not: null } } }),
      // Safety metrics strictly scoped by admin gender so male admins never see female queue counts
      this.prisma.report.count({
        where: {
          status: ReportStatus.open,
          ...(!isFemaleAdmin
            ? { reporterGender: Gender.male, reportedUser: { gender: Gender.male } }
            : {}),
        },
      }),
      this.prisma.report.count({
        where: {
          status: ReportStatus.in_review,
          ...(!isFemaleAdmin
            ? { reporterGender: Gender.male, reportedUser: { gender: Gender.male } }
            : {}),
        },
      }),
      this.prisma.verificationRequest.count({
        where: {
          type: VerificationRequestType.government_id,
          status: VerificationRequestStatus.pending,
          ...(!isFemaleAdmin ? { user: { gender: Gender.male } } : {}),
        },
      }),
      canViewSupport
        ? this.prisma.supportTicket.count({
            where: {
              AND: [
                supportScopeWhere,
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
          })
        : Promise.resolve(0),
      canViewFinance
        ? this.prisma.subscription.count({
            where: {
              status: { in: [SubscriptionStatus.active, SubscriptionStatus.grace_period] },
              endsAt: { gt: now },
            },
          })
        : Promise.resolve(0),
      canViewFinance
        ? this.prisma.manualPaymentRequest.count({
            where: { status: ManualPaymentStatus.pending },
          })
        : Promise.resolve(0),
      canViewFinance
        ? this.prisma.paymentTransaction.groupBy({
            by: ['currencyCode'],
            where: { status: PaymentTransactionStatus.succeeded },
            _sum: { amount: true },
            _count: { _all: true },
          })
        : Promise.resolve([]),
    ]);

    const byGender = { male: 0, female: 0, unset: 0 };
    for (const row of usersByGenderRows) {
      if (row.gender === Gender.male) byGender.male = row._count._all;
      else if (row.gender === Gender.female) byGender.female = row._count._all;
      else byGender.unset = row._count._all;
    }

    const byCountry: Record<string, number> = {};
    for (const row of usersByCountryRows) {
      byCountry[row.countryCode] = row._count._all;
    }

    const stageCounts: Record<string, number> = {};
    for (const row of convStageRows) {
      stageCounts[row.stage] = row._count._all;
    }

    return {
      generatedAt: now,
      users: {
        total: totalUsers,
        byGender,
        byCountry,
        selfieVerified: selfieVerifiedCount,
        idVerified: idVerifiedCount,
        suspended: suspendedUsersCount,
        banned: bannedUsersCount,
      },
      funnel: {
        matchRequestsTotal,
        conversationsIcebreaker: stageCounts[ChatStage.icebreaker] ?? 0,
        conversationsChat: stageCounts[ChatStage.chat] ?? 0,
        conversationsSeriousPending: stageCounts[ChatStage.serious_pending] ?? 0,
        conversationsSeriousConfirmed: stageCounts[ChatStage.serious_confirmed] ?? 0,
        conversationsClosed: stageCounts[ChatStage.closed] ?? 0,
        familyStepUnlocked: familyStepUnlockedCount,
        waliContactShared: waliContactSharedCount,
      },
      engagement: {
        totalSuperLikes,
        activeBoosts,
        totalBoosts,
        onlineNowUsers,
      },
      safety: {
        genderScope: isFemaleAdmin ? 'all_including_female' : 'male_only',
        openReports: openReportsCount,
        inReviewReports: inReviewReportsCount,
        pendingKyc: pendingKycCount,
        openSupportTickets: openSupportTicketsCount,
      },
      support: {
        openSupportTickets: openSupportTicketsCount,
      },
      finance: canViewFinance
        ? {
            activeSubscriptions: activeSubscriptionsCount,
            pendingManualTransfers: pendingManualTransfersCount,
            revenueByCurrency: revenueRows.map((r) => ({
              currencyCode: r.currencyCode,
              totalAmount: Number(r._sum.amount ?? 0),
              transactionCount: r._count._all,
            })),
          }
        : null,
    };
  }

  // ===========================================================================
  // PHASE 11: TIME-SERIES ANALYTICS (7d | 30d | 90d)
  // ===========================================================================

  async getAnalytics(admin: AuthenticatedAdmin, rawRange?: string) {
    const normalizedRange: '7d' | '30d' | '90d' =
      rawRange === '7d' ? '7d' : rawRange === '90d' ? '90d' : '30d';
    const days = normalizedRange === '7d' ? 7 : normalizedRange === '90d' ? 90 : 30;
    const canViewFinance = this.canViewFinance(admin);

    const now = new Date();
    const todayUtcStart = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
    );
    const msPerDay = 24 * 60 * 60 * 1000;
    const currentStart = new Date(todayUtcStart.getTime() - (days - 1) * msPerDay);
    const previousStart = new Date(currentStart.getTime() - days * msPerDay);

    const [signups, matches, verifiedKycs, revenues] = await Promise.all([
      this.prisma.user.findMany({
        where: { deletedAt: null, createdAt: { gte: previousStart } },
        select: { createdAt: true },
      }),
      this.prisma.conversation.findMany({
        where: { createdAt: { gte: previousStart } },
        select: { createdAt: true },
      }),
      this.prisma.verificationRequest.findMany({
        where: {
          type: VerificationRequestType.government_id,
          status: VerificationRequestStatus.verified,
          reviewedAt: { gte: previousStart },
        },
        select: { reviewedAt: true },
      }),
      canViewFinance
        ? this.prisma.paymentTransaction.findMany({
            where: {
              status: PaymentTransactionStatus.succeeded,
              createdAt: { gte: previousStart },
            },
            select: { createdAt: true, amount: true },
          })
        : Promise.resolve([]),
    ]);

    const dayBuckets = new Map<
      string,
      { date: string; signups: number; matches: number; verifiedKyc: number; revenue: number | null }
    >();

    for (let i = 0; i < days; i++) {
      const key = formatUtcDateKey(new Date(currentStart.getTime() + i * msPerDay));
      dayBuckets.set(key, {
        date: key,
        signups: 0,
        matches: 0,
        verifiedKyc: 0,
        revenue: canViewFinance ? 0 : null,
      });
    }

    const totals = {
      signups: 0,
      matches: 0,
      verifiedKyc: 0,
      revenue: canViewFinance ? 0 : null,
    };
    const previousTotals = {
      signups: 0,
      matches: 0,
      verifiedKyc: 0,
      revenue: canViewFinance ? 0 : null,
    };

    for (const row of signups) {
      if (row.createdAt >= currentStart) {
        totals.signups += 1;
        const b = dayBuckets.get(formatUtcDateKey(row.createdAt));
        if (b) b.signups += 1;
      } else {
        previousTotals.signups += 1;
      }
    }

    for (const row of matches) {
      if (row.createdAt >= currentStart) {
        totals.matches += 1;
        const b = dayBuckets.get(formatUtcDateKey(row.createdAt));
        if (b) b.matches += 1;
      } else {
        previousTotals.matches += 1;
      }
    }

    for (const row of verifiedKycs) {
      if (!row.reviewedAt) continue;
      if (row.reviewedAt >= currentStart) {
        totals.verifiedKyc += 1;
        const b = dayBuckets.get(formatUtcDateKey(row.reviewedAt));
        if (b) b.verifiedKyc += 1;
      } else {
        previousTotals.verifiedKyc += 1;
      }
    }

    if (canViewFinance) {
      for (const row of revenues) {
        const amt = Number(row.amount ?? 0);
        if (row.createdAt >= currentStart) {
          totals.revenue = Number(((totals.revenue ?? 0) + amt).toFixed(2));
          const b = dayBuckets.get(formatUtcDateKey(row.createdAt));
          if (b) b.revenue = Number(((b.revenue ?? 0) + amt).toFixed(2));
        } else {
          previousTotals.revenue = Number(((previousTotals.revenue ?? 0) + amt).toFixed(2));
        }
      }
    }

    const series = Array.from(dayBuckets.values());

    return {
      range: normalizedRange,
      days,
      generatedAt: now,
      canViewFinance,
      totals,
      previousTotals,
      growthPct: {
        signups: calcGrowthPct(totals.signups, previousTotals.signups),
        matches: calcGrowthPct(totals.matches, previousTotals.matches),
        verifiedKyc: calcGrowthPct(totals.verifiedKyc, previousTotals.verifiedKyc),
        revenue: canViewFinance
          ? calcGrowthPct(totals.revenue ?? 0, previousTotals.revenue ?? 0)
          : null,
      },
      dailySignups: series.map((s) => ({ date: s.date, count: s.signups })),
      dailyMatches: series.map((s) => ({ date: s.date, count: s.matches })),
      dailyVerifiedKyc: series.map((s) => ({ date: s.date, count: s.verifiedKyc })),
      dailyRevenue: canViewFinance
        ? series.map((s) => ({ date: s.date, amount: s.revenue ?? 0 }))
        : null,
      series,
    };
  }

  // ===========================================================================
  // PHASE 11: LIVE SIDEBAR QUEUES SUMMARY (PERMISSION & GENDER SCOPED)
  // ===========================================================================

  async getQueuesSummary(admin: AuthenticatedAdmin) {
    const isFemaleAdmin = admin.gender === Gender.female;
    const canKyc = admin.effectivePermissions.includes('kyc.review');
    const canReports = admin.effectivePermissions.includes('reports.review');
    const canSupport = this.canViewSupport(admin);
    const canFinance = this.canViewFinance(admin);
    const supportScopeWhere = buildAdminSupportScopeWhere(admin);

    const [pendingKyc, openReports, openSupportTickets, pendingTransfers] = await Promise.all([
      canKyc
        ? this.prisma.verificationRequest.count({
            where: {
              type: VerificationRequestType.government_id,
              status: VerificationRequestStatus.pending,
              ...(!isFemaleAdmin ? { user: { gender: Gender.male } } : {}),
            },
          })
        : Promise.resolve(0),
      canReports
        ? this.prisma.report.count({
            where: {
              status: { in: [ReportStatus.open, ReportStatus.in_review] },
              ...(!isFemaleAdmin
                ? { reporterGender: Gender.male, reportedUser: { gender: Gender.male } }
                : {}),
            },
          })
        : Promise.resolve(0),
      canSupport
        ? this.prisma.supportTicket.count({
            where: {
              AND: [
                supportScopeWhere,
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
          })
        : Promise.resolve(0),
      canFinance
        ? this.prisma.manualPaymentRequest.count({
            where: { status: ManualPaymentStatus.pending },
          })
        : Promise.resolve(0),
    ]);

    return {
      generatedAt: new Date(),
      pendingKyc,
      openReports,
      openSupportTickets,
      pendingTransfers,
    };
  }

  // ===========================================================================
  // PHASE 11: PERMISSION-SCOPED UNIVERSAL CTRL+K COMMAND SEARCH
  // ===========================================================================

  async globalSearch(admin: AuthenticatedAdmin, rawQuery: string) {
    const q = rawQuery.trim();
    if (q.length < 2) {
      return {
        query: q,
        users: [],
        supportTickets: [],
        manualTransfers: [],
      };
    }

    const canUsers = admin.effectivePermissions.includes('users.view');
    const canSupport = this.canViewSupport(admin);
    const canFinance = this.canViewFinance(admin);
    const supportScopeWhere = buildAdminSupportScopeWhere(admin);

    // Resolve any matching city codes via normalized Arabic/English text
    const normQ = normalizeArabicText(q);
    const matchedCityCodes: PrismaCityCode[] = [];
    for (const [code, lookup] of Object.entries(CITY_LOOKUPS)) {
      if (
        normalizeArabicText(lookup.nameAr).includes(normQ) ||
        normalizeArabicText(lookup.nameEn).includes(normQ) ||
        code.toLowerCase().includes(normQ)
      ) {
        matchedCityCodes.push(code as PrismaCityCode);
      }
      if (matchedCityCodes.length >= 20) break;
    }

    const [users, supportTickets, manualTransfers] = await Promise.all([
      canUsers
        ? this.prisma.user.findMany({
            where: {
              deletedAt: null,
              OR: [
                ...(UUID_RE.test(q) ? [{ id: q }] : []),
                { profile: { firstName: { contains: q, mode: 'insensitive' } } },
                ...(matchedCityCodes.length > 0
                  ? [{ profile: { cityCode: { in: matchedCityCodes } } }]
                  : []),
              ],
            },
            orderBy: { createdAt: 'desc' },
            take: 6,
            select: {
              id: true,
              countryCode: true,
              gender: true,
              status: true,
              isDemo: true,
              profile: { select: { firstName: true, age: true, cityCode: true } },
            },
          })
        : Promise.resolve([]),
      canSupport
        ? this.prisma.supportTicket.findMany({
            where: {
              AND: [
                supportScopeWhere,
                {
                  OR: [
                    ...(UUID_RE.test(q) ? [{ id: q }] : []),
                    { ticketNumber: { contains: q, mode: 'insensitive' } },
                    { subject: { contains: q, mode: 'insensitive' } },
                  ],
                },
              ],
            },
            orderBy: { lastMessageAt: 'desc' },
            take: 6,
            select: {
              id: true,
              ticketNumber: true,
              subject: true,
              status: true,
              category: true,
              priority: true,
            },
          })
        : Promise.resolve([]),
      canFinance
        ? this.prisma.manualPaymentRequest.findMany({
            where: {
              OR: [
                ...(UUID_RE.test(q) ? [{ id: q }] : []),
                { referenceNumber: { contains: q, mode: 'insensitive' } },
                { user: { profile: { firstName: { contains: q, mode: 'insensitive' } } } },
              ],
            },
            orderBy: { createdAt: 'desc' },
            take: 6,
            select: {
              id: true,
              referenceNumber: true,
              amount: true,
              currencyCode: true,
              status: true,
              tier: true,
              user: { select: { id: true, profile: { select: { firstName: true } } } },
            },
          })
        : Promise.resolve([]),
    ]);

    return {
      query: q,
      users: users.map((u) => ({
        id: u.id,
        firstName: u.profile?.firstName ?? null,
        age: u.profile?.age ?? null,
        countryCode: u.countryCode,
        cityCode: u.profile?.cityCode ?? null,
        gender: u.gender,
        status: u.status,
        isDemo: u.isDemo,
        href: `/users?search=${encodeURIComponent(u.id)}`,
      })),
      supportTickets: supportTickets.map((t) => ({
        id: t.id,
        ticketNumber: t.ticketNumber,
        subject: t.subject,
        status: t.status,
        category: t.category,
        priority: t.priority,
        href: `/support?ticketId=${encodeURIComponent(t.id)}`,
      })),
      manualTransfers: manualTransfers.map((m) => ({
        id: m.id,
        referenceNumber: m.referenceNumber,
        amount: Number(m.amount),
        currencyCode: m.currencyCode,
        status: m.status,
        tier: m.tier,
        userFirstName: m.user.profile?.firstName ?? null,
        href: `/finance?tab=transfers`,
      })),
    };
  }
}
