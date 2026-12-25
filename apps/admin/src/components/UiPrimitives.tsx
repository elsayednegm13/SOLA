'use client';

import type { ReactNode } from 'react';
import type { Gender } from '@sola/shared';
import { getGenderScopeLabel } from '@/lib/rbac';
import { CloseIcon, ShieldLockIcon } from './Icons';

export function PageHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-4 border-b border-[var(--border)] pb-5">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-[var(--text)] sm:text-2xl">{title}</h1>
        {subtitle ? (
          <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)] sm:text-sm">
            {subtitle}
          </p>
        ) : null}
      </div>
      {action ? <div className="flex flex-wrap items-center gap-2">{action}</div> : null}
    </div>
  );
}

export type SemanticAccent = 'brand' | 'accent' | 'emerald' | 'amber' | 'info' | 'gold' | 'neutral';

const STAT_ACCENT_STYLES: Record<SemanticAccent, { bg: string; border: string; text: string }> = {
  brand: { bg: 'var(--brand-soft)', border: 'var(--brand-border)', text: 'var(--brand-text)' },
  accent: { bg: 'var(--accent-soft)', border: 'var(--accent-border)', text: 'var(--accent-text)' },
  emerald: { bg: 'var(--ok-bg)', border: 'var(--ok-border)', text: 'var(--ok-text)' },
  amber: { bg: 'var(--warn-bg)', border: 'var(--warn-border)', text: 'var(--warn-text)' },
  info: { bg: 'var(--info-bg)', border: 'var(--info-border)', text: 'var(--info-text)' },
  gold: { bg: 'var(--gold-bg)', border: 'var(--gold-border)', text: 'var(--gold-text)' },
  neutral: { bg: 'var(--neutral-bg)', border: 'var(--neutral-border)', text: 'var(--neutral-text)' },
};

export function StatCard({
  label,
  value,
  hint,
  accent = 'accent',
  icon,
  trendPct,
}: {
  label: string;
  value: string | number;
  hint?: string;
  accent?: SemanticAccent;
  icon?: ReactNode;
  trendPct?: number | null;
}) {
  const palette = STAT_ACCENT_STYLES[accent];
  const hasTrend = typeof trendPct === 'number';
  const trendPositive = (trendPct ?? 0) >= 0;

  return (
    <div className="exec-card p-5 transition-colors hover:border-[var(--border-strong)]">
      <div className="flex items-start justify-between gap-3">
        <span className="text-xs font-semibold text-[var(--text-secondary)]">{label}</span>
        {icon ? (
          <div
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border"
            style={{
              backgroundColor: palette.bg,
              borderColor: palette.border,
              color: palette.text,
            }}
          >
            {icon}
          </div>
        ) : (
          <span
            className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold"
            style={{
              backgroundColor: palette.bg,
              borderColor: palette.border,
              color: palette.text,
            }}
          >
            <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: palette.text }} />
            مباشر
          </span>
        )}
      </div>
      <div className="mt-3 flex items-baseline justify-between gap-2">
        <div className="text-2xl font-bold tracking-tight text-[var(--text)] tabular-nums sm:text-3xl">
          {value}
        </div>
        {hasTrend ? (
          <span
            dir="ltr"
            className="inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-bold tabular-nums"
            style={
              trendPositive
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
            {trendPositive ? `+${trendPct}%` : `${trendPct}%`}
          </span>
        ) : null}
      </div>
      {hint ? <p className="mt-1.5 text-xs text-[var(--text-muted)]">{hint}</p> : null}
    </div>
  );
}

export type BadgeTone =
  | 'brand'
  | 'accent'
  | 'info'
  | 'emerald'
  | 'amber'
  | 'gold'
  | 'rose'
  | 'neutral';

const BADGE_STYLES: Record<BadgeTone, { bg: string; border: string; text: string }> = {
  brand: { bg: 'var(--brand-soft)', border: 'var(--brand-border)', text: 'var(--brand-text)' },
  accent: { bg: 'var(--accent-soft)', border: 'var(--accent-border)', text: 'var(--accent-text)' },
  info: { bg: 'var(--info-bg)', border: 'var(--info-border)', text: 'var(--info-text)' },
  emerald: { bg: 'var(--ok-bg)', border: 'var(--ok-border)', text: 'var(--ok-text)' },
  amber: { bg: 'var(--warn-bg)', border: 'var(--warn-border)', text: 'var(--warn-text)' },
  gold: { bg: 'var(--gold-bg)', border: 'var(--gold-border)', text: 'var(--gold-text)' },
  rose: { bg: 'var(--danger-bg)', border: 'var(--danger-border)', text: 'var(--danger-text)' },
  neutral: { bg: 'var(--neutral-bg)', border: 'var(--neutral-border)', text: 'var(--neutral-text)' },
};

