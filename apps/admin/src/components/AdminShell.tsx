'use client';

import { ADMIN_ROLE_LOOKUPS } from '@sola/shared';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { apiRequest, DashboardAdminApi } from '@/lib/admin-api';
import {
  canAccessRoute,
  getAdminBadgeLabel,
  getAllowedNavGroups,
  getNavItemForPathname,
  getSupportScopeBadge,
} from '@/lib/rbac';
import type { AdminSessionUser, HealthResponse, QueuesSummaryResponse } from '@/lib/types';
import { AdminSessionProvider, useAdminSession } from './AdminSessionContext';
import { CommandPalette } from './CommandPalette';
import {
  ChevronLeftIcon,
  CloseIcon,
  LogoutIcon,
  MenuIcon,
  MoonIcon,
  NavIcon,
  ShieldLockIcon,
  SunIcon,
} from './Icons';
import { NotificationCenter } from './NotificationCenter';
import { useAdminTheme } from './ThemeProvider';
import { useToast } from './ToastProvider';

function AdminAvatarBadge({
  admin,
  sizeClass = 'h-8 w-8 text-xs',
}: {
  admin: AdminSessionUser;
  sizeClass?: string;
}) {
  if (admin.avatarUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={admin.avatarUrl}
        alt={admin.fullName}
        className={`${sizeClass} shrink-0 rounded-full border border-[var(--border)] object-cover`}
      />
    );
  }
  return (
    <div
      className={`${sizeClass} flex shrink-0 items-center justify-center rounded-full font-bold text-white`}
      style={{
        backgroundColor: admin.gender === 'female' ? 'var(--brand)' : 'var(--accent)',
      }}
    >
      {admin.fullName.trim().slice(0, 1) || 'س'}
    </div>
  );
}

