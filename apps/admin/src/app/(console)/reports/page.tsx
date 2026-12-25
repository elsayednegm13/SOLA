'use client';

import {
  COUNTRY_LOOKUPS,
  GENDER_LOOKUPS,
  REPORT_REASON_CODES,
  REPORT_REASON_LOOKUPS,
  type ReportReasonCode,
} from '@sola/shared';
import { useCallback, useEffect, useState } from 'react';
import { useAdminSession } from '@/components/AdminSessionContext';
import { DataTableSkeleton, UserDetailDrawerSkeleton } from '@/components/AdminSkeletons';
import { ConfirmModal } from '@/components/ConfirmModal';
import { ExecutiveSearchSelect } from '@/components/FormControls';
import { useToast } from '@/components/ToastProvider';
import {
  Badge,
  EmptyState,
  ErrorBanner,
  GenderScopeBanner,
  ModalShell,
  PageHeader,
  PaginationBar,
  type BadgeTone,
} from '@/components/UiPrimitives';
import { adminApi, formatDateAr } from '@/lib/admin-api';
import type {
  ReportActionType,
  ReportDetailsResponse,
  ReportListResponse,
  ReportStatus,
} from '@/lib/types';

const STATUS_LABELS: Record<ReportStatus, { label: string; tone: BadgeTone }> = {
  open: { label: 'مفتوح', tone: 'amber' },
  in_review: { label: 'قيد المراجعة', tone: 'info' },
  resolved: { label: 'تمت المعالجة', tone: 'emerald' },
  dismissed: { label: 'مغلق / محفوظ', tone: 'neutral' },
};

const ACTION_CONFIG: Record<
  ReportActionType,
  { title: string; label: string; description: string; danger: boolean; requireDoubleCheck: boolean }
> = {
  dismiss: {
    title: 'حفظ وإغلاق البلاغ',
    label: 'تأكيد الإغلاق',
    description: 'سيُغلق البلاغ بحالة محفوظة دون اتخاذ إجراء عقابي على المبلَّغ عنه.',
    danger: false,
    requireDoubleCheck: false,
  },
  warn: {
    title: 'إرسال تحذير وخصم -10 من الجدية',
    label: 'تأكيد التحذير',
    description: 'سيُخصم 10 نقاط من مؤشر الجدية (seriousnessScore) للمبلَّغ عنه ويُغلق البلاغ.',
    danger: false,
    requireDoubleCheck: false,
  },
  suspend_user: {
    title: 'إيقاف مؤقت لحساب المبلَّغ عنه',
    label: 'تأكيد الإيقاف المؤقت',
    description: 'سيُوقَف الحساب وتُبطل جميع جلساته وتوكناته فوراً.',
    danger: true,
    requireDoubleCheck: false,
  },
  ban_user: {
    title: 'حظر دائم + حظر الرقم والجهاز',
    label: 'تنفيذ الحظر الدائم',
    description:
      'إجراء حرج غير قابل للتراجع التلقائي: سيُحظر الحساب نهائياً وتُسحب جميع صلاحيات كشف الصور ويُدرج رقم الجوال والجهاز في قائمة الحظر الدائم.',
    danger: true,
    requireDoubleCheck: true,
  },
};

