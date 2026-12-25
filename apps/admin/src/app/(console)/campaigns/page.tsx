'use client';

import {
  CAMPAIGN_CTA_ACTION_LOOKUPS,
  CAMPAIGN_CTA_ACTIONS,
  CAMPAIGN_FREQUENCIES,
  CAMPAIGN_FREQUENCY_LOOKUPS,
  CAMPAIGN_STATUS_LOOKUPS,
  CAMPAIGN_STATUSES,
  CAMPAIGN_THEME_CODES,
  CAMPAIGN_THEME_LOOKUPS,
  CAMPAIGN_TYPE_LOOKUPS,
  CAMPAIGN_TYPES,
  COUNTRY_CODES,
  COUNTRY_LOOKUPS,
  GENDER_LOOKUPS,
  GENDERS,
  PLAN_TIER_LOOKUPS,
  PLAN_TIERS,
  type CampaignCtaAction,
  type CampaignFrequency,
  type CampaignStatus,
  type CampaignThemeCode,
  type CampaignType,
  type CountryCode,
  type Gender,
  type PlanTier,
} from '@sola/shared';
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { DataTableSkeleton } from '@/components/AdminSkeletons';
import {
  CampaignPhonePreview,
  type CampaignPreviewDraft,
} from '@/components/CampaignPhonePreview';
import { ConfirmModal } from '@/components/ConfirmModal';
import {
  ExecutiveInput,
  ExecutiveSearchSelect,
  ExecutiveSegmentedControl,
  ExecutiveTextarea,
} from '@/components/FormControls';
import { RefreshIcon } from '@/components/Icons';
import { useToast } from '@/components/ToastProvider';
import {
  Badge,
  EmptyState,
  ErrorBanner,
  ModalShell,
  PageHeader,
  StatCard,
  type BadgeTone,
} from '@/components/UiPrimitives';
import { CampaignsAdminApi, formatDateAr } from '@/lib/admin-api';
import type { AdminCampaignItem, AdminCampaignsListResponse } from '@/lib/types';

interface CampaignFormState {
  type: CampaignType;
  themeCode: CampaignThemeCode;
  status: CampaignStatus;
  titleAr: string;
  titleEn: string;
  bodyAr: string;
  bodyEn: string;
  badgeAr: string;
  badgeEn: string;
  ctaAction: CampaignCtaAction;
  ctaLabelAr: string;
  ctaLabelEn: string;
  ctaExternalUrl: string;
  dismissLabelAr: string;
  dismissLabelEn: string;
  priority: number;
  frequency: CampaignFrequency;
  startsAtLocal: string;
  endsAtLocal: string;
  targetCountries: CountryCode[];
  targetGenders: Gender[];
  targetTiers: PlanTier[];
}

function toDatetimeLocalValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function createDefaultForm(overrides?: Partial<CampaignFormState>): CampaignFormState {
  const now = new Date();
  const in7Days = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  return {
    type: 'announcement',
    themeCode: 'brand_coral',
    status: 'draft',
    titleAr: '',
    titleEn: '',
    bodyAr: '',
    bodyEn: '',
    badgeAr: '',
    badgeEn: '',
    ctaAction: 'none',
    ctaLabelAr: '',
    ctaLabelEn: '',
    ctaExternalUrl: '',
    dismissLabelAr: 'لاحقاً',
    dismissLabelEn: 'Maybe later',
    priority: 10,
    frequency: 'once_per_user',
    startsAtLocal: toDatetimeLocalValue(now),
    endsAtLocal: toDatetimeLocalValue(in7Days),
    targetCountries: [],
    targetGenders: [],
    targetTiers: [],
    ...overrides,
  };
}

const PRESET_TEMPLATES: ReadonlyArray<{
  key: string;
  label: string;
  patch: Partial<CampaignFormState>;
}> = [
  {
    key: 'eid',
    label: 'قالب تهنئة عيد مبارك',
    patch: {
      type: 'occasion',
      themeCode: 'eid_festive',
      status: 'active',
      badgeAr: 'عيد مبارك',
      badgeEn: 'Eid Mubarak',
      titleAr: 'عيدكم مبارك وكل عام وأنتم بخير',
      titleEn: 'Eid Mubarak from the Sola Family',
      bodyAr:
        'أسرة سولا تتمنى لكم عيداً سعيداً مليئاً بالخير والسكينة والبركة، ونسأل الله أن يرزق كل باحث عن العفاف شريك حياته الصالح.',
      bodyEn:
        'Wishing you and your loved ones a blessed Eid filled with peace, joy, and Barakah.',
      ctaAction: 'open_explore',
      ctaLabelAr: 'استكشف المقترحات الآن',
      ctaLabelEn: 'Explore Matches',
      dismissLabelAr: 'شكراً، تخطي',
      dismissLabelEn: 'Dismiss',
      frequency: 'once_per_user',
      priority: 50,
    },
  },
  {
    key: 'gold_offer',
    label: 'قالب عرض الباقة الذهبية',
    patch: {
      type: 'offer',
      themeCode: 'gold_offer',
      status: 'active',
      badgeAr: 'عرض لفترة محدودة',
      badgeEn: 'Limited Offer',
      titleAr: 'ترقية الباقة الذهبية بمزايا مضاعفة',
      titleEn: 'Upgrade to Gold with Exclusive Benefits',
      bodyAr:
        'تعرّف على من أُعجب بملفك واحصل على مقترحات يومية أكثر وتواصل أسرع مع الجادين في مدينتك.',
      bodyEn:
        'See who liked your profile, unlock more daily proposals, and connect faster with serious matches.',
      ctaAction: 'open_plans',
      ctaLabelAr: 'عرض الباقات والأسعار',
      ctaLabelEn: 'View Plans',
      dismissLabelAr: 'لاحقاً',
      dismissLabelEn: 'Later',
      frequency: 'once_per_day',
      targetTiers: ['free'],
      priority: 40,
    },
  },
  {
    key: 'verify_notice',
    label: 'قالب تنبيه توثيق الهوية',
    patch: {
      type: 'announcement',
      themeCode: 'royal_emerald',
      status: 'active',
      badgeAr: 'أمان وثقة',
      badgeEn: 'Trust & Safety',
      titleAr: 'ارفع فرص التوافق عبر توثيق الهوية',
      titleEn: 'Boost Your Trust with ID Verification',
      bodyAr:
        'الحسابات الموثّقة تحصل على شارة الثقة الرسمية وتظهر بأولوية أعلى في قسم استكشف مع حذف تلقائي لصور الهوية خلال 72 ساعة.',
      bodyEn:
        'Verified members earn an official badge and priority visibility in Explore, with automatic ID photo purge within 72 hours.',
      ctaAction: 'open_verify',
      ctaLabelAr: 'وثّق حسابك في دقيقة',
      ctaLabelEn: 'Verify Now',
      dismissLabelAr: 'تذكيري لاحقاً',
      dismissLabelEn: 'Remind me later',
      frequency: 'once_per_user',
      priority: 30,
    },
  },
];

