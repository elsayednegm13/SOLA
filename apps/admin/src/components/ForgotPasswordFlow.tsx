'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import { MoonIcon, ShieldLockIcon, SunIcon } from '@/components/Icons';
import { useAdminTheme } from '@/components/ThemeProvider';
import { useToast } from '@/components/ToastProvider';
import { AdminApiError, AdminPasswordResetApi } from '@/lib/admin-api';

export function ForgotPasswordFlow() {
  const router = useRouter();
  const { pushToast } = useToast();
  const { isDark, toggleTheme } = useAdminTheme();

  const [mounted, setMounted] = useState(false);
  const [step, setStep] = useState<1 | 2>(1);
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [sandboxHint, setSandboxHint] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (cooldown <= 0) return;
    const id = setInterval(() => {
      setCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(id);
  }, [cooldown]);

  const requestResetCode = async (targetEmail: string) => {
    setError(null);
    setSubmitting(true);
    try {
      const res = await AdminPasswordResetApi.forgotPassword(targetEmail.trim());
      const message =
        res.message?.ar ||
        'إذا كان البريد الإلكتروني مسجلاً لدينا، فقد تم إرسال رمز التحقق المكوّن من 6 أرقام عبر البريد.';
      setInfoMessage(message);
      setSandboxHint(res.sandboxCode ?? null);
      setCooldown(60);
      setStep(2);
      pushToast({
        title: 'تم إرسال رمز التحقق',
        description: message,
        tone: 'info',
      });
    } catch (err) {
      setError(
        err instanceof AdminApiError
          ? err.message
          : 'تعذّر إرسال طلب استعادة كلمة المرور. يرجى المحاولة لاحقاً.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleStep1Submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    await requestResetCode(email);
  };

  const handleStep2Submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!/^\d{6}$/.test(code.trim())) {
      setError('يرجى إدخال رمز التحقق المكوّن من 6 أرقام بالضبط.');
      return;
    }
    if (newPassword.length < 8) {
      setError('كلمة المرور الجديدة يجب أن تتكون من 8 أحرف على الأقل.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('تأكيد كلمة المرور الجديدة غير متطابق.');
      return;
    }

    setSubmitting(true);
    try {
      await AdminPasswordResetApi.resetPassword({
        email: email.trim(),
        code: code.trim(),
        newPassword,
      });
      pushToast({
        title: 'تم استعادة كلمة المرور بنجاح',
        description: 'يمكنك الآن تسجيل الدخول بكلمة المرور الجديدة.',
        tone: 'success',
      });
      router.replace('/login?resetSuccess=1');
    } catch (err) {
      setError(
        err instanceof AdminApiError
          ? err.message
          : 'تعذّر إتمام استعادة كلمة المرور. تحقّق من الرمز وحاول مجدداً.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-dvh w-full overflow-x-hidden bg-[var(--bg)] lg:grid lg:grid-cols-12 lg:bg-[var(--login-main-bg)]">
      {/* Right Column (RTL Start — lg:col-span-7) */}
      <main className="flex min-h-dvh flex-col justify-between bg-[var(--bg)] lg:col-span-7 lg:bg-[var(--login-main-bg)]">
        <header className="flex h-16 shrink-0 items-center justify-between border-b border-[var(--border)] bg-[var(--surface)] px-5 sm:px-8 lg:border-b-0 lg:bg-transparent">
          <Link href="/login" className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#E11D48] text-base font-bold text-white shadow-xs">
              س
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-sm font-bold tracking-tight text-[var(--text)]">سولا</span>
              <span className="text-[11px] font-medium text-[var(--text-muted)]" dir="ltr">
                Sola
              </span>
            </div>
          </Link>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={
              mounted && isDark ? 'التبديل إلى الوضع الفاتح' : 'التبديل إلى الوضع الداكن'
            }
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-semibold text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text)]"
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

        <section className="flex flex-1 items-center justify-center px-4 py-6 sm:px-8">
          <div className="w-full max-w-[420px] rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 shadow-sm sm:p-8 lg:max-w-[400px] lg:rounded-none lg:border-0 lg:bg-transparent lg:p-0 lg:shadow-none">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-[var(--brand-border)] bg-[var(--brand-soft)] px-3 py-1 text-[11px] font-semibold text-[var(--brand-text)]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#E11D48]" />
              <span>استعادة الوصول الآمن</span>
            </div>

            <h1 className="mt-4 text-2xl font-bold tracking-tight text-[var(--text)]">
              {step === 1 ? 'نسيت كلمة المرور؟' : 'تعيين كلمة مرور جديدة'}
            </h1>
            <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
              {step === 1
                ? 'أدخل بريدك الإداري لإرسال رمز تحقق مكوّن من 6 أرقام عبر البريد الإلكتروني.'
                : 'أدخل رمز التحقق المكوّن من 6 أرقام ثم اختر كلمة مرور قوية جديدة.'}
            </p>

            {infoMessage ? (
              <div
                role="status"
                className="mt-5 rounded-xl border px-3.5 py-2.5 text-xs font-medium leading-relaxed"
                style={{
                  borderColor: 'var(--ok-border)',
                  backgroundColor: 'var(--ok-bg)',
                  color: 'var(--ok-text)',
                }}
              >
                <div>{infoMessage}</div>
                {sandboxHint ? (
                  <div className="mt-1.5 border-t border-emerald-500/20 pt-1.5 text-[11px] opacity-90">
                    رمز بيئة التطوير (Sandbox):{' '}
                    <code dir="ltr" className="font-mono font-bold">
                      {sandboxHint}
                    </code>
                  </div>
                ) : null}
              </div>
            ) : null}

            {error ? (
              <div
                role="alert"
                className="mt-5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs font-medium leading-relaxed text-[var(--danger-text)]"
              >
                {error}
              </div>
            ) : null}

            {step === 1 ? (
              <form onSubmit={(e) => void handleStep1Submit(e)} className="mt-6 space-y-4">
                <div>
                  <label
                    htmlFor="reset-email"
                    className="mb-1.5 block text-xs font-semibold text-[var(--text)]"
                  >
                    البريد الإلكتروني الإداري
                  </label>
                  <input
                    id="reset-email"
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
                    className="h-11 w-full rounded-xl border border-[var(--border-strong)] bg-[var(--input-bg)] px-3.5 text-left text-sm text-[var(--text)] placeholder:text-[var(--text-muted)] focus-visible:border-rose-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/25"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#E11D48] px-5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#BE123C] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {submitting ? 'جاري إرسال رمز التحقق...' : 'إرسال رمز التحقق (6 أرقام)'}
                </button>
              </form>
            ) : (
              <form onSubmit={(e) => void handleStep2Submit(e)} className="mt-6 space-y-4">
                <div>
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <label
                      htmlFor="reset-code"
                      className="block text-xs font-semibold text-[var(--text)]"
                    >
                      رمز التحقق (6 أرقام)
                    </label>
                    <button
                      type="button"
                      disabled={cooldown > 0 || submitting}
                      onClick={() => void requestResetCode(email)}
                      className="text-[11px] font-semibold text-[var(--brand-text)] hover:underline disabled:text-[var(--text-muted)] disabled:no-underline"
                    >
                      {cooldown > 0 ? `إعادة الإرسال بعد ${cooldown} ث` : 'إعادة إرسال الرمز'}
                    </button>
                  </div>
                  <input
                    id="reset-code"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    dir="ltr"
                    value={code}
                    onChange={(e) => {
                      setCode(e.target.value.replace(/\D/g, '').slice(0, 6));
                      if (error) setError(null);
                    }}
                    placeholder="123456"
                    className="h-11 w-full rounded-xl border border-[var(--border-strong)] bg-[var(--input-bg)] px-3.5 text-center font-mono text-base font-bold tracking-[0.35em] text-[var(--text)] placeholder:tracking-normal placeholder:font-normal placeholder:text-[var(--text-muted)] focus-visible:border-rose-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/25"
                  />
                </div>

                <div>
                  <label
                    htmlFor="reset-new-password"
                    className="mb-1.5 block text-xs font-semibold text-[var(--text)]"
                  >
                    كلمة المرور الجديدة
                  </label>
                  <div className="relative flex items-center">
                    <input
                      id="reset-new-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={8}
                      autoComplete="new-password"
                      dir="ltr"
                      value={newPassword}
                      onChange={(e) => {
                        setNewPassword(e.target.value);
                        if (error) setError(null);
                      }}
                      placeholder="••••••••••••"
                      className="h-11 w-full rounded-xl border border-[var(--border-strong)] bg-[var(--input-bg)] pl-3.5 pr-10 text-left text-sm text-[var(--text)] placeholder:text-[var(--text-muted)] focus-visible:border-rose-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/25"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                      className="absolute right-2 flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text)]"
                    >
                      <span className="text-[11px] font-semibold">
                        {showPassword ? 'إخفاء' : 'إظهار'}
                      </span>
                    </button>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="reset-confirm-password"
                    className="mb-1.5 block text-xs font-semibold text-[var(--text)]"
                  >
                    تأكيد كلمة المرور الجديدة
                  </label>
                  <input
                    id="reset-confirm-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    autoComplete="new-password"
                    dir="ltr"
                    value={confirmPassword}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder="••••••••••••"
                    className="h-11 w-full rounded-xl border border-[var(--border-strong)] bg-[var(--input-bg)] px-3.5 text-left text-sm text-[var(--text)] placeholder:text-[var(--text-muted)] focus-visible:border-rose-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/25"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#E11D48] px-5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#BE123C] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {submitting ? 'جاري حفظ كلمة المرور...' : 'تأكيد وتعيين كلمة المرور'}
                </button>
              </form>
            )}

            <div className="mt-5 text-center">
              <Link
                href="/login"
                className="text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--brand-text)]"
              >
                ← العودة إلى تسجيل الدخول
              </Link>
            </div>
          </div>
        </section>

        <footer className="shrink-0 px-5 py-4 text-center text-xs text-[var(--text-muted)] sm:px-8">
          © سولا • استعادة محمية عبر Resend وإبطال فوري للجلسات
        </footer>
      </main>

      {/* Left Column (RTL End — lg:col-span-5): Institutional Security Panel */}
      <aside className="login-brand-panel hidden flex-col justify-between border-r border-slate-800/80 p-10 text-slate-100 lg:col-span-5 lg:flex xl:p-12">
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

        <div className="my-auto py-8">
          <div className="inline-flex h-11 w-11 items-center justify-center rounded-2xl border border-rose-400/25 bg-rose-500/10">
            <ShieldLockIcon className="h-5 w-5 text-rose-400" />
          </div>
          <h2 className="mt-5 text-2xl font-bold leading-snug tracking-tight text-white">
            حماية فائقة لحسابات الإدارة
          </h2>
          <p className="mt-3 max-w-md text-sm leading-relaxed text-slate-300">
            تصل رموز الاستعادة المؤقتة بصلاحية 15 دقيقة وبحد أقصى 5 محاولات، ويتم إبطال جميع
            الجلسات المفتوحة فور تعيين كلمة مرور جديدة.
          </p>
        </div>

        <div className="flex items-center justify-between border-t border-white/10 pt-5 text-xs text-slate-400">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-emerald-400" />
            <span>حماية ضد التخمين • Resend RTL • Audit Logged</span>
          </div>
        </div>
      </aside>
    </div>
  );
}
