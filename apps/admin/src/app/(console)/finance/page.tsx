'use client';

import {
  BILLING_CYCLE_LOOKUPS,
  COUNTRY_CODES,
  COUNTRY_LOOKUPS,
  MANUAL_PAYMENT_STATUS_LOOKUPS,
  MANUAL_PAYMENT_STATUSES,
  PAYMENT_CHANNEL_TYPE_LOOKUPS,
  PAYMENT_CHANNEL_TYPES,
  PAYMENT_PROVIDER_CODES,
  PAYMENT_PROVIDER_LOOKUPS,
  PLAN_TIER_LOOKUPS,
  type CountryCode,
  type ManualPaymentStatus,
  type PaymentChannelType,
  type PaymentProviderCode,
} from '@sola/shared';
import Link from 'next/link';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { DataTableSkeleton } from '@/components/AdminSkeletons';
import { ConfirmModal } from '@/components/ConfirmModal';
import { ExecutiveSearchSelect } from '@/components/FormControls';
import { ShieldLockIcon } from '@/components/Icons';
import { useToast } from '@/components/ToastProvider';
import {
  Badge,
  EmptyState,
  ErrorBanner,
  ModalShell,
  PageHeader,
  PaginationBar,
} from '@/components/UiPrimitives';
import {
  adminApi,
  formatDateAr,
  ManualTransfersAdminApi,
  PaymentChannelsAdminApi,
} from '@/lib/admin-api';
import { downloadArabicCsv } from '@/lib/csv';
import type {
  CountryPricingItem,
  ManualTransferItem,
  ManualTransfersResponse,
  PaymentChannelItem,
  PromoCodeItem,
  TransactionsResponse,
} from '@/lib/types';

type FinanceTab = 'pricing' | 'promos' | 'transactions' | 'channels' | 'manual-transfers';

const INITIAL_CHANNEL_FORM = {
  countryCode: 'EG' as CountryCode,
  code: '',
  nameAr: '',
  nameEn: '',
  subtitleAr: '',
  subtitleEn: '',
  type: 'manual_transfer' as PaymentChannelType,
  provider: 'instapay' as PaymentProviderCode,
  accountTitle: '',
  accountIdentifier: '',
  instructionsAr: '',
  instructionsEn: '',
  requiresReceipt: true,
  requiresReference: true,
  showOnWeb: true,
  showOnAndroid: false,
  showOnIos: false,
  sortOrder: 50,
  isActive: true,
};

