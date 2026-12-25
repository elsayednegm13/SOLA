'use client';

import type { IntegrationMode, Language } from '@sola/shared';
import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { SettingsControlSkeleton } from '@/components/AdminSkeletons';
import { ConfirmModal } from '@/components/ConfirmModal';
import {
  ExecutiveInput,
  ExecutiveSearchSelect,
  ExecutiveSegmentedControl,
  ExecutiveSwitch,
} from '@/components/FormControls';
import { useToast } from '@/components/ToastProvider';
import { Badge, ErrorBanner } from '@/components/UiPrimitives';
import {
  BrandingAdminApi,
  formatDateAr,
  IntegrationsAdminApi,
} from '@/lib/admin-api';
import { useSavedFeedback } from '@/lib/useSavedFeedback';
import type {
  AdminBrandingResponse,
  AdminIntegrationsResponse,
  IntegrationTestResponse,
} from '@/lib/types';

function refreshDocumentFavicon(version: number) {
  if (typeof document === 'undefined') return;
  const href = `/api/branding/favicon?v=${version}`;
  const links = document.querySelectorAll<HTMLLinkElement>('link[rel*="icon"]');
  if (links.length === 0) {
    const link = document.createElement('link');
    link.rel = 'icon';
    link.href = href;
    document.head.appendChild(link);
    return;
  }
  links.forEach((link) => {
    link.href = href;
  });
}

