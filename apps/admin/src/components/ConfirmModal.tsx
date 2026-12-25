'use client';

import { useEffect, useState } from 'react';
import { CloseIcon } from './Icons';

interface ConfirmModalProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel?: string;
  danger?: boolean;
  loading?: boolean;
  requireCheckboxLabel?: string;
  requireReason?: {
    label: string;
    placeholder: string;
    minLength?: number;
  };
  onCancel: () => void;
  onConfirm: (reason?: string) => void | Promise<void>;
}

export function ConfirmModal({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel = 'إلغاء',
  danger = true,
  loading = false,
  requireCheckboxLabel,
  requireReason,
  onCancel,
  onConfirm,
}: ConfirmModalProps) {
  const [checked, setChecked] = useState(false);
  const [reason, setReason] = useState('');

  useEffect(() => {
    if (open) {
      setChecked(false);
      setReason('');
    }
  }, [open]);

  if (!open) return null;

  const minLen = requireReason?.minLength ?? 5;
  const reasonValid = !requireReason || reason.trim().length >= minLen;
  const checkValid = !requireCheckboxLabel || checked;
  const canSubmit = !loading && reasonValid && checkValid;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
    >
      <div
        className="w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6"
        style={{ boxShadow: 'var(--shadow-md)' }}
      >
        <div className="flex items-start justify-between gap-3">
          <h3 className="text-base font-bold text-[var(--text)]">{title}</h3>
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text)]"
            aria-label="إغلاق"
          >
            <CloseIcon className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">{description}</p>

        {requireReason ? (
          <div className="mt-4">
            <label className="block text-xs font-semibold text-[var(--text)]">
              {requireReason.label}
            </label>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={3}
              placeholder={requireReason.placeholder}
              className="exec-input mt-1.5 w-full px-3.5 py-2.5 text-sm"
            />
            <p className="mt-1 text-[11px] text-[var(--text-muted)]">
              الحد الأدنى {minLen} أحرف — يُوثَّق السبب إلزامياً في سجل التدقيق (Audit Log).
            </p>
          </div>
        ) : null}

        {requireCheckboxLabel ? (
          <label
            className="mt-4 flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 text-xs"
            style={{
              borderColor: 'var(--danger-border)',
              backgroundColor: 'var(--danger-bg)',
              color: 'var(--danger-text)',
            }}
          >
            <input
              type="checkbox"
              checked={checked}
              onChange={(e) => setChecked(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-[#dc2626]"
            />
            <span className="leading-relaxed font-medium">{requireCheckboxLabel}</span>
          </label>
        ) : null}

        <div className="mt-6 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            className="exec-btn-secondary px-4 py-2 text-xs"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={() => onConfirm(requireReason ? reason.trim() : undefined)}
            disabled={!canSubmit}
            className={`px-4 py-2 text-xs ${danger ? 'exec-btn-danger' : 'exec-btn-accent'}`}
          >
            {loading ? 'جاري التنفيذ...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
