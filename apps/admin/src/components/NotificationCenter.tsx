'use client';

import type { AdminNotificationCategory } from '@sola/shared';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AdminNotificationsApi } from '@/lib/admin-api';
import { hasAdminPermission, hasAnyAdminPermission } from '@/lib/rbac';
import type {
  AdminNotificationItem,
  AdminNotificationsResponse,
  AdminSessionUser,
} from '@/lib/types';

function formatRelativeAr(iso: string): string {
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'الآن';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `منذ ${mins} د`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `منذ ${hours} س`;
  const days = Math.floor(hours / 24);
  return `منذ ${days} ي`;
}

function CategoryGlyph({ category }: { category: AdminNotificationCategory }) {
  if (category === 'kyc') {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.9"
        className="h-4 w-4"
        aria-hidden="true"
      >
        <path
          d="M12 3 4.5 6v6c0 5 3.4 8.2 7.5 9.5 4.1-1.3 7.5-4.5 7.5-9.5V6L12 3Z"
          strokeLinejoin="round"
        />
        <path d="m9 12 2 2 4-4" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  if (category === 'support') {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.9"
        className="h-4 w-4"
        aria-hidden="true"
      >
        <path
          d="M4 12a8 8 0 0 1 16 0v5a2 2 0 0 1-2 2h-2v-6h4M4 12v5a2 2 0 0 0 2 2h2v-6H4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  if (category === 'safety') {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.9"
        className="h-4 w-4"
        aria-hidden="true"
      >
        <path
          d="M12 9v4m0 4h.01M10.3 3.9 2.7 17a2 2 0 0 0 1.7 3h15.2a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      className="h-4 w-4"
      aria-hidden="true"
    >
      <rect x="3" y="6" width="18" height="12" rx="2.5" />
      <path d="M3 10.5h18" strokeLinecap="round" />
    </svg>
  );
}

function getCategoryStyle(category: AdminNotificationCategory) {
  switch (category) {
    case 'kyc':
      return {
        bg: 'var(--info-bg)',
        border: 'var(--info-border)',
        text: 'var(--info-text)',
      };
    case 'support':
      return {
        bg: 'var(--brand-soft)',
        border: 'var(--brand-border)',
        text: 'var(--brand-text)',
      };
    case 'safety':
      return {
        bg: 'var(--danger-bg)',
        border: 'var(--danger-border)',
        text: 'var(--danger-text)',
      };
    case 'finance':
      return {
        bg: 'var(--ok-bg)',
        border: 'var(--ok-border)',
        text: 'var(--ok-text)',
      };
  }
}

const CATEGORY_LABELS: Record<'all' | AdminNotificationCategory, string> = {
  all: 'الكل',
  support: 'الدعم',
  kyc: 'التوثيق',
  safety: 'الأمان',
  finance: 'المالية',
};

export function NotificationCenter({ admin }: { admin: AdminSessionUser }) {
  const router = useRouter();
  const rootRef = useRef<HTMLDivElement>(null);

  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState<'all' | AdminNotificationCategory>('all');
  const [data, setData] = useState<AdminNotificationsResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);

  const allowedCategories = useMemo<Array<'all' | AdminNotificationCategory>>(() => {
    const list: Array<'all' | AdminNotificationCategory> = ['all'];
    if (hasAdminPermission(admin, 'support.manage')) list.push('support');
    if (hasAdminPermission(admin, 'kyc.review')) list.push('kyc');
    if (hasAdminPermission(admin, 'reports.review')) list.push('safety');
    if (hasAnyAdminPermission(admin, ['finance.view', 'finance.manage'])) list.push('finance');
    return list;
  }, [admin]);

  const fetchNotifications = useCallback(async (silent = true) => {
    if (!silent) setLoading(true);
    try {
      const res = await AdminNotificationsApi.list('all');
      setData(res);
    } catch {
      // Quietly ignore transient poll errors
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchNotifications(true);
    const id = setInterval(() => void fetchNotifications(true), 60_000);
    return () => clearInterval(id);
  }, [fetchNotifications]);

  useEffect(() => {
    if (!open) return;
    const onMouseDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onMouseDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const handleToggleOpen = () => {
    const next = !open;
    setOpen(next);
    if (next) {
      void fetchNotifications(data !== null);
    }
  };

  const handleMarkAllRead = async () => {
    setMarkingAll(true);
    try {
      await AdminNotificationsApi.markRead({ markAll: true });
      await fetchNotifications(true);
    } catch {
      // ignore
    } finally {
      setMarkingAll(false);
    }
  };

  const handleItemClick = async (item: AdminNotificationItem) => {
    setOpen(false);
    if (item.unread) {
      // Optimistically clear unread state
      setData((prev) => {
        if (!prev) return prev;
        const nextItems = prev.items.map((it) =>
          it.groupKey === item.groupKey ? { ...it, unread: false } : it
        );
        const nextCatCount = Math.max(0, (prev.countsByCategory[item.category] ?? 0) - 1);
        return {
          ...prev,
          unreadTotal: Math.max(0, prev.unreadTotal - 1),
          countsByCategory: {
            ...prev.countsByCategory,
            [item.category]: nextCatCount,
          },
          items: nextItems,
        };
      });
      void AdminNotificationsApi.markRead({ groupKey: item.groupKey }).catch(() => {});
    }

    const targetHref =
      item.groupKey === 'finance:transfers:pending' ? '/finance?tab=transfers' : item.href;
    router.push(targetHref);
  };

  const visibleItems = useMemo(() => {
    if (!data) return [];
    if (category === 'all') return data.items;
    return data.items.filter((i) => i.category === category);
  }, [data, category]);

  const unreadTotal = data?.unreadTotal ?? 0;

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={handleToggleOpen}
        aria-label="مركز الإشعارات"
        aria-expanded={open}
        className="exec-btn-secondary relative inline-flex h-[34px] w-[34px] items-center justify-center p-0"
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.9"
          className="h-4 w-4 text-[var(--text-secondary)]"
          aria-hidden="true"
        >
          <path
            d="M15 17h5l-1.4-1.4A2 2 0 0 1 18 14.2V11a6 6 0 1 0-12 0v3.2c0 .5-.2 1-.6 1.4L4 17h5m6 0v1a3 3 0 1 1-6 0v-1m6 0H9"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        {unreadTotal > 0 ? (
          <span className="absolute -left-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#E11D48] px-1 text-[10px] font-bold leading-none text-white tabular-nums shadow-xs">
            {unreadTotal > 99 ? '99+' : unreadTotal}
          </span>
        ) : null}
      </button>

      {open ? (
        <div
          role="dialog"
          aria-label="الإشعارات المجمّعة"
          className="absolute left-0 z-50 mt-2 w-[380px] max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)]"
          style={{ boxShadow: 'var(--shadow-md)' }}
        >
          {/* Dropdown Header */}
          <div className="flex items-center justify-between gap-2 border-b border-[var(--border)] px-4 py-3">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold text-[var(--text)]">الإشعارات</h3>
              {unreadTotal > 0 ? (
                <span
                  className="rounded-full px-2 py-0.5 text-[10px] font-bold tabular-nums"
                  style={{
                    backgroundColor: 'var(--brand-soft)',
                    color: 'var(--brand-text)',
                  }}
                >
                  {unreadTotal} جديد
                </span>
              ) : null}
            </div>

            {unreadTotal > 0 ? (
              <button
                type="button"
                disabled={markingAll}
                onClick={() => void handleMarkAllRead()}
                className="text-[11px] font-semibold text-[var(--brand-text)] hover:underline disabled:opacity-50"
              >
                {markingAll ? 'جاري التحديث...' : 'تحديد الكل كمقروء'}
              </button>
            ) : null}
          </div>

          {/* Filter Pills */}
          {allowedCategories.length > 2 ? (
            <div className="flex flex-wrap items-center gap-1.5 border-b border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2">
              {allowedCategories.map((cat) => {
                const active = category === cat;
                const badgeCount =
                  cat === 'all'
                    ? unreadTotal
                    : (data?.countsByCategory[cat] ?? 0);
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                      active
                        ? 'bg-[var(--surface)] text-[var(--brand-text)] shadow-xs ring-1 ring-[var(--border)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text)]'
                    }`}
                  >
                    <span>{CATEGORY_LABELS[cat]}</span>
                    {badgeCount > 0 ? (
                      <span
                        className="rounded-full px-1.5 py-0.2 text-[10px] font-bold tabular-nums"
                        style={
                          active
                            ? { backgroundColor: 'var(--brand-soft)', color: 'var(--brand-text)' }
                            : { backgroundColor: 'var(--surface)', color: 'var(--text-muted)' }
                        }
                      >
                        {badgeCount}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          ) : null}

          {/* Grouped Items List */}
          <div className="max-h-[380px] overflow-y-auto p-2">
            {loading && !data ? (
              <div className="space-y-2 p-2">
                <div className="h-14 animate-pulse rounded-xl bg-[var(--surface-subtle)]" />
                <div className="h-14 animate-pulse rounded-xl bg-[var(--surface-subtle)]" />
              </div>
            ) : visibleItems.length === 0 ? (
              <div className="px-4 py-10 text-center">
                <div
                  className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl border"
                  style={{
                    borderColor: 'var(--ok-border)',
                    backgroundColor: 'var(--ok-bg)',
                    color: 'var(--ok-text)',
                  }}
                >
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    className="h-5 w-5"
                    aria-hidden="true"
                  >
                    <path d="m5 13 4 4L19 7" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </div>
                <p className="mt-3 text-xs font-semibold text-[var(--text)]">
                  كل شيء تحت السيطرة — لا توجد تنبيهات جديدة
                </p>
                <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                  يتم تجميع التنبيهات ذكياً حسب الفئة والتذكرة دون إزعاج أو تكرار.
                </p>
              </div>
            ) : (
              <div className="space-y-1">
                {visibleItems.map((item) => {
                  const catStyle = getCategoryStyle(item.category);
                  return (
                    <button
                      key={item.groupKey}
                      type="button"
                      onClick={() => void handleItemClick(item)}
                      className={`flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-right transition-colors hover:bg-[var(--surface-subtle)] ${
                        item.unread ? 'bg-[var(--surface-subtle)]/60' : ''
                      }`}
                    >
                      <div
                        className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border"
                        style={{
                          backgroundColor: catStyle.bg,
                          borderColor: catStyle.border,
                          color: catStyle.text,
                        }}
                      >
                        <CategoryGlyph category={item.category} />
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-xs font-bold text-[var(--text)]">
                            {item.title.ar}
                          </span>
                          <span className="shrink-0 text-[10px] text-[var(--text-muted)]">
                            {formatRelativeAr(item.latestActivityAt)}
                          </span>
                        </div>
                        <p className="mt-0.5 line-clamp-2 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                          {item.summary.ar}
                        </p>
                      </div>

                      {item.unread ? (
                        <span
                          className="mt-2 h-2 w-2 shrink-0 rounded-full bg-[#E11D48]"
                          aria-label="غير مقروء"
                        />
                      ) : null}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
