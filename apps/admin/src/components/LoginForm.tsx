'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState, type FormEvent, type KeyboardEvent } from 'react';
import { MoonIcon, ShieldLockIcon, SunIcon } from '@/components/Icons';
import { useAdminTheme } from '@/components/ThemeProvider';
import { useToast } from '@/components/ToastProvider';
import { AdminApiError, apiRequest } from '@/lib/admin-api';
import type { AdminSessionUser } from '@/lib/types';

const CONSOLE_PILLARS = [
  {
    key: 'rbac',
    title: 'صلاحيات مباشرة وعزل شرعي',
    desc: 'تحكم دقيق لكل مشرف مع حماية كاملة لمراجعة بيانات النساء.',
  },
  {
    key: 'ops',
    title: 'تشغيل ومراقبة لحظية',
    desc: 'متابعة التوثيق، البلاغات، الدعم الفني، الحملات، والتحويلات في مكان واحد.',
  },
  {
    key: 'audit',
    title: 'سجل تدقيق وتحكم عن بُعد',
    desc: 'كل إجراء موثّق تلقائياً مع تحديثات فورية لتطبيق الموبايل.',
  },
] as const;

function PillarIcon({ kind }: { kind: (typeof CONSOLE_PILLARS)[number]['key'] }) {
  if (kind === 'rbac') {
    return <ShieldLockIcon className="h-4 w-4 text-rose-400" />;
  }
  if (kind === 'ops') {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.8}
        className="h-4 w-4 text-rose-400"
        aria-hidden="true"
      >
        <path
          d="M3 12h4l2.5-6 5 12 2.5-6H21"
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
      strokeWidth={1.8}
      className="h-4 w-4 text-rose-400"
      aria-hidden="true"
    >
      <rect x="4" y="3.5" width="16" height="17" rx="2.5" />
      <path d="M8.5 9h7M8.5 13h7M8.5 17h4" strokeLinecap="round" />
    </svg>
  );
}

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { pushToast } = useToast();
  const { isDark, toggleTheme } = useAdminTheme();

  const [mounted, setMounted] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [capsLockOn, setCapsLockOn] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const passwordChangedNotice = searchParams.get('passwordChanged') === '1';
  const resetSuccessNotice = searchParams.get('resetSuccess') === '1';

  useEffect(() => {
    setMounted(true);
  }, []);

  const handlePasswordKeyEvent = (e: KeyboardEvent<HTMLInputElement>) => {
    if (typeof e.getModifierState === 'function') {
      setCapsLockOn(e.getModifierState('CapsLock'));
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const res = await apiRequest<{ admin: AdminSessionUser }>('/api/auth/login', {
        method: 'POST',
        json: { email: email.trim(), password },
      });

      pushToast({
        title: `مرحباً ${res.admin.fullName}`,
        description: 'تم تفعيل الجلسة الإدارية المحمية بنجاح.',
        tone: 'success',
      });

      const nextPath = searchParams.get('next');
      const safeTarget =
        nextPath && nextPath.startsWith('/') && !nextPath.startsWith('//') ? nextPath : '/';
      router.replace(safeTarget);
      router.refresh();
    } catch (err) {
      if (err instanceof AdminApiError) {
        setError(
          err.status === 401
            ? 'بيانات الدخول غير صحيحة أو أن الحساب الإداري غير نشط.'
            : err.message
        );
      } else {
        setError('تعذّر الاتصال بخادم المصادقة. يرجى المحاولة مجدداً.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-dvh w-full overflow-x-hidden bg-[var(--bg)] lg:grid lg:grid-cols-12 lg:bg-[var(--login-main-bg)]">
      {/* Right Column (RTL Start — lg:col-span-7): Primary Sign-In Workspace */}
      <main className="flex min-h-dvh flex-col justify-between bg-[var(--bg)] lg:col-span-7 lg:bg-[var(--login-main-bg)]">
        {/* Disciplined 64px Header Bar */}
        <header className="flex h-16 shrink-0 items-center justify-between border-b border-[var(--border)] bg-[var(--surface)] px-5 sm:px-8 lg:border-b-0 lg:bg-transparent">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#E11D48] text-base font-bold text-white shadow-xs">
              س
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-sm font-bold tracking-tight text-[var(--text)]">سولا</span>
              <span className="text-[11px] font-medium text-[var(--text-muted)]" dir="ltr">
                Sola
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={
              mounted && isDark ? 'التبديل إلى الوضع الفاتح' : 'التبديل إلى الوضع الداكن'
            }
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-semibold text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/25"
          >
            {mounted && isDark ? (
              <>
                <SunIcon className="h-3.5 w-3.5 text-amber-400" />
                <span>فاتح</span>
              </>
            ) : (
              <>
                <MoonIcon className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                <span>داكن</span>
              </>
            )}
          </button>
        </header>

        {/* Centered Sign-In Form Area */}
        <section className="flex flex-1 items-center justify-center px-4 py-6 sm:px-8">
          <div className="w-full max-w-[420px] rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 shadow-sm sm:p-8 lg:max-w-[400px] lg:rounded-none lg:border-0 lg:bg-transparent lg:p-0 lg:shadow-none">
            {/* Quiet Badge */}
            <div className="inline-flex items-center gap-1.5 rounded-full border border-[var(--brand-border)] bg-[var(--brand-soft)] px-3 py-1 text-[11px] font-semibold text-[var(--brand-text)]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#E11D48]" />
              <span>بوابة الإدارة والتشغيل</span>
            </div>

            <h1 className="mt-4 text-2xl font-bold tracking-tight text-[var(--text)]">
              تسجيل الدخول
            </h1>
            <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
              أدخل بريدك الإداري وكلمة المرور للوصول إلى مركز القيادة.
            </p>

            {/* Calm Success Banner after password change / reset */}
            {passwordChangedNotice || resetSuccessNotice ? (
              <div
                role="status"
                className="mt-5 flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs font-medium leading-relaxed"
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
                  strokeWidth={2}
                  className="mt-0.5 h-4 w-4 shrink-0"
                  aria-hidden="true"
                >
                  <path d="m5 13 4 4L19 7" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                <span>
                  {resetSuccessNotice
                    ? 'تم تعيين كلمة المرور الجديدة بنجاح وإبطال الجلسات السابقة. يمكنك تسجيل الدخول الآن.'
                    : 'تم تغيير كلمة المرور بنجاح. يرجى تسجيل الدخول بكلمة المرور الجديدة.'}
                </span>
              </div>
            ) : null}

            {/* Compact Error Banner (Shown only on failure, auto-cleared on input edit) */}
            {error ? (
              <div
                role="alert"
                className="mt-5 flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs font-medium leading-relaxed text-[var(--danger-text)]"
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2}
                  className="mt-0.5 h-4 w-4 shrink-0"
                  aria-hidden="true"
                >
                  <circle cx="12" cy="12" r="9" />
                  <path d="M12 8v4.5M12 16h.01" strokeLinecap="round" />
                </svg>
                <span>{error}</span>
              </div>
            ) : null}

            {/* Clean Uniform Form (h-11 controls, space-y-4) */}
            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              {/* Email Field */}
              <div>
                <label
                  htmlFor="admin-email"
                  className="mb-1.5 block text-xs font-semibold text-[var(--text)]"
                >
                  البريد الإلكتروني
                </label>
                <div className="relative flex items-center">
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={1.8}
                    className="pointer-events-none absolute left-3.5 h-4 w-4 text-[var(--text-muted)]"
                    aria-hidden="true"
                  >
                    <rect x="3" y="5" width="18" height="14" rx="2.5" />
                    <path d="m4.5 7 7.5 5.5L19.5 7" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  <input
                    id="admin-email"
                    type="email"
                    required
                    autoComplete="email"
                    dir="ltr"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder="admin@sola.app"
                    className="h-11 w-full rounded-xl border border-[var(--border-strong)] bg-[var(--input-bg)] pl-10 pr-3.5 text-left text-sm text-[var(--text)] placeholder:text-[var(--text-muted)] transition-colors focus-visible:border-rose-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/25"
                  />
                </div>
              </div>

              {/* Password Field */}
              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label
                    htmlFor="admin-password"
                    className="block text-xs font-semibold text-[var(--text)]"
                  >
                    كلمة المرور
                  </label>
                  <div className="flex items-center gap-2">
                    {capsLockOn ? (
                      <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-semibold text-[var(--warn-text)]">
                        Caps Lock مفعّل
                      </span>
                    ) : null}
                    <Link
                      href="/forgot-password"
                      className="text-xs font-semibold text-[var(--brand-text)] hover:underline"
                    >
                      نسيت كلمة المرور؟
                    </Link>
                  </div>
                </div>
                <div className="relative flex items-center">
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={1.8}
                    className="pointer-events-none absolute left-3.5 h-4 w-4 text-[var(--text-muted)]"
                    aria-hidden="true"
                  >
                    <rect x="5" y="11" width="14" height="9" rx="2" />
                    <path d="M8 11V8a4 4 0 1 1 8 0v3" strokeLinecap="round" />
                  </svg>
                  <input
                    id="admin-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    autoComplete="current-password"
                    dir="ltr"
                    value={password}
                    onKeyDown={handlePasswordKeyEvent}
                    onKeyUp={handlePasswordKeyEvent}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder="••••••••••••"
                    className="h-11 w-full rounded-xl border border-[var(--border-strong)] bg-[var(--input-bg)] pl-10 pr-10 text-left text-sm text-[var(--text)] placeholder:text-[var(--text-muted)] transition-colors focus-visible:border-rose-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/25"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                    aria-pressed={showPassword}
                    className="absolute right-2 flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/25"
                  >
                    {showPassword ? (
                      <svg
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth={1.8}
                        className="h-4 w-4"
                        aria-hidden="true"
                      >
                        <path
                          d="M3 3l18 18M10.6 10.6a2 2 0 0 0 2.8 2.8M9.9 5.1A10.5 10.5 0 0 1 12 5c5 0 8.5 3.6 9.5 7-.4 1.3-1.2 2.6-2.3 3.7M6.3 6.3C4.4 7.7 3.1 9.7 2.5 12c1 3.4 4.5 7 9.5 7 1.6 0 3.1-.4 4.4-1"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    ) : (
                      <svg
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth={1.8}
                        className="h-4 w-4"
                        aria-hidden="true"
                      >
                        <path
                          d="M2.5 12C3.5 8.6 7 5 12 5s8.5 3.6 9.5 7c-1 3.4-4.5 7-9.5 7s-8.5-3.6-9.5-7Z"
                          strokeLinejoin="round"
                        />
                        <circle cx="12" cy="12" r="3" />
                      </svg>
                    )}
                  </button>
                </div>
              </div>

              {/* Primary Submit Button */}
              <button
                type="submit"
                disabled={submitting}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#E11D48] px-5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#BE123C] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/30 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitting ? (
                  <>
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      className="h-4 w-4 animate-spin text-white"
                      aria-hidden="true"
                    >
                      <circle
                        cx="12"
                        cy="12"
                        r="9"
                        stroke="currentColor"
                        strokeWidth="2.5"
                        strokeOpacity="0.28"
                      />
                      <path
                        d="M21 12a9 9 0 0 0-9-9"
                        stroke="currentColor"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                      />
                    </svg>
                    <span>جاري التحقق وتأمين الجلسة...</span>
                  </>
                ) : (
                  <span>تسجيل الدخول</span>
                )}
              </button>
            </form>
          </div>
        </section>

        {/* Quiet Single-Line Footer */}
        <footer className="shrink-0 px-5 py-4 text-center text-xs text-[var(--text-muted)] sm:px-8">
          © سولا • جلسات محمية بـ HttpOnly وسجل تدقيق شامل
        </footer>
      </main>

      {/* Left Column (RTL End — lg:col-span-5, hidden below lg): Institutional Brand Panel */}
      <aside className="login-brand-panel hidden flex-col justify-between border-r border-slate-800/80 p-10 text-slate-100 lg:col-span-5 lg:flex xl:p-12">
        {/* Top: White Sola Brand Lockup */}
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-lg font-bold text-[#0F172A] shadow-sm">
            س
          </div>
          <div>
            <div className="text-sm font-bold text-white">سولا</div>
            <div className="text-xs font-medium text-slate-400" dir="ltr">
              Sola Admin Console
            </div>
          </div>
        </div>

        {/* Middle: Executive Headline + One Clean Unified Summary Card */}
        <div className="my-auto py-8">
          <h2 className="text-2xl font-bold leading-snug tracking-tight text-white xl:text-[26px]">
            إدارة كاملة بدقة وأمان
          </h2>
          <p className="mt-3 max-w-md text-sm leading-relaxed text-slate-300">
            منظومة تشغيل مؤسسية موحّدة لإدارة التوثيق، الحماية، الدعم، والحملات بأعلى معايير
            الخصوصية والسرعة.
          </p>

          <div className="mt-8 divide-y divide-white/10 rounded-2xl border border-white/10 bg-white/[0.04] backdrop-blur-xs">
            {CONSOLE_PILLARS.map((item) => (
              <div key={item.key} className="flex items-start gap-3.5 p-4">
                <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-rose-400/20 bg-rose-500/10">
                  <PillarIcon kind={item.key} />
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="text-xs font-bold text-white">{item.title}</h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-300">{item.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Bottom: Calm Institutional Status Strip */}
        <div className="flex items-center justify-between border-t border-white/10 pt-5 text-xs text-slate-400">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-emerald-400" />
            <span>بيئة التشغيل المؤسسية • RTL • الإصدار 2.0</span>
          </div>
        </div>
      </aside>
    </div>
  );
}