function AdminShellInner({ children }: { children: ReactNode }) {
  const admin = useAdminSession();
  const pathname = usePathname();
  const router = useRouter();
  const { pushToast } = useToast();
  const { isDark, toggleTheme } = useAdminTheme();

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [queues, setQueues] = useState<QueuesSummaryResponse | null>(null);
  const accountMenuRef = useRef<HTMLDivElement>(null);

  const navGroups = getAllowedNavGroups(admin);
  const currentNav = getNavItemForPathname(pathname);
  const routeAllowed = canAccessRoute(admin, pathname);
  const breadcrumbLabel =
    pathname === '/profile' ? 'ملفي الشخصي' : (currentNav?.label ?? 'لوحة التحكم');

  // Global Ctrl+K / Cmd+K shortcut for Command Palette
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Close account dropdown on outside click or Escape
  useEffect(() => {
    if (!accountMenuOpen) return;
    const onMouseDown = (e: MouseEvent) => {
      if (accountMenuRef.current && !accountMenuRef.current.contains(e.target as Node)) {
        setAccountMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAccountMenuOpen(false);
    };
    document.addEventListener('mousedown', onMouseDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [accountMenuOpen]);

  // Poll live sidebar queue badges silently every 45s
  useEffect(() => {
    let active = true;
    const loadQueues = async () => {
      try {
        const summary = await DashboardAdminApi.getQueuesSummary();
        if (active) setQueues(summary);
      } catch {
        // Silent fallback on transient network hiccup
      }
    };
    void loadQueues();
    const interval = setInterval(() => void loadQueues(), 45_000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [pathname]);

  useEffect(() => {
    let active = true;
    const loadHealth = async () => {
      try {
        const res = await fetch('/api/health', { cache: 'no-store' });
        const data = (await res.json()) as HealthResponse;
        if (active) setHealth(data);
      } catch {
        if (active) {
          setHealth({
            status: 'down',
            dependencies: { database: 'down', redis: 'down', storage: 'down' },
          });
        }
      }
    };
    void loadHealth();
    const interval = setInterval(() => void loadHealth(), 45_000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, []);

  useEffect(() => {
    setDrawerOpen(false);
    setAccountMenuOpen(false);
  }, [pathname]);

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
      pushToast({ title: 'تم تسجيل الخروج بأمان', tone: 'info' });
      router.replace('/login');
      router.refresh();
    } catch {
      router.replace('/login');
    } finally {
      setLoggingOut(false);
    }
  };

  const allDepsUp =
    health?.status === 'ok' &&
    health.dependencies?.database === 'up' &&
    health.dependencies?.redis === 'up' &&
    health.dependencies?.storage === 'up';

  const getQueueBadgeForHref = (href: string): number => {
    if (!queues) return 0;
    if (href === '/kyc') return queues.pendingKyc;
    if (href === '/reports') return queues.openReports;
    if (href === '/support') return queues.openSupportTickets;
    if (href === '/finance') return queues.pendingTransfers;
    return 0;
  };

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[var(--surface)]">
      {/* Brand Header */}
      <div className="flex items-center justify-between border-b border-[var(--border)] px-5 py-4">
        <Link href="/" className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--brand)] text-lg font-bold text-white shadow-xs">
            س
          </div>
          <div>
            <div className="text-sm font-bold tracking-tight text-[var(--text)]">
              مركز قيادة سولا
            </div>
            <div className="text-[11px] font-medium text-[var(--text-muted)]">
              Sola Executive Console
            </div>
          </div>
        </Link>
        <button
          type="button"
          onClick={() => setDrawerOpen(false)}
          className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text)] lg:hidden"
          aria-label="إغلاق القائمة"
        >
          <CloseIcon className="h-5 w-5" />
        </button>
      </div>

      {/* Grouped RBAC Navigation */}
      <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
        {navGroups.map((group) => (
          <div key={group.key}>
            <div className="mb-1.5 px-3 text-[11px] font-semibold tracking-wide text-[var(--text-muted)]">
              {group.label}
            </div>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const isActive =
                  item.href === '/'
                    ? pathname === '/'
                    : pathname === item.href || pathname.startsWith(`${item.href}/`);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-colors ${
                      isActive
                        ? 'font-semibold'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text)]'
                    }`}
                    style={
                      isActive
                        ? {
                            backgroundColor: 'var(--brand-soft)',
                            color: 'var(--brand-text)',
                          }
                        : undefined
                    }
                  >
                    <NavIcon
                      name={item.icon}
                      className={`h-[18px] w-[18px] shrink-0 ${
                        isActive
                          ? 'text-[var(--brand)]'
                          : 'text-[var(--text-muted)] group-hover:text-[var(--text)]'
                      }`}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="truncate leading-snug">{item.label}</div>
                      {item.href === '/support' ? (
                        <div className="truncate text-[10px] font-normal text-[var(--text-muted)]">
                          {getSupportScopeBadge(admin)}
                        </div>
                      ) : null}
                    </div>
                    {(() => {
                      const badgeCount = getQueueBadgeForHref(item.href);
                      if (badgeCount <= 0) return null;
                      return (
                        <span
                          className="inline-flex min-w-[20px] items-center justify-center rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums"
                          style={
                            isActive
                              ? { backgroundColor: 'var(--brand)', color: '#ffffff' }
                              : {
                                  backgroundColor: 'var(--brand-soft)',
                                  color: 'var(--brand-text)',
                                  border: '1px solid var(--brand-border)',
                                }
                          }
                        >
                          {badgeCount > 99 ? '99+' : badgeCount}
                        </span>
                      );
                    })()}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Admin Identity Footer */}
      <div className="border-t border-[var(--border)] p-3.5">
        <Link
          href="/profile"
          className="exec-subtle block p-3 transition-colors hover:border-[var(--border-strong)]"
        >
          <div className="flex items-center gap-2.5">
            <AdminAvatarBadge admin={admin} sizeClass="h-8 w-8 text-xs" />
            <div className="min-w-0 flex-1">
              <div className="truncate text-xs font-bold text-[var(--text)]">{admin.fullName}</div>
              <div className="truncate text-[10px] text-[var(--text-muted)]" dir="ltr">
                {admin.email}
              </div>
            </div>
          </div>
          <div
            className="mt-2 rounded-lg border px-2 py-1 text-[10px] font-semibold"
            style={
              admin.gender === 'female'
                ? {
                    borderColor: 'var(--brand-border)',
                    backgroundColor: 'var(--brand-soft)',
                    color: 'var(--brand-text)',
                  }
                : {
                    borderColor: 'var(--info-border)',
                    backgroundColor: 'var(--info-bg)',
                    color: 'var(--info-text)',
                  }
            }
          >
            {getAdminBadgeLabel(admin)}
          </div>
        </Link>

        <button
          type="button"
          onClick={handleLogout}
          disabled={loggingOut}
          className="exec-btn-secondary mt-2.5 flex w-full items-center justify-center gap-2 px-3 py-2 text-xs"
        >
          <LogoutIcon className="h-3.5 w-3.5" />
          <span>{loggingOut ? 'جاري تسجيل الخروج...' : 'تسجيل الخروج'}</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
      {/* Desktop RTL Right Sidebar */}
      <aside className="fixed inset-y-0 right-0 z-30 hidden w-68 border-l border-[var(--border)] lg:block">
        {sidebarContent}
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {drawerOpen ? (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-[2px]"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="fixed inset-y-0 right-0 z-50 w-72 border-l border-[var(--border)] shadow-2xl">
            {sidebarContent}
          </aside>
        </div>
      ) : null}

      {/* Main Content Area */}
      <div className="flex min-h-screen flex-col lg:pr-68">
        <header
          className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] px-4 py-3 backdrop-blur-md sm:px-6"
          style={{ backgroundColor: 'var(--topbar-bg)' }}
        >
          {/* Right side (RTL start): Mobile Menu + Breadcrumb */}
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="exec-btn-secondary p-2 lg:hidden"
              aria-label="فتح القائمة الجانبية"
            >
              <MenuIcon className="h-4 w-4" />
            </button>

            <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs">
              <Link
                href="/"
                className="font-medium text-[var(--text-muted)] hover:text-[var(--text)]"
              >
                سولا
              </Link>
              <ChevronLeftIcon className="h-3.5 w-3.5 text-[var(--text-muted)]" />
              <span className="font-bold text-[var(--text)]">{breadcrumbLabel}</span>
            </nav>
          </div>

          {/* Left side (RTL end): Ctrl+K + Health + Notifications + Theme + Account Menu */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setCommandOpen(true)}
              className="exec-btn-secondary inline-flex items-center gap-2 px-3 py-1.5 text-xs text-[var(--text-secondary)] hover:text-[var(--text)]"
              aria-label="فتح البحث السريع (Ctrl+K)"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.9"
                className="h-3.5 w-3.5 text-[var(--brand)]"
              >
                <circle cx="11" cy="11" r="7" />
                <path strokeLinecap="round" d="m20 20-3.5-3.5" />
              </svg>
              <span className="hidden sm:inline">بحث سريع...</span>
              <kbd
                dir="ltr"
                className="hidden rounded border border-[var(--border-strong)] bg-[var(--surface-subtle)] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--text-muted)] md:inline"
              >
                Ctrl+K
              </kbd>
            </button>

            <div
              title={
                health?.dependencies
                  ? `API: ${health.status} | DB: ${health.dependencies.database} | Redis: ${health.dependencies.redis} | Storage: ${health.dependencies.storage}`
                  : 'حالة الباك-إند'
              }
              className="hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold sm:inline-flex"
              style={
                health === null
                  ? {
                      borderColor: 'var(--border)',
                      backgroundColor: 'var(--surface-subtle)',
                      color: 'var(--text-muted)',
                    }
                  : allDepsUp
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
              <span
                className={`h-2 w-2 rounded-full ${health === null ? 'animate-pulse' : ''}`}
                style={{
                  backgroundColor:
                    health === null ? 'var(--text-muted)' : allDepsUp ? '#059669' : '#dc2626',
                }}
              />
              <span className="hidden xl:inline">
                {health === null
                  ? 'فحص النظام...'
                  : allDepsUp
                    ? 'API • DB • Redis • Storage'
                    : 'تحذير: خدمة متوقفة'}
              </span>
              <span className="xl:hidden">
                {health === null ? '...' : allDepsUp ? 'متصل' : 'تنبيه'}
              </span>
            </div>

            <NotificationCenter admin={admin} />

            <button
              type="button"
              onClick={toggleTheme}
              className="exec-btn-secondary inline-flex h-[34px] items-center gap-1.5 px-2.5 text-xs"
              aria-label={isDark ? 'التبديل للوضع الفاتح' : 'التبديل للوضع الداكن'}
              title={isDark ? 'الوضع الفاتح' : 'الوضع الداكن'}
            >
              {isDark ? <SunIcon className="h-3.5 w-3.5" /> : <MoonIcon className="h-3.5 w-3.5" />}
              <span className="hidden md:inline">{isDark ? 'فاتح' : 'داكن'}</span>
            </button>

            {/* Admin Account Pill + Dropdown Menu */}
            <div ref={accountMenuRef} className="relative">
              <button
                type="button"
                onClick={() => setAccountMenuOpen((prev) => !prev)}
                aria-expanded={accountMenuOpen}
                aria-label="قائمة حساب المشرف"
                className="exec-btn-secondary inline-flex h-[34px] items-center gap-2 rounded-full pl-2.5 pr-1 text-xs"
              >
                <AdminAvatarBadge admin={admin} sizeClass="h-6 w-6 text-[10px]" />
                <span className="hidden max-w-[130px] truncate font-semibold text-[var(--text)] sm:inline">
                  {admin.fullName}
                </span>
                <svg
                  viewBox="0 0 20 20"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  className={`h-3.5 w-3.5 text-[var(--text-muted)] transition-transform ${
                    accountMenuOpen ? 'rotate-180' : ''
                  }`}
                  aria-hidden="true"
                >
                  <path d="m6 8 4 4 4-4" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>

              {accountMenuOpen ? (
                <div
                  role="menu"
                  className="absolute left-0 z-50 mt-2 w-60 overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] p-1.5"
                  style={{ boxShadow: 'var(--shadow-md)' }}
                >
                  <div className="border-b border-[var(--border)] px-3 py-2.5">
                    <div className="flex items-center gap-2.5">
                      <AdminAvatarBadge admin={admin} sizeClass="h-9 w-9 text-xs" />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-xs font-bold text-[var(--text)]">
                          {admin.fullName}
                        </div>
                        <div className="truncate text-[10px] text-[var(--text-muted)]" dir="ltr">
                          {admin.email}
                        </div>
                      </div>
                    </div>
                    <div className="mt-2 inline-flex items-center gap-1 rounded-md bg-[var(--surface-subtle)] px-2 py-0.5 text-[10px] font-semibold text-[var(--text-secondary)]">
                      <span>{ADMIN_ROLE_LOOKUPS[admin.role]?.ar ?? admin.role}</span>
                      <span>•</span>
                      <span>{admin.gender === 'female' ? 'نطاق نسائي' : 'نطاق ذكور'}</span>
                    </div>
                  </div>

                  <div className="py-1">
                    <Link
                      href="/profile"
                      role="menuitem"
                      onClick={() => setAccountMenuOpen(false)}
                      className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-[var(--text)] transition-colors hover:bg-[var(--surface-subtle)]"
                    >
                      <svg
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.9"
                        className="h-4 w-4 text-[var(--brand)]"
                        aria-hidden="true"
                      >
                        <circle cx="12" cy="8" r="4" />
                        <path
                          d="M4.5 20a7.5 7.5 0 0 1 15 0"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                      <span>ملفي الشخصي</span>
                    </Link>

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setAccountMenuOpen(false);
                        void handleLogout();
                      }}
                      disabled={loggingOut}
                      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-[var(--danger-text)] transition-colors hover:bg-[var(--danger-bg)] disabled:opacity-50"
                    >
                      <LogoutIcon className="h-4 w-4" />
                      <span>{loggingOut ? 'جاري تسجيل الخروج...' : 'تسجيل الخروج'}</span>
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {routeAllowed ? (
            children
          ) : (
            <div className="exec-card mx-auto mt-12 max-w-lg p-8 text-center">
              <div
                className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border"
                style={{
                  borderColor: 'var(--danger-border)',
                  backgroundColor: 'var(--danger-bg)',
                  color: 'var(--danger-text)',
                }}
              >
                <ShieldLockIcon className="h-7 w-7" />
              </div>
              <h2 className="mt-4 text-xl font-bold text-[var(--text)]">
                صلاحية غير مصرح بها (403)
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
                حسابك الحالي لا يملك صلاحية الوصول إلى هذا القسم وفق مصفوفة الصلاحيات الأمنية
                (RBAC) في منصة سولا.
              </p>
              <Link
                href="/"
                className="exec-btn-primary mt-6 inline-flex items-center px-5 py-2.5 text-sm"
              >
                العودة إلى لوحة المؤشرات
              </Link>
            </div>
          )}
        </main>
      </div>

      <CommandPalette admin={admin} open={commandOpen} onClose={() => setCommandOpen(false)} />
    </div>
  );
}

export function AdminShell({
  admin,
  children,
}: {
  admin: AdminSessionUser;
  children: ReactNode;
}) {
  return (
    <AdminSessionProvider admin={admin}>
      <AdminShellInner>{children}</AdminShellInner>
    </AdminSessionProvider>
  );
}