export default function FinancePage() {
  const { pushToast } = useToast();
  const [tab, setTab] = useState<FinanceTab>('pricing');

  const [pricing, setPricing] = useState<CountryPricingItem[]>([]);
  const [promos, setPromos] = useState<PromoCodeItem[]>([]);
  const [txns, setTxns] = useState<TransactionsResponse | null>(null);
  const [channels, setChannels] = useState<PaymentChannelItem[]>([]);
  const [manualTransfers, setManualTransfers] = useState<ManualTransfersResponse | null>(null);
  const [safeModeActive, setSafeModeActive] = useState<boolean>(true);

  // Filters
  const [txnStatus, setTxnStatus] = useState('');
  const [txnCountry, setTxnCountry] = useState('');
  const [txnProvider, setTxnProvider] = useState('');
  const [txnPage, setTxnPage] = useState(1);

  const [chCountry, setChCountry] = useState<'' | CountryCode>('');
  const [chType, setChType] = useState<'' | PaymentChannelType>('');
  const [chIncludeInactive, setChIncludeInactive] = useState(true);

  const [mtStatus, setMtStatus] = useState<'' | ManualPaymentStatus>('pending');
  const [mtCountry, setMtCountry] = useState<'' | CountryCode>('');
  const [mtPage, setMtPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Edit Country Pricing Modal
  const [editCountry, setEditCountry] = useState<CountryPricingItem | null>(null);
  const [priceForm, setPriceForm] = useState({
    goldMonthlyPrice: 49,
    goldSixMonthsPrice: 249,
    diamondMonthlyPrice: 199,
    appleGoldMonthlyProductId: '',
    appleGoldSixMonthsProductId: '',
    appleDiamondMonthlyProductId: '',
    googleGoldMonthlyProductId: '',
    googleGoldSixMonthsProductId: '',
    googleDiamondMonthlyProductId: '',
    enabledWebGateways: '',
    isActive: true,
  });

  // Promo Modal
  const [promoModalOpen, setPromoModalOpen] = useState(false);
  const [editingPromo, setEditingPromo] = useState<PromoCodeItem | null>(null);
  const [promoForm, setPromoForm] = useState({
    code: '',
    discountPercent: 10,
    maxUses: '',
    expiresAt: '',
    isActive: true,
  });

  // Payment Channel Modal + Delete Confirm
  const [channelModalOpen, setChannelModalOpen] = useState(false);
  const [editingChannel, setEditingChannel] = useState<PaymentChannelItem | null>(null);
  const [channelForm, setChannelForm] = useState(INITIAL_CHANNEL_FORM);
  const [deletingChannel, setDeletingChannel] = useState<PaymentChannelItem | null>(null);
  const [togglingChannelKey, setTogglingChannelKey] = useState<string | null>(null);

  // Manual Transfer Receipt Preview & Decision Modal
  const [previewReceipt, setPreviewReceipt] = useState<ManualTransferItem | null>(null);
  const [decisionTarget, setDecisionTarget] = useState<{
    item: ManualTransferItem;
    decision: 'approved' | 'rejected';
  } | null>(null);

  const [saving, setSaving] = useState(false);

  // Respect ?tab=manual-transfers, ?tab=transfers or ?tab=channels from Dashboard / Ctrl+K deep links
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const param = new URLSearchParams(window.location.search).get('tab');
    if (param === 'transfers') {
      setTab('manual-transfers');
      return;
    }
    if (
      param === 'pricing' ||
      param === 'promos' ||
      param === 'transactions' ||
      param === 'channels' ||
      param === 'manual-transfers'
    ) {
      setTab(param);
    }
  }, []);

  const loadData = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setError(null);
      try {
        if (tab === 'pricing') {
          const res = await adminApi<{ pricing: CountryPricingItem[] }>('/pricing');
          setPricing(res.pricing);
        } else if (tab === 'promos') {
          const res = await adminApi<{ promoCodes: PromoCodeItem[] }>('/promo-codes');
          setPromos(res.promoCodes);
        } else if (tab === 'transactions') {
          const qs = new URLSearchParams({ page: String(txnPage), limit: '20' });
          if (txnStatus) qs.set('status', txnStatus);
          if (txnCountry) qs.set('countryCode', txnCountry);
          if (txnProvider) qs.set('provider', txnProvider);
          const res = await adminApi<TransactionsResponse>(`/transactions?${qs.toString()}`);
          setTxns(res);
        } else if (tab === 'channels') {
          const [res, publicCfg] = await Promise.all([
            PaymentChannelsAdminApi.list({
              countryCode: chCountry || undefined,
              type: chType || undefined,
              includeInactive: chIncludeInactive,
            }),
            fetch('/api/public/countries-plans?platform=android', { cache: 'no-store' })
              .then((r) => r.json())
              .catch(() => ({ playStoreReviewSafeMode: true })),
          ]);
          setChannels(res.channels);
          setSafeModeActive(Boolean(publicCfg?.playStoreReviewSafeMode ?? true));
        } else {
          const res = await ManualTransfersAdminApi.list({
            status: mtStatus || undefined,
            countryCode: mtCountry || undefined,
            page: mtPage,
            limit: 20,
          });
          setManualTransfers(res);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'تعذّر تحميل البيانات المالية.');
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [
      tab,
      txnStatus,
      txnCountry,
      txnProvider,
      txnPage,
      chCountry,
      chType,
      chIncludeInactive,
      mtStatus,
      mtCountry,
      mtPage,
    ]
  );

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // --- Country Pricing ---
  const openEditCountry = (cp: CountryPricingItem) => {
    setEditCountry(cp);
    setPriceForm({
      goldMonthlyPrice: cp.goldMonthlyPrice,
      goldSixMonthsPrice: cp.goldSixMonthsPrice,
      diamondMonthlyPrice: cp.diamondMonthlyPrice,
      appleGoldMonthlyProductId: cp.appleGoldMonthlyProductId ?? '',
      appleGoldSixMonthsProductId: cp.appleGoldSixMonthsProductId ?? '',
      appleDiamondMonthlyProductId: cp.appleDiamondMonthlyProductId ?? '',
      googleGoldMonthlyProductId: cp.googleGoldMonthlyProductId ?? '',
      googleGoldSixMonthsProductId: cp.googleGoldSixMonthsProductId ?? '',
      googleDiamondMonthlyProductId: cp.googleDiamondMonthlyProductId ?? '',
      enabledWebGateways: Array.isArray(cp.enabledWebGateways)
        ? cp.enabledWebGateways.join(', ')
        : '',
      isActive: cp.isActive,
    });
  };

  const savePricing = async (e: FormEvent) => {
    e.preventDefault();
    if (!editCountry) return;
    setSaving(true);
    try {
      const gateways = priceForm.enabledWebGateways
        .split(',')
        .map((g) => g.trim().toLowerCase())
        .filter(Boolean);

      await adminApi(`/pricing/${editCountry.countryCode}`, {
        method: 'PATCH',
        json: {
          goldMonthlyPrice: Number(priceForm.goldMonthlyPrice),
          goldSixMonthsPrice: Number(priceForm.goldSixMonthsPrice),
          diamondMonthlyPrice: Number(priceForm.diamondMonthlyPrice),
          appleGoldMonthlyProductId: priceForm.appleGoldMonthlyProductId.trim() || null,
          appleGoldSixMonthsProductId: priceForm.appleGoldSixMonthsProductId.trim() || null,
          appleDiamondMonthlyProductId: priceForm.appleDiamondMonthlyProductId.trim() || null,
          googleGoldMonthlyProductId: priceForm.googleGoldMonthlyProductId.trim() || null,
          googleGoldSixMonthsProductId: priceForm.googleGoldSixMonthsProductId.trim() || null,
          googleDiamondMonthlyProductId: priceForm.googleDiamondMonthlyProductId.trim() || null,
          enabledWebGateways: gateways,
          isActive: priceForm.isActive,
        },
      });

      pushToast({
        title: `تم تحديث تسعير ${COUNTRY_LOOKUPS[editCountry.countryCode].name.ar}`,
        tone: 'success',
      });
      setEditCountry(null);
      await loadData(true);
    } catch (err) {
      pushToast({
        title: 'تعذّر تحديث التسعير',
        description: err instanceof Error ? err.message : '',
        tone: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  // --- Promo Codes ---
  const openCreatePromo = () => {
    setEditingPromo(null);
    setPromoForm({ code: '', discountPercent: 10, maxUses: '', expiresAt: '', isActive: true });
    setPromoModalOpen(true);
  };

  const openEditPromo = (p: PromoCodeItem) => {
    setEditingPromo(p);
    setPromoForm({
      code: p.code,
      discountPercent: p.discountPercent,
      maxUses: p.maxUses !== null ? String(p.maxUses) : '',
      expiresAt: p.expiresAt ? p.expiresAt.slice(0, 16) : '',
      isActive: p.isActive,
    });
    setPromoModalOpen(true);
  };

  const savePromo = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const base = {
        discountPercent: Number(promoForm.discountPercent),
        maxUses: promoForm.maxUses.trim() ? Number(promoForm.maxUses) : null,
        expiresAt: promoForm.expiresAt.trim() ? new Date(promoForm.expiresAt).toISOString() : null,
        isActive: promoForm.isActive,
      };
      if (editingPromo) {
        await adminApi(`/promo-codes/${editingPromo.id}`, { method: 'PATCH', json: base });
        pushToast({ title: `تم تحديث الكود ${editingPromo.code}`, tone: 'success' });
      } else {
        await adminApi('/promo-codes', {
          method: 'POST',
          json: { code: promoForm.code.trim().toUpperCase(), ...base },
        });
        pushToast({ title: 'تم إنشاء كود الخصم بنجاح', tone: 'success' });
      }
      setPromoModalOpen(false);
      await loadData(true);
    } catch (err) {
      pushToast({
        title: 'تعذّر حفظ كود الخصم',
        description: err instanceof Error ? err.message : '',
        tone: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  // --- Payment Channels ---
  const openCreateChannel = () => {
    setEditingChannel(null);
    setChannelForm({
      ...INITIAL_CHANNEL_FORM,
      countryCode: (chCountry || 'EG') as CountryCode,
    });
    setChannelModalOpen(true);
  };

  const openEditChannel = (ch: PaymentChannelItem) => {
    setEditingChannel(ch);
    setChannelForm({
      countryCode: ch.countryCode,
      code: ch.code,
      nameAr: ch.nameAr,
      nameEn: ch.nameEn,
      subtitleAr: ch.subtitleAr ?? '',
      subtitleEn: ch.subtitleEn ?? '',
      type: ch.type,
      provider: ch.provider,
      accountTitle: ch.accountTitle ?? '',
      accountIdentifier: ch.accountIdentifier ?? '',
      instructionsAr: ch.instructionsAr ?? '',
      instructionsEn: ch.instructionsEn ?? '',
      requiresReceipt: ch.requiresReceipt,
      requiresReference: ch.requiresReference,
      showOnWeb: ch.showOnWeb,
      showOnAndroid: ch.showOnAndroid,
      showOnIos: ch.showOnIos,
      sortOrder: ch.sortOrder,
      isActive: ch.isActive,
    });
    setChannelModalOpen(true);
  };

  const toggleChannelFlag = async (
    ch: PaymentChannelItem,
    field: 'showOnWeb' | 'showOnAndroid' | 'showOnIos' | 'isActive'
  ) => {
    const key = `${ch.id}:${field}`;
    setTogglingChannelKey(key);
    try {
      await PaymentChannelsAdminApi.update(ch.id, { [field]: !ch[field] });
      setChannels((prev) =>
        prev.map((item) => (item.id === ch.id ? { ...item, [field]: !ch[field] } : item))
      );
      pushToast({ title: `تم تحديث ظهور القناة (${ch.nameAr})`, tone: 'success' });
    } catch (err) {
      pushToast({
        title: 'تعذّر تحديث القناة',
        description: err instanceof Error ? err.message : '',
        tone: 'error',
      });
    } finally {
      setTogglingChannelKey(null);
    }
  };

  const saveChannel = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editingChannel) {
        await PaymentChannelsAdminApi.update(editingChannel.id, {
          nameAr: channelForm.nameAr.trim(),
          nameEn: channelForm.nameEn.trim(),
          subtitleAr: channelForm.subtitleAr.trim() || null,
          subtitleEn: channelForm.subtitleEn.trim() || null,
          accountTitle: channelForm.accountTitle.trim() || null,
          accountIdentifier: channelForm.accountIdentifier.trim() || null,
          instructionsAr: channelForm.instructionsAr.trim() || null,
          instructionsEn: channelForm.instructionsEn.trim() || null,
          requiresReceipt: channelForm.requiresReceipt,
          requiresReference: channelForm.requiresReference,
          showOnWeb: channelForm.showOnWeb,
          showOnAndroid: channelForm.showOnAndroid,
          showOnIos: channelForm.showOnIos,
          sortOrder: Number(channelForm.sortOrder),
          isActive: channelForm.isActive,
        });
        pushToast({ title: `تم تحديث قناة ${channelForm.nameAr}`, tone: 'success' });
      } else {
        await PaymentChannelsAdminApi.create({
          countryCode: channelForm.countryCode,
          code: channelForm.code.trim().toLowerCase(),
          nameAr: channelForm.nameAr.trim(),
          nameEn: channelForm.nameEn.trim(),
          subtitleAr: channelForm.subtitleAr.trim() || undefined,
          subtitleEn: channelForm.subtitleEn.trim() || undefined,
          type: channelForm.type,
          provider: channelForm.provider,
          accountTitle: channelForm.accountTitle.trim() || undefined,
          accountIdentifier: channelForm.accountIdentifier.trim() || undefined,
          instructionsAr: channelForm.instructionsAr.trim() || undefined,
          instructionsEn: channelForm.instructionsEn.trim() || undefined,
          requiresReceipt: channelForm.requiresReceipt,
          requiresReference: channelForm.requiresReference,
          showOnWeb: channelForm.showOnWeb,
          showOnAndroid: channelForm.showOnAndroid,
          showOnIos: channelForm.showOnIos,
          sortOrder: Number(channelForm.sortOrder),
          isActive: channelForm.isActive,
        });
        pushToast({ title: `تمت إضافة قناة الدفع (${channelForm.nameAr})`, tone: 'success' });
      }
      setChannelModalOpen(false);
      await loadData(true);
    } catch (err) {
      pushToast({
        title: 'تعذّر حفظ قناة الدفع',
        description: err instanceof Error ? err.message : '',
        tone: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  const confirmDeleteChannel = async () => {
    if (!deletingChannel) return;
    setSaving(true);
    try {
      const res = await PaymentChannelsAdminApi.remove(deletingChannel.id);
      pushToast({
        title: res.softDeactivated
          ? 'تم تعطيل القناة ناعماً (لوجود طلبات تحويل مرتبطة)'
          : 'تم حذف قناة الدفع بنجاح',
        tone: 'info',
      });
      setDeletingChannel(null);
      await loadData(true);
    } catch (err) {
      pushToast({
        title: 'تعذّر حذف القناة',
        description: err instanceof Error ? err.message : '',
        tone: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  // --- Manual Transfer Decision ---
  const confirmManualTransferDecision = async (reason?: string) => {
    if (!decisionTarget) return;
    setSaving(true);
    try {
      const res = await ManualTransfersAdminApi.decide(decisionTarget.item.id, {
        decision: decisionTarget.decision,
        reviewNote: reason?.trim() || undefined,
      });
      pushToast({
        title:
          decisionTarget.decision === 'approved'
            ? `تم اعتماد التحويل وتفعيل الباقة (${PLAN_TIER_LOOKUPS[res.effectiveTier].ar}) لحظياً`
            : 'تم رفض طلب التحويل وإبلاغ العميل',
        description:
          decisionTarget.decision === 'approved'
            ? 'أُرسل تحديث فوري لحساب العضو عبر Socket.IO وسُجل في سجل التدقيق.'
            : undefined,
        tone: decisionTarget.decision === 'approved' ? 'success' : 'warning',
      });
      setDecisionTarget(null);
      await loadData(true);
    } catch (err) {
      pushToast({
        title: 'تعذّر تنفيذ القرار',
        description: err instanceof Error ? err.message : '',
        tone: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  const manualStatusTone = (st: ManualPaymentStatus) => {
    if (st === 'approved') return 'emerald' as const;
    if (st === 'pending') return 'amber' as const;
    return 'rose' as const;
  };

  return (
    <div>
      <PageHeader
        title="المالية، قنوات الدفع، والتحويلات اللحظية"
        subtitle="التحكم الكامل بتسعير الدول الـ 6، قنوات الدفع لكل دولة ومنصة، اعتماد التحويلات اليدوية، وأكواد الخصم"
        action={
          tab === 'promos' ? (
            <button type="button" onClick={openCreatePromo} className="exec-btn-primary px-4 py-2 text-xs">
              + إنشاء كود خصم
            </button>
          ) : tab === 'channels' ? (
            <button type="button" onClick={openCreateChannel} className="exec-btn-primary px-4 py-2 text-xs">
              + إضافة قناة دفع جديدة
            </button>
          ) : undefined
        }
      />

      {/* Verified Women Free Privilege Policy Notice */}
      <div
        className="mb-5 flex items-start gap-3 rounded-2xl border p-4 text-xs"
        style={{
          borderColor: 'var(--ok-border)',
          backgroundColor: 'var(--ok-bg)',
          color: 'var(--ok-text)',
        }}
      >
        <ShieldLockIcon className="mt-0.5 h-5 w-5 shrink-0" />
        <div className="leading-relaxed">
          <strong className="text-sm">سياسة سولا الثابتة:</strong> الفتيات الموثّقات بالسيلفي أو
          الهوية يحصلن على جميع مزايا الباقة الماسية <strong>مجاناً دائماً</strong>، ويمنع الباك-إند
          برمجياً أي عملية دفع أو تحويل بالخطأ لحساب فتاة موثّقة (409 ALREADY_FREE_FOR_VERIFIED_FEMALE).
        </div>
      </div>

      {/* 5 Live Finance Tabs */}
      <div className="mb-5 flex flex-wrap gap-2">
        {[
          { key: 'pricing' as const, label: 'تسعير الدول الـ 6' },
          { key: 'promos' as const, label: 'أكواد الخصم' },
          { key: 'transactions' as const, label: 'سجل المعاملات' },
          { key: 'channels' as const, label: 'قنوات الدفع لكل دولة' },
          { key: 'manual-transfers' as const, label: 'طلبات التحويل اللحظي' },
        ].map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={`rounded-xl px-4 py-2 text-xs font-semibold transition ${
              tab === t.key ? 'exec-btn-primary' : 'exec-btn-secondary'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {error ? <ErrorBanner message={error} onRetry={() => void loadData()} /> : null}

      {loading ? (
        <DataTableSkeleton columns={7} rows={6} />
      ) : tab === 'pricing' ? (
        <div className="exec-table-wrap">
          <table className="min-w-full text-right text-xs tabular-nums">
            <thead className="exec-thead">
              <tr>
                <th className="px-4 py-3 font-semibold">الدولة</th>
                <th className="px-4 py-3 font-semibold">الذهبية شهري</th>
                <th className="px-4 py-3 font-semibold">الذهبية 6 أشهر</th>
                <th className="px-4 py-3 font-semibold">الماسية شهري</th>
                <th className="px-4 py-3 font-semibold">بوابات الويب</th>
                <th className="px-4 py-3 font-semibold">الحالة</th>
                <th className="px-4 py-3 font-semibold">تعديل</th>
              </tr>
            </thead>
            <tbody className="exec-tbody">
              {pricing.map((cp) => (
                <tr key={cp.countryCode}>
                  <td className="px-4 py-3.5 font-semibold text-[var(--text)]">
                    {COUNTRY_LOOKUPS[cp.countryCode]?.flag}{' '}
                    {COUNTRY_LOOKUPS[cp.countryCode]?.name.ar}{' '}
                    <span className="text-[var(--text-muted)]">({cp.currencyCode})</span>
                  </td>
                  <td className="px-4 py-3.5 font-bold text-[var(--text)]">
                    {cp.goldMonthlyPrice} {cp.currencySymbolAr}
                  </td>
                  <td className="px-4 py-3.5 font-bold text-[var(--text)]">
                    {cp.goldSixMonthsPrice} {cp.currencySymbolAr}
                  </td>
                  <td className="px-4 py-3.5 font-bold text-[var(--accent-text)]">
                    {cp.diamondMonthlyPrice} {cp.currencySymbolAr}
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="flex flex-wrap gap-1">
                      {(cp.enabledWebGateways ?? []).map((gw) => (
                        <Badge key={gw} tone="neutral">
                          {gw}
                        </Badge>
                      ))}
                    </div>
                  </td>
                  <td className="px-4 py-3.5">
                    <Badge tone={cp.isActive ? 'emerald' : 'rose'}>
                      {cp.isActive ? 'مفعّلة' : 'معطّلة'}
                    </Badge>
                  </td>
                  <td className="px-4 py-3.5">
                    <button
                      type="button"
                      onClick={() => openEditCountry(cp)}
                      className="exec-btn-accent px-3 py-1.5 text-xs"
                    >
                      تعديل الأسعار
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : tab === 'promos' ? (
        promos.length === 0 ? (
          <EmptyState title="لا توجد أكواد خصم" description="أنشئ أول كود خصم للباقات." />
        ) : (
          <div className="exec-table-wrap">
            <table className="min-w-full text-right text-xs tabular-nums">
              <thead className="exec-thead">
                <tr>
                  <th className="px-4 py-3 font-semibold">الكود</th>
                  <th className="px-4 py-3 font-semibold">الخصم</th>
                  <th className="px-4 py-3 font-semibold">الاستخدام</th>
                  <th className="px-4 py-3 font-semibold">تاريخ الانتهاء</th>
                  <th className="px-4 py-3 font-semibold">الحالة</th>
                  <th className="px-4 py-3 font-semibold">تعديل</th>
                </tr>
              </thead>
              <tbody className="exec-tbody">
                {promos.map((p) => (
                  <tr key={p.id}>
                    <td className="px-4 py-3.5 font-mono font-bold text-[var(--text)]" dir="ltr">
                      {p.code}
                    </td>
                    <td className="px-4 py-3.5 font-bold text-[var(--ok-text)]">
                      {p.discountPercent}%
                    </td>
                    <td className="px-4 py-3.5 text-[var(--text)]">
                      {p.currentUses} / {p.maxUses ?? 'غير محدود'}
                    </td>
                    <td className="px-4 py-3.5 text-[var(--text-secondary)]">
                      {p.expiresAt ? formatDateAr(p.expiresAt) : 'دائم'}
                    </td>
                    <td className="px-4 py-3.5">
                      <Badge tone={p.isActive ? 'emerald' : 'neutral'}>
                        {p.isActive ? 'مفعّل' : 'متوقف'}
                      </Badge>
                    </td>
                    <td className="px-4 py-3.5">
                      <button
                        type="button"
                        onClick={() => openEditPromo(p)}
                        className="exec-btn-secondary px-3 py-1.5 text-xs"
                      >
                        تعديل
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : tab === 'transactions' ? (
        <div>
          <div className="exec-card mb-4 grid grid-cols-1 items-end gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
            <ExecutiveSearchSelect
              label="الحالة"
              searchable={false}
              value={txnStatus}
              onChange={(val) => {
                setTxnStatus(val);
                setTxnPage(1);
              }}
              placeholder="كل الحالات"
              options={[
                { value: '', label: 'كل الحالات' },
                { value: 'succeeded', label: 'ناجحة (succeeded)' },
                { value: 'pending', label: 'معلقة (pending)' },
                { value: 'failed', label: 'فاشلة (failed)' },
                { value: 'refunded', label: 'مستردة (refunded)' },
              ]}
            />
            <ExecutiveSearchSelect
              label="الدولة"
              value={txnCountry}
              onChange={(val) => {
                setTxnCountry(val);
                setTxnPage(1);
              }}
              placeholder="كل الدول"
              options={[
                { value: '', label: 'كل الدول' },
                ...COUNTRY_CODES.map((c) => ({
                  value: c,
                  label: `${COUNTRY_LOOKUPS[c].flag} ${COUNTRY_LOOKUPS[c].name.ar}`,
                  keywords: COUNTRY_LOOKUPS[c].name.en,
                })),
              ]}
            />
            <ExecutiveSearchSelect
              label="مزود الدفع"
              value={txnProvider}
              onChange={(val) => {
                setTxnProvider(val);
                setTxnPage(1);
              }}
              placeholder="كل مزودي الدفع"
              options={[
                { value: '', label: 'كل مزودي الدفع' },
                { value: 'apple_iap', label: 'Apple IAP' },
                { value: 'google_play', label: 'Google Play' },
                { value: 'myfatoorah', label: 'MyFatoorah' },
                { value: 'tap', label: 'Tap' },
                { value: 'paymob', label: 'Paymob' },
                { value: 'manual_transfer', label: 'تحويل يدوي لحظي' },
                { value: 'qpay', label: 'QPAY' },
                { value: 'fawry', label: 'Fawry' },
                { value: 'grant', label: 'منح إداري' },
                { value: 'web_sandbox', label: 'Web Sandbox' },
              ]}
            />
            <button
              type="button"
              disabled={!txns || txns.items.length === 0}
              onClick={() => {
                if (!txns || txns.items.length === 0) return;
                downloadArabicCsv(
                  `sola-transactions-page-${txns.page}.csv`,
                  ['المرجع', 'المستخدم', 'الدولة', 'المزود', 'المبلغ', 'العملة', 'الخصم', 'الكوبون', 'الحالة', 'التاريخ'],
                  txns.items.map((t) => [
                    t.externalRef,
                    t.user.firstName ?? '',
                    COUNTRY_LOOKUPS[t.countryCode]?.name.ar ?? t.countryCode,
                    t.provider,
                    t.amount,
                    t.currencyCode,
                    t.discountAmount,
                    t.promoCode ?? '',
                    t.status,
                    t.createdAt,
                  ])
                );
                pushToast({
                  title: `تم تصدير ${txns.items.length} معاملة بترميز CSV عربي (UTF-8 BOM)`,
                  tone: 'success',
                });
              }}
              className="exec-btn-secondary h-[42px] w-full px-4 text-xs"
            >
              تصدير CSV
            </button>
          </div>

          {!txns || txns.items.length === 0 ? (
            <EmptyState
              title="لا توجد معاملات مطابقة"
              description="سجل المعاملات فارغ ضمن الفلاتر المختارة."
            />
          ) : (
            <>
              <div className="exec-table-wrap">
                <table className="min-w-full text-right text-xs tabular-nums">
                  <thead className="exec-thead">
                    <tr>
                      <th className="px-4 py-3 font-semibold">المرجع</th>
                      <th className="px-4 py-3 font-semibold">المستخدم</th>
                      <th className="px-4 py-3 font-semibold">المزود</th>
                      <th className="px-4 py-3 font-semibold">المبلغ</th>
                      <th className="px-4 py-3 font-semibold">الكوبون</th>
                      <th className="px-4 py-3 font-semibold">الحالة</th>
                      <th className="px-4 py-3 font-semibold">التاريخ</th>
                    </tr>
                  </thead>
                  <tbody className="exec-tbody">
                    {txns.items.map((t) => (
                      <tr key={t.id}>
                        <td
                          className="px-4 py-3 font-mono text-[11px] text-[var(--text-secondary)]"
                          dir="ltr"
                        >
                          {t.externalRef.slice(0, 22)}
                        </td>
                        <td className="px-4 py-3 font-semibold text-[var(--text)]">
                          {t.user.firstName || '—'} ({t.countryCode})
                        </td>
                        <td className="px-4 py-3 text-[var(--text-secondary)]">{t.provider}</td>
                        <td className="px-4 py-3 font-bold text-[var(--text)]">
                          {t.amount} {t.currencyCode}
                        </td>
                        <td className="px-4 py-3 text-[var(--text-muted)]">{t.promoCode || '—'}</td>
                        <td className="px-4 py-3">
                          <Badge
                            tone={
                              t.status === 'succeeded'
                                ? 'emerald'
                                : t.status === 'pending'
                                  ? 'amber'
                                  : 'rose'
                            }
                          >
                            {t.status}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 text-[var(--text-secondary)]">
                          {formatDateAr(t.createdAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <PaginationBar
                page={txns.page}
                limit={txns.limit}
                total={txns.total}
                onPageChange={setTxnPage}
              />
            </>
          )}
        </div>
      ) : tab === 'channels' ? (
        /* TAB 4: DYNAMIC PAYMENT CHANNELS PER COUNTRY & PLATFORM */
        <div className="space-y-4">
          <div
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4 text-xs"
            style={
              safeModeActive
                ? {
                    borderColor: 'var(--ok-border)',
                    backgroundColor: 'var(--ok-bg)',
                    color: 'var(--ok-text)',
                  }
                : {
                    borderColor: 'var(--warn-border)',
                    backgroundColor: 'var(--warn-bg)',
                    color: 'var(--warn-text)',
                  }
            }
          >
            <div>
              <div className="font-bold">
                حالة مفتاح أمان المتاجر (play_store_review_safe_mode):{' '}
                <span>{safeModeActive ? 'مفعّل ✓' : 'معطّل'}</span>
              </div>
              <p className="mt-1 text-[var(--text-secondary)]">
                {safeModeActive
                  ? 'تُحجب القنوات الخارجية والتحويل اليدوي تلقائياً على Android/iOS مهما كانت إعدادات القناة وتبقى متاجر Google Play و App Store فقط، بينما تعمل القنوات المختارة على الويب.'
                  : 'وضع المراجعة معطّل حالياً: تتحكم أزرار Web / Android / iOS أدناه مباشرة في ظهور كل قناة داخل التطبيق.'}
              </p>
            </div>
            <Link href="/settings" className="exec-btn-secondary px-3.5 py-2 text-xs">
              التحكم في المفتاح من الإعدادات ←
            </Link>
          </div>

          {/* Filters */}
          <div className="exec-card flex flex-wrap items-center gap-2.5 p-3.5 text-xs">
            <select
              value={chCountry}
              onChange={(e) => setChCountry(e.target.value as '' | CountryCode)}
              className="exec-input px-3 py-2"
            >
              <option value="">كل الدول الست</option>
              {COUNTRY_CODES.map((c) => (
                <option key={c} value={c}>
                  {COUNTRY_LOOKUPS[c].flag} {COUNTRY_LOOKUPS[c].name.ar}
                </option>
              ))}
            </select>

            <select
              value={chType}
              onChange={(e) => setChType(e.target.value as '' | PaymentChannelType)}
              className="exec-input px-3 py-2"
            >
              <option value="">كل أنواع القنوات</option>
              {PAYMENT_CHANNEL_TYPES.map((tp) => (
                <option key={tp} value={tp}>
                  {PAYMENT_CHANNEL_TYPE_LOOKUPS[tp].ar}
                </option>
              ))}
            </select>

            <label className="flex items-center gap-2 font-medium text-[var(--text)]">
              <input
                type="checkbox"
                checked={chIncludeInactive}
                onChange={(e) => setChIncludeInactive(e.target.checked)}
                className="h-4 w-4 accent-[var(--brand)]"
              />
              <span>إظهار القنوات المعطّلة</span>
            </label>

            <span className="mr-auto font-semibold text-[var(--text-muted)] tabular-nums">
              الإجمالي: {channels.length} قناة
            </span>
          </div>

          {channels.length === 0 ? (
            <EmptyState
              title="لا توجد قنوات دفع مطابقة"
              description="جرّب تغيير فلتر الدولة أو النوع، أو أضف قناة دفع جديدة."
            />
          ) : (
            <div className="exec-table-wrap">
              <table className="min-w-full text-right text-xs tabular-nums">
                <thead className="exec-thead">
                  <tr>
                    <th className="px-4 py-3 font-semibold">القناة والمزوّد</th>
                    <th className="px-4 py-3 font-semibold">الدولة والنوع</th>
                    <th className="px-4 py-3 font-semibold">الحساب / IBAN / المحفظة</th>
                    <th className="px-4 py-3 font-semibold">الظهور الفوري (المنصات)</th>
                    <th className="px-4 py-3 font-semibold">الترتيب والحالة</th>
                    <th className="px-4 py-3 font-semibold">إجراءات</th>
                  </tr>
                </thead>
                <tbody className="exec-tbody">
                  {channels.map((ch) => (
                    <tr key={ch.id}>
                      <td className="px-4 py-3.5">
                        <div className="font-bold text-[var(--text)]">{ch.nameAr}</div>
                        <div className="text-[11px] text-[var(--text-secondary)]">{ch.nameEn}</div>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          <code
                            className="rounded bg-[var(--code-bg)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--accent-text)]"
                            dir="ltr"
                          >
                            {ch.code}
                          </code>
                          <Badge tone="neutral">
                            {PAYMENT_PROVIDER_LOOKUPS[ch.provider]?.ar ?? ch.provider}
                          </Badge>
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="font-semibold text-[var(--text)]">
                          {COUNTRY_LOOKUPS[ch.countryCode]?.flag}{' '}
                          {COUNTRY_LOOKUPS[ch.countryCode]?.name.ar}
                        </div>
                        <div className="mt-1">
                          <Badge
                            tone={
                              ch.type === 'store_iap'
                                ? 'emerald'
                                : ch.type === 'online_gateway'
                                  ? 'accent'
                                  : 'gold'
                            }
                          >
                            {PAYMENT_CHANNEL_TYPE_LOOKUPS[ch.type].ar}
                          </Badge>
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        {ch.accountIdentifier ? (
                          <div>
                            <div className="text-[11px] text-[var(--text-secondary)]">
                              {ch.accountTitle || '—'}
                            </div>
                            <code
                              className="text-[11px] font-semibold text-[var(--text)]"
                              dir="ltr"
                            >
                              {ch.accountIdentifier}
                            </code>
                          </div>
                        ) : (
                          <span className="text-[var(--text-muted)]">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex flex-wrap gap-1.5">
                          {(
                            [
                              { field: 'showOnWeb' as const, label: 'Web' },
                              { field: 'showOnAndroid' as const, label: 'Android' },
                              { field: 'showOnIos' as const, label: 'iOS' },
                            ] as const
                          ).map(({ field, label }) => {
                            const active = ch[field];
                            const busy = togglingChannelKey === `${ch.id}:${field}`;
                            return (
                              <button
                                key={field}
                                type="button"
                                disabled={busy}
                                onClick={() => void toggleChannelFlag(ch, field)}
                                className="rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition"
                                style={
                                  active
                                    ? {
                                        borderColor: 'var(--ok-border)',
                                        backgroundColor: 'var(--ok-bg)',
                                        color: 'var(--ok-text)',
                                      }
                                    : {
                                        borderColor: 'var(--border)',
                                        backgroundColor: 'var(--surface-subtle)',
                                        color: 'var(--text-muted)',
                                      }
                                }
                              >
                                {busy ? '...' : `${label} ${active ? '✓' : '✕'}`}
                              </button>
                            );
                          })}
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-2">
                          <span className="text-[var(--text-muted)]">#{ch.sortOrder}</span>
                          <button
                            type="button"
                            disabled={togglingChannelKey === `${ch.id}:isActive`}
                            onClick={() => void toggleChannelFlag(ch, 'isActive')}
                          >
                            <Badge tone={ch.isActive ? 'emerald' : 'rose'}>
                              {ch.isActive ? 'مفعّلة' : 'معطّلة'}
                            </Badge>
                          </button>
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditChannel(ch)}
                            className="exec-btn-secondary px-3 py-1.5 text-xs"
                          >
                            تعديل
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingChannel(ch)}
                            className="exec-btn-secondary px-3 py-1.5 text-xs text-[var(--danger-text)]"
                          >
                            حذف
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        /* TAB 5: INSTANT MANUAL TRANSFER REVIEW QUEUE */
        <div className="space-y-4">
          <div className="exec-card flex flex-wrap gap-2.5 p-3.5 text-xs">
            <select
              value={mtStatus}
              onChange={(e) => {
                setMtStatus(e.target.value as '' | ManualPaymentStatus);
                setMtPage(1);
              }}
              className="exec-input px-3 py-2"
            >
              <option value="">كل الحالات</option>
              {MANUAL_PAYMENT_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {MANUAL_PAYMENT_STATUS_LOOKUPS[st].ar}
                </option>
              ))}
            </select>
            <select
              value={mtCountry}
              onChange={(e) => {
                setMtCountry(e.target.value as '' | CountryCode);
                setMtPage(1);
              }}
              className="exec-input px-3 py-2"
            >
              <option value="">كل الدول</option>
              {COUNTRY_CODES.map((c) => (
                <option key={c} value={c}>
                  {COUNTRY_LOOKUPS[c].flag} {COUNTRY_LOOKUPS[c].name.ar}
                </option>
              ))}
            </select>
          </div>

          {!manualTransfers || manualTransfers.items.length === 0 ? (
            <EmptyState
              title="لا توجد طلبات تحويل لحظي مطابقة"
              description="سيظهر هنا كل طلب تحويل يدوي (إنستاباي / فودافون كاش / تحويل بنكي / CliQ / STC Pay) مع صورة الإيصال ورقم العملية."
            />
          ) : (
            <>
              <div className="space-y-3">
                {manualTransfers.items.map((req) => (
                  <div key={req.id} className="exec-card p-5 text-xs">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge tone={manualStatusTone(req.status)}>
                            {MANUAL_PAYMENT_STATUS_LOOKUPS[req.status].ar}
                          </Badge>
                          <span className="text-sm font-bold text-[var(--text)]">
                            {req.user.firstName || 'عضو'} ({COUNTRY_LOOKUPS[req.countryCode]?.flag}{' '}
                            {COUNTRY_LOOKUPS[req.countryCode]?.name.ar})
                          </span>
                          <Badge tone="accent">
                            {PLAN_TIER_LOOKUPS[req.tier].ar} •{' '}
                            {BILLING_CYCLE_LOOKUPS[req.billingCycle].ar}
                          </Badge>
                          <span className="font-bold text-[var(--ok-text)] tabular-nums">
                            {req.amount} {req.currencyCode}
                          </span>
                          {req.promoCode ? (
                            <Badge tone="emerald">
                              خصم {req.promoCode} (-{req.discountAmount})
                            </Badge>
                          ) : null}
                        </div>

                        <div className="flex flex-wrap items-center gap-4 text-[var(--text-secondary)]">
                          <span>
                            القناة:{' '}
                            <strong className="text-[var(--text)]">{req.channel.nameAr}</strong>
                          </span>
                          <span>
                            رقم العملية:{' '}
                            <code
                              dir="ltr"
                              className="rounded bg-[var(--code-bg)] px-2 py-0.5 font-mono font-bold text-[var(--accent-text)]"
                            >
                              {req.referenceNumber}
                            </code>
                          </span>
                          <span>التوقيت: {formatDateAr(req.createdAt)}</span>
                        </div>

                        {req.senderNote ? (
                          <p className="text-[var(--text)]">ملاحظة العضو: {req.senderNote}</p>
                        ) : null}
                        {req.reviewNote ? (
                          <p className="font-medium text-[var(--warn-text)]">
                            ملاحظة المراجعة: {req.reviewNote}
                          </p>
                        ) : null}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {req.supportTicket ? (
                          <Link
                            href={`/support?ticketId=${req.supportTicket.id}`}
                            className="exec-btn-accent px-3 py-2 text-xs"
                          >
                            تذكرة {req.supportTicket.ticketNumber} ←
                          </Link>
                        ) : null}

                        {req.receiptUrl ? (
                          <button
                            type="button"
                            onClick={() => setPreviewReceipt(req)}
                            className="exec-btn-secondary px-3 py-2 text-xs"
                          >
                            معاينة الإيصال
                          </button>
                        ) : null}

                        {req.status === 'pending' ? (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                setDecisionTarget({ item: req, decision: 'approved' })
                              }
                              className="exec-btn-success px-3.5 py-2 text-xs"
                            >
                              تأكيد وتفعيل لحظي
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setDecisionTarget({ item: req, decision: 'rejected' })
                              }
                              className="exec-btn-danger px-3.5 py-2 text-xs"
                            >
                              رفض الطلب
                            </button>
                          </>
                        ) : null}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
              <PaginationBar
                page={manualTransfers.page}
                limit={manualTransfers.limit}
                total={manualTransfers.total}
                onPageChange={setMtPage}
              />
            </>
          )}
        </div>
      )}

      {/* Edit Country Pricing Modal */}
      <ModalShell
        open={Boolean(editCountry)}
        title={
          editCountry
            ? `تعديل تسعير ${COUNTRY_LOOKUPS[editCountry.countryCode].flag} ${COUNTRY_LOOKUPS[editCountry.countryCode].name.ar}`
            : ''
        }
        onClose={() => setEditCountry(null)}
        maxWidth="max-w-2xl"
      >
        <form onSubmit={savePricing} className="space-y-4 text-xs">
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="block font-semibold text-[var(--text)]">الذهبية شهري</label>
              <input
                type="number"
                step="0.01"
                min={1}
                required
                value={priceForm.goldMonthlyPrice}
                onChange={(e) =>
                  setPriceForm({ ...priceForm, goldMonthlyPrice: Number(e.target.value) })
                }
                className="exec-input mt-1 w-full px-3 py-2 tabular-nums"
              />
            </div>
            <div>
              <label className="block font-semibold text-[var(--text)]">الذهبية 6 أشهر</label>
              <input
                type="number"
                step="0.01"
                min={1}
                required
                value={priceForm.goldSixMonthsPrice}
                onChange={(e) =>
                  setPriceForm({ ...priceForm, goldSixMonthsPrice: Number(e.target.value) })
                }
                className="exec-input mt-1 w-full px-3 py-2 tabular-nums"
              />
            </div>
            <div>
              <label className="block font-semibold text-[var(--text)]">الماسية شهري</label>
              <input
                type="number"
                step="0.01"
                min={1}
                required
                value={priceForm.diamondMonthlyPrice}
                onChange={(e) =>
                  setPriceForm({ ...priceForm, diamondMonthlyPrice: Number(e.target.value) })
                }
                className="exec-input mt-1 w-full px-3 py-2 tabular-nums"
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold text-[var(--text)]">
              بوابات الويب المفعلة (مفصولة بفاصلة)
            </label>
            <input
              dir="ltr"
              value={priceForm.enabledWebGateways}
              onChange={(e) => setPriceForm({ ...priceForm, enabledWebGateways: e.target.value })}
              placeholder="qpay, myfatoorah, card"
              className="exec-input mt-1 w-full px-3 py-2"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block font-semibold text-[var(--text)]">
                Apple Gold Monthly ID
              </label>
              <input
                dir="ltr"
                value={priceForm.appleGoldMonthlyProductId}
                onChange={(e) =>
                  setPriceForm({ ...priceForm, appleGoldMonthlyProductId: e.target.value })
                }
                className="exec-input mt-1 w-full px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-semibold text-[var(--text)]">
                Google Gold Monthly ID
              </label>
              <input
                dir="ltr"
                value={priceForm.googleGoldMonthlyProductId}
                onChange={(e) =>
                  setPriceForm({ ...priceForm, googleGoldMonthlyProductId: e.target.value })
                }
                className="exec-input mt-1 w-full px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-semibold text-[var(--text)]">
                Apple Diamond Monthly ID
              </label>
              <input
                dir="ltr"
                value={priceForm.appleDiamondMonthlyProductId}
                onChange={(e) =>
                  setPriceForm({ ...priceForm, appleDiamondMonthlyProductId: e.target.value })
                }
                className="exec-input mt-1 w-full px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-semibold text-[var(--text)]">
                Google Diamond Monthly ID
              </label>
              <input
                dir="ltr"
                value={priceForm.googleDiamondMonthlyProductId}
                onChange={(e) =>
                  setPriceForm({ ...priceForm, googleDiamondMonthlyProductId: e.target.value })
                }
                className="exec-input mt-1 w-full px-3 py-2"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-sm text-[var(--text)]">
            <input
              type="checkbox"
              checked={priceForm.isActive}
              onChange={(e) => setPriceForm({ ...priceForm, isActive: e.target.checked })}
              className="h-4 w-4 accent-[var(--brand)]"
            />
            <span>الدولة مفعّلة في الباقات والاشتراكات</span>
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEditCountry(null)}
              className="exec-btn-secondary px-4 py-2 text-xs"
            >
              إلغاء
            </button>
            <button type="submit" disabled={saving} className="exec-btn-primary px-5 py-2 text-xs">
              {saving ? 'جاري الحفظ...' : 'حفظ التغييرات'}
            </button>
          </div>
        </form>
      </ModalShell>

      {/* Promo Code Modal */}
      <ModalShell
        open={promoModalOpen}
        title={editingPromo ? `تعديل الكود ${editingPromo.code}` : 'إنشاء كود خصم جديد'}
        onClose={() => setPromoModalOpen(false)}
        maxWidth="max-w-lg"
      >
        <form onSubmit={savePromo} className="space-y-4 text-xs">
          {!editingPromo ? (
            <div>
              <label className="block font-semibold text-[var(--text)]">رمز الكود</label>
              <input
                required
                dir="ltr"
                value={promoForm.code}
                onChange={(e) => setPromoForm({ ...promoForm, code: e.target.value.toUpperCase() })}
                placeholder="RAMADAN20"
                className="exec-input mt-1 w-full px-3 py-2 font-mono"
              />
            </div>
          ) : null}

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block font-semibold text-[var(--text)]">نسبة الخصم (1 - 90%)</label>
              <input
                type="number"
                min={1}
                max={90}
                required
                value={promoForm.discountPercent}
                onChange={(e) =>
                  setPromoForm({ ...promoForm, discountPercent: Number(e.target.value) })
                }
                className="exec-input mt-1 w-full px-3 py-2 tabular-nums"
              />
            </div>
            <div>
              <label className="block font-semibold text-[var(--text)]">
                أقصى عدد استخدامات (اختياري)
              </label>
              <input
                type="number"
                min={1}
                value={promoForm.maxUses}
                onChange={(e) => setPromoForm({ ...promoForm, maxUses: e.target.value })}
                placeholder="غير محدود"
                className="exec-input mt-1 w-full px-3 py-2 tabular-nums"
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold text-[var(--text)]">
              تاريخ الانتهاء (اختياري)
            </label>
            <input
              type="datetime-local"
              dir="ltr"
              value={promoForm.expiresAt}
              onChange={(e) => setPromoForm({ ...promoForm, expiresAt: e.target.value })}
              className="exec-input mt-1 w-full px-3 py-2"
            />
          </div>

          <label className="flex items-center gap-2 text-sm text-[var(--text)]">
            <input
              type="checkbox"
              checked={promoForm.isActive}
              onChange={(e) => setPromoForm({ ...promoForm, isActive: e.target.checked })}
              className="h-4 w-4 accent-[var(--brand)]"
            />
            <span>الكود مفعّل</span>
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setPromoModalOpen(false)}
              className="exec-btn-secondary px-4 py-2 text-xs"
            >
              إلغاء
            </button>
            <button type="submit" disabled={saving} className="exec-btn-primary px-5 py-2 text-xs">
              {saving ? 'جاري الحفظ...' : 'حفظ الكود'}
            </button>
          </div>
        </form>
      </ModalShell>

      {/* Add / Edit Payment Channel Modal */}
      <ModalShell
        open={channelModalOpen}
        title={editingChannel ? `تعديل قناة الدفع (${editingChannel.code})` : 'إضافة قناة دفع جديدة'}
        subtitle="تُعرض القناة تلقائياً في تطبيق الموبايل والويب حسب الدولة والمنصات المختارة"
        onClose={() => setChannelModalOpen(false)}
        maxWidth="max-w-2xl"
      >
        <form onSubmit={saveChannel} className="space-y-4 text-xs">
          {!editingChannel ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block font-semibold text-[var(--text)]">الدولة</label>
                <select
                  value={channelForm.countryCode}
                  onChange={(e) =>
                    setChannelForm({ ...channelForm, countryCode: e.target.value as CountryCode })
                  }
                  className="exec-input mt-1 w-full px-3 py-2"
                >
                  {COUNTRY_CODES.map((c) => (
                    <option key={c} value={c}>
                      {COUNTRY_LOOKUPS[c].flag} {COUNTRY_LOOKUPS[c].name.ar}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-[var(--text)]">الرمز الفريد (Code)</label>
                <input
                  required
                  dir="ltr"
                  value={channelForm.code}
                  onChange={(e) =>
                    setChannelForm({ ...channelForm, code: e.target.value.toLowerCase() })
                  }
                  placeholder="eg_orange_cash"
                  className="exec-input mt-1 w-full px-3 py-2 font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-[var(--text)]">نوع القناة</label>
                <select
                  value={channelForm.type}
                  onChange={(e) =>
                    setChannelForm({ ...channelForm, type: e.target.value as PaymentChannelType })
                  }
                  className="exec-input mt-1 w-full px-3 py-2"
                >
                  {PAYMENT_CHANNEL_TYPES.map((tp) => (
                    <option key={tp} value={tp}>
                      {PAYMENT_CHANNEL_TYPE_LOOKUPS[tp].ar}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-[var(--text)]">المزوّد (Provider)</label>
                <select
                  value={channelForm.provider}
                  onChange={(e) =>
                    setChannelForm({
                      ...channelForm,
                      provider: e.target.value as PaymentProviderCode,
                    })
                  }
                  className="exec-input mt-1 w-full px-3 py-2"
                >
                  {PAYMENT_PROVIDER_CODES.map((p) => (
                    <option key={p} value={p}>
                      {PAYMENT_PROVIDER_LOOKUPS[p].ar} ({p})
                    </option>
                  ))}
                </select>
              </div>
            </div>
          ) : null}

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block font-semibold text-[var(--text)]">اسم القناة بالعربية</label>
              <input
                required
                value={channelForm.nameAr}
                onChange={(e) => setChannelForm({ ...channelForm, nameAr: e.target.value })}
                className="exec-input mt-1 w-full px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-semibold text-[var(--text)]">
                اسم القناة بالإنجليزية
              </label>
              <input
                required
                dir="ltr"
                value={channelForm.nameEn}
                onChange={(e) => setChannelForm({ ...channelForm, nameEn: e.target.value })}
                className="exec-input mt-1 w-full px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-semibold text-[var(--text)]">وصف مختصر (عربي)</label>
              <input
                value={channelForm.subtitleAr}
                onChange={(e) => setChannelForm({ ...channelForm, subtitleAr: e.target.value })}
                className="exec-input mt-1 w-full px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-semibold text-[var(--text)]">وصف مختصر (إنجليزي)</label>
              <input
                dir="ltr"
                value={channelForm.subtitleEn}
                onChange={(e) => setChannelForm({ ...channelForm, subtitleEn: e.target.value })}
                className="exec-input mt-1 w-full px-3 py-2"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block font-semibold text-[var(--text)]">
                اسم المستفيد / صاحب الحساب
              </label>
              <input
                value={channelForm.accountTitle}
                onChange={(e) => setChannelForm({ ...channelForm, accountTitle: e.target.value })}
                placeholder="Sola Official Account"
                className="exec-input mt-1 w-full px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-semibold text-[var(--text)]">
                رقم الحساب / IBAN / عنوان إنستاباي / المحفظة
              </label>
              <input
                dir="ltr"
                value={channelForm.accountIdentifier}
                onChange={(e) =>
                  setChannelForm({ ...channelForm, accountIdentifier: e.target.value })
                }
                placeholder="sola@instapay"
                className="exec-input mt-1 w-full px-3 py-2 font-mono"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block font-semibold text-[var(--text)]">
                تعليمات التحويل (عربي)
              </label>
              <textarea
                rows={2}
                value={channelForm.instructionsAr}
                onChange={(e) => setChannelForm({ ...channelForm, instructionsAr: e.target.value })}
                className="exec-input mt-1 w-full px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-semibold text-[var(--text)]">
                تعليمات التحويل (إنجليزي)
              </label>
              <textarea
                rows={2}
                dir="ltr"
                value={channelForm.instructionsEn}
                onChange={(e) => setChannelForm({ ...channelForm, instructionsEn: e.target.value })}
                className="exec-input mt-1 w-full px-3 py-2"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="block font-semibold text-[var(--text)]">الترتيب (Sort Order)</label>
              <input
                type="number"
                min={0}
                max={10000}
                value={channelForm.sortOrder}
                onChange={(e) =>
                  setChannelForm({ ...channelForm, sortOrder: Number(e.target.value) })
                }
                className="exec-input mt-1 w-full px-3 py-2 tabular-nums"
              />
            </div>
            <label className="flex items-center gap-2 self-end pb-2 text-[var(--text)]">
              <input
                type="checkbox"
                checked={channelForm.requiresReceipt}
                onChange={(e) =>
                  setChannelForm({ ...channelForm, requiresReceipt: e.target.checked })
                }
                className="h-4 w-4 accent-[var(--brand)]"
              />
              <span>إيصال التحويل إلزامي</span>
            </label>
            <label className="flex items-center gap-2 self-end pb-2 text-[var(--text)]">
              <input
                type="checkbox"
                checked={channelForm.requiresReference}
                onChange={(e) =>
                  setChannelForm({ ...channelForm, requiresReference: e.target.checked })
                }
                className="h-4 w-4 accent-[var(--brand)]"
              />
              <span>رقم العملية إلزامي</span>
            </label>
          </div>

          <div className="exec-subtle flex flex-wrap gap-4 p-3">
            <label className="flex items-center gap-2 text-[var(--text)]">
              <input
                type="checkbox"
                checked={channelForm.showOnWeb}
                onChange={(e) => setChannelForm({ ...channelForm, showOnWeb: e.target.checked })}
                className="h-4 w-4 accent-[var(--brand)]"
              />
              <span>إظهار على Web</span>
            </label>
            <label className="flex items-center gap-2 text-[var(--text)]">
              <input
                type="checkbox"
                checked={channelForm.showOnAndroid}
                onChange={(e) =>
                  setChannelForm({ ...channelForm, showOnAndroid: e.target.checked })
                }
                className="h-4 w-4 accent-[var(--brand)]"
              />
              <span>إظهار على Android</span>
            </label>
            <label className="flex items-center gap-2 text-[var(--text)]">
              <input
                type="checkbox"
                checked={channelForm.showOnIos}
                onChange={(e) => setChannelForm({ ...channelForm, showOnIos: e.target.checked })}
                className="h-4 w-4 accent-[var(--brand)]"
              />
              <span>إظهار على iOS</span>
            </label>
            <label className="flex items-center gap-2 font-semibold text-[var(--ok-text)]">
              <input
                type="checkbox"
                checked={channelForm.isActive}
                onChange={(e) => setChannelForm({ ...channelForm, isActive: e.target.checked })}
                className="h-4 w-4 accent-[#059669]"
              />
              <span>القناة مفعّلة</span>
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setChannelModalOpen(false)}
              className="exec-btn-secondary px-4 py-2 text-xs"
            >
              إلغاء
            </button>
            <button type="submit" disabled={saving} className="exec-btn-primary px-5 py-2 text-xs">
              {saving ? 'جاري الحفظ...' : 'حفظ القناة'}
            </button>
          </div>
        </form>
      </ModalShell>

      {/* Receipt Preview Modal */}
      <ModalShell
        open={Boolean(previewReceipt)}
        title={
          previewReceipt ? `إيصال التحويل — ${previewReceipt.referenceNumber}` : 'معاينة الإيصال'
        }
        subtitle="رابط موقّع قصير الأجل من حاوية sola-private-media (صالح لمدة 180 ثانية ومجرّد من EXIF)"
        onClose={() => setPreviewReceipt(null)}
        maxWidth="max-w-xl"
      >
        {previewReceipt?.receiptUrl ? (
          <div className="space-y-3 text-xs">
            <div className="exec-subtle flex flex-wrap justify-between gap-2 p-3">
              <span>
                القناة:{' '}
                <strong className="text-[var(--text)]">{previewReceipt.channel.nameAr}</strong>
              </span>
              <span className="tabular-nums">
                المبلغ:{' '}
                <strong className="text-[var(--ok-text)]">
                  {previewReceipt.amount} {previewReceipt.currencyCode}
                </strong>
              </span>
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={previewReceipt.receiptUrl}
              alt="إيصال التحويل"
              className="max-h-[65vh] w-full rounded-xl border border-[var(--border)] bg-slate-950 object-contain"
            />
          </div>
        ) : (
          <p className="text-xs text-[var(--text-secondary)]">لا تتوفر صورة إيصال لهذا الطلب.</p>
        )}
      </ModalShell>

      {/* Delete Payment Channel Confirm */}
      <ConfirmModal
        open={Boolean(deletingChannel)}
        title={`حذف / تعطيل قناة الدفع (${deletingChannel?.nameAr ?? ''})`}
        description="إذا كانت القناة مرتبطة بطلبات تحويل سابقة فسيتم تعطيلها ناعماً للحفاظ على السجل المالي؛ وإلا فسيتم حذفها نهائياً."
        confirmLabel="تأكيد الحذف / التعطيل"
        danger
        loading={saving}
        onCancel={() => setDeletingChannel(null)}
        onConfirm={confirmDeleteChannel}
      />

      {/* Approve / Reject Manual Transfer Confirm */}
      <ConfirmModal
        open={Boolean(decisionTarget)}
        title={
          decisionTarget?.decision === 'approved'
            ? `اعتماد التحويل وتفعيل الباقة لحظياً (${decisionTarget.item.referenceNumber})`
            : `رفض طلب التحويل (${decisionTarget?.item.referenceNumber ?? ''})`
        }
        description={
          decisionTarget?.decision === 'approved'
            ? `سيتم تفعيل الباقة (${PLAN_TIER_LOOKUPS[decisionTarget.item.tier].ar}) للعضو ${decisionTarget.item.user.firstName || ''} فوراً، وتحديث التذكرة المرتبطة، وإرسال إشعار لحظي عبر Socket.IO.`
            : 'سيتم رفض الطلب وإخطار العضو بالسبب المدوّن أدناه.'
        }
        confirmLabel={
          decisionTarget?.decision === 'approved' ? 'تأكيد وتفعيل الآن' : 'تأكيد الرفض'
        }
        danger={decisionTarget?.decision === 'rejected'}
        loading={saving}
        requireReason={
          decisionTarget?.decision === 'rejected'
            ? {
                label: 'سبب رفض التحويل (إلزامي)',
                placeholder: 'مثلاً: لم يصل المبلغ أو صورة الإيصال غير واضحة...',
                minLength: 3,
              }
            : undefined
        }
        onCancel={() => setDecisionTarget(null)}
        onConfirm={(reason) => confirmManualTransferDecision(reason)}
      />
    </div>
  );
}
