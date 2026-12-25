'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { CloseIcon } from './Icons';

export type ToastTone = 'success' | 'error' | 'warning' | 'info';

export interface ToastInput {
  title: string;
  description?: string;
  tone: ToastTone;
  durationMs?: number;
}

interface ToastItem {
  id: string;
  title: string;
  description?: string;
  tone: ToastTone;
  durationMs: number;
  paused: boolean;
}

interface ToastTimerEntry {
  timeoutId: ReturnType<typeof setTimeout> | null;
  startedAt: number;
  remainingMs: number;
}

interface ToastContextValue {
  pushToast: (toast: ToastInput) => void;
}

const MAX_CONCURRENT_TOASTS = 4;
const DEDUPE_WINDOW_MS = 1000;

const ToastContext = createContext<ToastContextValue | null>(null);

const TONE_VARS: Record<
  ToastTone,
  {
    border: string;
    accent: string;
    iconBg: string;
    titleColor: string;
    defaultDurationMs: number;
  }
> = {
  success: {
    border: 'var(--ok-border)',
    accent: 'var(--ok-text)',
    iconBg: 'var(--ok-bg)',
    titleColor: 'var(--ok-text)',
    defaultDurationMs: 3500,
  },
  error: {
    border: 'var(--danger-border)',
    accent: 'var(--danger-text)',
    iconBg: 'var(--danger-bg)',
    titleColor: 'var(--danger-text)',
    defaultDurationMs: 5500,
  },
  warning: {
    border: 'var(--warn-border)',
    accent: 'var(--warn-text)',
    iconBg: 'var(--warn-bg)',
    titleColor: 'var(--warn-text)',
    defaultDurationMs: 5500,
  },
  info: {
    border: 'var(--info-border)',
    accent: 'var(--info-text)',
    iconBg: 'var(--info-bg)',
    titleColor: 'var(--info-text)',
    defaultDurationMs: 3500,
  },
};

