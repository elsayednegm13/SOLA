'use client';

import {
  BILLING_CYCLE_LOOKUPS,
  CITY_LOOKUPS,
  COUNTRY_CODES,
  COUNTRY_LOOKUPS,
  GENDER_LOOKUPS,
  MANUAL_PAYMENT_STATUS_LOOKUPS,
  PLAN_TIER_LOOKUPS,
  SUPPORT_TICKET_CATEGORIES,
  SUPPORT_TICKET_CATEGORY_LOOKUPS,
  SUPPORT_TICKET_PRIORITIES,
  SUPPORT_TICKET_PRIORITY_LOOKUPS,
  SUPPORT_TICKET_STATUS_LOOKUPS,
  SUPPORT_TICKET_STATUSES,
  type CountryCode,
  type SupportTicketCategory,
  type SupportTicketPriority,
  type SupportTicketStatus,
} from '@sola/shared';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useAdminSession } from '@/components/AdminSessionContext';
import { ShimmerBlock, SupportSplitPaneSkeleton } from '@/components/AdminSkeletons';
import { ConfirmModal } from '@/components/ConfirmModal';
import {
  ExecutiveInput,
  ExecutiveSearchSelect,
  ExecutiveTextarea,
} from '@/components/FormControls';
import { RefreshIcon, ShieldLockIcon } from '@/components/Icons';
import { useToast } from '@/components/ToastProvider';
import {
  Badge,
  EmptyState,
  ErrorBanner,
  ModalShell,
  PageHeader,
  PaginationBar,
  type BadgeTone,
} from '@/components/UiPrimitives';
import { formatDateAr, SupportAdminApi } from '@/lib/admin-api';
import { getSupportScopeBadge, hasAdminPermission } from '@/lib/rbac';
import { useSavedFeedback } from '@/lib/useSavedFeedback';
import type { AdminSupportTicketDetail, AdminSupportTicketsResponse } from '@/lib/types';

type MobilePane = 'list' | 'thread' | 'context';