function statusTone(status: CampaignStatus): BadgeTone {
  if (status === 'active') return 'emerald';
  if (status === 'draft') return 'neutral';
  if (status === 'paused') return 'amber';
  return 'rose';
}

function typeTone(type: CampaignType): BadgeTone {
  if (type === 'occasion') return 'accent';
  if (type === 'offer') return 'gold';
  return 'brand';
}

export default function CampaignsStudioPage() {
  const { pushToast } = useToast();

  // List filters
  const [statusFilter, setStatusFilter] = useState<'all' | CampaignStatus>('all');
  const [typeFilter, setTypeFilter] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState('');

  const [data, setData] = useState<AdminCampaignsListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Studio Modal (Create / Edit)
  const [studioOpen, setStudioOpen] = useState(false);
  const [editing, setEditing] = useState<AdminCampaignItem | null>(null);
  const [form, setForm] = useState<CampaignFormState>(() => createDefaultForm());
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [localPreviewUrl, setLocalPreviewUrl] = useState<string | null>(null);
  const [removeImage, setRemoveImage] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const formErrorRef = useRef<HTMLDivElement>(null);

  const reportFormError = useCallback(
    (title: string, message: string) => {
      setFormError(message);
      pushToast({ title, description: message, tone: 'error' });
      requestAnimationFrame(() => {
        formErrorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      });
    },
    [pushToast]
  );

  // Quick Preview Modal & Delete Modal
  const [previewCampaign, setPreviewCampaign] = useState<AdminCampaignItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminCampaignItem | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const loadCampaigns = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setError(null);
      try {
        const res = await CampaignsAdminApi.list({
          status: statusFilter === 'all' ? undefined : statusFilter,
          type: typeFilter ? (typeFilter as CampaignType) : undefined,
          q: searchQuery.trim() || undefined,
        });
        setData(res);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'تعذّر تحميل الحملات والمناسبات.');
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [statusFilter, typeFilter, searchQuery]
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadCampaigns();
    }, searchQuery ? 200 : 0);
    return () => clearTimeout(timer);
  }, [loadCampaigns, searchQuery]);

  // Cleanup blob URL when unmounting or swapping selected file
  useEffect(() => {
    return () => {
      if (localPreviewUrl) URL.revokeObjectURL(localPreviewUrl);
    };
  }, [localPreviewUrl]);

  const resetFileState = () => {
    if (localPreviewUrl) URL.revokeObjectURL(localPreviewUrl);
    setSelectedFile(null);
    setLocalPreviewUrl(null);
    setRemoveImage(false);
  };

  const openCreateStudio = (preset?: Partial<CampaignFormState>) => {
    setEditing(null);
    resetFileState();
    setFormError(null);
    setForm(createDefaultForm(preset));
    setStudioOpen(true);
  };

  const openEditStudio = (item: AdminCampaignItem) => {
    setEditing(item);
    resetFileState();
    setFormError(null);
    setForm({
      type: item.type,
      themeCode: item.themeCode,
      status: item.status,
      titleAr: item.titleAr,
      titleEn: item.titleEn,
      bodyAr: item.bodyAr,
      bodyEn: item.bodyEn,
      badgeAr: item.badgeAr ?? '',
      badgeEn: item.badgeEn ?? '',
      ctaAction: item.ctaAction,
      ctaLabelAr: item.ctaLabelAr ?? '',
      ctaLabelEn: item.ctaLabelEn ?? '',
      ctaExternalUrl: item.ctaExternalUrl ?? '',
      dismissLabelAr: item.dismissLabelAr ?? '',
      dismissLabelEn: item.dismissLabelEn ?? '',
      priority: item.priority,
      frequency: item.frequency,
      startsAtLocal: toDatetimeLocalValue(new Date(item.startsAt)),
      endsAtLocal: toDatetimeLocalValue(new Date(item.endsAt)),
      targetCountries: item.targetCountries,
      targetGenders: item.targetGenders,
      targetTiers: item.targetTiers,
    });
    setStudioOpen(true);
  };

  const handleFilePick = (file: File | null) => {
    if (localPreviewUrl) URL.revokeObjectURL(localPreviewUrl);
    if (!file) {
      setSelectedFile(null);
      setLocalPreviewUrl(null);
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      reportFormError(
        'حجم الصورة يتجاوز الحد المسموح',
        'حجم الصورة يتجاوز الحد الأقصى المسموح به (5 ميجابايت).'
      );
      return;
    }
    setFormError(null);
    setSelectedFile(file);
    setRemoveImage(false);
    setLocalPreviewUrl(URL.createObjectURL(file));
  };

  const toggleArrayValue = <T extends string>(list: T[], value: T): T[] =>
    list.includes(value) ? list.filter((v) => v !== value) : [...list, value];

  const effectivePreviewImageUrl = useMemo(() => {
    if (localPreviewUrl) return localPreviewUrl;
    if (removeImage) return null;
    return editing?.imageUrl ?? null;
  }, [localPreviewUrl, removeImage, editing]);

  const liveDraft: CampaignPreviewDraft = useMemo(
    () => ({
      type: form.type,
      themeCode: form.themeCode,
      titleAr: form.titleAr,
      titleEn: form.titleEn,
      bodyAr: form.bodyAr,
      bodyEn: form.bodyEn,
      badgeAr: form.badgeAr || null,
      badgeEn: form.badgeEn || null,
      imageUrl: effectivePreviewImageUrl,
      ctaLabelAr: form.ctaLabelAr || null,
      ctaLabelEn: form.ctaLabelEn || null,
      ctaAction: form.ctaAction,
      ctaExternalUrl: form.ctaExternalUrl || null,
      dismissLabelAr: form.dismissLabelAr || null,
      dismissLabelEn: form.dismissLabelEn || null,
      frequency: form.frequency,
      priority: form.priority,
      targetCountries: form.targetCountries,
      targetGenders: form.targetGenders,
      targetTiers: form.targetTiers,
    }),
    [form, effectivePreviewImageUrl]
  );

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const startsDate = new Date(form.startsAtLocal);
    const endsDate = new Date(form.endsAtLocal);
    if (Number.isNaN(startsDate.getTime()) || Number.isNaN(endsDate.getTime()) || endsDate <= startsDate) {
      reportFormError(
        'تاريخ الجدولة غير صالح',
        'يجب أن يكون تاريخ ووقت انتهاء الحملة بعد تاريخ البداية.'
      );
      return;
    }

    if (form.ctaAction === 'external_url') {
      const url = form.ctaExternalUrl.trim();
      if (!url.toLowerCase().startsWith('https://')) {
        reportFormError(
          'رابط خارجي غير آمن',
          'الرابط الخارجي يجب أن يبدأ بـ https:// حصراً.'
        );
        return;
      }
    }

    setSaving(true);
    try {
      const fd = new FormData();
      fd.append('type', form.type);
      fd.append('themeCode', form.themeCode);
      fd.append('status', form.status);
      fd.append('titleAr', form.titleAr.trim());
      fd.append('titleEn', form.titleEn.trim());
      fd.append('bodyAr', form.bodyAr.trim());
      fd.append('bodyEn', form.bodyEn.trim());
      fd.append('badgeAr', form.badgeAr.trim());
      fd.append('badgeEn', form.badgeEn.trim());
      fd.append('ctaAction', form.ctaAction);
      fd.append('ctaLabelAr', form.ctaLabelAr.trim());
      fd.append('ctaLabelEn', form.ctaLabelEn.trim());
      if (form.ctaAction === 'external_url') {
        fd.append('ctaExternalUrl', form.ctaExternalUrl.trim());
      } else {
        fd.append('ctaExternalUrl', '');
      }
      fd.append('dismissLabelAr', form.dismissLabelAr.trim());
      fd.append('dismissLabelEn', form.dismissLabelEn.trim());
      fd.append('priority', String(form.priority));
      fd.append('frequency', form.frequency);
      fd.append('startsAt', startsDate.toISOString());
      fd.append('endsAt', endsDate.toISOString());
      fd.append('targetCountries', JSON.stringify(form.targetCountries));
      fd.append('targetGenders', JSON.stringify(form.targetGenders));
      fd.append('targetTiers', JSON.stringify(form.targetTiers));

      if (selectedFile) {
        fd.append('image', selectedFile);
      } else if (editing && removeImage) {
        fd.append('removeImage', 'true');
      }

      if (editing) {
        await CampaignsAdminApi.update(editing.id, fd);
        pushToast({
          title: 'تم تحديث الحملة بنجاح',
          description: 'تم حفظ التعديلات وتوثيقها في سجل التدقيق.',
          tone: 'success',
        });
      } else {
        await CampaignsAdminApi.create(fd);
        pushToast({
          title: 'تم إنشاء الحملة بنجاح',
          description:
            form.status === 'active'
              ? 'الحملة نشطة وستظهر للمستخدمين المستهدفين وفق نافذة الجدولة.'
              : 'تم حفظها كمسودة ويمكنك تفعيلها في أي وقت.',
          tone: 'success',
        });
      }

      setStudioOpen(false);
      resetFileState();
      await loadCampaigns(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'تعذّر حفظ الحملة.';
      reportFormError('تعذّر حفظ الحملة', msg);
    } finally {
      setSaving(false);
    }
  };

  const handleQuickToggleStatus = async (item: AdminCampaignItem) => {
    const nextStatus: CampaignStatus = item.status === 'active' ? 'paused' : 'active';
    setTogglingId(item.id);
    try {
      await CampaignsAdminApi.update(item.id, { status: nextStatus });
      pushToast({
        title: nextStatus === 'active' ? 'تم تفعيل الحملة الآن' : 'تم إيقاف الحملة مؤقتاً',
        tone: nextStatus === 'active' ? 'success' : 'warning',
      });
      await loadCampaigns(true);
    } catch (err) {
      pushToast({
        title: 'تعذّر تحديث حالة الحملة',
        description: err instanceof Error ? err.message : '',
        tone: 'error',
      });
    } finally {
      setTogglingId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await CampaignsAdminApi.remove(deleteTarget.id);
      pushToast({
        title: 'تم حذف الحملة وتنظيف صورتها بنجاح',
        tone: 'success',
      });
      setDeleteTarget(null);
      await loadCampaigns(true);
    } catch (err) {
      pushToast({
        title: 'تعذّر حذف الحملة',
        description: err instanceof Error ? err.message : '',
        tone: 'error',
      });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="استوديو الإعلانات والمناسبات والعروض"
        subtitle="إدارة الرسائل المنبثقة وتهاني الأعياد والعروض الخاصة مع جدولة واستهداف دقيق ومعاينة حيّة داخل الهاتف"
        action={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void loadCampaigns()}
              className="exec-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs"
            >
              <RefreshIcon className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>تحديث</span>
            </button>
            <button
              type="button"
              onClick={() => openCreateStudio()}
              className="exec-btn-primary px-4 py-2 text-xs"
            >
              + إنشاء حملة جديدة
            </button>
          </div>
        }
      />

      {/* 4 KPI Summary Cards */}
      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="الحملات النشطة الآن"
          value={data?.summary.activeCount ?? 0}
          hint="حملات نشطة ضمن نافذة التاريخ الحالية"
          accent="emerald"
        />
        <StatCard
          label="إجمالي المشاهدات"
          value={(data?.summary.totalViews ?? 0).toLocaleString('en-US')}
          hint="عدد مرات ظهور النوافذ المنبثقة للأعضاء"
          accent="brand"
        />
        <StatCard
          label="إجمالي النقرات (CTA)"
          value={(data?.summary.totalClicks ?? 0).toLocaleString('en-US')}
          hint="تفاعل الأعضاء مع أزرار الإجراء"
          accent="accent"
        />
        <StatCard
          label="متوسط معدل التفاعل CTR"
          value={`${data?.summary.avgCtrPct ?? 0}%`}
          hint="نسبة النقرات إلى المشاهدات عبر كل الحملات"
          accent="gold"
        />
      </div>

      {/* Quick-Start Occasion & Offer Presets */}
      <div className="exec-card mb-5 flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs">
        <span className="font-bold text-[var(--text)]">إنشاء سريع من قالب جاهز:</span>
        <div className="flex flex-wrap gap-2">
          {PRESET_TEMPLATES.map((preset) => (
            <button
              key={preset.key}
              type="button"
              onClick={() => openCreateStudio(preset.patch)}
              className="exec-btn-secondary px-3 py-1.5 text-xs"
            >
              + {preset.label}
            </button>
          ))}
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="exec-card mb-5 flex flex-col gap-3 p-4 lg:flex-row lg:items-end lg:justify-between">
        <ExecutiveSegmentedControl
          value={statusFilter}
          onChange={setStatusFilter}
          options={[
            { value: 'all', label: 'الكل' },
            { value: 'active', label: 'نشطة' },
            { value: 'draft', label: 'مسودة' },
            { value: 'paused', label: 'متوقفة' },
            { value: 'archived', label: 'مؤرشفة' },
          ]}
        />

        <div className="grid flex-1 gap-3 sm:grid-cols-2 lg:max-w-lg">
          <ExecutiveSearchSelect
            value={typeFilter}
            searchable={false}
            onChange={setTypeFilter}
            options={[
              { value: '', label: 'كل الأنواع' },
              ...CAMPAIGN_TYPES.map((t) => ({
                value: t,
                label: CAMPAIGN_TYPE_LOOKUPS[t].ar,
              })),
            ]}
          />
          <ExecutiveInput
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="بحث بالعنوان أو النص أو الشارة..."
          />
        </div>
      </div>

      {error ? <ErrorBanner message={error} onRetry={() => void loadCampaigns()} /> : null}

      {/* Campaigns List */}
      {loading && !data ? (
        <DataTableSkeleton columns={6} rows={5} />
      ) : !data || data.campaigns.length === 0 ? (
        <EmptyState
          title="لا توجد حملات أو مناسبات مطابقة"
          description="أنشئ أول إعلان أو تهنئة عيد أو عرض خاص من الزر العلوي أو القوالب الجاهزة وشاهد معاينته الحيّة داخل الهاتف."
          action={
            <button
              type="button"
              onClick={() => openCreateStudio(PRESET_TEMPLATES[0].patch)}
              className="exec-btn-primary px-4 py-2 text-xs"
            >
              إنشاء حملة من قالب تهنئة العيد
            </button>
          }
        />
      ) : (
        <div className="space-y-3.5">
          {data.campaigns.map((item) => {
            const theme =
              CAMPAIGN_THEME_LOOKUPS[item.themeCode] ?? CAMPAIGN_THEME_LOOKUPS.brand_coral;
            const isToggling = togglingId === item.id;

            return (
              <div
                key={item.id}
                className="exec-card overflow-hidden p-4 transition-shadow hover:shadow-md sm:p-5"
              >
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  {/* Right side: Visual Thumbnail + Copy + Badges + Targeting */}
                  <div className="flex min-w-0 flex-1 items-start gap-4">
                    {/* Thumbnail or Theme Swatch */}
                    <div
                      className="relative h-20 w-24 shrink-0 overflow-hidden rounded-2xl border border-[var(--border)] shadow-xs"
                      style={{
                        background: `linear-gradient(135deg, ${theme.gradientFrom} 0%, ${theme.gradientTo} 100%)`,
                      }}
                    >
                      {item.imageUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={item.imageUrl}
                          alt={item.titleAr}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full flex-col items-center justify-center p-2 text-center text-[10px] font-bold text-white">
                          <span className="opacity-95">{CAMPAIGN_TYPE_LOOKUPS[item.type].ar}</span>
                        </div>
                      )}
                      <span className="absolute bottom-1 right-1 rounded-md bg-black/55 px-1.5 py-0.5 text-[9px] font-bold text-white tabular-nums">
                        #{item.priority}
                      </span>
                    </div>

                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge tone={statusTone(item.status)}>
                          {CAMPAIGN_STATUS_LOOKUPS[item.status].ar}
                        </Badge>
                        <Badge tone={typeTone(item.type)}>
                          {CAMPAIGN_TYPE_LOOKUPS[item.type].ar}
                        </Badge>
                        {item.scheduleState === 'scheduled' ? (
                          <Badge tone="info">مجدولة قادمة</Badge>
                        ) : item.scheduleState === 'ended' ? (
                          <Badge tone="neutral">منتهية</Badge>
                        ) : item.status === 'active' ? (
                          <Badge tone="emerald">جارية الآن</Badge>
                        ) : null}
                        {item.badgeAr ? <Badge tone="neutral">{item.badgeAr}</Badge> : null}
                      </div>

                      <div>
                        <h3 className="text-sm font-bold text-[var(--text)]">{item.titleAr}</h3>
                        <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                          {item.bodyAr}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[var(--text-muted)]">
                        <span>
                          <strong>الجدولة:</strong> {formatDateAr(item.startsAt)} ←{' '}
                          {formatDateAr(item.endsAt)}
                        </span>
                        <span>
                          <strong>الوتيرة:</strong> {CAMPAIGN_FREQUENCY_LOOKUPS[item.frequency].ar}
                        </span>
                      </div>

                      {/* Targeting Pills */}
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        <span className="rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-2 py-0.5 text-[var(--text-secondary)]">
                          الدول:{' '}
                          <strong className="text-[var(--text)]">
                            {item.targetCountries.length === 0
                              ? 'كل الدول'
                              : item.targetCountries
                                  .map((c) => `${COUNTRY_LOOKUPS[c]?.flag ?? ''} ${COUNTRY_LOOKUPS[c]?.name.ar ?? c}`)
                                  .join('، ')}
                          </strong>
                        </span>
                        <span className="rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-2 py-0.5 text-[var(--text-secondary)]">
                          الجنس:{' '}
                          <strong className="text-[var(--text)]">
                            {item.targetGenders.length === 0
                              ? 'الجنسين'
                              : item.targetGenders.map((g) => GENDER_LOOKUPS[g]?.ar ?? g).join('، ')}
                          </strong>
                        </span>
                        <span className="rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-2 py-0.5 text-[var(--text-secondary)]">
                          الباقات:{' '}
                          <strong className="text-[var(--text)]">
                            {item.targetTiers.length === 0
                              ? 'كل الباقات'
                              : item.targetTiers.map((t) => PLAN_TIER_LOOKUPS[t]?.ar ?? t).join('، ')}
                          </strong>
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Left side: Live Stats + Quick Actions */}
                  <div className="flex shrink-0 flex-col justify-between gap-3 lg:items-end">
                    <div className="grid grid-cols-4 gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2 text-center tabular-nums">
                      <div>
                        <div className="text-[10px] text-[var(--text-muted)]">مشاهدات</div>
                        <div className="text-xs font-bold text-[var(--text)]">
                          {item.stats.viewsCount}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-[var(--text-muted)]">نقرات</div>
                        <div className="text-xs font-bold text-[var(--accent-text)]">
                          {item.stats.clicksCount}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-[var(--text-muted)]">تخطي</div>
                        <div className="text-xs font-bold text-[var(--text-secondary)]">
                          {item.stats.dismissalsCount}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-[var(--text-muted)]">CTR</div>
                        <div className="text-xs font-bold text-[var(--ok-text)]" dir="ltr">
                          {item.stats.ctrPct}%
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        disabled={isToggling}
                        onClick={() => void handleQuickToggleStatus(item)}
                        className={`px-3 py-1.5 text-xs ${
                          item.status === 'active'
                            ? 'exec-btn-secondary text-[var(--warn-text)]'
                            : 'exec-btn-success'
                        }`}
                      >
                        {isToggling
                          ? '...'
                          : item.status === 'active'
                            ? 'إيقاف مؤقت'
                            : 'تفعيل'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setPreviewCampaign(item)}
                        className="exec-btn-secondary px-3 py-1.5 text-xs"
                      >
                        معاينة
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditStudio(item)}
                        className="exec-btn-secondary px-3 py-1.5 text-xs"
                      >
                        تعديل
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(item)}
                        className="exec-btn-secondary px-3 py-1.5 text-xs text-[var(--danger-text)]"
                      >
                        حذف
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Studio Modal (2 Columns: Form + Live Phone Preview) */}
      <ModalShell
        open={studioOpen}
        title={editing ? 'تعديل الحملة المنبثقة' : 'استوديو إنشاء حملة / مناسبة / عرض جديد'}
        subtitle="كل تعديل ينعكس لحظياً في المعاينة الحيّة داخل إطار الهاتف مع ضمان وجود زر تخطي وإغلاق واضح"
        onClose={() => {
          setStudioOpen(false);
          resetFileState();
        }}
        maxWidth="max-w-6xl"
      >
        <form onSubmit={handleSubmit} className="grid gap-6 lg:grid-cols-12">
          {/* RIGHT COLUMN: STRUCTURED FORM */}
          <div className="lg:col-span-7">
            <div ref={formErrorRef} className={formError ? 'mb-5' : undefined}>
              {formError ? <ErrorBanner message={formError} /> : null}
            </div>
            <div className="space-y-5">

            {/* 1. Type & Status */}
            <div className="space-y-3">
              <div className="text-xs font-bold text-[var(--text)]">1. نوع الحملة والقالب البصري</div>
              <ExecutiveSegmentedControl
                value={form.type}
                onChange={(val) => setForm((prev) => ({ ...prev, type: val }))}
                options={CAMPAIGN_TYPES.map((t) => ({
                  value: t,
                  label: CAMPAIGN_TYPE_LOOKUPS[t].ar,
                }))}
              />

              {/* Visual Theme Swatches */}
              <div className="grid gap-2.5 sm:grid-cols-2 md:grid-cols-3">
                {CAMPAIGN_THEME_CODES.map((code) => {
                  const th = CAMPAIGN_THEME_LOOKUPS[code];
                  const selected = form.themeCode === code;
                  return (
                    <button
                      key={code}
                      type="button"
                      onClick={() => setForm((prev) => ({ ...prev, themeCode: code }))}
                      className={`flex flex-col items-start rounded-xl border p-2.5 text-right transition ${
                        selected
                          ? 'border-[var(--brand)] bg-[var(--brand-soft)] ring-2 ring-rose-500/20'
                          : 'border-[var(--border)] bg-[var(--surface)] hover:border-[var(--border-strong)]'
                      }`}
                    >
                      <div
                        className="mb-2 h-7 w-full rounded-lg shadow-xs"
                        style={{
                          background: `linear-gradient(135deg, ${th.gradientFrom} 0%, ${th.gradientTo} 100%)`,
                        }}
                      />
                      <div className="text-[11px] font-bold text-[var(--text)]">{th.label.ar}</div>
                      <div className="mt-0.5 line-clamp-1 text-[10px] text-[var(--text-muted)]">
                        {th.description.ar}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 2. Bilingual Texts */}
            <div className="space-y-3 border-t border-[var(--border)] pt-4">
              <div className="text-xs font-bold text-[var(--text)]">
                2. المحتوى النصي ثنائي اللغة (عربي / English)
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <ExecutiveInput
                  label="شارة علوية صغيرة (عربي - اختياري)"
                  value={form.badgeAr}
                  maxLength={60}
                  onChange={(e) => setForm((p) => ({ ...p, badgeAr: e.target.value }))}
                  placeholder="مثال: عيد مبارك • عرض 48 ساعة"
                />
                <ExecutiveInput
                  label="Top Badge (English - optional)"
                  dir="ltr"
                  value={form.badgeEn}
                  maxLength={60}
                  onChange={(e) => setForm((p) => ({ ...p, badgeEn: e.target.value }))}
                  placeholder="e.g. Eid Mubarak • Limited Offer"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <ExecutiveInput
                  label="العنوان الرئيسي (عربي)"
                  required
                  requiredMark
                  minLength={2}
                  maxLength={140}
                  value={form.titleAr}
                  onChange={(e) => setForm((p) => ({ ...p, titleAr: e.target.value }))}
                  placeholder="عيدكم مبارك من أسرة سولا"
                />
                <ExecutiveInput
                  label="Main Title (English)"
                  required
                  requiredMark
                  dir="ltr"
                  minLength={2}
                  maxLength={140}
                  value={form.titleEn}
                  onChange={(e) => setForm((p) => ({ ...p, titleEn: e.target.value }))}
                  placeholder="Eid Mubarak from Sola"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <ExecutiveTextarea
                  label="نص الرسالة / التفاصيل (عربي)"
                  required
                  requiredMark
                  rows={3}
                  minLength={2}
                  maxLength={1000}
                  value={form.bodyAr}
                  onChange={(e) => setForm((p) => ({ ...p, bodyAr: e.target.value }))}
                  placeholder="اكتب رسالة التهنئة أو تفاصيل الإعلان أو العرض..."
                />
                <ExecutiveTextarea
                  label="Message Body (English)"
                  required
                  requiredMark
                  dir="ltr"
                  rows={3}
                  minLength={2}
                  maxLength={1000}
                  value={form.bodyEn}
                  onChange={(e) => setForm((p) => ({ ...p, bodyEn: e.target.value }))}
                  placeholder="Write the bilingual message body..."
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <ExecutiveInput
                  label="نص زر التخطي/التجاهل (عربي)"
                  value={form.dismissLabelAr}
                  maxLength={40}
                  onChange={(e) => setForm((p) => ({ ...p, dismissLabelAr: e.target.value }))}
                  placeholder="لاحقاً"
                />
                <ExecutiveInput
                  label="Dismiss Button Label (English)"
                  dir="ltr"
                  value={form.dismissLabelEn}
                  maxLength={40}
                  onChange={(e) => setForm((p) => ({ ...p, dismissLabelEn: e.target.value }))}
                  placeholder="Maybe later"
                />
              </div>
            </div>

            {/* 3. Optional Banner Image */}
            <div className="space-y-3 border-t border-[var(--border)] pt-4">
              <div className="text-xs font-bold text-[var(--text)]">
                3. صورة بانر اختيارية (تُعالج تلقائياً بصيغة WebP نظيفة حتى 1200px)
              </div>
              <div className="exec-subtle flex flex-wrap items-center justify-between gap-3 p-3.5 text-xs">
                <div className="min-w-0 flex-1">
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => handleFilePick(e.target.files?.[0] ?? null)}
                    className="block w-full text-xs text-[var(--text-secondary)] file:ml-3 file:rounded-lg file:border-0 file:bg-[var(--brand-soft)] file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-[var(--brand-text)] hover:file:opacity-90"
                  />
                  <p className="mt-1 text-[10.5px] text-[var(--text-muted)]">
                    JPEG / PNG / WebP — الحد الأقصى 5MB. تركها فارغة يستخدم الزخرفة الاحتفالية للقالب المختار.
                  </p>
                </div>

                {effectivePreviewImageUrl ? (
                  <button
                    type="button"
                    onClick={() => {
                      if (localPreviewUrl) URL.revokeObjectURL(localPreviewUrl);
                      setSelectedFile(null);
                      setLocalPreviewUrl(null);
                      setRemoveImage(true);
                    }}
                    className="exec-btn-secondary px-3 py-1.5 text-xs text-[var(--danger-text)]"
                  >
                    إزالة الصورة
                  </button>
                ) : null}
              </div>
            </div>

            {/* 4. Schedule, Status, Frequency & Priority */}
            <div className="space-y-3 border-t border-[var(--border)] pt-4">
              <div className="text-xs font-bold text-[var(--text)]">
                4. الجدولة الزمنية والوتيرة والأولوية
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <ExecutiveInput
                  label="تاريخ ووقت البداية (startsAt)"
                  type="datetime-local"
                  required
                  requiredMark
                  dir="ltr"
                  value={form.startsAtLocal}
                  onChange={(e) => setForm((p) => ({ ...p, startsAtLocal: e.target.value }))}
                />
                <ExecutiveInput
                  label="تاريخ ووقت الانتهاء (endsAt)"
                  type="datetime-local"
                  required
                  requiredMark
                  dir="ltr"
                  value={form.endsAtLocal}
                  onChange={(e) => setForm((p) => ({ ...p, endsAtLocal: e.target.value }))}
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <ExecutiveSearchSelect
                  label="حالة الحملة"
                  searchable={false}
                  value={form.status}
                  onChange={(val) => setForm((p) => ({ ...p, status: val as CampaignStatus }))}
                  options={CAMPAIGN_STATUSES.map((st) => ({
                    value: st,
                    label: CAMPAIGN_STATUS_LOOKUPS[st].ar,
                  }))}
                />
                <ExecutiveSearchSelect
                  label="وتيرة الظهور"
                  searchable={false}
                  value={form.frequency}
                  onChange={(val) =>
                    setForm((p) => ({ ...p, frequency: val as CampaignFrequency }))
                  }
                  options={CAMPAIGN_FREQUENCIES.map((fr) => ({
                    value: fr,
                    label: CAMPAIGN_FREQUENCY_LOOKUPS[fr].ar,
                  }))}
                />
                <ExecutiveInput
                  label="الأولوية (0 - 1000)"
                  type="number"
                  min={0}
                  max={1000}
                  value={form.priority}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      priority: Math.max(0, Math.min(1000, Number(e.target.value) || 0)),
                    }))
                  }
                  className="tabular-nums"
                />
              </div>
            </div>

            {/* 5. Smart Audience Targeting */}
            <div className="space-y-3 border-t border-[var(--border)] pt-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[var(--text)]">
                  5. الاستهداف الذكي (ترك أي مجموعة فارغة يعني «الجميع»)
                </span>
              </div>

              {/* Countries */}
              <div>
                <div className="mb-1.5 text-[11px] font-semibold text-[var(--text-secondary)]">
                  الدول المستهدفة ({form.targetCountries.length === 0 ? 'جميع الدول الـ 6' : form.targetCountries.length})
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {COUNTRY_CODES.map((code) => {
                    const active = form.targetCountries.includes(code);
                    return (
                      <button
                        key={code}
                        type="button"
                        onClick={() =>
                          setForm((p) => ({
                            ...p,
                            targetCountries: toggleArrayValue(p.targetCountries, code),
                          }))
                        }
                        className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                          active
                            ? 'border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--brand-text)]'
                            : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                        }`}
                      >
                        {COUNTRY_LOOKUPS[code].flag} {COUNTRY_LOOKUPS[code].name.ar}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Genders & Tiers */}
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <div className="mb-1.5 text-[11px] font-semibold text-[var(--text-secondary)]">
                    الجنس ({form.targetGenders.length === 0 ? 'الجنسين' : form.targetGenders.length})
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {GENDERS.map((g) => {
                      const active = form.targetGenders.includes(g);
                      return (
                        <button
                          key={g}
                          type="button"
                          onClick={() =>
                            setForm((p) => ({
                              ...p,
                              targetGenders: toggleArrayValue(p.targetGenders, g),
                            }))
                          }
                          className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                            active
                              ? 'border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--brand-text)]'
                              : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                          }`}
                        >
                          {GENDER_LOOKUPS[g].ar}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 text-[11px] font-semibold text-[var(--text-secondary)]">
                    الباقة ({form.targetTiers.length === 0 ? 'كل الباقات' : form.targetTiers.length})
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {PLAN_TIERS.map((tier) => {
                      const active = form.targetTiers.includes(tier);
                      return (
                        <button
                          key={tier}
                          type="button"
                          onClick={() =>
                            setForm((p) => ({
                              ...p,
                              targetTiers: toggleArrayValue(p.targetTiers, tier),
                            }))
                          }
                          className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                            active
                              ? 'border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--brand-text)]'
                              : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                          }`}
                        >
                          {PLAN_TIER_LOOKUPS[tier].ar}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            {/* 6. Optional CTA Action */}
            <div className="space-y-3 border-t border-[var(--border)] pt-4">
              <div className="text-xs font-bold text-[var(--text)]">6. زر الإجراء (CTA - اختياري)</div>
              <ExecutiveSearchSelect
                label="الإجراء عند النقر"
                searchable={false}
                value={form.ctaAction}
                onChange={(val) => setForm((p) => ({ ...p, ctaAction: val as CampaignCtaAction }))}
                options={CAMPAIGN_CTA_ACTIONS.map((act) => ({
                  value: act,
                  label: CAMPAIGN_CTA_ACTION_LOOKUPS[act].ar,
                }))}
              />

              {form.ctaAction !== 'none' ? (
                <div className="grid gap-3 sm:grid-cols-2">
                  <ExecutiveInput
                    label="نص الزر (عربي)"
                    value={form.ctaLabelAr}
                    maxLength={60}
                    onChange={(e) => setForm((p) => ({ ...p, ctaLabelAr: e.target.value }))}
                    placeholder="استكشف الباقات الآن"
                  />
                  <ExecutiveInput
                    label="Button Label (English)"
                    dir="ltr"
                    value={form.ctaLabelEn}
                    maxLength={60}
                    onChange={(e) => setForm((p) => ({ ...p, ctaLabelEn: e.target.value }))}
                    placeholder="Explore Plans"
                  />
                </div>
              ) : null}

              {form.ctaAction === 'external_url' ? (
                <ExecutiveInput
                  label="الرابط الخارجي الآمن (HTTPS فقط)"
                  required
                  requiredMark
                  dir="ltr"
                  type="url"
                  value={form.ctaExternalUrl}
                  onChange={(e) => setForm((p) => ({ ...p, ctaExternalUrl: e.target.value }))}
                  placeholder="https://sola.app/offer"
                  hint="يُقبل HTTPS فقط لحماية المستخدمين."
                />
              ) : null}
            </div>

            {/* Submit Actions */}
            <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-[var(--border)] pt-4">
              <button
                type="button"
                onClick={() => {
                  setStudioOpen(false);
                  resetFileState();
                }}
                className="exec-btn-secondary px-4 py-2 text-xs"
              >
                إلغاء
              </button>
              <button type="submit" disabled={saving} className="exec-btn-primary px-6 py-2 text-xs">
                {saving
                  ? 'جاري الحفظ...'
                  : editing
                    ? 'حفظ التعديلات'
                    : form.status === 'active'
                      ? 'نشر وتفعيل الحملة الآن'
                      : 'حفظ الحملة'}
              </button>
            </div>
            </div>
          </div>

          {/* LEFT COLUMN: STICKY LIVE PHONE PREVIEW */}
          <div className="lg:col-span-5">
            <div className="lg:sticky lg:top-2">
              <CampaignPhonePreview draft={liveDraft} />
            </div>
          </div>
        </form>
      </ModalShell>

      {/* Standalone Phone Preview Modal */}
      <ModalShell
        open={Boolean(previewCampaign)}
        title={previewCampaign ? `معاينة: ${previewCampaign.titleAr}` : 'معاينة الحملة'}
        subtitle="معاينة مطابقة للشكل الظاهر للأعضاء داخل تطبيق سولا"
        onClose={() => setPreviewCampaign(null)}
        maxWidth="max-w-md"
      >
        {previewCampaign ? (
          <CampaignPhonePreview
            draft={{
              type: previewCampaign.type,
              themeCode: previewCampaign.themeCode,
              titleAr: previewCampaign.titleAr,
              titleEn: previewCampaign.titleEn,
              bodyAr: previewCampaign.bodyAr,
              bodyEn: previewCampaign.bodyEn,
              badgeAr: previewCampaign.badgeAr,
              badgeEn: previewCampaign.badgeEn,
              imageUrl: previewCampaign.imageUrl,
              ctaLabelAr: previewCampaign.ctaLabelAr,
              ctaLabelEn: previewCampaign.ctaLabelEn,
              ctaAction: previewCampaign.ctaAction,
              ctaExternalUrl: previewCampaign.ctaExternalUrl,
              dismissLabelAr: previewCampaign.dismissLabelAr,
              dismissLabelEn: previewCampaign.dismissLabelEn,
              frequency: previewCampaign.frequency,
              priority: previewCampaign.priority,
              targetCountries: previewCampaign.targetCountries,
              targetGenders: previewCampaign.targetGenders,
              targetTiers: previewCampaign.targetTiers,
            }}
          />
        ) : null}
      </ModalShell>

      {/* Delete Confirmation Modal */}
      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="تأكيد حذف الحملة المنبثقة"
        description={`سيتم حذف الحملة «${deleteTarget?.titleAr ?? ''}» مع سجل تفاعلاتها وصورتها المرفوعة نهائياً.`}
        confirmLabel="حذف الحملة نهائياً"
        danger
        loading={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
