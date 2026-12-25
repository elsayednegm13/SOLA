'use client';

import { useState } from 'react';
import type { AnalyticsRange, DashboardAnalyticsResponse } from '@/lib/types';
import { AnalyticsChartSkeleton } from './AdminSkeletons';
import { ExecutiveSegmentedControl } from './FormControls';
import { Badge } from './UiPrimitives';

function formatShortDay(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}`;
}

function GrowthPill({ pct }: { pct: number | null }) {
  if (pct === null) return null;
  const positive = pct >= 0;
  return (
    <span
      dir="ltr"
      className="inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold tabular-nums"
      style={
        positive
          ? {
              borderColor: 'var(--ok-border)',
              backgroundColor: 'var(--ok-bg)',
              color: 'var(--ok-text)',
            }
          : {
              borderColor: 'var(--danger-border)',
              backgroundColor: 'var(--danger-bg)',
              color: 'var(--danger-text)',
            }
      }
    >
      {positive ? `+${pct}%` : `${pct}%`}
    </span>
  );
}

/**
 * Pure SSR-safe responsive SVG Time-Series Analytics Charts:
 * - Chart 1: Dual smooth area/line chart (Daily Signups + Daily Matches)
 * - Chart 2: Interactive bar chart (Daily Revenue + Verified KYC for Finance/Super Admin,
 *            or Verified KYC bars for non-finance staff)
 */
export function AnalyticsCharts({
  data,
  loading,
  range,
  onRangeChange,
}: {
  data: DashboardAnalyticsResponse | null;
  loading: boolean;
  range: AnalyticsRange;
  onRangeChange: (next: AnalyticsRange) => void;
}) {
  const [hoverGrowthIdx, setHoverGrowthIdx] = useState<number | null>(null);
  const [hoverBarIdx, setHoverBarIdx] = useState<number | null>(null);

  if (loading && !data) {
    return <AnalyticsChartSkeleton />;
  }

  const series = data?.series ?? [];
  const count = Math.max(1, series.length);

  // SVG coordinate canvas
  const W = 560;
  const H = 200;
  const padX = 28;
  const padTop = 18;
  const padBottom = 26;
  const plotW = W - padX * 2;
  const plotH = H - padTop - padBottom;

  const maxGrowthVal = Math.max(
    1,
    ...series.map((p) => Math.max(p.signups, p.matches))
  );

  const xFor = (idx: number) =>
    count === 1 ? padX + plotW / 2 : padX + (idx / (count - 1)) * plotW;
  const yForGrowth = (val: number) => padTop + plotH - (val / maxGrowthVal) * plotH;

  const signupsPoints = series.map((p, i) => `${xFor(i).toFixed(1)},${yForGrowth(p.signups).toFixed(1)}`).join(' ');
  const matchesPoints = series.map((p, i) => `${xFor(i).toFixed(1)},${yForGrowth(p.matches).toFixed(1)}`).join(' ');

  const signupsAreaPath =
    series.length > 0
      ? `M ${xFor(0).toFixed(1)},${(padTop + plotH).toFixed(1)} ` +
        series.map((p, i) => `L ${xFor(i).toFixed(1)},${yForGrowth(p.signups).toFixed(1)}`).join(' ') +
        ` L ${xFor(series.length - 1).toFixed(1)},${(padTop + plotH).toFixed(1)} Z`
      : '';

  const showFinanceBars = Boolean(data?.canViewFinance);
  const maxBarVal = Math.max(
    1,
    ...series.map((p) => (showFinanceBars ? Math.max(p.revenue ?? 0, p.verifiedKyc) : p.verifiedKyc))
  );

  const labelStep = count <= 7 ? 1 : count <= 30 ? 5 : 15;
  const hoveredGrowth =
    hoverGrowthIdx !== null && series[hoverGrowthIdx] ? series[hoverGrowthIdx] : null;
  const hoveredBar =
    hoverBarIdx !== null && series[hoverBarIdx] ? series[hoverBarIdx] : null;

  return (
    <section className="exec-card p-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] pb-4">
        <div>
          <h2 className="text-base font-bold text-[var(--text)]">
            التحليلات الزمنية التفاعلية
          </h2>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
            مقارنة يومية حية من PostgreSQL مع نسبة النمو مقابل الفترة السابقة
          </p>
        </div>

        <ExecutiveSegmentedControl<AnalyticsRange>
          value={range}
          onChange={onRangeChange}
          options={[
            { value: '7d', label: '7 أيام' },
            { value: '30d', label: '30 يوماً' },
            { value: '90d', label: '90 يوماً' },
          ]}
        />
      </div>

      {/* Period Totals & Growth Pills */}
      {data ? (
        <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="exec-subtle flex items-center justify-between px-4 py-3">
            <div>
              <div className="text-[11px] font-medium text-[var(--text-secondary)]">
                التسجيلات الجديدة
              </div>
              <div className="mt-0.5 text-lg font-bold text-[var(--text)] tabular-nums">
                {data.totals.signups.toLocaleString('en-US')}
              </div>
            </div>
            <GrowthPill pct={data.growthPct.signups} />
          </div>

          <div className="exec-subtle flex items-center justify-between px-4 py-3">
            <div>
              <div className="text-[11px] font-medium text-[var(--text-secondary)]">
                التطابقات الجديدة
              </div>
              <div className="mt-0.5 text-lg font-bold text-[var(--text)] tabular-nums">
                {data.totals.matches.toLocaleString('en-US')}
              </div>
            </div>
            <GrowthPill pct={data.growthPct.matches} />
          </div>

          <div className="exec-subtle flex items-center justify-between px-4 py-3">
            <div>
              <div className="text-[11px] font-medium text-[var(--text-secondary)]">
                الهويات المعتمدة
              </div>
              <div className="mt-0.5 text-lg font-bold text-[var(--text)] tabular-nums">
                {data.totals.verifiedKyc.toLocaleString('en-US')}
              </div>
            </div>
            <GrowthPill pct={data.growthPct.verifiedKyc} />
          </div>

          {data.canViewFinance ? (
            <div className="exec-subtle flex items-center justify-between px-4 py-3">
              <div>
                <div className="text-[11px] font-medium text-[var(--text-secondary)]">
                  الإيرادات المعتمدة
                </div>
                <div className="mt-0.5 text-lg font-bold text-[var(--ok-text)] tabular-nums">
                  {(data.totals.revenue ?? 0).toLocaleString('en-US')}
                </div>
              </div>
              <GrowthPill pct={data.growthPct.revenue} />
            </div>
          ) : (
            <div className="exec-subtle flex items-center justify-between px-4 py-3">
              <div>
                <div className="text-[11px] font-medium text-[var(--text-secondary)]">
                  نطاق التحليل
                </div>
                <div className="mt-0.5 text-sm font-bold text-[var(--text)]">
                  آخر {data.days} يوماً
                </div>
              </div>
              <Badge tone="info">مباشر</Badge>
            </div>
          )}
        </div>
      ) : null}

      {/* Two Responsive SVG Charts */}
      <div className="grid gap-5 lg:grid-cols-2">
        {/* CHART 1: Area + Line (Signups & Matches) */}
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-subtle)] p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="font-bold text-[var(--text)]">النمو والتطابق اليومي</div>
            <div className="flex items-center gap-3 text-[11px]">
              <span className="inline-flex items-center gap-1.5 text-[var(--text-secondary)]">
                <span className="h-2.5 w-2.5 rounded-full bg-[#e11d48]" />
                تسجيلات
              </span>
              <span className="inline-flex items-center gap-1.5 text-[var(--text-secondary)]">
                <span className="h-2.5 w-2.5 rounded-full bg-[#2563eb]" />
                تطابقات
              </span>
            </div>
          </div>

          <div className="relative">
            {hoveredGrowth ? (
              <div className="pointer-events-none absolute left-2 top-1 z-10 rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-1.5 text-[11px] shadow-sm tabular-nums">
                <div className="font-bold text-[var(--text)]">{hoveredGrowth.date}</div>
                <div className="text-[#e11d48]">تسجيلات: {hoveredGrowth.signups}</div>
                <div className="text-[#2563eb]">تطابقات: {hoveredGrowth.matches}</div>
              </div>
            ) : null}

            <svg
              viewBox={`0 0 ${W} ${H}`}
              className="h-52 w-full overflow-visible"
              onMouseLeave={() => setHoverGrowthIdx(null)}
            >
              <defs>
                <linearGradient id="solaSignupsGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#e11d48" stopOpacity="0.26" />
                  <stop offset="100%" stopColor="#e11d48" stopOpacity="0.02" />
                </linearGradient>
              </defs>

              {[0, 0.5, 1].map((ratio) => {
                const y = padTop + plotH * ratio;
                return (
                  <line
                    key={ratio}
                    x1={padX}
                    x2={W - padX}
                    y1={y}
                    y2={y}
                    stroke="var(--border)"
                    strokeDasharray="3 3"
                    strokeWidth="1"
                  />
                );
              })}

              {signupsAreaPath ? <path d={signupsAreaPath} fill="url(#solaSignupsGrad)" /> : null}
              {signupsPoints ? (
                <polyline
                  fill="none"
                  stroke="#e11d48"
                  strokeWidth="2.4"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  points={signupsPoints}
                />
              ) : null}
              {matchesPoints ? (
                <polyline
                  fill="none"
                  stroke="#2563eb"
                  strokeWidth="2.2"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  points={matchesPoints}
                />
              ) : null}

              {series.map((pt, i) => {
                const cx = xFor(i);
                const isHover = hoverGrowthIdx === i;
                const bandW = plotW / count;
                return (
                  <g key={pt.date}>
                    {isHover ? (
                      <>
                        <line
                          x1={cx}
                          x2={cx}
                          y1={padTop}
                          y2={padTop + plotH}
                          stroke="var(--border-strong)"
                          strokeWidth="1"
                        />
                        <circle cx={cx} cy={yForGrowth(pt.signups)} r="4.5" fill="#e11d48" />
                        <circle cx={cx} cy={yForGrowth(pt.matches)} r="4" fill="#2563eb" />
                      </>
                    ) : null}
                    {(i % labelStep === 0 || i === series.length - 1) && (
                      <text
                        x={cx}
                        y={H - 6}
                        textAnchor="middle"
                        fontSize="10"
                        fill="var(--text-muted)"
                      >
                        {formatShortDay(pt.date)}
                      </text>
                    )}
                    <rect
                      x={cx - bandW / 2}
                      y={padTop}
                      width={Math.max(8, bandW)}
                      height={plotH}
                      fill="transparent"
                      onMouseEnter={() => setHoverGrowthIdx(i)}
                    />
                  </g>
                );
              })}
            </svg>
          </div>
        </div>

        {/* CHART 2: Bar Chart (Revenue & Verified KYC) */}
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-subtle)] p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="font-bold text-[var(--text)]">
              {showFinanceBars ? 'الإيرادات اليومية وتوثيق الهويات' : 'الهويات المعتمدة يومياً'}
            </div>
            <div className="flex items-center gap-3 text-[11px]">
              {showFinanceBars ? (
                <span className="inline-flex items-center gap-1.5 text-[var(--text-secondary)]">
                  <span className="h-2.5 w-2.5 rounded-sm bg-[#059669]" />
                  إيرادات
                </span>
              ) : null}
              <span className="inline-flex items-center gap-1.5 text-[var(--text-secondary)]">
                <span className="h-2.5 w-2.5 rounded-sm bg-[#d97706]" />
                توثيق KYC
              </span>
            </div>
          </div>

          <div className="relative">
            {hoveredBar ? (
              <div className="pointer-events-none absolute left-2 top-1 z-10 rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-1.5 text-[11px] shadow-sm tabular-nums">
                <div className="font-bold text-[var(--text)]">{hoveredBar.date}</div>
                {showFinanceBars ? (
                  <div className="text-[#059669]">
                    إيرادات: {(hoveredBar.revenue ?? 0).toLocaleString('en-US')}
                  </div>
                ) : null}
                <div className="text-[#d97706]">توثيق معتمد: {hoveredBar.verifiedKyc}</div>
              </div>
            ) : null}

            <svg
              viewBox={`0 0 ${W} ${H}`}
              className="h-52 w-full overflow-visible"
              onMouseLeave={() => setHoverBarIdx(null)}
            >
              {[0, 0.5, 1].map((ratio) => {
                const y = padTop + plotH * ratio;
                return (
                  <line
                    key={ratio}
                    x1={padX}
                    x2={W - padX}
                    y1={y}
                    y2={y}
                    stroke="var(--border)"
                    strokeDasharray="3 3"
                    strokeWidth="1"
                  />
                );
              })}

              {series.map((pt, i) => {
                const slotW = plotW / count;
                const centerX = padX + i * slotW + slotW / 2;
                const barW = Math.max(3, Math.min(14, slotW * (showFinanceBars ? 0.36 : 0.55)));
                const revH = showFinanceBars ? ((pt.revenue ?? 0) / maxBarVal) * plotH : 0;
                const kycH = (pt.verifiedKyc / maxBarVal) * plotH;
                const isHover = hoverBarIdx === i;

                return (
                  <g key={pt.date}>
                    {showFinanceBars ? (
                      <>
                        <rect
                          x={centerX - barW - 1}
                          y={padTop + plotH - revH}
                          width={barW}
                          height={Math.max(pt.revenue ? 2 : 0, revH)}
                          rx="2"
                          fill="#059669"
                          opacity={isHover ? 1 : 0.84}
                        />
                        <rect
                          x={centerX + 1}
                          y={padTop + plotH - kycH}
                          width={barW}
                          height={Math.max(pt.verifiedKyc ? 2 : 0, kycH)}
                          rx="2"
                          fill="#d97706"
                          opacity={isHover ? 1 : 0.84}
                        />
                      </>
                    ) : (
                      <rect
                        x={centerX - barW / 2}
                        y={padTop + plotH - kycH}
                        width={barW}
                        height={Math.max(pt.verifiedKyc ? 2 : 0, kycH)}
                        rx="3"
                        fill="#d97706"
                        opacity={isHover ? 1 : 0.86}
                      />
                    )}
                    {(i % labelStep === 0 || i === series.length - 1) && (
                      <text
                        x={centerX}
                        y={H - 6}
                        textAnchor="middle"
                        fontSize="10"
                        fill="var(--text-muted)"
                      >
                        {formatShortDay(pt.date)}
                      </text>
                    )}
                    <rect
                      x={padX + i * slotW}
                      y={padTop}
                      width={slotW}
                      height={plotH}
                      fill="transparent"
                      onMouseEnter={() => setHoverBarIdx(i)}
                    />
                  </g>
                );
              })}
            </svg>
          </div>
        </div>
      </div>
    </section>
  );
}
