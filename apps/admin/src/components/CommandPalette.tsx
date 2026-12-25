'use client';

import {
  COUNTRY_LOOKUPS,
  MANUAL_PAYMENT_STATUS_LOOKUPS,
  PLAN_TIER_LOOKUPS,
  SUPPORT_TICKET_STATUS_LOOKUPS,
  normalizeArabicText,
} from '@sola/shared';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { DashboardAdminApi } from '@/lib/admin-api';
import { getAllowedNavItems } from '@/lib/rbac';
import type { AdminSessionUser, GlobalSearchResponse } from '@/lib/types';
import { CloseIcon, NavIcon } from './Icons';

interface PaletteEntry {
  key: string;
  group: 'pages' | 'users' | 'tickets' | 'transfers';
  title: string;
  subtitle: string;
  badge?: string;
  href: string;
}

export function CommandPalette({
  admin,
  open,
  onClose,
}: {
  admin: AdminSessionUser;
  open: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);

  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<GlobalSearchResponse | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);

  const allowedPages = useMemo(() => getAllowedNavItems(admin), [admin]);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setResults(null);
    setActiveIndex(0);
    const id = setTimeout(() => inputRef.current?.focus(), 25);
    return () => clearTimeout(id);
  }, [open]);

  // Debounced live API search
  useEffect(() => {
    if (!open) return;
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults(null);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    const timer = setTimeout(async () => {
      try {
        const res = await DashboardAdminApi.globalSearch(trimmed);
        if (!cancelled) setResults(res);
      } catch {
        if (!cancelled) setResults(null);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 220);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [open, query]);

  const entries = useMemo<PaletteEntry[]>(() => {
    const items: PaletteEntry[] = [];
    const normQ = normalizeArabicText(query);

    const matchingPages = allowedPages.filter((p) => {
      if (!normQ) return true;
      return normalizeArabicText(`${p.label} ${p.description} ${p.href}`).includes(normQ);
    });

    for (const p of matchingPages) {
      items.push({
        key: `page:${p.href}`,
        group: 'pages',
        title: p.label,
        subtitle: p.description,
        badge: 'صفحة',
        href: p.href,
      });
    }

    // Personal profile page is available to every authenticated admin
    const profileSearchable = 'ملفي الشخصي البروفايل الصورة كلمة المرور الصلاحيات /profile';
    if (!normQ || normalizeArabicText(profileSearchable).includes(normQ)) {
      items.push({
        key: 'page:/profile',
        group: 'pages',
        title: 'ملفي الشخصي',
        subtitle: 'الصورة الشخصية، الاسم، تغيير كلمة المرور، والصلاحيات الفعّالة',
        badge: 'حسابي',
        href: '/profile',
      });
    }

    if (results) {
      for (const u of results.users) {
        items.push({
          key: `user:${u.id}`,
          group: 'users',
          title: `${u.firstName || 'حساب غير مكتمل'}${u.age ? ` (${u.age})` : ''}`,
          subtitle: `${COUNTRY_LOOKUPS[u.countryCode]?.flag ?? ''} ${COUNTRY_LOOKUPS[u.countryCode]?.name.ar ?? u.countryCode} • ${u.id.slice(0, 12)}…`,
          badge: u.isDemo ? 'تجريبي' : u.status,
          href: u.href,
        });
      }

      for (const t of results.supportTickets) {
        items.push({
          key: `ticket:${t.id}`,
          group: 'tickets',
          title: `${t.ticketNumber} — ${t.subject}`,
          subtitle: SUPPORT_TICKET_STATUS_LOOKUPS[t.status]?.ar ?? t.status,
          badge: 'تذكرة',
          href: t.href,
        });
      }

      for (const m of results.manualTransfers) {
        items.push({
          key: `transfer:${m.id}`,
          group: 'transfers',
          title: `تحويل ${m.referenceNumber} (${m.amount} ${m.currencyCode})`,
          subtitle: `${m.userFirstName || 'عضو'} • ${PLAN_TIER_LOOKUPS[m.tier]?.ar ?? m.tier}`,
          badge: MANUAL_PAYMENT_STATUS_LOOKUPS[m.status]?.ar ?? m.status,
          href: m.href,
        });
      }
    }

    return items;
  }, [allowedPages, query, results]);

  const safeActiveIndex = Math.min(activeIndex, Math.max(0, entries.length - 1));

  const navigateTo = (href: string) => {
    onClose();
    router.push(href);
  };

  if (!open) return null;

  const groupLabels: Record<PaletteEntry['group'], string> = {
    pages: 'التنقل السريع بين الصفحات',
    users: 'الأعضاء',
    tickets: 'تذاكر الدعم الفني',
    transfers: 'التحويلات اللحظية',
  };

  const groupsOrder: PaletteEntry['group'][] = ['pages', 'users', 'tickets', 'transfers'];

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/60 px-4 pt-[10vh] backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="البحث الشامل وأوامر التنقل"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-full max-w-2xl overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)]"
        style={{ boxShadow: 'var(--shadow-md)' }}
      >
        {/* Search Input Row */}
        <div className="flex items-center gap-3 border-b border-[var(--border)] px-4 py-3.5">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.9"
            className="h-5 w-5 shrink-0 text-[var(--brand)]"
          >
            <circle cx="11" cy="11" r="7" />
            <path strokeLinecap="round" d="m20 20-3.5-3.5" />
          </svg>
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault();
                onClose();
              } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                setActiveIndex((prev) => Math.min(entries.length - 1, prev + 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setActiveIndex((prev) => Math.max(0, prev - 1));
              } else if (e.key === 'Enter' && entries[safeActiveIndex]) {
                e.preventDefault();
                navigateTo(entries[safeActiveIndex].href);
              }
            }}
            placeholder="ابحث عن عضو أو تذكرة (SOLA-...) أو تحويل أو صفحة (الحملات، المالية، الإعدادات)..."
            className="w-full bg-transparent text-sm text-[var(--text)] placeholder:text-[var(--text-muted)] focus:outline-none"
          />
          {loading ? (
            <span className="shrink-0 text-[11px] font-medium text-[var(--brand-text)]">
              جاري البحث...
            </span>
          ) : null}
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text)]"
            aria-label="إغلاق البحث السريع"
          >
            <CloseIcon className="h-4 w-4" />
          </button>
        </div>

        {/* Grouped Results */}
        <div className="max-h-[58vh] overflow-y-auto p-2.5">
          {entries.length === 0 ? (
            <div className="px-4 py-10 text-center text-xs text-[var(--text-muted)]">
              لا توجد نتائج مطابقة لـ «{query}» ضمن صلاحياتك الحالية.
            </div>
          ) : (
            groupsOrder.map((grp) => {
              const groupEntries = entries.filter((e) => e.group === grp);
              if (groupEntries.length === 0) return null;
              return (
                <div key={grp} className="mb-3 last:mb-0">
                  <div className="px-3 pb-1.5 pt-1 text-[11px] font-bold text-[var(--text-muted)]">
                    {groupLabels[grp]}
                  </div>
                  <div className="space-y-0.5">
                    {groupEntries.map((item) => {
                      const flatIdx = entries.indexOf(item);
                      const isActive = flatIdx === safeActiveIndex;
                      const matchedNav =
                        item.group === 'pages'
                          ? allowedPages.find((p) => p.href === item.href)
                          : undefined;
                      return (
                        <button
                          key={item.key}
                          type="button"
                          onMouseEnter={() => setActiveIndex(flatIdx)}
                          onClick={() => navigateTo(item.href)}
                          className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-right transition-colors ${
                            isActive
                              ? 'bg-[var(--brand-soft)] text-[var(--brand-text)]'
                              : 'text-[var(--text)] hover:bg-[var(--surface-subtle)]'
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            {matchedNav ? (
                              <NavIcon
                                name={matchedNav.icon}
                                className={`h-4 w-4 shrink-0 ${
                                  isActive ? 'text-[var(--brand)]' : 'text-[var(--text-muted)]'
                                }`}
                              />
                            ) : (
                              <span className="h-2 w-2 shrink-0 rounded-full bg-[var(--brand)]" />
                            )}
                            <div className="min-w-0">
                              <div className="truncate text-xs font-bold">{item.title}</div>
                              <div className="truncate text-[11px] text-[var(--text-muted)]">
                                {item.subtitle}
                              </div>
                            </div>
                          </div>
                          {item.badge ? (
                            <span className="shrink-0 rounded-full border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5 text-[10px] font-semibold text-[var(--text-secondary)]">
                              {item.badge}
                            </span>
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Keyboard Shortcuts Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] bg-[var(--surface-subtle)] px-4 py-2 text-[11px] text-[var(--text-muted)]">
          <div className="flex items-center gap-3">
            <span>↑ ↓ للتنقل</span>
            <span>Enter للفتح</span>
            <span>Esc للإغلاق</span>
          </div>
          <span>نتائج مقيّدة تلقائياً بصلاحياتك (RBAC)</span>
        </div>
      </div>
    </div>
  );
}
