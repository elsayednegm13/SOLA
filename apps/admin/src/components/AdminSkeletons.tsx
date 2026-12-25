'use client';

export function ShimmerBlock({ className = '' }: { className?: string }) {
  return <div className={`sola-shimmer rounded-lg ${className}`} aria-hidden="true" />;
}

export function DashboardOverviewSkeleton() {
  return (
    <div className="space-y-6" aria-label="جاري تحميل لوحة المؤشرات">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="exec-card space-y-3 p-5">
            <div className="flex items-center justify-between">
              <ShimmerBlock className="h-3.5 w-28" />
              <ShimmerBlock className="h-9 w-9 rounded-xl" />
            </div>
            <ShimmerBlock className="h-8 w-24" />
            <ShimmerBlock className="h-3 w-40" />
          </div>
        ))}
      </div>

      <AnalyticsChartSkeleton />

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="exec-card space-y-4 p-6 lg:col-span-7">
          <ShimmerBlock className="h-5 w-52" />
          <div className="grid grid-cols-3 gap-2.5">
            {[0, 1, 2].map((i) => (
              <ShimmerBlock key={i} className="h-18 rounded-xl" />
            ))}
          </div>
          <div className="space-y-3 pt-2">
            {[0, 1, 2, 3, 4].map((i) => (
              <div key={i} className="space-y-1.5">
                <div className="flex justify-between">
                  <ShimmerBlock className="h-3 w-36" />
                  <ShimmerBlock className="h-3 w-10" />
                </div>
                <ShimmerBlock className="h-2 w-full rounded-full" />
              </div>
            ))}
          </div>
        </div>
        <div className="space-y-6 lg:col-span-5">
          <div className="exec-card space-y-4 p-6">
            <ShimmerBlock className="h-5 w-44" />
            <div className="grid grid-cols-2 gap-2.5">
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <ShimmerBlock key={i} className="h-11 rounded-xl" />
              ))}
            </div>
          </div>
          <div className="exec-card space-y-3 p-6">
            <ShimmerBlock className="h-5 w-48" />
            <div className="grid grid-cols-2 gap-3">
              <ShimmerBlock className="h-24 rounded-xl" />
              <ShimmerBlock className="h-24 rounded-xl" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function AnalyticsChartSkeleton() {
  return (
    <div className="exec-card space-y-4 p-6" aria-label="جاري تحميل التحليلات الزمنية">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-2">
          <ShimmerBlock className="h-5 w-56" />
          <ShimmerBlock className="h-3 w-72" />
        </div>
        <ShimmerBlock className="h-9 w-52 rounded-xl" />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <ShimmerBlock className="h-60 w-full rounded-2xl" />
        <ShimmerBlock className="h-60 w-full rounded-2xl" />
      </div>
    </div>
  );
}

export function DataTableSkeleton({
  columns = 6,
  rows = 6,
}: {
  columns?: number;
  rows?: number;
}) {
  return (
    <div className="exec-table-wrap overflow-hidden" aria-label="جاري تحميل الجدول">
      <div className="flex items-center gap-4 border-b border-[var(--border)] bg-[var(--surface-subtle)] px-4 py-3.5">
        {Array.from({ length: columns }).map((_, c) => (
          <ShimmerBlock key={c} className="h-3 flex-1" />
        ))}
      </div>
      <div className="divide-y divide-[var(--border)]">
        {Array.from({ length: rows }).map((_, r) => (
          <div key={r} className="flex items-center gap-4 px-4 py-4">
            {Array.from({ length: columns }).map((_, c) => (
              <ShimmerBlock
                key={c}
                className={`h-4 flex-1 ${c === 0 ? 'max-w-[180px]' : ''}`}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export function UserDetailDrawerSkeleton() {
  return (
    <div className="space-y-5" aria-label="جاري تحميل تفاصيل العضو">
      <div className="grid gap-3 sm:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="exec-subtle space-y-2.5 p-4">
            <ShimmerBlock className="h-3 w-24" />
            <ShimmerBlock className="h-5 w-36" />
            <ShimmerBlock className="h-3 w-44" />
          </div>
        ))}
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <ShimmerBlock className="h-28 rounded-xl" />
        <ShimmerBlock className="h-28 rounded-xl" />
      </div>
      <div className="flex gap-3">
        {[0, 1, 2].map((i) => (
          <ShimmerBlock key={i} className="h-20 w-20 rounded-xl" />
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <ShimmerBlock className="h-44 rounded-2xl" />
        <ShimmerBlock className="h-44 rounded-2xl" />
      </div>
    </div>
  );
}

export function KycReviewModalSkeleton() {
  return (
    <div className="space-y-5" aria-label="جاري تحميل وثائق الهوية">
      <ShimmerBlock className="h-12 w-full rounded-xl" />
      <div className="exec-subtle grid gap-3 p-4 sm:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="space-y-2">
            <ShimmerBlock className="h-3 w-28" />
            <ShimmerBlock className="h-4 w-36" />
          </div>
        ))}
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="space-y-2 rounded-xl border border-[var(--border)] p-3">
            <ShimmerBlock className="h-4 w-32" />
            <ShimmerBlock className="h-52 w-full rounded-lg" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function SupportSplitPaneSkeleton() {
  return (
    <div className="grid gap-4 xl:grid-cols-12" aria-label="جاري تحميل تذاكر الدعم">
      <div className="space-y-3 xl:col-span-4">
        <div className="exec-card space-y-2.5 p-3">
          <ShimmerBlock className="h-10 w-full rounded-xl" />
          <div className="grid grid-cols-2 gap-2">
            <ShimmerBlock className="h-10 rounded-xl" />
            <ShimmerBlock className="h-10 rounded-xl" />
          </div>
        </div>
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="exec-card space-y-2.5 p-4">
            <div className="flex justify-between">
              <ShimmerBlock className="h-3.5 w-24" />
              <ShimmerBlock className="h-5 w-16 rounded-full" />
            </div>
            <ShimmerBlock className="h-4 w-3/4" />
            <ShimmerBlock className="h-3 w-1/2" />
          </div>
        ))}
      </div>
      <div className="exec-card flex flex-col justify-between p-5 xl:col-span-5">
        <div className="space-y-3">
          <ShimmerBlock className="h-5 w-48" />
          <ShimmerBlock className="h-16 w-4/5 rounded-2xl" />
          <ShimmerBlock className="mr-auto h-14 w-3/4 rounded-2xl" />
          <ShimmerBlock className="h-20 w-4/5 rounded-2xl" />
        </div>
        <ShimmerBlock className="mt-6 h-12 w-full rounded-xl" />
      </div>
      <div className="exec-card space-y-4 p-5 xl:col-span-3">
        <ShimmerBlock className="h-5 w-32" />
        <ShimmerBlock className="h-24 w-full rounded-xl" />
        <ShimmerBlock className="h-32 w-full rounded-xl" />
      </div>
    </div>
  );
}

export function SettingsControlSkeleton() {
  return (
    <div className="space-y-6" aria-label="جاري تحميل إعدادات النظام">
      {[0, 1, 2].map((section) => (
        <div key={section} className="exec-card space-y-4 p-6">
          <div className="flex items-center justify-between border-b border-[var(--border)] pb-4">
            <div className="space-y-2">
              <ShimmerBlock className="h-5 w-60" />
              <ShimmerBlock className="h-3 w-80" />
            </div>
            <ShimmerBlock className="h-6 w-20 rounded-full" />
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <ShimmerBlock className="h-28 rounded-xl" />
            <ShimmerBlock className="h-28 rounded-xl" />
          </div>
        </div>
      ))}
    </div>
  );
}