export default function SupportCenterPage() {
  const admin = useAdminSession();
  const { pushToast } = useToast();
  const { markSaved, isSaved } = useSavedFeedback();

  const canActivate = hasAdminPermission(admin, 'finance.manage');

  // Queue filters
  const [statusFilter, setStatusFilter] = useState<'' | SupportTicketStatus>('');
  const [categoryFilter, setCategoryFilter] = useState<'' | SupportTicketCategory>('');
  const [countryFilter, setCountryFilter] = useState<'' | CountryCode>('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const [listData, setListData] = useState<AdminSupportTicketsResponse | null>(null);
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState<string | null>(null);

  // Selected ticket & detail
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);
  const [detail, setDetail] = useState<AdminSupportTicketDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  // Mobile pane navigation
  const [mobilePane, setMobilePane] = useState<MobilePane>('list');

  // Reply state
  const [replyText, setReplyText] = useState('');
  const [sendingReply, setSendingReply] = useState(false);

  // Status / Priority update state
  const [editStatus, setEditStatus] = useState<SupportTicketStatus>('open');
  const [editPriority, setEditPriority] = useState<SupportTicketPriority>('normal');
  const [updatingStatus, setUpdatingStatus] = useState(false);

  // One-click activation state
  const [actTier, setActTier] = useState<'gold' | 'diamond'>('gold');
  const [actDays, setActDays] = useState<number>(30);
  const [actReason, setActReason] = useState('');
  const [activating, setActivating] = useState(false);
  const [confirmApproveOpen, setConfirmApproveOpen] = useState(false);

  // Image lightbox
  const [zoomImage, setZoomImage] = useState<{ url: string; title: string } | null>(null);

  // Deep-link ?ticketId=...
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const tid = new URLSearchParams(window.location.search).get('ticketId');
    if (tid) {
      setSelectedTicketId(tid);
      setMobilePane('thread');
    }
  }, []);

  const loadList = useCallback(
    async (silent = false) => {
      if (!silent) setListLoading(true);
      setListError(null);
      try {
        const res = await SupportAdminApi.list({
          status: statusFilter || undefined,
          category: categoryFilter || undefined,
          countryCode: countryFilter || undefined,
          search: search.trim() || undefined,
          page,
          limit: 20,
        });
        setListData(res);
      } catch (err) {
        setListError(err instanceof Error ? err.message : 'تعذّر تحميل طابور التذاكر.');
      } finally {
        if (!silent) setListLoading(false);
      }
    },
    [statusFilter, categoryFilter, countryFilter, search, page]
  );

  const loadDetail = useCallback(async (ticketId: string, silent = false) => {
    if (!silent) setDetailLoading(true);
    setDetailError(null);
    try {
      const res = await SupportAdminApi.getDetail(ticketId);
      setDetail(res);
      setEditStatus(res.status);
      setEditPriority(res.priority);
    } catch (err) {
      if (!silent) setDetail(null);
      setDetailError(err instanceof Error ? err.message : 'تعذّر تحميل تفاصيل التذكرة.');
    } finally {
      if (!silent) setDetailLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadList();
  }, [loadList]);

  useEffect(() => {
    if (selectedTicketId) {
      void loadDetail(selectedTicketId);
    }
  }, [selectedTicketId, loadDetail]);

  // Auto-poll every 15s for fresh incoming tickets & replies
  useEffect(() => {
    const timer = setInterval(() => {
      void loadList(true);
      if (selectedTicketId) {
        void loadDetail(selectedTicketId, true);
      }
    }, 15_000);
    return () => clearInterval(timer);
  }, [loadList, loadDetail, selectedTicketId]);

  const handleSelectTicket = (ticketId: string) => {
    setSelectedTicketId(ticketId);
    setMobilePane('thread');
  };

  const handleSendReply = async (e: FormEvent) => {
    e.preventDefault();
    if (!detail || !replyText.trim()) return;
    setSendingReply(true);
    try {
      await SupportAdminApi.sendReply(detail.id, replyText.trim());
      setReplyText('');
      pushToast({
        title: 'تم إرسال الرد للعميل لحظياً',
        description: 'وصل إشعار فوري للعضو عبر Socket.IO وسُجل في Audit Log.',
        tone: 'success',
      });
      await Promise.all([loadDetail(detail.id, true), loadList(true)]);
    } catch (err) {
      pushToast({
        title: 'تعذّر إرسال الرد',
        description: err instanceof Error ? err.message : '',
        tone: 'error',
      });
    } finally {
      setSendingReply(false);
    }
  };

  const handleSaveStatus = async () => {
    if (!detail) return;
    setUpdatingStatus(true);
    try {
      await SupportAdminApi.updateStatus(detail.id, {
        status: editStatus,
        priority: editPriority,
      });
      markSaved('ticket_status');
      pushToast({ title: 'تم تحديث حالة وأولوية التذكرة', tone: 'success' });
      await Promise.all([loadDetail(detail.id, true), loadList(true)]);
    } catch (err) {
      pushToast({
        title: 'تعذّر تحديث التذكرة',
        description: err instanceof Error ? err.message : '',
        tone: 'error',
      });
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleApproveLinkedTransfer = async () => {
    if (!detail) return;
    setActivating(true);
    try {
      const res = await SupportAdminApi.activateSubscription(detail.id, {
        reason: actReason.trim() || `تم التحقق والاعتماد من داخل التذكرة ${detail.ticketNumber}`,
      });
      pushToast({
        title: `تم اعتماد التحويل وتفعيل (${PLAN_TIER_LOOKUPS[res.effectiveTier].ar}) لحظياً`,
        description: 'تم إرسال رسالة التأكيد في التذكرة وتحديث حساب العضو عبر Socket.IO.',
        tone: 'success',
      });
      setConfirmApproveOpen(false);
      setActReason('');
      await Promise.all([loadDetail(detail.id, true), loadList(true)]);
    } catch (err) {
      pushToast({
        title: 'تعذّر اعتماد التحويل',
        description: err instanceof Error ? err.message : '',
        tone: 'error',
      });
    } finally {
      setActivating(false);
    }
  };

  const handleDirectGrantFromTicket = async (e: FormEvent) => {
    e.preventDefault();
    if (!detail) return;
    if (actReason.trim().length < 3) {
      pushToast({ title: 'يرجى إدخال سبب التفعيل (3 أحرف على الأقل)', tone: 'warning' });
      return;
    }
    setActivating(true);
    try {
      const res = await SupportAdminApi.activateSubscription(detail.id, {
        tier: actTier,
        durationDays: Number(actDays),
        reason: actReason.trim(),
      });
      pushToast({
        title: `تم تفعيل الباقة (${PLAN_TIER_LOOKUPS[res.effectiveTier].ar}) لمدة ${actDays} يوماً`,
        description: 'أُضيفت رسالة التأكيد تلقائياً للمحادثة وحُوّلت التذكرة إلى «تم الحل».',
        tone: 'success',
      });
      setActReason('');
      await Promise.all([loadDetail(detail.id, true), loadList(true)]);
    } catch (err) {
      pushToast({
        title: 'تعذّر التفعيل المباشر',
        description: err instanceof Error ? err.message : '',
        tone: 'error',
      });
    } finally {
      setActivating(false);
    }
  };

  const statusTone = (st: SupportTicketStatus): BadgeTone => {
    if (st === 'open') return 'brand';
    if (st === 'in_progress') return 'accent';
    if (st === 'waiting_user') return 'amber';
    if (st === 'resolved') return 'emerald';
    return 'neutral';
  };

  const hasPendingManualTransfer =
    detail?.manualPaymentRequest && detail.manualPaymentRequest.status === 'pending';

  return (
    <div>
      <PageHeader
        title="مركز الدعم الفني وخدمة العملاء"
        subtitle="متابعة تذاكر الأعضاء والرد اللحظي عبر Socket.IO واعتماد التحويلات وتفعيل الباقات بضغطة زر"
        action={
          <button
            type="button"
            onClick={() => {
              void loadList();
              if (selectedTicketId) void loadDetail(selectedTicketId);
            }}
            className="exec-btn-secondary inline-flex items-center gap-2 px-4 py-2 text-xs"
          >
            <RefreshIcon className={`h-4 w-4 ${listLoading ? 'animate-spin' : ''}`} />
            <span>تحديث فوري</span>
          </button>
        }
      />

      {/* Role Scope Banner */}
      <div className="exec-card mb-4 flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs">
        <div className="flex items-center gap-2.5">
          <ShieldLockIcon className="h-4 w-4 text-[var(--accent)]" />
          <span className="font-semibold text-[var(--text)]">نطاق التذاكر لدورك:</span>
          <Badge tone="accent">{getSupportScopeBadge(admin)}</Badge>
        </div>
        {listData?.summary ? (
          <div className="flex flex-wrap items-center gap-2 tabular-nums">
            <Badge tone="brand">مفتوحة: {listData.summary.openCount}</Badge>
            <Badge tone="accent">قيد المعالجة: {listData.summary.inProgressCount}</Badge>
            <Badge tone="amber">بانتظار العميل: {listData.summary.waitingUserCount}</Badge>
          </div>
        ) : null}
      </div>

      {/* Mobile Pane Switcher */}
      <div className="mb-4 grid grid-cols-3 gap-2 xl:hidden">
        {(
          [
            { key: 'list' as const, label: 'الطابور' },
            { key: 'thread' as const, label: 'المحادثة' },
            { key: 'context' as const, label: 'العميل والتفعيل' },
          ] as const
        ).map((p) => (
          <button
            key={p.key}
            type="button"
            onClick={() => setMobilePane(p.key)}
            className={`rounded-xl px-3 py-2 text-xs font-semibold ${
              mobilePane === p.key ? 'exec-btn-primary' : 'exec-btn-secondary'
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>

      {/* 3-Column Responsive Split-Pane Inbox */}
      {listLoading && !listData ? (
        <SupportSplitPaneSkeleton />
      ) : (
      <div className="grid gap-4 xl:grid-cols-12">
        {/* RIGHT COLUMN: TICKET QUEUE */}
        <section
          className={`space-y-3 xl:col-span-4 ${mobilePane === 'list' ? 'block' : 'hidden xl:block'}`}
        >
          <div className="exec-card space-y-2.5 p-3 text-xs">
            <ExecutiveInput
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="بحث برقم التذكرة (SOLA-...) أو الموضوع أو الاسم"
            />
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 xl:grid-cols-2">
              <ExecutiveSearchSelect
                value={statusFilter}
                searchable={false}
                onChange={(val) => {
                  setStatusFilter(val as '' | SupportTicketStatus);
                  setPage(1);
                }}
                options={[
                  { value: '', label: 'كل الحالات' },
                  ...SUPPORT_TICKET_STATUSES.map((st) => ({
                    value: st,
                    label: SUPPORT_TICKET_STATUS_LOOKUPS[st].ar,
                  })),
                ]}
              />
              <ExecutiveSearchSelect
                value={categoryFilter}
                searchable={false}
                onChange={(val) => {
                  setCategoryFilter(val as '' | SupportTicketCategory);
                  setPage(1);
                }}
                options={[
                  { value: '', label: 'كل التصنيفات' },
                  ...SUPPORT_TICKET_CATEGORIES.map((cat) => ({
                    value: cat,
                    label: SUPPORT_TICKET_CATEGORY_LOOKUPS[cat].ar,
                  })),
                ]}
              />
              <ExecutiveSearchSelect
                className="xl:col-span-2"
                value={countryFilter}
                onChange={(val) => {
                  setCountryFilter(val as '' | CountryCode);
                  setPage(1);
                }}
                options={[
                  { value: '', label: 'كل الدول' },
                  ...COUNTRY_CODES.map((c) => ({
                    value: c,
                    label: `${COUNTRY_LOOKUPS[c].flag} ${COUNTRY_LOOKUPS[c].name.ar}`,
                    keywords: COUNTRY_LOOKUPS[c].name.en,
                  })),
                ]}
              />
            </div>
          </div>

          {listError ? <ErrorBanner message={listError} onRetry={() => void loadList()} /> : null}

          {!listData || listData.items.length === 0 ? (
            <EmptyState
              title="لا توجد تذاكر مطابقة"
              description="طابور الدعم الفني نظيف حالياً ضمن الفلاتر المختارة."
            />
          ) : (
            <div className="space-y-2">
              {listData.items.map((item) => {
                const selected = item.id === selectedTicketId;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectTicket(item.id)}
                    className="w-full rounded-2xl border p-3.5 text-right text-xs transition"
                    style={
                      selected
                        ? {
                            borderColor: 'var(--brand)',
                            backgroundColor: 'var(--brand-soft)',
                            boxShadow: 'var(--shadow-sm)',
                          }
                        : {
                            borderColor: 'var(--border)',
                            backgroundColor: 'var(--surface)',
                          }
                    }
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="font-mono text-[11px] font-bold text-[var(--accent-text)]"
                        dir="ltr"
                      >
                        {item.ticketNumber}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {item.unreadByAdmin > 0 ? (
                          <span className="rounded-full bg-[var(--brand)] px-2 py-0.5 text-[10px] font-bold text-white tabular-nums">
                            {item.unreadByAdmin} جديد
                          </span>
                        ) : null}
                        <Badge tone={statusTone(item.status)}>
                          {SUPPORT_TICKET_STATUS_LOOKUPS[item.status].ar}
                        </Badge>
                      </div>
                    </div>

                    <div className="mt-1.5 line-clamp-2 font-bold text-[var(--text)]">
                      {item.subject}
                    </div>

                    <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5 text-[11px] text-[var(--text-secondary)]">
                      <span>
                        {COUNTRY_LOOKUPS[item.user.countryCode]?.flag}{' '}
                        {item.user.firstName || 'عضو'} •{' '}
                        {SUPPORT_TICKET_CATEGORY_LOOKUPS[item.category].ar}
                      </span>
                      <span>{formatDateAr(item.lastMessageAt)}</span>
                    </div>

                    {item.manualPaymentRequest ? (
                      <div
                        className="mt-2 rounded-lg border px-2.5 py-1 text-[10px] font-semibold"
                        style={{
                          borderColor: 'var(--gold-border)',
                          backgroundColor: 'var(--gold-bg)',
                          color: 'var(--gold-text)',
                        }}
                      >
                        مرتبطة بتحويل {item.manualPaymentRequest.referenceNumber} (
                        {item.manualPaymentRequest.amount} {item.manualPaymentRequest.currencyCode})
                      </div>
                    ) : null}
                  </button>
                );
              })}

              <PaginationBar
                page={listData.page}
                limit={listData.limit}
                total={listData.total}
                onPageChange={setPage}
              />
            </div>
          )}
        </section>

        {/* CENTER COLUMN: LIVE CONVERSATION THREAD */}
        <section
          className={`exec-card flex min-h-[600px] flex-col xl:col-span-5 ${
            mobilePane === 'thread' ? 'flex' : 'hidden xl:flex'
          }`}
        >
          {!selectedTicketId ? (
            <div className="flex flex-1 items-center justify-center p-8 text-center">
              <EmptyState
                title="اختر تذكرة لبدء المتابعة"
                description="اضغط على أي تذكرة من الطابور لعرض المحادثة الحية والمرفقات وتفعيل الاشتراك."
              />
            </div>
          ) : detailLoading && !detail ? (
            <div className="space-y-4 p-6">
              <ShimmerBlock className="h-5 w-48" />
              <ShimmerBlock className="h-16 w-4/5 rounded-2xl" />
              <ShimmerBlock className="mr-auto h-14 w-3/4 rounded-2xl" />
              <ShimmerBlock className="h-20 w-4/5 rounded-2xl" />
            </div>
          ) : detailError ? (
            <div className="p-6">
              <ErrorBanner
                message={detailError}
                onRetry={() => void loadDetail(selectedTicketId)}
              />
            </div>
          ) : detail ? (
            <>
              {/* Thread Header */}
              <div className="border-b border-[var(--border)] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className="font-mono text-xs font-bold text-[var(--accent-text)]"
                      dir="ltr"
                    >
                      {detail.ticketNumber}
                    </span>
                    <Badge tone={statusTone(detail.status)}>
                      {SUPPORT_TICKET_STATUS_LOOKUPS[detail.status].ar}
                    </Badge>
                    <Badge tone="neutral">
                      {SUPPORT_TICKET_CATEGORY_LOOKUPS[detail.category].ar}
                    </Badge>
                  </div>
                  <span className="text-[11px] text-[var(--text-muted)]">
                    {formatDateAr(detail.createdAt)}
                  </span>
                </div>
                <h3 className="mt-1.5 text-sm font-bold text-[var(--text)]">{detail.subject}</h3>
              </div>

              {/* Messages List */}
              <div className="max-h-[520px] flex-1 space-y-3 overflow-y-auto bg-[var(--surface-subtle)] p-4">
                {detail.messages.map((msg) => {
                  const isUser = msg.senderType === 'user';
                  const isSystem = msg.senderType === 'system';

                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${
                        isSystem ? 'items-center' : isUser ? 'items-start' : 'items-end'
                      }`}
                    >
                      <div
                        className="max-w-[88%] rounded-2xl border px-4 py-3 text-xs leading-relaxed"
                        style={
                          isSystem
                            ? {
                                borderColor: 'var(--ok-border)',
                                backgroundColor: 'var(--ok-bg)',
                                color: 'var(--ok-text)',
                                textAlign: 'center',
                              }
                            : isUser
                              ? {
                                  borderColor: 'var(--border)',
                                  backgroundColor: 'var(--surface)',
                                  color: 'var(--text)',
                                }
                              : {
                                  borderColor: 'var(--accent-border)',
                                  backgroundColor: 'var(--accent-soft)',
                                  color: 'var(--text)',
                                }
                        }
                      >
                        <div className="mb-1 flex items-center justify-between gap-3 text-[10px] text-[var(--text-muted)]">
                          <span className="font-bold">
                            {isSystem
                              ? 'إشعار النظام'
                              : isUser
                                ? detail.userContext.firstName || 'العضو'
                                : msg.senderAdmin?.fullName || 'فريق الدعم'}
                          </span>
                          <span>{formatDateAr(msg.createdAt)}</span>
                        </div>
                        <p className="whitespace-pre-wrap">{msg.content}</p>

                        {msg.attachmentUrl ? (
                          <button
                            type="button"
                            onClick={() =>
                              setZoomImage({
                                url: msg.attachmentUrl!,
                                title: `مرفق تذكرة ${detail.ticketNumber}`,
                              })
                            }
                            className="mt-2.5 block overflow-hidden rounded-xl border border-[var(--border)]"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={msg.attachmentUrl}
                              alt="مرفق التذكرة"
                              className="max-h-44 w-auto object-cover"
                            />
                          </button>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Reply Composer */}
              <div className="border-t border-[var(--border)] p-4">
                {detail.status === 'closed' ? (
                  <div className="exec-subtle px-4 py-3 text-center text-xs text-[var(--text-secondary)]">
                    تم إغلاق هذه التذكرة. أعد فتحها من لوحة الحالة لتتمكن من إرسال ردود جديدة.
                  </div>
                ) : (
                  <form onSubmit={handleSendReply} className="space-y-2.5">
                    <ExecutiveTextarea
                      rows={3}
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      placeholder="اكتب ردك الرسمي للعضو (يصل فورياً عبر Socket.IO)..."
                    />
                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={sendingReply || !replyText.trim()}
                        className="exec-btn-primary px-5 py-2 text-xs"
                      >
                        {sendingReply ? 'جاري الإرسال...' : 'إرسال الرد للعضو'}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </>
          ) : null}
        </section>

        {/* LEFT COLUMN: USER CONTEXT, STATUS CONTROLS & ONE-CLICK ACTIVATION */}
        <section
          className={`space-y-4 xl:col-span-3 ${mobilePane === 'context' ? 'block' : 'hidden xl:block'}`}
        >
          {detail ? (
            <>
              {/* Safe Non-PII User Context Card */}
              <div className="exec-card space-y-3 p-4 text-xs">
                <h4 className="text-sm font-bold text-[var(--text)]">سياق حساب العميل (محمي)</h4>
                <div className="space-y-2 text-[var(--text-secondary)]">
                  <div className="flex justify-between">
                    <span className="text-[var(--text-muted)]">الاسم:</span>
                    <strong className="text-[var(--text)]">{detail.userContext.firstName || '—'}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[var(--text-muted)]">الدولة والمدينة:</span>
                    <span className="text-[var(--text)]">
                      {COUNTRY_LOOKUPS[detail.userContext.countryCode]?.flag}{' '}
                      {detail.userContext.cityCode
                        ? CITY_LOOKUPS[detail.userContext.cityCode]?.label.ar
                        : COUNTRY_LOOKUPS[detail.userContext.countryCode]?.name.ar}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[var(--text-muted)]">الجنس:</span>
                    <span className="text-[var(--text)]">
                      {detail.userContext.gender
                        ? GENDER_LOOKUPS[detail.userContext.gender].ar
                        : '—'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[var(--text-muted)]">الباقة الفعّالة:</span>
                    <Badge tone="accent">
                      {PLAN_TIER_LOOKUPS[detail.userContext.effectiveTier].ar}
                    </Badge>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[var(--text-muted)]">التوثيق:</span>
                    <div className="flex gap-1">
                      <Badge tone={detail.userContext.selfieVerified ? 'emerald' : 'neutral'}>
                        {detail.userContext.selfieVerified ? 'سيلفي ✓' : 'سيلفي ✕'}
                      </Badge>
                      <Badge tone={detail.userContext.idVerified ? 'info' : 'neutral'}>
                        {detail.userContext.idVerified ? 'هوية ✓' : 'هوية ✕'}
                      </Badge>
                    </div>
                  </div>
                </div>
                {detail.userContext.isFreeFemalePrivilege ? (
                  <div
                    className="rounded-xl border p-2.5 text-[11px] font-medium"
                    style={{
                      borderColor: 'var(--ok-border)',
                      backgroundColor: 'var(--ok-bg)',
                      color: 'var(--ok-text)',
                    }}
                  >
                    امتياز الفتاة الموثّقة: الماسية مجانية دائماً.
                  </div>
                ) : detail.userContext.activeSubscription ? (
                  <div className="exec-subtle p-2.5 text-[11px] text-[var(--text-secondary)]">
                    الاشتراك ينتهي في: {formatDateAr(detail.userContext.activeSubscription.endsAt)}
                  </div>
                ) : null}
              </div>

              {/* Ticket Status & Priority Controls */}
              <div className="exec-card space-y-3 p-4 text-xs">
                <h4 className="text-sm font-bold text-[var(--text)]">حالة التذكرة والأولوية</h4>
                <ExecutiveSearchSelect
                  label="الحالة"
                  searchable={false}
                  value={editStatus}
                  onChange={(val) => setEditStatus(val as SupportTicketStatus)}
                  options={SUPPORT_TICKET_STATUSES.map((st) => ({
                    value: st,
                    label: SUPPORT_TICKET_STATUS_LOOKUPS[st].ar,
                  }))}
                />
                <ExecutiveSearchSelect
                  label="الأولوية"
                  searchable={false}
                  value={editPriority}
                  onChange={(val) => setEditPriority(val as SupportTicketPriority)}
                  options={SUPPORT_TICKET_PRIORITIES.map((pr) => ({
                    value: pr,
                    label: SUPPORT_TICKET_PRIORITY_LOOKUPS[pr].ar,
                  }))}
                />
                <button
                  type="button"
                  disabled={updatingStatus}
                  onClick={() => void handleSaveStatus()}
                  className={
                    isSaved('ticket_status')
                      ? 'exec-btn-success w-full py-2 text-xs'
                      : 'exec-btn-accent w-full py-2 text-xs'
                  }
                >
                  {updatingStatus
                    ? 'جاري التحديث...'
                    : isSaved('ticket_status')
                      ? 'تم الحفظ ✓'
                      : 'حفظ الحالة والأولوية'}
                </button>
              </div>

              {/* One-Click Activation Panel (super_admin & finance_manager ONLY) */}
              {canActivate ? (
                <div
                  className="space-y-3 rounded-2xl border p-4 text-xs"
                  style={{
                    borderColor: 'var(--ok-border)',
                    backgroundColor: 'var(--ok-bg)',
                  }}
                >
                  <h4 className="text-sm font-bold text-[var(--ok-text)]">
                    التفعيل اللحظي من داخل التذكرة
                  </h4>

                  {detail.manualPaymentRequest ? (
                    <div className="space-y-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-[var(--text)]">طلب التحويل المرتبط</span>
                        <Badge
                          tone={
                            detail.manualPaymentRequest.status === 'approved'
                              ? 'emerald'
                              : detail.manualPaymentRequest.status === 'pending'
                                ? 'amber'
                                : 'rose'
                          }
                        >
                          {MANUAL_PAYMENT_STATUS_LOOKUPS[detail.manualPaymentRequest.status].ar}
                        </Badge>
                      </div>
                      <div className="text-[var(--text-secondary)]">
                        القناة:{' '}
                        <strong className="text-[var(--text)]">
                          {detail.manualPaymentRequest.channel.nameAr}
                        </strong>
                      </div>
                      <div className="text-[var(--text-secondary)] tabular-nums">
                        المبلغ:{' '}
                        <strong className="text-[var(--ok-text)]">
                          {detail.manualPaymentRequest.amount}{' '}
                          {detail.manualPaymentRequest.currencyCode}
                        </strong>{' '}
                        ({PLAN_TIER_LOOKUPS[detail.manualPaymentRequest.tier].ar} •{' '}
                        {BILLING_CYCLE_LOOKUPS[detail.manualPaymentRequest.billingCycle].ar})
                      </div>
                      <div className="text-[var(--text-secondary)]">
                        رقم العملية:{' '}
                        <code
                          dir="ltr"
                          className="rounded bg-[var(--code-bg)] px-1.5 py-0.5 font-mono font-bold text-[var(--text)]"
                        >
                          {detail.manualPaymentRequest.referenceNumber}
                        </code>
                      </div>

                      {detail.manualPaymentRequest.receiptUrl ? (
                        <button
                          type="button"
                          onClick={() =>
                            setZoomImage({
                              url: detail.manualPaymentRequest!.receiptUrl!,
                              title: `إيصال التحويل ${detail.manualPaymentRequest!.referenceNumber}`,
                            })
                          }
                          className="block w-full overflow-hidden rounded-xl border border-[var(--border)]"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={detail.manualPaymentRequest.receiptUrl}
                            alt="إيصال التحويل"
                            className="h-32 w-full object-cover"
                          />
                        </button>
                      ) : null}

                      {hasPendingManualTransfer ? (
                        <button
                          type="button"
                          disabled={activating}
                          onClick={() => setConfirmApproveOpen(true)}
                          className="exec-btn-success w-full py-2.5 text-xs"
                        >
                          اعتماد التحويل وتفعيل الباقة لحظياً
                        </button>
                      ) : null}
                    </div>
                  ) : null}

                  {!hasPendingManualTransfer ? (
                    <form onSubmit={handleDirectGrantFromTicket} className="space-y-2.5">
                      <p className="text-[11px] text-[var(--text-secondary)]">
                        تفعيل باقة مباشرة للعضو وإرسال رسالة تأكيد فورية في نفس التذكرة:
                      </p>
                      <div className="grid grid-cols-2 gap-2">
                        {(
                          [
                            { value: 'gold' as const, label: 'الذهبية' },
                            { value: 'diamond' as const, label: 'الماسية' },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => setActTier(opt.value)}
                            className={`rounded-xl border py-2 font-semibold transition ${
                              actTier === opt.value
                                ? 'border-[#059669] bg-[#059669] text-white'
                                : 'border-[var(--border-strong)] bg-[var(--surface)] text-[var(--text)]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {[30, 90, 180, 365].map((d) => (
                          <button
                            key={d}
                            type="button"
                            onClick={() => setActDays(d)}
                            className={`rounded-lg border px-2 py-1 text-[11px] font-semibold ${
                              actDays === d
                                ? 'border-[var(--brand)] bg-[var(--brand)] text-white'
                                : 'border-[var(--border-strong)] bg-[var(--surface)] text-[var(--text)]'
                            }`}
                          >
                            {d}ي
                          </button>
                        ))}
                        <input
                          type="number"
                          min={1}
                          max={730}
                          value={actDays}
                          onChange={(e) =>
                            setActDays(Math.max(1, Math.min(730, Number(e.target.value) || 1)))
                          }
                          className="exec-input w-16 px-2 py-1 text-center text-xs tabular-nums"
                        />
                      </div>
                      <input
                        type="text"
                        required
                        minLength={3}
                        value={actReason}
                        onChange={(e) => setActReason(e.target.value)}
                        placeholder="سبب التفعيل (إلزامي)..."
                        className="exec-input w-full px-3 py-2"
                      />
                      <button
                        type="submit"
                        disabled={activating || actReason.trim().length < 3}
                        className="exec-btn-success w-full py-2.5 text-xs"
                      >
                        {activating
                          ? 'جاري التفعيل...'
                          : `تفعيل ${PLAN_TIER_LOOKUPS[actTier].ar} (${actDays} يوماً)`}
                      </button>
                    </form>
                  ) : null}
                </div>
              ) : null}
            </>
          ) : (
            <div className="exec-subtle p-6 text-center text-xs text-[var(--text-muted)]">
              اختر تذكرة لعرض بطاقة سياق العميل وخيارات التفعيل.
            </div>
          )}
        </section>
      </div>
      )}

      {/* Attachment / Receipt Lightbox Modal */}
      <ModalShell
        open={Boolean(zoomImage)}
        title={zoomImage?.title ?? 'معاينة المرفق'}
        subtitle="رابط موقّع قصير الأجل (180 ثانية) من حاوية sola-private-media"
        onClose={() => setZoomImage(null)}
        maxWidth="max-w-2xl"
      >
        {zoomImage ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={zoomImage.url}
            alt={zoomImage.title}
            className="max-h-[70vh] w-full rounded-xl border border-[var(--border)] bg-slate-950 object-contain"
          />
        ) : null}
      </ModalShell>

      {/* Confirm One-Click Linked Transfer Approval */}
      <ConfirmModal
        open={confirmApproveOpen}
        title="اعتماد التحويل وتفعيل الباقة لحظياً"
        description={
          detail?.manualPaymentRequest
            ? `سيُعتمد التحويل (${detail.manualPaymentRequest.referenceNumber}) وتُفعّل الباقة (${PLAN_TIER_LOOKUPS[detail.manualPaymentRequest.tier].ar}) فوراً للعضو وتُغلق التذكرة بحالة «تم الحل» مع إشعار لحظي عبر Socket.IO.`
            : ''
        }
        confirmLabel="اعتماد وتفعيل الآن"
        danger={false}
        loading={activating}
        onCancel={() => setConfirmApproveOpen(false)}
        onConfirm={handleApproveLinkedTransfer}
      />
    </div>
  );
}
