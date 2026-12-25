'use client';

import { normalizeArabicText } from '@sola/shared';
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type InputHTMLAttributes,
  type ReactNode,
  type TextareaHTMLAttributes,
} from 'react';

export interface ExecutiveSelectOption {
  value: string;
  label: string;
  sublabel?: string;
  keywords?: string;
  badge?: string;
}

export interface ExecutiveInputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  hint?: string;
  error?: string;
  icon?: ReactNode;
  requiredMark?: boolean;
  containerClassName?: string;
}

export function ExecutiveInput({
  label,
  hint,
  error,
  icon,
  requiredMark,
  containerClassName = '',
  className = '',
  id,
  ...rest
}: ExecutiveInputProps) {
  const autoId = useId();
  const inputId = id ?? autoId;

  return (
    <div className={containerClassName}>
      {label ? (
        <label
          htmlFor={inputId}
          className="mb-1.5 flex items-center gap-1 text-xs font-semibold text-[var(--text)]"
        >
          <span>{label}</span>
          {requiredMark ? <span className="font-bold text-[var(--danger-text)]">*</span> : null}
        </label>
      ) : null}

      <div className="relative flex items-center">
        {icon ? (
          <span className="pointer-events-none absolute right-3 flex items-center text-[var(--text-muted)]">
            {icon}
          </span>
        ) : null}
        <input
          id={inputId}
          {...rest}
          className={`h-[42px] w-full rounded-xl border bg-[var(--input-bg)] px-3.5 text-xs text-[var(--text)] placeholder:text-[var(--text-muted)] transition-all focus:outline-none focus:ring-2 focus:ring-rose-500/20 disabled:cursor-not-allowed disabled:opacity-55 ${
            icon ? 'pr-9' : ''
          } ${
            error
              ? 'border-[var(--danger-text)] focus:border-[var(--danger-text)]'
              : 'border-[var(--border-strong)] focus:border-[var(--brand)]'
          } ${className}`}
        />
      </div>

      {error ? (
        <p className="mt-1 text-[11px] font-medium text-[var(--danger-text)]">{error}</p>
      ) : hint ? (
        <p className="mt-1 text-[11px] text-[var(--text-muted)]">{hint}</p>
      ) : null}
    </div>
  );
}

export interface ExecutiveTextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  hint?: string;
  error?: string;
  requiredMark?: boolean;
  containerClassName?: string;
}

export function ExecutiveTextarea({
  label,
  hint,
  error,
  requiredMark,
  containerClassName = '',
  className = '',
  id,
  ...rest
}: ExecutiveTextareaProps) {
  const autoId = useId();
  const areaId = id ?? autoId;

  return (
    <div className={containerClassName}>
      {label ? (
        <label
          htmlFor={areaId}
          className="mb-1.5 flex items-center gap-1 text-xs font-semibold text-[var(--text)]"
        >
          <span>{label}</span>
          {requiredMark ? <span className="font-bold text-[var(--danger-text)]">*</span> : null}
        </label>
      ) : null}

      <textarea
        id={areaId}
        {...rest}
        className={`w-full rounded-xl border bg-[var(--input-bg)] px-3.5 py-2.5 text-xs leading-relaxed text-[var(--text)] placeholder:text-[var(--text-muted)] transition-all focus:outline-none focus:ring-2 focus:ring-rose-500/20 disabled:cursor-not-allowed disabled:opacity-55 ${
          error
            ? 'border-[var(--danger-text)] focus:border-[var(--danger-text)]'
            : 'border-[var(--border-strong)] focus:border-[var(--brand)]'
        } ${className}`}
      />

      {error ? (
        <p className="mt-1 text-[11px] font-medium text-[var(--danger-text)]">{error}</p>
      ) : hint ? (
        <p className="mt-1 text-[11px] text-[var(--text-muted)]">{hint}</p>
      ) : null}
    </div>
  );
}

export interface ExecutiveSearchSelectProps {
  label?: string;
  requiredMark?: boolean;
  value: string;
  options: readonly ExecutiveSelectOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  disabled?: boolean;
  searchable?: boolean;
  error?: string;
  className?: string;
}