export function IntegrationsSettingsTab() {
  const { pushToast } = useToast();
  const { markSaved, isSaved } = useSavedFeedback();
  const faviconInputRef = useRef<HTMLInputElement>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<AdminIntegrationsResponse | null>(null);
  const [branding, setBranding] = useState<AdminBrandingResponse | null>(null);
  const [faviconVersion, setFaviconVersion] = useState(1);

  // WhatsApp form state
  const [waMode, setWaMode] = useState<IntegrationMode>('sandbox');
  const [waEnabled, setWaEnabled] = useState(false);
  const [waToken, setWaToken] = useState('');
  const [waPhoneNumberId, setWaPhoneNumberId] = useState('');
  const [waBusinessAccountId, setWaBusinessAccountId] = useState('');
  const [waTemplateName, setWaTemplateName] = useState('sola_otp_auth');
  const [waTemplateLanguage, setWaTemplateLanguage] = useState('ar');
  const [waApiVersion, setWaApiVersion] = useState('v21.0');
  const [waCooldownSec, setWaCooldownSec] = useState('60');
  const [waMaxPhoneHour, setWaMaxPhoneHour] = useState('4');
  const [waMaxPhoneDay, setWaMaxPhoneDay] = useState('6');
  const [waMaxDeviceDay, setWaMaxDeviceDay] = useState('12');
  const [waGlobalHourlyCap, setWaGlobalHourlyCap] = useState('500');
  const [showBudgetLimits, setShowBudgetLimits] = useState(false);
  const [savingWa, setSavingWa] = useState(false);
  const [waTestPhone, setWaTestPhone] = useState('');
  const [waTestLang, setWaTestLang] = useState<Language>('ar');
  const [testingWa, setTestingWa] = useState(false);
  const [waTestResult, setWaTestResult] = useState<IntegrationTestResponse | null>(null);

  // Resend form state
  const [resendMode, setResendMode] = useState<IntegrationMode>('sandbox');
  const [resendEnabled, setResendEnabled] = useState(false);
  const [resendApiKey, setResendApiKey] = useState('');
  const [resendFromName, setResendFromName] = useState('Sola Console');
  const [resendFromEmail, setResendFromEmail] = useState('');
  const [resendReplyTo, setResendReplyTo] = useState('');
  const [savingResend, setSavingResend] = useState(false);
  const [resendTestEmail, setResendTestEmail] = useState('');
  const [testingResend, setTestingResend] = useState(false);
  const [resendTestResult, setResendTestResult] = useState<IntegrationTestResponse | null>(null);

  // Favicon state
  const [uploadingFavicon, setUploadingFavicon] = useState(false);
  const [resetFaviconOpen, setResetFaviconOpen] = useState(false);
  const [resettingFavicon, setResettingFavicon] = useState(false);

  const hydrateForms = useCallback((res: AdminIntegrationsResponse) => {
    setWaMode(res.whatsapp.mode);
    setWaEnabled(res.whatsapp.enabled);
    setWaPhoneNumberId(res.whatsapp.publicConfig.phoneNumberId);
    setWaBusinessAccountId(res.whatsapp.publicConfig.businessAccountId);
    setWaTemplateName(res.whatsapp.publicConfig.templateName);
    setWaTemplateLanguage(res.whatsapp.publicConfig.templateLanguage);
    setWaApiVersion(res.whatsapp.publicConfig.apiVersion);
    setWaCooldownSec(String(res.whatsapp.publicConfig.resendCooldownSec));
    setWaMaxPhoneHour(String(res.whatsapp.publicConfig.maxPerPhonePerHour));
    setWaMaxPhoneDay(String(res.whatsapp.publicConfig.maxPerPhonePerDay));
    setWaMaxDeviceDay(String(res.whatsapp.publicConfig.maxPerDevicePerDay));
    setWaGlobalHourlyCap(String(res.whatsapp.publicConfig.globalHourlyCap));

    setResendMode(res.resend.mode);
    setResendEnabled(res.resend.enabled);
    setResendFromName(res.resend.publicConfig.fromName);
    setResendFromEmail(res.resend.publicConfig.fromEmail);
    setResendReplyTo(res.resend.publicConfig.replyToEmail);
  }, []);

  const loadAll = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setError(null);
      try {
        const [intRes, brandRes] = await Promise.all([
          IntegrationsAdminApi.get(),
          BrandingAdminApi.getPublic(),
        ]);
        setData(intRes);
        setBranding(brandRes);
        if (!silent) {
          hydrateForms(intRes);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'تعذّر تحميل إعدادات التكاملات والهوية.');
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [hydrateForms]
  );

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleSaveWhatsapp = async (e: FormEvent) => {
    e.preventDefault();
    setSavingWa(true);
    try {
      const res = await IntegrationsAdminApi.updateWhatsapp({
        mode: waMode,
        enabled: waEnabled,
        ...(waToken.trim() ? { accessToken: waToken.trim() } : {}),
        phoneNumberId: waPhoneNumberId.trim(),
        businessAccountId: waBusinessAccountId.trim(),
        templateName: waTemplateName.trim(),
        templateLanguage: waTemplateLanguage.trim(),
        apiVersion: waApiVersion.trim(),
        resendCooldownSec: Number(waCooldownSec) || 60,
        maxPerPhonePerHour: Number(waMaxPhoneHour) || 4,
        maxPerPhonePerDay: Number(waMaxPhoneDay) || 6,
        maxPerDevicePerDay: Number(waMaxDeviceDay) || 12,
        globalHourlyCap: Number(waGlobalHourlyCap) || 500,
      });
      setWaToken('');
      setData((prev) => (prev ? { ...prev, whatsapp: res.integration } : prev));
      markSaved('whatsapp');
      pushToast({
        title: 'تم حفظ إعدادات Meta WhatsApp Cloud API',
        description:
          waMode === 'live' && waEnabled
            ? 'الوضع الحي مفعّل الآن لإرسال رموز التحقق عبر واتساب.'
            : 'تم تشفير المفتاح وحفظ التحديثات بنجاح.',
        tone: 'success',
      });
      await loadAll(true);
    } catch (err) {
      pushToast({
        title: 'تعذّر حفظ إعدادات واتساب',
        description: err instanceof Error ? err.message : '',
        tone: 'error',
      });
    } finally {
      setSavingWa(false);
    }
  };

  const handleTestWhatsapp = async () => {
    const cleanPhone = waTestPhone.trim();
    if (!/^\+[1-9]\d{7,15}$/.test(cleanPhone)) {
      pushToast({
        title: 'صيغة الرقم غير صحيحة',
        description: 'أدخل الرقم بالصيغة الدولية E.164 مثل +97455123456 أو +201012345678.',
        tone: 'error',
      });
      return;
    }

    setTestingWa(true);
    setWaTestResult(null);
    try {
      const res = await IntegrationsAdminApi.testWhatsapp({
        phoneE164: cleanPhone,
        language: waTestLang,
      });
      setWaTestResult(res);
      pushToast({
        title: res.ok ? 'نجح اختبار إرسال واتساب' : 'فشل اختبار إرسال واتساب',
        description: res.ok
          ? `معرّف الرسالة: ${res.providerMessageId ?? '—'}`
          : (res.errorMessage ?? 'تحقّق من الإعدادات وحاول مجدداً.'),
        tone: res.ok ? 'success' : 'error',
      });
      await loadAll(true);
    } catch (err) {
      pushToast({
        title: 'تعذّر تنفيذ اختبار واتساب',
        description: err instanceof Error ? err.message : '',
        tone: 'error',
      });
    } finally {
      setTestingWa(false);
    }
  };

  const handleSaveResend = async (e: FormEvent) => {
    e.preventDefault();
    setSavingResend(true);
    try {
      const res = await IntegrationsAdminApi.updateResend({
        mode: resendMode,
        enabled: resendEnabled,
        ...(resendApiKey.trim() ? { apiKey: resendApiKey.trim() } : {}),
        fromName: resendFromName.trim(),
        ...(resendFromEmail.trim() ? { fromEmail: resendFromEmail.trim() } : {}),
        ...(resendReplyTo.trim() ? { replyToEmail: resendReplyTo.trim() } : {}),
      });
      setResendApiKey('');
      setData((prev) => (prev ? { ...prev, resend: res.integration } : prev));
      markSaved('resend');
      pushToast({
        title: 'تم حفظ إعدادات Resend Email',
        description: 'تم تشفير المفتاح بـ AES-256-GCM وحفظ الإعدادات بنجاح.',
        tone: 'success',
      });
      await loadAll(true);
    } catch (err) {
      pushToast({
        title: 'تعذّر حفظ إعدادات Resend',
        description: err instanceof Error ? err.message : '',
        tone: 'error',
      });
    } finally {
      setSavingResend(false);
    }
  };

  const handleTestResend = async () => {
    const cleanEmail = resendTestEmail.trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      pushToast({
        title: 'بريد إلكتروني غير صالح',
        description: 'أدخل بريد المستلِم للاختبار الفوري.',
        tone: 'error',
      });
      return;
    }

    setTestingResend(true);
    setResendTestResult(null);
    try {
      const res = await IntegrationsAdminApi.testResend({ toEmail: cleanEmail });
      setResendTestResult(res);
      pushToast({
        title: res.ok ? 'نجح اختبار إرسال البريد عبر Resend' : 'فشل اختبار Resend',
        description: res.ok
          ? `معرّف الرسالة: ${res.providerMessageId ?? '—'}`
          : (res.errorMessage ?? 'تحقّق من مفتاح API وبريد المرسل.'),
        tone: res.ok ? 'success' : 'error',
      });
      await loadAll(true);
    } catch (err) {
      pushToast({
        title: 'تعذّر تنفيذ اختبار البريد',
        description: err instanceof Error ? err.message : '',
        tone: 'error',
      });
    } finally {
      setTestingResend(false);
    }
  };

  const handleFaviconFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (file.size > 512 * 1024) {
      pushToast({
        title: 'حجم الأيقونة يتجاوز 512KB',
        description: 'يرجى اختيار أيقونة PNG أو WebP أو ICO بحجم لا يتعدى 512 كيلوبايت.',
        tone: 'error',
      });
      return;
    }

    setUploadingFavicon(true);
    try {
      const res = await BrandingAdminApi.uploadFavicon(file);
      const nextVersion = Date.now();
      setFaviconVersion(nextVersion);
      setBranding((prev) => ({
        faviconUrl: res.faviconUrl,
        consoleTitle: prev?.consoleTitle ?? null,
        updatedAt: res.updatedAt,
      }));
      refreshDocumentFavicon(nextVersion);
      markSaved('favicon');
      pushToast({
        title: 'تم تحديث أيقونة لوحة التحكم (Favicon)',
        description: 'تم تحديث الأيقونة الحية في تبويب المتصفح بنجاح.',
        tone: 'success',
      });
      await loadAll(true);
    } catch (err) {
      pushToast({
        title: 'تعذّر رفع الأيقونة',
        description: err instanceof Error ? err.message : '',
        tone: 'error',
      });
    } finally {
      setUploadingFavicon(false);
    }
  };

  const handleConfirmResetFavicon = async () => {
    setResettingFavicon(true);
    try {
      await BrandingAdminApi.deleteFavicon();
      const nextVersion = Date.now();
      setFaviconVersion(nextVersion);
      setBranding((prev) => ({
        faviconUrl: null,
        consoleTitle: prev?.consoleTitle ?? null,
        updatedAt: new Date().toISOString(),
      }));
      refreshDocumentFavicon(nextVersion);
      setResetFaviconOpen(false);
      pushToast({
        title: 'تمت استعادة أيقونة سولا الافتراضية',
        tone: 'info',
      });
      await loadAll(true);
    } catch (err) {
      pushToast({
        title: 'تعذّر استعادة الأيقونة الافتراضية',
        description: err instanceof Error ? err.message : '',
        tone: 'error',
      });
    } finally {
      setResettingFavicon(false);
    }
  };

  if (loading) {
    return <SettingsControlSkeleton />;
  }

  if (error || !data) {
    return (
      <ErrorBanner
        message={error ?? 'تعذّر تحميل بيانات التكاملات.'}
        onRetry={() => void loadAll()}
      />
    );
  }

  const waMissingForLive =
    waMode === 'live' &&
    waEnabled &&
    (!data.whatsapp.hasSecret && !waToken.trim() || !waPhoneNumberId.trim() || !waTemplateName.trim());

  const resendMissingForLive =
    resendMode === 'live' &&
    resendEnabled &&
    (!data.resend.hasSecret && !resendApiKey.trim() || !resendFromEmail.trim());

  return (
    <div className="space-y-6">
      {/* CARD 1: Meta WhatsApp Cloud API */}
      <section className="exec-card p-6">
        <div className="mb-5 flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border)] pb-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-bold text-[var(--text)]">
                Meta WhatsApp Cloud API (رمز التحقق OTP للموبايل)
              </h2>
              <Badge tone={data.whatsapp.mode === 'live' ? 'emerald' : 'amber'}>
                {data.whatsapp.mode === 'live' ? 'بث حي Live' : 'وضع تجريبي Sandbox'}
              </Badge>
              <Badge tone={data.whatsapp.enabled ? 'info' : 'neutral'}>
                {data.whatsapp.enabled ? 'مفعّل' : 'معطّل'}
              </Badge>
            </div>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              إرسال رموز التحقق عبر قوالب Meta Authentication مع حماية تلقائية ضد استنزاف الرصيد
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
            <span className="rounded-lg border border-[var(--ok-border)] bg-[var(--ok-bg)] px-2.5 py-1 text-[var(--ok-text)] tabular-nums">
              ناجحة: {data.whatsapp.sentSuccessCount}
            </span>
            <span className="rounded-lg border border-[var(--danger-border)] bg-[var(--danger-bg)] px-2.5 py-1 text-[var(--danger-text)] tabular-nums">
              فاشلة: {data.whatsapp.sentFailureCount}
            </span>
            <span className="rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 py-1 text-[var(--text-muted)]">
              آخر اختبار: {formatDateAr(data.whatsapp.lastTestedAt)}
            </span>
          </div>
        </div>

        {data.whatsapp.lastErrorMessage ? (
          <div
            className="mb-4 rounded-xl border px-3.5 py-2.5 text-xs"
            style={{
              borderColor: 'var(--danger-border)',
              backgroundColor: 'var(--danger-bg)',
              color: 'var(--danger-text)',
            }}
          >
            <strong>آخر خطأ مسجّل:</strong> {data.whatsapp.lastErrorMessage}
          </div>
        ) : null}

        <form onSubmit={(e) => void handleSaveWhatsapp(e)} className="space-y-5">
          <div className="grid grid-cols-1 gap-4 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-4 lg:grid-cols-2 lg:items-center">
            <ExecutiveSwitch
              checked={waEnabled}
              onChange={setWaEnabled}
              label="تفعيل مزوّد WhatsApp Cloud API"
              description="عند التعطيل أو اختيار Sandbox يعمل التطبيق تلقائياً على الوضع التطويري الآمن."
            />
            <div className="flex lg:justify-end">
              <ExecutiveSegmentedControl<IntegrationMode>
                value={waMode}
                onChange={setWaMode}
                options={[
                  { value: 'sandbox', label: 'وضع تجريبي (Sandbox)' },
                  { value: 'live', label: 'واتساب حقيقي (Live)' },
                ]}
              />
            </div>
          </div>

          {waMissingForLive ? (
            <div
              className="rounded-xl border px-3.5 py-2.5 text-xs"
              style={{
                borderColor: 'var(--warn-border)',
                backgroundColor: 'var(--warn-bg)',
                color: 'var(--warn-text)',
              }}
            >
              لتفعيل البث الحي (Live)، تأكد من وجود مفتاح Access Token ومعرّف Phone Number ID واسم
              قالب التحقق (Template Name).
            </div>
          ) : null}

          {/* Encrypted Secret Field */}
          <div className="exec-subtle p-4">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-[var(--text)]">
                Access Token (Meta Permanent System User Token)
              </span>
              {data.whatsapp.hasSecret ? (
                <Badge tone="emerald">
                  مفتاح محفوظ ومشفّر AES-256 ({data.whatsapp.secretHint ?? '••••'})
                </Badge>
              ) : (
                <Badge tone="amber">لا يوجد مفتاح محفوظ بعد</Badge>
              )}
            </div>
            <ExecutiveInput
              type="password"
              dir="ltr"
              value={waToken}
              onChange={(e) => setWaToken(e.target.value)}
              placeholder={
                data.whatsapp.hasSecret
                  ? 'اتركه فارغاً للإبقاء على المفتاح المشفّر الحالي، أو أدخل مفتاحاً جديداً للاستبدال'
                  : 'EAAG...'
              }
              className="text-left font-mono"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            <ExecutiveInput
              label="Phone Number ID"
              dir="ltr"
              value={waPhoneNumberId}
              onChange={(e) => setWaPhoneNumberId(e.target.value)}
              placeholder="104920384756123"
              className="text-left font-mono"
            />
            <ExecutiveInput
              label="Business Account ID (WABA)"
              dir="ltr"
              value={waBusinessAccountId}
              onChange={(e) => setWaBusinessAccountId(e.target.value)}
              placeholder="998877665544332"
              className="text-left font-mono"
            />
            <ExecutiveInput
              label="Template Name"
              dir="ltr"
              value={waTemplateName}
              onChange={(e) => setWaTemplateName(e.target.value)}
              placeholder="sola_otp_auth"
              className="text-left font-mono"
            />
            <ExecutiveSearchSelect
              label="Template Language"
              searchable={false}
              value={waTemplateLanguage}
              onChange={setWaTemplateLanguage}
              options={[
                { value: 'ar', label: 'العربية (ar)' },
                { value: 'en', label: 'English (en)' },
                { value: 'en_US', label: 'English US (en_US)' },
              ]}
            />
            <ExecutiveInput
              label="Graph API Version"
              dir="ltr"
              value={waApiVersion}
              onChange={(e) => setWaApiVersion(e.target.value)}
              placeholder="v21.0"
              className="text-left font-mono"
            />
          </div>

          {/* Collapsible OTP Pumping Budget Guard */}
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)]">
            <button
              type="button"
              onClick={() => setShowBudgetLimits((v) => !v)}
              className="flex w-full items-center justify-between px-4 py-3 text-xs font-bold text-[var(--text)]"
            >
              <span>حماية الميزانية وحدود الإرسال (OTP Pumping Circuit Breaker)</span>
              <span className="text-[11px] font-semibold text-[var(--brand-text)]">
                {showBudgetLimits ? 'إخفاء الحدود ▲' : 'عرض وتعديل الحدود ▼'}
              </span>
            </button>

            {showBudgetLimits ? (
              <div className="grid grid-cols-1 gap-4 border-t border-[var(--border)] p-4 sm:grid-cols-2 lg:grid-cols-5">
                <ExecutiveInput
                  label="مهلة إعادة الإرسال (ث)"
                  type="number"
                  min={0}
                  max={300}
                  dir="ltr"
                  value={waCooldownSec}
                  onChange={(e) => setWaCooldownSec(e.target.value)}
                  className="text-left"
                />
                <ExecutiveInput
                  label="الحد/ساعة لكل رقم"
                  type="number"
                  min={1}
                  max={50}
                  dir="ltr"
                  value={waMaxPhoneHour}
                  onChange={(e) => setWaMaxPhoneHour(e.target.value)}
                  className="text-left"
                />
                <ExecutiveInput
                  label="الحد/يوم لكل رقم"
                  type="number"
                  min={1}
                  max={100}
                  dir="ltr"
                  value={waMaxPhoneDay}
                  onChange={(e) => setWaMaxPhoneDay(e.target.value)}
                  className="text-left"
                />
                <ExecutiveInput
                  label="الحد/يوم لكل جهاز"
                  type="number"
                  min={1}
                  max={200}
                  dir="ltr"
                  value={waMaxDeviceDay}
                  onChange={(e) => setWaMaxDeviceDay(e.target.value)}
                  className="text-left"
                />
                <ExecutiveInput
                  label="السقف العام/ساعة"
                  type="number"
                  min={1}
                  max={100000}
                  dir="ltr"
                  value={waGlobalHourlyCap}
                  onChange={(e) => setWaGlobalHourlyCap(e.target.value)}
                  className="text-left"
                />
              </div>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <button
              type="submit"
              disabled={savingWa}
              className={
                isSaved('whatsapp')
                  ? 'exec-btn-success px-5 py-2.5 text-xs'
                  : 'exec-btn-primary px-5 py-2.5 text-xs'
              }
            >
              {savingWa
                ? 'جاري الحفظ...'
                : isSaved('whatsapp')
                  ? 'تم الحفظ ✓'
                  : 'حفظ إعدادات واتساب'}
            </button>
          </div>
        </form>

        {/* Instant WhatsApp Test Bar */}
        <div className="mt-5 border-t border-[var(--border)] pt-5">
          <div className="mb-2.5 text-xs font-bold text-[var(--text)]">
            إرسال كود اختباري فوري (Test OTP)
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-12 sm:items-end">
            <ExecutiveInput
              containerClassName="sm:col-span-6"
              dir="ltr"
              value={waTestPhone}
              onChange={(e) => setWaTestPhone(e.target.value)}
              placeholder="+97455123456"
              className="text-left font-mono"
            />
            <div className="sm:col-span-3">
              <ExecutiveSearchSelect
                searchable={false}
                value={waTestLang}
                onChange={(val) => setWaTestLang(val as Language)}
                options={[
                  { value: 'ar', label: 'عربي (ar)' },
                  { value: 'en', label: 'English (en)' },
                ]}
              />
            </div>
            <div className="sm:col-span-3">
              <button
                type="button"
                disabled={testingWa}
                onClick={() => void handleTestWhatsapp()}
                className="exec-btn-secondary h-[42px] w-full px-4 text-xs font-semibold"
              >
                {testingWa ? 'جاري الإرسال...' : 'إرسال اختبار فوري'}
              </button>
            </div>
          </div>

          {waTestResult ? (
            <div
              className="mt-3 rounded-xl border px-3.5 py-2.5 text-xs"
              style={
                waTestResult.ok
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
              {waTestResult.ok
                ? `تم الاختبار بنجاح (${waTestResult.mode}) — Message ID: ${waTestResult.providerMessageId ?? '—'}`
                : `فشل الاختبار (${waTestResult.mode}): ${waTestResult.errorMessage ?? 'خطأ غير محدد'}`}
            </div>
          ) : null}
        </div>
      </section>

      {/* CARD 2: Resend Email */}
      <section className="exec-card p-6">
        <div className="mb-5 flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border)] pb-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-bold text-[var(--text)]">
                Resend Email (استعادة كلمة المرور وإشعارات النظام)
              </h2>
              <Badge tone={data.resend.mode === 'live' ? 'emerald' : 'amber'}>
                {data.resend.mode === 'live' ? 'بث حي Live' : 'وضع تجريبي Sandbox'}
              </Badge>
              <Badge tone={data.resend.enabled ? 'info' : 'neutral'}>
                {data.resend.enabled ? 'مفعّل' : 'معطّل'}
              </Badge>
            </div>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              إرسال رسائل استعادة كلمة مرور المشرفين بقالب عربي RTL مؤسسي نظيف عبر Resend
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
            <span className="rounded-lg border border-[var(--ok-border)] bg-[var(--ok-bg)] px-2.5 py-1 text-[var(--ok-text)] tabular-nums">
              ناجحة: {data.resend.sentSuccessCount}
            </span>
            <span className="rounded-lg border border-[var(--danger-border)] bg-[var(--danger-bg)] px-2.5 py-1 text-[var(--danger-text)] tabular-nums">
              فاشلة: {data.resend.sentFailureCount}
            </span>
            <span className="rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 py-1 text-[var(--text-muted)]">
              آخر اختبار: {formatDateAr(data.resend.lastTestedAt)}
            </span>
          </div>
        </div>

        {data.resend.lastErrorMessage ? (
          <div
            className="mb-4 rounded-xl border px-3.5 py-2.5 text-xs"
            style={{
              borderColor: 'var(--danger-border)',
              backgroundColor: 'var(--danger-bg)',
              color: 'var(--danger-text)',
            }}
          >
            <strong>آخر خطأ مسجّل:</strong> {data.resend.lastErrorMessage}
          </div>
        ) : null}

        <form onSubmit={(e) => void handleSaveResend(e)} className="space-y-5">
          <div className="grid grid-cols-1 gap-4 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-4 lg:grid-cols-2 lg:items-center">
            <ExecutiveSwitch
              checked={resendEnabled}
              onChange={setResendEnabled}
              label="تفعيل مزوّد البريد الإلكتروني (Resend)"
              description="في وضع Sandbox يتم توليد الرمز ومحاكاة الإرسال دون استهلاك حصة Resend."
            />
            <div className="flex lg:justify-end">
              <ExecutiveSegmentedControl<IntegrationMode>
                value={resendMode}
                onChange={setResendMode}
                options={[
                  { value: 'sandbox', label: 'وضع تجريبي (Sandbox)' },
                  { value: 'live', label: 'إرسال حقيقي (Live)' },
                ]}
              />
            </div>
          </div>

          {resendMissingForLive ? (
            <div
              className="rounded-xl border px-3.5 py-2.5 text-xs"
              style={{
                borderColor: 'var(--warn-border)',
                backgroundColor: 'var(--warn-bg)',
                color: 'var(--warn-text)',
              }}
            >
              لتفعيل Resend في الوضع الحي (Live)، يرجى إدخال Resend API Key وبريد مرسل موثّق (From
              Email).
            </div>
          ) : null}

          <div className="exec-subtle p-4">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-[var(--text)]">Resend API Key</span>
              {data.resend.hasSecret ? (
                <Badge tone="emerald">
                  مفتاح محفوظ ومشفّر AES-256 ({data.resend.secretHint ?? '••••'})
                </Badge>
              ) : (
                <Badge tone="amber">لا يوجد مفتاح محفوظ بعد</Badge>
              )}
            </div>
            <ExecutiveInput
              type="password"
              dir="ltr"
              value={resendApiKey}
              onChange={(e) => setResendApiKey(e.target.value)}
              placeholder={
                data.resend.hasSecret
                  ? 'اتركه فارغاً للإبقاء على المفتاح المشفّر الحالي، أو أدخل مفتاحاً جديداً'
                  : 're_...'
              }
              className="text-left font-mono"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <ExecutiveInput
              label="اسم المرسل (From Name)"
              value={resendFromName}
              onChange={(e) => setResendFromName(e.target.value)}
              placeholder="Sola Console"
            />
            <ExecutiveInput
              label="بريد المرسل (From Email)"
              type="email"
              dir="ltr"
              value={resendFromEmail}
              onChange={(e) => setResendFromEmail(e.target.value)}
              placeholder="no-reply@sola.app"
              className="text-left"
            />
            <ExecutiveInput
              label="بريد الرد (Reply-To اختياري)"
              type="email"
              dir="ltr"
              value={resendReplyTo}
              onChange={(e) => setResendReplyTo(e.target.value)}
              placeholder="support@sola.app"
              className="text-left"
            />
          </div>

          <button
            type="submit"
            disabled={savingResend}
            className={
              isSaved('resend')
                ? 'exec-btn-success px-5 py-2.5 text-xs'
                : 'exec-btn-primary px-5 py-2.5 text-xs'
            }
          >
            {savingResend
              ? 'جاري الحفظ...'
              : isSaved('resend')
                ? 'تم الحفظ ✓'
                : 'حفظ إعدادات Resend'}
          </button>
        </form>

        {/* Instant Resend Test Bar */}
        <div className="mt-5 border-t border-[var(--border)] pt-5">
          <div className="mb-2.5 text-xs font-bold text-[var(--text)]">
            إرسال بريد اختباري فوري (Test Email)
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-12 sm:items-end">
            <ExecutiveInput
              containerClassName="sm:col-span-9"
              type="email"
              dir="ltr"
              value={resendTestEmail}
              onChange={(e) => setResendTestEmail(e.target.value)}
              placeholder="admin@sola.local"
              className="text-left"
            />
            <div className="sm:col-span-3">
              <button
                type="button"
                disabled={testingResend}
                onClick={() => void handleTestResend()}
                className="exec-btn-secondary h-[42px] w-full px-4 text-xs font-semibold"
              >
                {testingResend ? 'جاري الإرسال...' : 'إرسال بريد اختباري'}
              </button>
            </div>
          </div>

          {resendTestResult ? (
            <div
              className="mt-3 rounded-xl border px-3.5 py-2.5 text-xs"
              style={
                resendTestResult.ok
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
              {resendTestResult.ok
                ? `تم إرسال البريد الاختباري بنجاح (${resendTestResult.mode}) — ID: ${resendTestResult.providerMessageId ?? '—'}`
                : `فشل الإرسال (${resendTestResult.mode}): ${resendTestResult.errorMessage ?? 'خطأ غير محدد'}`}
            </div>
          ) : null}
        </div>
      </section>

      {/* CARD 3: Dashboard Identity & Favicon */}
      <section className="exec-card p-6">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-4">
          <div>
            <h2 className="text-base font-bold text-[var(--text)]">
              هوية وأيقونة لوحة التحكم (Favicon)
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              تظهر الأيقونة في تبويب المتصفح وتُقدَّم سيرفرياً عبر <code dir="ltr">/api/branding/favicon</code>
            </p>
          </div>
          <Badge tone={branding?.faviconUrl ? 'emerald' : 'neutral'}>
            {branding?.faviconUrl ? 'أيقونة مخصّصة نشطة' : 'أيقونة سولا الافتراضية'}
          </Badge>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-center">
          {/* Live Browser Tab Preview */}
          <div className="lg:col-span-6">
            <div className="text-xs font-semibold text-[var(--text-secondary)]">
              معاينة حيّة لتبويب المتصفح
            </div>
            <div className="mt-2 overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--surface-subtle)]">
              <div className="flex items-end gap-2 border-b border-[var(--border)] px-3 pt-2.5">
                <div className="flex items-center gap-1.5 pb-2.5 pl-2">
                  <span className="h-2.5 w-2.5 rounded-full bg-rose-400/80" />
                  <span className="h-2.5 w-2.5 rounded-full bg-amber-400/80" />
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-400/80" />
                </div>
                <div className="flex max-w-[240px] flex-1 items-center justify-between gap-2 rounded-t-xl border border-b-0 border-[var(--border)] bg-[var(--surface)] px-3 py-2">
                  <div className="flex min-w-0 items-center gap-2">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={`/api/branding/favicon?v=${faviconVersion}`}
                      alt="معاينة أيقونة سولا"
                      className="h-4 w-4 shrink-0 rounded-xs object-contain"
                    />
                    <span className="truncate text-[11px] font-semibold text-[var(--text)]">
                      لوحة تحكم سولا | Sola
                    </span>
                  </div>
                  <span className="text-[11px] text-[var(--text-muted)]">×</span>
                </div>
              </div>
              <div className="flex items-center gap-2 bg-[var(--surface)] px-4 py-2.5">
                <div
                  dir="ltr"
                  className="flex-1 truncate rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-1 text-left font-mono text-[11px] text-[var(--text-muted)]"
                >
                  https://admin.sola.app/settings
                </div>
              </div>
            </div>
          </div>

          {/* Upload / Reset Actions */}
          <div className="space-y-3 lg:col-span-6">
            <input
              ref={faviconInputRef}
              type="file"
              accept="image/png,image/webp,image/x-icon,.ico,.png,.webp"
              onChange={(e) => void handleFaviconFileChange(e)}
              className="hidden"
            />
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={uploadingFavicon}
                onClick={() => faviconInputRef.current?.click()}
                className={
                  isSaved('favicon')
                    ? 'exec-btn-success px-4 py-2.5 text-xs'
                    : 'exec-btn-primary px-4 py-2.5 text-xs'
                }
              >
                {uploadingFavicon
                  ? 'جاري الرفع والتحديث...'
                  : isSaved('favicon')
                    ? 'تم الحفظ ✓'
                    : 'رفع أيقونة جديدة (PNG / WebP / ICO)'}
              </button>

              {branding?.faviconUrl ? (
                <button
                  type="button"
                  disabled={resettingFavicon}
                  onClick={() => setResetFaviconOpen(true)}
                  className="exec-btn-danger px-4 py-2.5 text-xs"
                >
                  استعادة الأيقونة الافتراضية
                </button>
              ) : null}
            </div>
            <p className="text-[11px] leading-relaxed text-[var(--text-muted)]">
              الحد الأقصى 512 كيلوبايت — يُقبل PNG أو WebP (يُحوَّل تلقائياً إلى 128×128 PNG) أو ICO
              ثنائي فقط. ملفات <code dir="ltr">SVG</code> مرفوضة أمنياً لمنع هجمات XSS.
            </p>
            {branding?.updatedAt ? (
              <p className="text-[11px] text-[var(--text-muted)]">
                آخر تحديث للهوية: {formatDateAr(branding.updatedAt)}
              </p>
            ) : null}
          </div>
        </div>
      </section>

      <ConfirmModal
        open={resetFaviconOpen}
        title="استعادة الأيقونة الافتراضية؟"
        description="سيتم حذف الأيقونة المخصّصة من التخزين العام والعودة إلى أيقونة سولا المرجانية الافتراضية."
        confirmLabel="استعادة الافتراضي"
        loading={resettingFavicon}
        onCancel={() => setResetFaviconOpen(false)}
        onConfirm={handleConfirmResetFavicon}
      />
    </div>
  );
}