export function Badge({
  children,
  tone = 'neutral',
}: {
  children: ReactNode;
  tone?: BadgeTone;
}) {
  const style = BADGE_STYLES[tone];
  return (
    <span
      className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold"
      style={{
        backgroundColor: style.bg,
        borderColor: style.border,
        color: style.text,
      }}
    >
      {children}
    </span>
  );
}

export function GenderScopeBanner({ gender, context }: { gender: Gender; context: 'kyc' | 'reports' }) {
  const scope = getGenderScopeLabel(gender);
  const extra =
    context === 'kyc'
      ? 'الروابط المؤقتة لوثائق الهوية صالحة 60 ثانية فقط، وتُحذف الوثائق آلياً بعد 72 ساعة من القرار.'
      : 'لا تُعرض أرقام الجوال أو ولي الأمر أبداً، وتبقى الصور المرسلة داخل المحادثة مموّهة أثناء المراجعة.';

  return (
    <div
      className="mb-5 flex items-start gap-3 rounded-2xl border p-4"
      style={
        scope.isFemale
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
      <ShieldLockIcon className="mt-0.5 h-5 w-5 shrink-0" />
      <div className="min-w-0">
        <p className="text-sm font-bold">{scope.title}</p>
        <p className="mt-0.5 text-xs leading-relaxed text-[var(--text-secondary)]">
          {scope.subtitle} {extra}
        </p>
      </div>
    </div>
  );
}

export function SkeletonRows({ rows = 5 }: { rows?: number }) {
  return (
    <div className="exec-card space-y-3 p-5">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="sola-shimmer h-11 w-full rounded-xl" />
      ))}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--surface)] px-6 py-12 text-center">
      <div
        className="flex h-12 w-12 items-center justify-center rounded-2xl border"
        style={{
          backgroundColor: 'var(--surface-subtle)',
          borderColor: 'var(--border)',
          color: 'var(--text-muted)',
        }}
      >
        <ShieldLockIcon className="h-6 w-6" />
      </div>
      <h3 className="mt-4 text-base font-bold text-[var(--text)]">{title}</h3>
      <p className="mt-1 max-w-md text-xs leading-relaxed text-[var(--text-secondary)]">
        {description}
      </p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function ErrorBanner({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div
      className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3.5 text-sm"
      style={{
        borderColor: 'var(--danger-border)',
        backgroundColor: 'var(--danger-bg)',
        color: 'var(--danger-text)',
      }}
    >
      <span className="font-medium">{message}</span>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="rounded-xl border border-[var(--danger-border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-semibold text-[var(--danger-text)] hover:opacity-90"
        >
          إعادة المحاولة
        </button>
      ) : null}
    </div>
  );
}

export function PaginationBar({
  page,
  limit,
  total,
  onPageChange,
}: {
  page: number;
  limit: number;
  total: number;
  onPageChange: (nextPage: number) => void;
}) {
  const totalPages = Math.max(1, Math.ceil(total / limit));
  return (
    <div className="exec-card mt-4 flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs text-[var(--text-secondary)] tabular-nums">
      <span>
        الإجمالي: <strong className="text-[var(--text)]">{total}</strong> سجل • الصفحة{' '}
        <strong className="text-[var(--text)]">{page}</strong> من{' '}
        <strong className="text-[var(--text)]">{totalPages}</strong>
      </span>
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          className="exec-btn-secondary px-3 py-1.5 text-xs"
        >
          السابق
        </button>
        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          className="exec-btn-secondary px-3 py-1.5 text-xs"
        >
          التالي
        </button>
      </div>
    </div>
  );
}

export function ModalShell({
  open,
  title,
  subtitle,
  onClose,
  maxWidth = 'max-w-3xl',
  children,
}: {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  maxWidth?: string;
  children: ReactNode;
}) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center overflow-y-auto bg-slate-950/55 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
    >
      <div
        className={`my-8 w-full ${maxWidth} rounded-2xl border border-[var(--border)] bg-[var(--surface)]`}
        style={{ boxShadow: 'var(--shadow-md)' }}
      >
        <div className="flex items-start justify-between gap-3 border-b border-[var(--border)] px-6 py-4">
          <div className="min-w-0">
            <h2 className="text-base font-bold text-[var(--text)] sm:text-lg">{title}</h2>
            {subtitle ? (
              <p className="mt-0.5 text-xs text-[var(--text-secondary)]">{subtitle}</p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text)]"
            aria-label="إغلاق النافذة"
          >
            <CloseIcon className="h-5 w-5" />
          </button>
        </div>
        <div className="max-h-[80vh] overflow-y-auto p-6">{children}</div>
      </div>
    </div>
  );
}
