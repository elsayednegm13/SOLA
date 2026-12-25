'use client';

import { COUNTRY_CODES, COUNTRY_LOOKUPS } from '@sola/shared';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { useAdminSession } from '@/components/AdminSessionContext';
import { DashboardOverviewSkeleton } from '@/components/AdminSkeletons';
import { AnalyticsCharts } from '@/components/AnalyticsCharts';
import { BoltIcon, NavIcon, RefreshIcon, ShieldLockIcon, StarIcon } from '@/components/Icons';
import {
  Badge,
  ErrorBanner,
  PageHeader,
  StatCard,
} from '@/components/UiPrimitives';
import { adminApi, DashboardAdminApi, formatDateAr } from '@/lib/admin-api';
import { hasAdminPermission } from '@/lib/rbac';
import type {
  AnalyticsRange,
  DashboardAnalyticsResponse,
  DashboardOverview,
} from '@/lib/types';

export default function DashboardPage() {
  const admin = useAdminSession();
  const [overview, setOverview] = useState<DashboardOverview | null>(null);
  const [analytics, setAnalytics] = useState<DashboardAnalyticsResponse | null>(null);
  const [range, setRange] = useState<AnalyticsRange>('30d');
  const [loading, setLoading] = useState(true);
  const [analyticsLoading, setAnalyticsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await adminApi<DashboardOverview>('/dashboard/overview');
      setOverview(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذّر تحميل المؤشرات التنفيذية.');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadAnalytics = useCallback(async (targetRange: AnalyticsRange) => {
    setAnalyticsLoading(true);
    try {
      const data = await DashboardAdminApi.getAnalytics(targetRange);
      setAnalytics(data);
    } catch {
      // Keep overview visible even if analytics fails transiently
    } finally {
      setAnalyticsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    void loadAnalytics(range);
  }, [range, loadAnalytics]);

  const handleRefreshAll = () => {
    void loadOverview();
    void loadAnalytics(range);
  };

  const engagement = overview?.engagement ?? {
    totalSuperLikes: 0,
    activeBoosts: 0,
    totalBoosts: 0,
    onlineNowUsers: 0,
  };

  const openSupportTickets =
    overview?.support?.openSupportTickets ?? overview?.safety.openSupportTickets ?? 0;

  const funnelSteps = overview
    ? [
        {
          label: 'طلبات التواصل المرسلة',
          value: overview.funnel.matchRequestsTotal,
          barColor: '#2563EB',
        },
        {
          label: 'الإعجابات المميزة (Super Likes)',
          value: engagement.totalSuperLikes,
          barColor: '#0284C7',
        },
        {
          label: 'تعزيزات الظهور النشطة (Active Boosts)',
          value: engagement.activeBoosts,
          subValue: `إجمالي ${engagement.totalBoosts.toLocaleString('en-US')}`,
          barColor: '#D97706',
        },
        {
          label: 'مرحلة خزنة سؤال البداية',
          value: overview.funnel.conversationsIcebreaker,
          barColor: '#4F46E5',
        },
        {
          label: 'المحادثات النشطة',
          value: overview.funnel.conversationsChat,
          barColor: '#E11D48',
        },
        {
          label: 'بانتظار تأكيد الجدية',
          value: overview.funnel.conversationsSeriousPending,
          barColor: '#EA580C',
        },
        {
          label: 'تأكيد الجدية المتبادل',
          value: overview.funnel.conversationsSeriousConfirmed,
          barColor: '#0D9488',
        },
        {
          label: 'فتح خطوة الأهل',
          value: overview.funnel.familyStepUnlocked,
          barColor: '#059669',
        },
        {
          label: 'مشاركة بيانات ولي الأمر',
          value: overview.funnel.waliContactShared,
          barColor: '#BE123C',
        },
      ]
    : [];

  const maxFunnel = Math.max(1, ...funnelSteps.map((s) => s.value));

  return (
    <div>
      <PageHeader
        title="لوحة المؤشرات التنفيذية"
        subtitle={
          overview
            ? `آخر تحديث حي من PostgreSQL: ${formatDateAr(overview.generatedAt)}`
            : 'متابعة الأعضاء، النشاط اللحظي، قمع التفاعل والزواج الشرعي، السلامة والمالية'
        }
        action={
          <button
            type="button"
            onClick={handleRefreshAll}
            disabled={loading || analyticsLoading}
            className="exec-btn-secondary inline-flex items-center gap-2 px-4 py-2 text-xs"
          >
            <RefreshIcon className={`h-4 w-4 ${loading || analyticsLoading ? 'animate-spin' : ''}`} />
            <span>تحديث المؤشرات</span>
          </button>
        }
      />

      {error ? <ErrorBanner message={error} onRetry={handleRefreshAll} /> : null}

      {loading && !overview ? (
        <DashboardOverviewSkeleton />
      ) : overview ? (
        <div className="space-y-6">
          {/* Primary Executive KPI Row */}
          <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="إجمالي الأعضاء النشطين"
              value={overview.users.total.toLocaleString('en-US')}
              hint={`شباب: ${overview.users.byGender.male} • فتيات: ${overview.users.byGender.female}`}
              accent="accent"
              trendPct={analytics?.growthPct.signups ?? null}
              icon={<NavIcon name="users" className="h-4 w-4" />}
            />
            <StatCard
              label="النشطون الآن (آخر 10 دقائق)"
              value={engagement.onlineNowUsers.toLocaleString('en-US')}
              hint={`موثّقو السيلفي: ${overview.users.selfieVerified} • الهوية: ${overview.users.idVerified}`}
              accent="emerald"
              trendPct={analytics?.growthPct.matches ?? null}
              icon={<BoltIcon className="h-4 w-4" />}
            />
            <StatCard
              label="البلاغات والهويات والتذاكر"
              value={(
                overview.safety.openReports +
                overview.safety.pendingKyc +
                openSupportTickets
              ).toLocaleString('en-US')}
              hint={`بلاغات: ${overview.safety.openReports} • هويات: ${overview.safety.pendingKyc} • دعم: ${openSupportTickets}`}
              accent="amber"
              trendPct={analytics?.growthPct.verifiedKyc ?? null}
              icon={<ShieldLockIcon className="h-4 w-4" />}
            />
            {overview.finance !== null ? (
              <StatCard
                label="التحويلات اللحظية المعلّقة"
                value={(overview.finance.pendingManualTransfers ?? 0).toLocaleString('en-US')}
                hint={`الاشتراكات النشطة حالياً: ${overview.finance.activeSubscriptions}`}
                accent="gold"
                trendPct={analytics?.growthPct.revenue ?? null}
                icon={<NavIcon name="finance" className="h-4 w-4" />}
              />
            ) : (
              <StatCard
                label="الحسابات الموقوفة / المحظورة"
                value={`${overview.users.suspended} / ${overview.users.banned}`}
                hint="موقوف مؤقتاً / محظور نهائياً"
                accent="brand"
                icon={<NavIcon name="reports" className="h-4 w-4" />}
              />
            )}
          </section>

          {/* Interactive SVG Time-Series Analytics (7d / 30d / 90d) */}
          <AnalyticsCharts
            data={analytics}
            loading={analyticsLoading}
            range={range}
            onRangeChange={setRange}
          />

          {/* Tinder & Marriage Funnel + Country & Queues */}
          <section className="grid gap-6 lg:grid-cols-12">
            {/* Funnel Card */}
            <div className="exec-card p-6 lg:col-span-7">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-[var(--text)]">
                    قمع التفاعل والتطابق (Tinder &amp; Marriage Funnel)
                  </h2>
                  <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                    مسار العضو من طلب التواصل وSuper Likes وتعزيز الظهور حتى تأكيد الجدية وإشراك ولي الأمر
                  </p>
                </div>
                <Badge tone="info">مؤشرات حية</Badge>
              </div>

              {/* Compact Engagement Highlights Strip */}
              <div className="mt-4 grid grid-cols-3 gap-2.5">
                <div className="exec-subtle p-3">
                  <div className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--text-secondary)]">
                    <StarIcon className="h-3.5 w-3.5 text-[#0284C7]" />
                    <span>Super Likes</span>
                  </div>
                  <div className="mt-1 text-xl font-bold text-[var(--text)] tabular-nums">
                    {engagement.totalSuperLikes.toLocaleString('en-US')}
                  </div>
                </div>

                <div className="exec-subtle p-3">
                  <div className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--text-secondary)]">
                    <BoltIcon className="h-3.5 w-3.5 text-[#D97706]" />
                    <span>Boosts نشطة</span>
                  </div>
                  <div className="mt-1 flex items-baseline gap-1.5 tabular-nums">
                    <span className="text-xl font-bold text-[var(--text)]">
                      {engagement.activeBoosts.toLocaleString('en-US')}
                    </span>
                    <span className="text-[11px] text-[var(--text-muted)]">
                      / {engagement.totalBoosts.toLocaleString('en-US')}
                    </span>
                  </div>
                </div>

                <div className="exec-subtle p-3">
                  <div className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--text-secondary)]">
                    <span className="h-2 w-2 rounded-full bg-[#059669]" />
                    <span>متصل الآن</span>
                  </div>
                  <div className="mt-1 text-xl font-bold text-[var(--ok-text)] tabular-nums">
                    {engagement.onlineNowUsers.toLocaleString('en-US')}
                  </div>
                </div>
              </div>

              <div className="mt-5 space-y-3.5">
                {funnelSteps.map((step) => {
                  const pct =
                    step.value === 0 ? 2 : Math.max(5, Math.round((step.value / maxFunnel) * 100));
                  return (
                    <div key={step.label}>
                      <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
                        <span className="font-medium text-[var(--text)]">{step.label}</span>
                        <div className="flex items-center gap-2 tabular-nums">
                          {step.subValue ? (
                            <span className="text-[11px] text-[var(--text-muted)]">
                              ({step.subValue})
                            </span>
                          ) : null}
                          <span className="font-bold text-[var(--text)]">
                            {step.value.toLocaleString('en-US')}
                          </span>
                        </div>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]">
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{ width: `${pct}%`, backgroundColor: step.barColor }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Right Column: Countries + Safety/Support Quick Queues */}
            <div className="flex flex-col gap-6 lg:col-span-5">
              {/* Country Breakdown */}
              <div className="exec-card p-6">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold text-[var(--text)]">توزيع الأعضاء حسب الدول الـ 6</h2>
                  <span className="text-xs font-semibold text-[var(--text-muted)] tabular-nums">
                    {overview.users.total.toLocaleString('en-US')} عضو
                  </span>
                </div>
                <div className="mt-4 grid grid-cols-2 gap-2.5">
                  {COUNTRY_CODES.map((code) => {
                    const meta = COUNTRY_LOOKUPS[code];
                    const count = overview.users.byCountry[code] ?? 0;
                    return (
                      <div
                        key={code}
                        className="exec-subtle flex items-center justify-between px-3.5 py-2.5"
                      >
                        <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text)]">
                          <span>{meta.flag}</span>
                          <span>{meta.name.ar}</span>
                        </div>
                        <span className="text-sm font-bold text-[var(--text)] tabular-nums">
                          {count.toLocaleString('en-US')}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Safety & Support Quick Links */}
              <div className="exec-card p-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-base font-bold text-[var(--text)]">طوابير السلامة والدعم الفني</h2>
                  <Badge tone={overview.safety.genderScope === 'all_including_female' ? 'brand' : 'info'}>
                    {overview.safety.genderScope === 'all_including_female'
                      ? 'يشمل طابور الفتيات'
                      : 'نطاق الذكور فقط'}
                  </Badge>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-3">
                  <div className="exec-subtle p-4">
                    <div className="text-xs font-medium text-[var(--text-secondary)]">بلاغات مفتوحة</div>
                    <div className="mt-1.5 text-2xl font-bold text-[var(--danger-text)] tabular-nums">
                      {overview.safety.openReports}
                    </div>
                    {hasAdminPermission(admin, 'reports.review') ? (
                      <Link
                        href="/reports"
                        className="mt-2 inline-block text-xs font-semibold text-[var(--accent-text)] hover:underline"
                      >
                        فتح طابور البلاغات ←
                      </Link>
                    ) : null}
                  </div>

                  <div className="exec-subtle p-4">
                    <div className="text-xs font-medium text-[var(--text-secondary)]">هويات قيد المراجعة</div>
                    <div className="mt-1.5 text-2xl font-bold text-[var(--warn-text)] tabular-nums">
                      {overview.safety.pendingKyc}
                    </div>
                    {hasAdminPermission(admin, 'kyc.review') ? (
                      <Link
                        href="/kyc"
                        className="mt-2 inline-block text-xs font-semibold text-[var(--accent-text)] hover:underline"
                      >
                        مراجعة التوثيق ←
                      </Link>
                    ) : null}
                  </div>

                  <div
                    className="col-span-2 flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4"
                    style={{
                      borderColor: 'var(--accent-border)',
                      backgroundColor: 'var(--accent-soft)',
                    }}
                  >
                    <div>
                      <div className="text-xs font-semibold text-[var(--accent-text)]">
                        التذاكر المفتوحة للدعم الفني
                      </div>
                      <div className="mt-1 text-2xl font-bold text-[var(--text)] tabular-nums">
                        {openSupportTickets}
                      </div>
                    </div>
                    {hasAdminPermission(admin, 'support.manage') ? (
                      <Link href="/support" className="exec-btn-accent px-3.5 py-2 text-xs">
                        مركز الدعم الفني ←
                      </Link>
                    ) : null}
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Finance Section — Rendered STRICTLY when overview.finance !== null */}
          {overview.finance !== null ? (
            <section className="exec-card p-6">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] pb-4">
                <div>
                  <h2 className="text-base font-bold text-[var(--text)]">
                    المؤشرات المالية، الاشتراكات، والتحويلات
                  </h2>
                  <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                    مرئي حصرياً لمدير النظام العام ومدير المالية والاشتراكات
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Link
                    href="/finance?tab=manual-transfers"
                    className="exec-btn-secondary px-3.5 py-2 text-xs"
                  >
                    طلبات التحويل اللحظي ←
                  </Link>
                  <Link href="/finance" className="exec-btn-primary px-3.5 py-2 text-xs">
                    إدارة التسعير والقنوات ←
                  </Link>
                </div>
              </div>

              <div className="mt-5 grid gap-4 md:grid-cols-4">
                <div
                  className="rounded-xl border p-4"
                  style={{
                    borderColor: 'var(--ok-border)',
                    backgroundColor: 'var(--ok-bg)',
                  }}
                >
                  <div className="text-xs font-semibold text-[var(--ok-text)]">
                    الاشتراكات النشطة حالياً
                  </div>
                  <div className="mt-2 text-3xl font-bold text-[var(--text)] tabular-nums">
                    {overview.finance.activeSubscriptions.toLocaleString('en-US')}
                  </div>
                </div>

                <div
                  className="rounded-xl border p-4"
                  style={{
                    borderColor: 'var(--gold-border)',
                    backgroundColor: 'var(--gold-bg)',
                  }}
                >
                  <div className="text-xs font-semibold text-[var(--gold-text)]">
                    طلبات التحويل اللحظي المعلّقة
                  </div>
                  <div className="mt-2 text-3xl font-bold text-[var(--text)] tabular-nums">
                    {(overview.finance.pendingManualTransfers ?? 0).toLocaleString('en-US')}
                  </div>
                  <Link
                    href="/finance?tab=manual-transfers"
                    className="mt-2 inline-block text-xs font-semibold text-[var(--gold-text)] hover:underline"
                  >
                    مراجعة وتفعيل التحويلات ←
                  </Link>
                </div>

                {overview.finance.revenueByCurrency.length === 0 ? (
                  <div className="exec-subtle flex items-center p-4 text-xs text-[var(--text-secondary)] md:col-span-2">
                    لا توجد معاملات ناجحة مسجلة بعد في قاعدة البيانات.
                  </div>
                ) : (
                  overview.finance.revenueByCurrency.map((rev) => (
                    <div key={rev.currencyCode} className="exec-subtle p-4">
                      <div className="text-xs font-medium text-[var(--text-secondary)]">
                        إيرادات ({rev.currencyCode})
                      </div>
                      <div className="mt-2 text-2xl font-bold text-[var(--text)] tabular-nums">
                        {rev.totalAmount.toLocaleString('en-US')} {rev.currencyCode}
                      </div>
                      <div className="mt-1 text-[11px] font-semibold text-[var(--ok-text)] tabular-nums">
                        {rev.transactionCount} معاملة ناجحة
                      </div>
                    </div>
                  ))
                )}
              </div>
            </section>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