/**
 * High-contrast custom searchable dropdown (Arabic normalized search via @sola/shared)
 * replacing native HTML <select> elements with uniform 42px height, RTL polish & keyboard nav.
 */
export function ExecutiveSearchSelect({
  label,
  requiredMark,
  value,
  options,
  onChange,
  placeholder = 'اختر خياراً...',
  searchPlaceholder = 'ابحث بالعربية أو الإنجليزية...',
  emptyText = 'لا توجد نتائج مطابقة',
  disabled = false,
  searchable = true,
  error,
  className = '',
}: ExecutiveSearchSelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const selected = useMemo(
    () => options.find((opt) => opt.value === value) ?? null,
    [options, value]
  );

  const filtered = useMemo(() => {
    const q = normalizeArabicText(query);
    if (!q) return options;
    return options.filter((opt) => {
      const haystack = normalizeArabicText(
        `${opt.label} ${opt.sublabel ?? ''} ${opt.keywords ?? ''} ${opt.value}`
      );
      return haystack.includes(q);
    });
  }, [options, query]);

  useEffect(() => {
    if (!open) return;
    const onMouseDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onMouseDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  useEffect(() => {
    if (open && searchable) {
      const id = setTimeout(() => searchRef.current?.focus(), 20);
      return () => clearTimeout(id);
    }
  }, [open, searchable]);

  const handleToggle = () => {
    if (disabled) return;
    setOpen((prev) => {
      const next = !prev;
      if (next) {
        setQuery('');
        setActiveIndex(0);
      }
      return next;
    });
  };

  const handlePick = (nextValue: string) => {
    onChange(nextValue);
    setOpen(false);
    setQuery('');
  };

  const displayLabel = selected ? selected.label : placeholder;

  return (
    <div ref={rootRef} className={`relative min-w-0 ${className}`}>
      {label ? (
        <label className="mb-1.5 flex items-center gap-1 text-xs font-semibold text-[var(--text)]">
          <span>{label}</span>
          {requiredMark ? <span className="font-bold text-[var(--danger-text)]">*</span> : null}
        </label>
      ) : null}

      <button
        type="button"
        disabled={disabled}
        onClick={handleToggle}
        title={displayLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        className={`flex h-[42px] w-full min-w-0 items-center justify-between gap-2 rounded-xl border bg-[var(--input-bg)] px-3 text-right text-xs transition-all focus:outline-none focus:ring-2 focus:ring-rose-500/20 disabled:cursor-not-allowed disabled:opacity-55 ${
          error
            ? 'border-[var(--danger-text)]'
            : open
              ? 'border-[var(--brand)] ring-2 ring-rose-500/20'
              : 'border-[var(--border-strong)] hover:border-[var(--text-muted)]'
        }`}
      >
        <span
          className={`min-w-0 flex-1 truncate ${
            selected ? 'font-medium text-[var(--text)]' : 'text-[var(--text-muted)]'
          }`}
        >
          {displayLabel}
        </span>
        <svg
          viewBox="0 0 20 20"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          className={`h-4 w-4 shrink-0 text-[var(--text-muted)] transition-transform ${
            open ? 'rotate-180 text-[var(--brand)]' : ''
          }`}
          aria-hidden="true"
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="m5 7.5 5 5 5-5" />
        </svg>
      </button>

      {open ? (
        <div
          className="absolute right-0 z-50 mt-1.5 w-full min-w-[200px] overflow-hidden rounded-xl border border-[var(--border-strong)] bg-[var(--surface)]"
          style={{ boxShadow: 'var(--shadow-md)' }}
          role="listbox"
        >
          {searchable && options.length > 5 ? (
            <div className="border-b border-[var(--border)] p-2">
              <input
                ref={searchRef}
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setActiveIndex(0);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    setActiveIndex((prev) => Math.min(filtered.length - 1, prev + 1));
                  } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    setActiveIndex((prev) => Math.max(0, prev - 1));
                  } else if (e.key === 'Enter' && filtered[activeIndex]) {
                    e.preventDefault();
                    handlePick(filtered[activeIndex].value);
                  }
                }}
                placeholder={searchPlaceholder}
                className="h-9 w-full rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-3 text-xs text-[var(--text)] placeholder:text-[var(--text-muted)] focus:border-[var(--brand)] focus:outline-none"
              />
            </div>
          ) : null}

          <div className="max-h-60 overflow-y-auto p-1">
            {filtered.length === 0 ? (
              <div className="px-3 py-4 text-center text-xs text-[var(--text-muted)]">
                {emptyText}
              </div>
            ) : (
              filtered.map((opt, idx) => {
                const isSelected = opt.value === value;
                const isFocused = idx === activeIndex;
                return (
                  <button
                    key={opt.value || '__empty__'}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => handlePick(opt.value)}
                    className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-right text-xs transition-colors ${
                      isSelected
                        ? 'bg-[var(--brand-soft)] font-semibold text-[var(--brand-text)]'
                        : isFocused
                          ? 'bg-[var(--surface-subtle)] text-[var(--text)]'
                          : 'text-[var(--text)] hover:bg-[var(--surface-subtle)]'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate">{opt.label}</div>
                      {opt.sublabel ? (
                        <div className="truncate text-[10px] text-[var(--text-muted)]">
                          {opt.sublabel}
                        </div>
                      ) : null}
                    </div>
                    {isSelected ? (
                      <svg
                        viewBox="0 0 20 20"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.2"
                        className="h-3.5 w-3.5 shrink-0 text-[var(--brand)]"
                      >
                        <path strokeLinecap="round" strokeLinejoin="round" d="m4.5 10.5 3.5 3.5 7.5-8" />
                      </svg>
                    ) : null}
                  </button>
                );
              })
            )}
          </div>
        </div>
      ) : null}

      {error ? (
        <p className="mt-1 text-[11px] font-medium text-[var(--danger-text)]">{error}</p>
      ) : null}
    </div>
  );
}