export default function ReportsPage() {
  const admin = useAdminSession();
  const { pushToast } = useToast();

  const [statusFilter, setStatusFilter] = useState<string>('');
  const [reasonFilter, setReasonFilter] = useState<string>('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<ReportListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<ReportDetailsResponse | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  const [pendingAction, setPendingAction] = useState<ReportActionType | null>(null);
  const [acting, setActing] = useState(false);

  const loadReports = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setError(null);
      try {
        const qs = new URLSearchParams({ page: String(page), limit: '20' });
        if (statusFilter) qs.set('status', statusFilter);
        if (reasonFilter) qs.set('reasonCode', reasonFilter);
        const res = await adminApi<ReportListResponse>(`/reports?${qs.toString()}`);
        setData(res);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'تعذّر تحميل طابور البلاغات.');
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [page, statusFilter, reasonFilter]
  );

  useEffect(() => {
    void loadReports();
  }, [loadReports]);

  const openReport = async (reportId: string) => {
    setSelectedId(reportId);
    setDetailLoading(true);
    setDetailError(null);
    try {
      const res = await adminApi<ReportDetailsResponse>(`/reports/${reportId}`);
      setDetail(res);
    } catch (err) {
      setDetail(null);
      setDetailError(err instanceof Error ? err.message : 'تعذّر عرض تفاصيل البلاغ.');
    } finally {
      setDetailLoading(false);
    }
  };

  const executeAction = async (resolutionNote?: string) => {
    if (!detail || !pendingAction || !resolutionNote) return;
    setActing(true);
    try {
      await adminApi(`/reports/${detail.id}/action`, {
        method: 'POST',
        json: { action: pendingAction, resolutionNote },
      });
      pushToast({
        title: 'تم تنفيذ قرار الإشراف بنجاح',
        description: 'تم توثيق القرار في سجل التدقيق (AdminAuditLog).',
        tone: pendingAction === 'ban_user' ? 'warning' : 'success',
      });
      setPendingAction(null);
      setSelectedId(null);
      setDetail(null);
      await loadReports(true);
    } catch (err) {
      pushToast({
        title: 'فشل تنفيذ الإجراء',
        description: err instanceof Error ? err.message : 'خطأ غير متوقع',
        tone: 'error',
      });
    } finally {
      setActing(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="طابور البلاغات وحماية الأعضاء"
        subtitle="مراجعة البلاغات واتخاذ قرارات التحذير أو الإيقاف أو الحظر الدائم ضمن العزل الشرعي للجنس"
      />

      <GenderScopeBanner gender={admin.gender} context="reports" />

      {/* Filters */}
      <div className="exec-card mb-5 grid gap-3 p-4 sm:grid-cols-2 lg:max-w-xl">
        <ExecutiveSearchSelect
          label="الحالة"
          value={statusFilter}
          searchable={false}
          onChange={(val) => {
            setStatusFilter(val);
            setPage(1);
          }}
          options={[
            { value: '', label: 'كل الحالات' },
            { value: 'open', label: 'مفتوح' },
            { value: 'in_review', label: 'قيد المراجعة' },
            { value: 'resolved', label: 'تمت المعالجة' },
            { value: 'dismissed', label: 'محفوظ' },
          ]}
        />

        <ExecutiveSearchSelect
          label="سبب البلاغ"
          value={reasonFilter}
          onChange={(val) => {
            setReasonFilter(val);
            setPage(1);
          }}
          options={[
            { value: '', label: 'كل أسباب البلاغ' },
            ...REPORT_REASON_CODES.map((code) => ({
              value: code,
              label: REPORT_REASON_LOOKUPS[code].ar,
              keywords: REPORT_REASON_LOOKUPS[code].en,
            })),
          ]}
        />
      </div>

      {error ? <ErrorBanner message={error} onRetry={() => void loadReports()} /> : null}

      {loading ? (
        <DataTableSkeleton columns={6} rows={5} />
      ) : !data || data.items.length === 0 ? (
        <EmptyState
          title="لا توجد بلاغات مطابقة"
          description="الطابور نظيف حالياً ضمن فلاتر البحث ونطاق الجنس المصرح لحسابك."
        />
      ) : (
        <>
          <div className="exec-table-wrap">
            <table className="min-w-full text-right text-xs tabular-nums">
              <thead className="exec-thead">
                <tr>
                  <th className="px-4 py-3 font-semibold">المبلِّغ</th>
                  <th className="px-4 py-3 font-semibold">المبلَّغ عنه</th>
                  <th className="px-4 py-3 font-semibold">السبب</th>
                  <th className="px-4 py-3 font-semibold">الحالة</th>
                  <th className="px-4 py-3 font-semibold">التاريخ</th>
                  <th className="px-4 py-3 font-semibold">الإجراء</th>
                </tr>
              </thead>
              <tbody className="exec-tbody">
                {data.items.map((r) => (
                  <tr key={r.id}>
                    <td className="px-4 py-3.5">
                      <div className="font-semibold text-[var(--text)]">
                        {r.reporter.firstName || '—'}
                      </div>
                      <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                        {r.reporter.gender ? GENDER_LOOKUPS[r.reporter.gender].ar : '—'} •{' '}
                        {COUNTRY_LOOKUPS[r.reporter.countryCode]?.flag}
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="font-semibold text-[var(--text)]">
                        {r.reportedUser.firstName || '—'}
                      </div>
                      <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                        الجدية: {r.reportedUser.seriousnessScore} • الحالة: {r.reportedUser.status}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 font-medium text-[var(--text)]">
                      {REPORT_REASON_LOOKUPS[r.reasonCode as ReportReasonCode]?.ar ?? r.reasonCode}
                    </td>
                    <td className="px-4 py-3.5">
                      <Badge tone={STATUS_LABELS[r.status].tone}>{STATUS_LABELS[r.status].label}</Badge>
                    </td>
                    <td className="px-4 py-3.5 text-[var(--text-secondary)]">
                      {formatDateAr(r.createdAt)}
                    </td>
                    <td className="px-4 py-3.5">
                      <button
                        type="button"
                        onClick={() => void openReport(r.id)}
                        className="exec-btn-primary px-3 py-1.5 text-xs"
                      >
                        فحص واتخاذ قرار
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <PaginationBar page={data.page} limit={data.limit} total={data.total} onPageChange={setPage} />
        </>
      )}

      {/* Report Detail Modal */}
      <ModalShell
        open={Boolean(selectedId)}
        title="تفاصيل البلاغ وسجل المحادثة المحمي"
        subtitle="بيانات مختصرة بدون أرقام جوال أو ولي أمر • صور المحادثة مموّهة دائماً • مسجّل في Audit Log"
        onClose={() => {
          setSelectedId(null);
          setDetail(null);
        }}
        maxWidth="max-w-4xl"
      >
        {detailLoading ? (
          <UserDetailDrawerSkeleton />
        ) : detailError ? (
          <ErrorBanner message={detailError} />
        ) : detail ? (
          <div className="space-y-5">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="exec-subtle p-4 text-xs">
                <div className="text-[var(--text-muted)]">طرف البلاغ (المبلِّغ)</div>
                <div className="mt-1.5 text-sm font-bold text-[var(--text)]">
                  {detail.reporter.firstName || '—'} ({detail.reporter.age ?? '—'})
                </div>
                <div className="mt-1 text-[var(--text-secondary)]">
                  {detail.reporter.gender ? GENDER_LOOKUPS[detail.reporter.gender].ar : '—'} •{' '}
                  {COUNTRY_LOOKUPS[detail.reporter.countryCode]?.name.ar}
                </div>
              </div>

              <div
                className="rounded-xl border p-4 text-xs"
                style={{
                  borderColor: 'var(--danger-border)',
                  backgroundColor: 'var(--danger-bg)',
                }}
              >
                <div className="font-semibold text-[var(--danger-text)]">المبلَّغ عنه</div>
                <div className="mt-1.5 text-sm font-bold text-[var(--text)]">
                  {detail.reportedUser.firstName || '—'} ({detail.reportedUser.age ?? '—'})
                </div>
                <div className="mt-1 text-[var(--text-secondary)] tabular-nums">
                  الحالة: <strong>{detail.reportedUser.status}</strong> • مؤشر الجدية:{' '}
                  <strong>{detail.reportedUser.seriousnessScore}</strong>
                </div>
              </div>
            </div>

            <div className="exec-subtle p-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-[var(--text)]">
                  السبب: {REPORT_REASON_LOOKUPS[detail.reasonCode]?.ar ?? detail.reasonCode}
                </span>
                <Badge tone={STATUS_LABELS[detail.status].tone}>
                  {STATUS_LABELS[detail.status].label}
                </Badge>
              </div>
              {detail.details ? (
                <p className="mt-2 leading-relaxed text-[var(--text-secondary)]">{detail.details}</p>
              ) : null}
              {detail.resolutionNote ? (
                <p
                  className="mt-2 rounded-lg border p-2.5 text-xs"
                  style={{
                    borderColor: 'var(--ok-border)',
                    backgroundColor: 'var(--ok-bg)',
                    color: 'var(--ok-text)',
                  }}
                >
                  <strong>ملاحظة القرار السابق:</strong> {detail.resolutionNote}
                </p>
              ) : null}
            </div>

            {/* Last 20 Chat Messages (Blurred-Only Media) */}
            <div>
              <h3 className="mb-2 text-xs font-bold text-[var(--text)]">
                آخر 20 رسالة في المحادثة المرتبطة (الصور مموّهة فقط)
              </h3>
              {detail.recentMessages.length === 0 ? (
                <div className="exec-subtle p-4 text-xs text-[var(--text-muted)]">
                  لا توجد رسائل مرتبطة بهذا البلاغ.
                </div>
              ) : (
                <div className="max-h-64 space-y-2 overflow-y-auto rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-3 text-xs">
                  {detail.recentMessages.map((msg) => {
                    const isReported = msg.senderId === detail.reportedUser.userId;
                    return (
                      <div
                        key={msg.id}
                        className="rounded-xl border p-3"
                        style={
                          msg.senderType === 'system'
                            ? {
                                borderColor: 'var(--border)',
                                backgroundColor: 'var(--surface)',
                                color: 'var(--text-muted)',
                                textAlign: 'center',
                              }
                            : isReported
                              ? {
                                  borderColor: 'var(--danger-border)',
                                  backgroundColor: 'var(--danger-bg)',
                                  color: 'var(--text)',
                                }
                              : {
                                  borderColor: 'var(--border)',
                                  backgroundColor: 'var(--surface)',
                                  color: 'var(--text)',
                                }
                        }
                      >
                        <div className="mb-1 flex items-center justify-between text-[10px] text-[var(--text-muted)]">
                          <span className="font-semibold">
                            {msg.senderType === 'system'
                              ? 'رسالة نظام'
                              : isReported
                                ? 'المبلَّغ عنه'
                                : 'المبلِّغ'}
                          </span>
                          <span>{formatDateAr(msg.createdAt)}</span>
                        </div>
                        {msg.content ? <p className="leading-relaxed">{msg.content}</p> : null}
                        {msg.hasMedia ? (
                          <div className="mt-2">
                            {msg.mediaBlurredUrl ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={msg.mediaBlurredUrl}
                                alt="صورة مموّهة"
                                className="h-24 w-24 rounded-xl border border-[var(--border)] object-cover"
                              />
                            ) : (
                              <span className="italic opacity-75">[صورة مموّهة]</span>
                            )}
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {detail.status === 'open' || detail.status === 'in_review' ? (
              <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-[var(--border)] pt-4">
                <button
                  type="button"
                  onClick={() => setPendingAction('dismiss')}
                  className="exec-btn-secondary px-3.5 py-2 text-xs"
                >
                  حفظ / إغلاق
                </button>
                <button
                  type="button"
                  onClick={() => setPendingAction('warn')}
                  className="exec-btn-secondary px-3.5 py-2 text-xs text-[var(--warn-text)]"
                >
                  تحذير (-10 جدية)
                </button>
                <button
                  type="button"
                  onClick={() => setPendingAction('suspend_user')}
                  className="exec-btn-secondary px-3.5 py-2 text-xs text-[var(--danger-text)]"
                >
                  إيقاف مؤقت
                </button>
                <button
                  type="button"
                  onClick={() => setPendingAction('ban_user')}
                  className="exec-btn-danger px-4 py-2 text-xs"
                >
                  حظر دائم + الجهاز والرقم
                </button>
              </div>
            ) : null}
          </div>
        ) : null}
      </ModalShell>

      <ConfirmModal
        open={Boolean(pendingAction)}
        title={pendingAction ? ACTION_CONFIG[pendingAction].title : ''}
        description={pendingAction ? ACTION_CONFIG[pendingAction].description : ''}
        confirmLabel={pendingAction ? ACTION_CONFIG[pendingAction].label : 'تأكيد'}
        danger={pendingAction ? ACTION_CONFIG[pendingAction].danger : true}
        loading={acting}
        requireCheckboxLabel={
          pendingAction && ACTION_CONFIG[pendingAction].requireDoubleCheck
            ? 'أؤكد مراجعة الدليل وأوافق على الحظر الدائم وإدراج الرقم والجهاز في CooldownRegistry.'
            : undefined
        }
        requireReason={{
          label: 'ملاحظة القرار (resolutionNote — إلزامي)',
          placeholder: 'اكتب ملخص قرار الإشراف الموثّق في سجل التدقيق...',
          minLength: 3,
        }}
        onCancel={() => setPendingAction(null)}
        onConfirm={(note) => executeAction(note)}
      />
    </div>
  );
}