function ToastToneIcon({ tone }: { tone: ToastTone }) {
  if (tone === 'success') {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2.2}
        className="h-4 w-4"
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="9" />
        <path d="M8.5 12.2 10.9 14.6 15.8 9.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  if (tone === 'error') {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2.2}
        className="h-4 w-4"
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="9" />
        <path d="M9.5 9.5 14.5 14.5M14.5 9.5 9.5 14.5" strokeLinecap="round" />
      </svg>
    );
  }
  if (tone === 'warning') {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2.1}
        className="h-4 w-4"
        aria-hidden="true"
      >
        <path
          d="M12 3.8 21 19.2H3L12 3.8Z"
          strokeLinejoin="round"
        />
        <path d="M12 9.5v4.2" strokeLinecap="round" />
        <circle cx="12" cy="16.4" r="0.8" fill="currentColor" stroke="none" />
      </svg>
    );
  }
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.2}
      className="h-4 w-4"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11.2v4.6" strokeLinecap="round" />
      <circle cx="12" cy="8.2" r="0.9" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const timersRef = useRef<Map<string, ToastTimerEntry>>(new Map());
  const recentSignaturesRef = useRef<Map<string, number>>(new Map());

  const clearTimerFor = useCallback((id: string) => {
    const entry = timersRef.current.get(id);
    if (entry?.timeoutId !== null && entry?.timeoutId !== undefined) {
      clearTimeout(entry.timeoutId);
    }
    timersRef.current.delete(id);
  }, []);

  const dismiss = useCallback(
    (id: string) => {
      clearTimerFor(id);
      setToasts((prev) => prev.filter((item) => item.id !== id));
    },
    [clearTimerFor]
  );

  const scheduleDismiss = useCallback(
    (id: string, delayMs: number) => {
      const existing = timersRef.current.get(id);
      if (existing?.timeoutId !== null && existing?.timeoutId !== undefined) {
        clearTimeout(existing.timeoutId);
      }
      const timeoutId = setTimeout(() => {
        dismiss(id);
      }, delayMs);
      timersRef.current.set(id, {
        timeoutId,
        startedAt: Date.now(),
        remainingMs: delayMs,
      });
    },
    [dismiss]
  );

  const pauseToast = useCallback((id: string) => {
    const entry = timersRef.current.get(id);
    if (!entry || entry.timeoutId === null) return;
    clearTimeout(entry.timeoutId);
    const elapsed = Date.now() - entry.startedAt;
    timersRef.current.set(id, {
      timeoutId: null,
      startedAt: entry.startedAt,
      remainingMs: Math.max(250, entry.remainingMs - elapsed),
    });
    setToasts((prev) =>
      prev.map((item) => (item.id === id ? { ...item, paused: true } : item))
    );
  }, []);

  const resumeToast = useCallback(
    (id: string) => {
      const entry = timersRef.current.get(id);
      if (!entry || entry.timeoutId !== null) return;
      scheduleDismiss(id, entry.remainingMs);
      setToasts((prev) =>
        prev.map((item) => (item.id === id ? { ...item, paused: false } : item))
      );
    },
    [scheduleDismiss]
  );

  const pushToast = useCallback(
    (toast: ToastInput) => {
      const now = Date.now();
      const signature = `${toast.tone}::${toast.title.trim()}::${(toast.description ?? '').trim()}`;

      // Prune expired dedupe signatures and ignore identical repeats within 1s
      for (const [sig, ts] of recentSignaturesRef.current.entries()) {
        if (now - ts >= DEDUPE_WINDOW_MS) {
          recentSignaturesRef.current.delete(sig);
        }
      }
      const lastSeen = recentSignaturesRef.current.get(signature);
      if (lastSeen !== undefined && now - lastSeen < DEDUPE_WINDOW_MS) {
        return;
      }
      recentSignaturesRef.current.set(signature, now);

      const id = `${now}-${Math.random().toString(36).slice(2, 7)}`;
      const toneMeta = TONE_VARS[toast.tone];
      const durationMs =
        typeof toast.durationMs === 'number' && Number.isFinite(toast.durationMs)
          ? Math.max(1000, toast.durationMs)
          : toneMeta.defaultDurationMs;

      const nextItem: ToastItem = {
        id,
        title: toast.title,
        description: toast.description,
        tone: toast.tone,
        durationMs,
        paused: false,
      };

      setToasts((prev) => {
        const combined = [...prev, nextItem];
        if (combined.length > MAX_CONCURRENT_TOASTS) {
          const overflowCount = combined.length - MAX_CONCURRENT_TOASTS;
          const evicted = combined.slice(0, overflowCount);
          evicted.forEach((ev) => clearTimerFor(ev.id));
          return combined.slice(overflowCount);
        }
        return combined;
      });

      scheduleDismiss(id, durationMs);
    },
    [clearTimerFor, scheduleDismiss]
  );

  useEffect(() => {
    const timers = timersRef.current;
    const recent = recentSignaturesRef.current;
    return () => {
      for (const entry of timers.values()) {
        if (entry.timeoutId !== null) {
          clearTimeout(entry.timeoutId);
        }
      }
      timers.clear();
      recent.clear();
    };
  }, []);

  return (
    <ToastContext.Provider value={{ pushToast }}>
      {children}
      <div
        aria-live="polite"
        aria-atomic="false"
        className="pointer-events-none fixed inset-x-4 top-4 z-[100] flex flex-col gap-2.5 sm:left-5 sm:right-auto sm:top-5 sm:w-[380px]"
      >
        {toasts.map((t) => {
          const style = TONE_VARS[t.tone];
          return (
            <div
              key={t.id}
              role={t.tone === 'error' || t.tone === 'warning' ? 'alert' : 'status'}
              onMouseEnter={() => pauseToast(t.id)}
              onMouseLeave={() => resumeToast(t.id)}
              style={{
                borderColor: style.border,
                borderInlineStartWidth: '4px',
                borderInlineStartColor: style.accent,
                backgroundColor: 'var(--surface)',
                boxShadow: 'var(--shadow-md)',
              }}
              className="sola-toast-enter pointer-events-auto relative overflow-hidden rounded-2xl border"
            >
              <div className="flex items-start gap-3 px-4 py-3">
                <span
                  className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-xl border"
                  style={{
                    backgroundColor: style.iconBg,
                    borderColor: style.border,
                    color: style.accent,
                  }}
                >
                  <ToastToneIcon tone={t.tone} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold leading-snug" style={{ color: style.titleColor }}>
                    {t.title}
                  </p>
                  {t.description ? (
                    <p className="mt-0.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                      {t.description}
                    </p>
                  ) : null}
                </div>
                <button
                  type="button"
                  onClick={() => dismiss(t.id)}
                  className="shrink-0 rounded-lg p-1 text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--text)]"
                  aria-label="إغلاق الإشعار"
                >
                  <CloseIcon className="h-4 w-4" />
                </button>
              </div>
              <div className="h-[3px] w-full bg-[var(--surface-subtle)]">
                <div
                  className="sola-toast-bar h-full w-full"
                  style={{
                    backgroundColor: style.accent,
                    animationDuration: `${t.durationMs}ms`,
                    animationPlayState: t.paused ? 'paused' : 'running',
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used within ToastProvider');
  }
  return ctx;
}