export function ExecutiveSwitch({
  checked,
  disabled,
  onChange,
  label,
  description,
}: {
  checked: boolean;
  disabled?: boolean;
  onChange: (next: boolean) => void;
  label: string;
  description?: string;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="min-w-0 flex-1">
        <div className="text-xs font-semibold text-[var(--text)]">{label}</div>
        {description ? (
          <div className="mt-0.5 text-[11px] leading-relaxed text-[var(--text-muted)]">
            {description}
          </div>
        ) : null}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors focus:outline-none focus:ring-2 focus:ring-rose-500/20 disabled:cursor-not-allowed disabled:opacity-50 ${
          checked
            ? 'border-[#059669] bg-[#059669]'
            : 'border-[var(--border-strong)] bg-[var(--surface-subtle)]'
        }`}
      >
        <span
          className={`inline-block h-4 w-4 rounded-full bg-white shadow-xs transition-transform ${
            checked ? '-translate-x-5' : '-translate-x-1'
          }`}
        />
      </button>
    </div>
  );
}

export function ExecutiveSegmentedControl<T extends string>({
  value,
  options,
  onChange,
  className = '',
}: {
  value: T;
  options: ReadonlyArray<{ value: T; label: string; badge?: string | number }>;
  onChange: (next: T) => void;
  className?: string;
}) {
  return (
    <div
      className={`inline-flex flex-wrap items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-1 ${className}`}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => onChange(opt.value)}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-all ${
              active
                ? 'bg-[var(--surface)] text-[var(--brand-text)] shadow-xs ring-1 ring-[var(--border)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text)]'
            }`}
          >
            <span>{opt.label}</span>
            {opt.badge !== undefined ? (
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                  active
                    ? 'bg-[var(--brand-soft)] text-[var(--brand-text)]'
                    : 'bg-[var(--surface)] text-[var(--text-muted)]'
                }`}
              >
                {opt.badge}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
