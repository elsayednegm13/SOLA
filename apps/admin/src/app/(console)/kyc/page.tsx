'use client';

import {
  CITY_LOOKUPS,
  COUNTRY_LOOKUPS,
  GENDER_LOOKUPS,
  ID_DOC_TYPE_LOOKUPS,
  ID_VERIFICATION_STATUS_LOOKUPS,
} from '@sola/shared';
import { useCallback, useEffect, useState } from 'react';
import { useAdminSession } from '@/components/AdminSessionContext';
import { DataTableSkeleton, KycReviewModalSkeleton } from '@/components/AdminSkeletons';
import { ConfirmModal } from '@/components/ConfirmModal';
import { ExecutiveSegmentedControl } from '@/components/FormControls';
import { RefreshIcon } from '@/components/Icons';
import { useToast } from '@/components/ToastProvider';
import {
  Badge,
  EmptyState,
  ErrorBanner,
  GenderScopeBanner,
  ModalShell,
  PageHeader,
  PaginationBar,
} from '@/components/UiPrimitives';
import { adminApi, formatDateAr } from '@/lib/admin-api';
import type { KycDetailsResponse, KycQueueResponse } from '@/lib/types';

export default function KycReviewPage() {
  const admin = useAdminSession();
  const { pushToast } = useToast();

  const [status, setStatus] = useState<'pending' | 'verified' | 'rejected'>('pending');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<KycQueueResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<KycDetailsResponse | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);

  const [deciding, setDeciding] = useState(false);
  const [rejectModalOpen, setRejectModalOpen] = useState(false);

  const loadQueue = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setError(null);
      try {
        const res = await adminApi<KycQueueResponse>(
          `/kyc/queue?status=${status}&page=${page}&limit=20`
        );
        setData(res);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'تعذّر تحميل طابور التوثيق.');
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [status, page]
  );

  useEffect(() => {
    void loadQueue();
  }, [loadQueue]);

  const loadDetails = useCallback(async (requestId: string) => {
    setSelectedId(requestId);
    setDetailLoading(true);
    setDetailError(null);
    try {
      const res = await adminApi<KycDetailsResponse>(`/kyc/${requestId}`);
      setDetail(res);
      setSecondsLeft(res.signedUrlExpiresInSeconds || 60);
    } catch (err) {
      setDetail(null);
      setDetailError(err instanceof Error ? err.message : 'تعذّر فتح تفاصيل طلب التوثيق.');
    } finally {
      setDetailLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!detail || secondsLeft <= 0) return;
    const timer = setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [detail, secondsLeft]);

  const handleDecision = async (decision: 'verified' | 'rejected', rejectReason?: string) => {
    if (!detail) return;
    setDeciding(true);
    try {
      await adminApi(`/kyc/${detail.requestId}/decision`, {
        method: 'POST',
        json: { decision, ...(rejectReason ? { rejectReason } : {}) },
      });
      pushToast({
        title: decision === 'verified' ? 'تم اعتماد التوثيق ومنح الشارة' : 'تم رفض طلب التوثيق',
        description: 'تمت جدولة الحذف التلقائي للوثائق بعد 72 ساعة وتوثيق القرار في Audit Log.',
        tone: decision === 'verified' ? 'success' : 'warning',
      });
      setRejectModalOpen(false);
      setSelectedId(null);
      setDetail(null);
      await loadQueue(true);
    } catch (err) {
      pushToast({
        title: 'تعذّر تنفيذ القرار',
        description: err instanceof Error ? err.message : 'خطأ غير متوقع',
        tone: 'error',
      });
    } finally {
      setDeciding(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="مركز مراجعة التوثيق والهويات (KYC)"
        subtitle="فحص الهويات الرسمية والصور الحيّة بروابط مشفرة مؤقتة (60 ثانية) وحذف تلقائي بعد 72 ساعة"
        action={
          <ExecutiveSegmentedControl
            value={status}
            onChange={(next) => {
              setStatus(next);
              setPage(1);
            }}
            options={(['pending', 'verified', 'rejected'] as const).map((tab) => ({
              value: tab,
              label: ID_VERIFICATION_STATUS_LOOKUPS[tab].ar,
            }))}
          />
        }
      />

      <GenderScopeBanner gender={admin.gender} context="kyc" />

      {error ? <ErrorBanner message={error} onRetry={() => void loadQueue()} /> : null}

      {loading ? (
        <DataTableSkeleton columns={6} rows={5} />
      ) : !data || data.items.length === 0 ? (
        <EmptyState
          title="لا توجد طلبات توثيق في هذا الطابور"
          description="جميع الطلبات ضمن نطاق صلاحيتك تمت معالجتها، أو لم تُرفع وثائق جديدة بعد."
        />
      ) : (
        <>
          <div className="exec-table-wrap">
            <table className="min-w-full text-right text-xs tabular-nums">
              <thead className="exec-thead">
                <tr>
                  <th className="px-4 py-3 font-semibold">العضو</th>
                  <th className="px-4 py-3 font-semibold">الجنس والدولة</th>
                  <th className="px-4 py-3 font-semibold">نوع الوثيقة</th>
                  <th className="px-4 py-3 font-semibold">الحالة</th>
                  <th className="px-4 py-3 font-semibold">تاريخ التقديم</th>
                  <th className="px-4 py-3 font-semibold">الإجراء</th>
                </tr>
              </thead>
              <tbody className="exec-tbody">
                {data.items.map((item) => (
                  <tr key={item.requestId}>
                    <td className="px-4 py-3.5">
                      <div className="font-semibold text-[var(--text)]">
                        {item.applicant.firstName || 'بدون اسم'}{' '}
                        {item.applicant.age ? `(${item.applicant.age})` : ''}
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)]">
                        {item.applicant.cityCode
                          ? CITY_LOOKUPS[item.applicant.cityCode]?.label.ar
                          : '—'}
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge tone={item.applicant.gender === 'female' ? 'brand' : 'info'}>
                          {item.applicant.gender ? GENDER_LOOKUPS[item.applicant.gender].ar : '—'}
                        </Badge>
                        <span className="text-[var(--text-secondary)]">
                          {COUNTRY_LOOKUPS[item.applicant.countryCode]?.flag}{' '}
                          {COUNTRY_LOOKUPS[item.applicant.countryCode]?.name.ar}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-[var(--text)]">
                      {item.docType ? ID_DOC_TYPE_LOOKUPS[item.docType].ar : '—'}
                      {item.docLast4 ? (
                        <span className="mr-1.5 font-mono text-[var(--text-muted)]" dir="ltr">
                          •••• {item.docLast4}
                        </span>
                      ) : null}
                    </td>
                    <td className="px-4 py-3.5">
                      <Badge
                        tone={
                          item.status === 'verified'
                            ? 'emerald'
                            : item.status === 'rejected'
                              ? 'rose'
                              : 'amber'
                        }
                      >
                        {ID_VERIFICATION_STATUS_LOOKUPS[item.status].ar}
                      </Badge>
                    </td>
                    <td className="px-4 py-3.5 text-[var(--text-secondary)]">
                      {formatDateAr(item.submittedAt)}
                    </td>
                    <td className="px-4 py-3.5">
                      <button
                        type="button"
                        onClick={() => void loadDetails(item.requestId)}
                        className="exec-btn-accent px-3 py-1.5 text-xs"
                      >
                        مراجعة الوثائق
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

      {/* KYC Detailed Inspection Modal */}
      <ModalShell
        open={Boolean(selectedId)}
        title="مراجعة وثائق التوثيق المشفّرة"
        subtitle="كل عملية فتح لهذه النافذة مسجّلة تلقائياً في AdminAuditLog (KYC_VIEWED)"
        onClose={() => {
          setSelectedId(null);
          setDetail(null);
        }}
        maxWidth="max-w-4xl"
      >
        {detailLoading ? (
          <KycReviewModalSkeleton />
        ) : detailError ? (
          <ErrorBanner
            message={detailError}
            onRetry={selectedId ? () => void loadDetails(selectedId) : undefined}
          />
        ) : detail ? (
          <div className="space-y-5">
            {/* Signed URL 60s Countdown + Auto-Purge Notice */}
            <div
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs"
              style={{
                borderColor: 'var(--warn-border)',
                backgroundColor: 'var(--warn-bg)',
                color: 'var(--warn-text)',
              }}
            >
              <div>
                <strong>تنبيه خصوصية:</strong> تُحذف صور الهوية آلياً بعد 72 ساعة من القرار.
                صلاحية الروابط الحالية:{' '}
                <span className="font-bold tabular-nums" dir="ltr">
                  {secondsLeft > 0 ? `${secondsLeft}s` : 'منتهية'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => void loadDetails(detail.requestId)}
                className="exec-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
              >
                <RefreshIcon className="h-3.5 w-3.5" />
                <span>تجديد الروابط (60s)</span>
              </button>
            </div>

            {/* Decrypted Applicant Metadata */}
            <div className="exec-subtle grid gap-3 p-4 text-xs sm:grid-cols-3">
              <div>
                <div className="text-[var(--text-muted)]">الاسم الكامل (مفكوك التشفير)</div>
                <div className="mt-1 text-sm font-bold text-[var(--text)]">
                  {detail.fullName || 'تم حذفه بعد 72 ساعة'}
                </div>
              </div>
              <div>
                <div className="text-[var(--text-muted)]">نوع الوثيقة / آخر 4 أرقام</div>
                <div className="mt-1 font-semibold text-[var(--text)]">
                  {detail.docType ? ID_DOC_TYPE_LOOKUPS[detail.docType].ar : '—'}{' '}
                  {detail.docLast4 ? `(${detail.docLast4})` : ''}
                </div>
              </div>
              <div>
                <div className="text-[var(--text-muted)]">مقدّم الطلب</div>
                <div className="mt-1 font-semibold text-[var(--text)]">
                  {detail.applicant.firstName || '—'} •{' '}
                  {detail.applicant.gender ? GENDER_LOOKUPS[detail.applicant.gender].ar : '—'} •{' '}
                  {detail.applicant.selfieVerified ? 'سيلفي موثّق' : 'سيلفي غير موثّق'}
                </div>
              </div>
            </div>

            {/* Signed Document Images */}
            {detail.purgedAt ? (
              <div
                className="rounded-xl border p-4 text-xs font-medium"
                style={{
                  borderColor: 'var(--ok-border)',
                  backgroundColor: 'var(--ok-bg)',
                  color: 'var(--ok-text)',
                }}
              >
                تم الحذف الآمن للوثائق في {formatDateAr(detail.purgedAt)} التزاماً بسياسة الـ 72 ساعة.
              </div>
            ) : (
              <div className="grid gap-4 md:grid-cols-3">
                {[
                  {
                    label: 'الوجه الأمامي للوثيقة',
                    url: detail.documents.frontUrl ?? detail.frontImageUrl ?? null,
                  },
                  {
                    label: 'الوجه الخلفي للوثيقة',
                    url: detail.documents.backUrl ?? detail.backImageUrl ?? null,
                  },
                  {
                    label: 'صورة السيلفي الحي',
                    url: detail.documents.selfieUrl ?? detail.selfieImageUrl ?? null,
                  },
                ].map((doc) => (
                  <div
                    key={doc.label}
                    className="overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)]"
                  >
                    <div className="border-b border-[var(--border)] px-3 py-2 text-xs font-semibold text-[var(--text)]">
                      {doc.label}
                    </div>
                    {doc.url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={doc.url}
                        alt={doc.label}
                        className="h-52 w-full bg-slate-900/90 object-contain p-2"
                      />
                    ) : (
                      <div className="flex h-52 items-center justify-center text-xs text-[var(--text-muted)]">
                        غير مرفقة
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            {detail.rejectReason ? (
              <div
                className="rounded-xl border p-3 text-xs"
                style={{
                  borderColor: 'var(--danger-border)',
                  backgroundColor: 'var(--danger-bg)',
                  color: 'var(--danger-text)',
                }}
              >
                <strong>سبب الرفض المسجّل:</strong> {detail.rejectReason}
              </div>
            ) : null}

            {/* Action Buttons (Pending Only) */}
            {detail.status === 'pending' ? (
              <div className="flex flex-wrap items-center justify-end gap-3 border-t border-[var(--border)] pt-4">
                <button
                  type="button"
                  disabled={deciding}
                  onClick={() => setRejectModalOpen(true)}
                  className="exec-btn-danger px-5 py-2.5 text-xs"
                >
                  رفض مع سبب إلزامي
                </button>
                <button
                  type="button"
                  disabled={deciding}
                  onClick={() => void handleDecision('verified')}
                  className="exec-btn-success px-5 py-2.5 text-xs"
                >
                  {deciding ? 'جاري الاعتماد...' : 'اعتماد ومنح شارة موثّق'}
                </button>
              </div>
            ) : null}
          </div>
        ) : null}
      </ModalShell>

      <ConfirmModal
        open={rejectModalOpen}
        title="تأكيد رفض طلب توثيق الهوية"
        description="سيصل سبب الرفض للعضو لإعادة تصوير الوثيقة بوضوح، وستُجدول إزالة الوثائق الحالية بعد 72 ساعة."
        confirmLabel="تأكيد الرفض"
        danger
        loading={deciding}
        requireReason={{
          label: 'سبب الرفض (إلزامي)',
          placeholder: 'مثال: الصورة غير واضحة أو جزء من بيانات الهوية مقصوص...',
          minLength: 5,
        }}
        onCancel={() => setRejectModalOpen(false)}
        onConfirm={(reason) => handleDecision('rejected', reason)}
      />
    </div>
  );
}
