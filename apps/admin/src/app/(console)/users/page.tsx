'use client';

import {
  ADMIN_PERMISSION_CODES,
  ADMIN_PERMISSION_GROUP_LOOKUPS,
  ADMIN_PERMISSION_GROUPS,
  ADMIN_PERMISSION_LOOKUPS,
  ADMIN_ROLES,
  ADMIN_ROLE_LOOKUPS,
  CITY_LOOKUPS,
  COUNTRY_CODES,
  COUNTRY_LOOKUPS,
  DEFAULT_ROLE_PERMISSIONS,
  GENDER_LOOKUPS,
  GOVERNORATE_LOOKUPS,
  ID_VERIFICATION_STATUS_LOOKUPS,
  INTEREST_CODES,
  INTEREST_LOOKUPS,
  MARRIAGE_TIMELINE_CODES,
  MARRIAGE_TIMELINE_LOOKUPS,
  PLAN_TIER_LOOKUPS,
  PRAYER_LEVEL_CODES,
  PRAYER_LEVEL_LOOKUPS,
  PROMPT_TEMPLATE_LOOKUPS,
  searchCitiesInCountry,
  searchGovernoratesInCountry,
  type AdminPermissionCode,
  type AdminRole,
  type CityCode,
  type CountryCode,
  type Gender,
  type GovernorateCode,
  type InterestCode,
  type MarriageTimelineCode,
  type PrayerLevelCode,
  type PromptTemplateCode,
} from '@sola/shared';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { useAdminSession } from '@/components/AdminSessionContext';
import { DataTableSkeleton, UserDetailDrawerSkeleton } from '@/components/AdminSkeletons';
import { ConfirmModal } from '@/components/ConfirmModal';
import {
  ExecutiveInput,
  ExecutiveSearchSelect,
  ExecutiveSegmentedControl,
  ExecutiveSwitch,
} from '@/components/FormControls';
import { BoltIcon } from '@/components/Icons';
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
  DemoUsersAdminApi,
  formatDateAr,
  UserBoostAdminApi,
  UserLifecycleAdminApi,
  UserSubscriptionAdminApi,
} from '@/lib/admin-api';
import { downloadArabicCsv } from '@/lib/csv';
import { hasAdminPermission } from '@/lib/rbac';
import { useSavedFeedback } from '@/lib/useSavedFeedback';
import type { AdminUserDetailsResponse, AdminUserListResponse } from '@/lib/types';

export default function UsersManagementPage() {
  const admin = useAdminSession();
  const { pushToast } = useToast();
  const { markSaved, isSaved } = useSavedFeedback();

  const [search, setSearch] = useState('');
  const [accountType, setAccountType] = useState<'all' | 'real' | 'demo'>('all');
  const [countryCode, setCountryCode] = useState('');
  const [gender, setGender] = useState('');
  const [status, setStatus] = useState('');
  const [selfieVerified, setSelfieVerified] = useState('');
  const [idStatus, setIdStatus] = useState('');
  const [page, setPage] = useState(1);

  const [data, setData] = useState<AdminUserListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [detail, setDetail] = useState<AdminUserDetailsResponse | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  const [targetStatus, setTargetStatus] = useState<'active' | 'suspended' | 'banned' | null>(null);
  const [updatingStatus, setUpdatingStatus] = useState(false);

  // Direct Subscription Control (super_admin & finance_manager only)
  const [grantTier, setGrantTier] = useState<'gold' | 'diamond'>('gold');
  const [grantDays, setGrantDays] = useState<number>(30);
  const [grantReason, setGrantReason] = useState('');
  const [subActionLoading, setSubActionLoading] = useState(false);
  const [revokeConfirmOpen, setRevokeConfirmOpen] = useState(false);

  // Direct Boost Grant Control (super_admin & finance_manager only)
  const [boostMinutes, setBoostMinutes] = useState<number>(30);
  const [boostReason, setBoostReason] = useState('');
  const [boostLoading, setBoostLoading] = useState(false);

  // Discover Demo Users Studio (super_admin only)
  const [demoModalOpen, setDemoModalOpen] = useState(false);
  const [demoSaving, setDemoSaving] = useState(false);
  const [demoFirstName, setDemoFirstName] = useState('');
  const [demoGender, setDemoGender] = useState<Gender>('female');
  const [demoAge, setDemoAge] = useState<string>('26');
  const [demoCountry, setDemoCountry] = useState<CountryCode>('EG');
  const [demoGovQuery, setDemoGovQuery] = useState('');
  const [demoGovCode, setDemoGovCode] = useState<GovernorateCode | ''>('');
  const [demoCityQuery, setDemoCityQuery] = useState('');
  const [demoCityCode, setDemoCityCode] = useState<CityCode | ''>('');
  const [demoHeightCm, setDemoHeightCm] = useState<string>('165');
  const [demoWeightKg, setDemoWeightKg] = useState<string>('58');
  const [demoPrayerLevel, setDemoPrayerLevel] = useState<PrayerLevelCode>('five_daily');
  const [demoTimeline, setDemoTimeline] = useState<MarriageTimelineCode>('six_to_twelve_months');
  const [demoEducation, setDemoEducation] = useState('');
  const [demoOccupation, setDemoOccupation] = useState('');
  const [demoBio, setDemoBio] = useState('');
  const [demoInterests, setDemoInterests] = useState<InterestCode[]>([
    'coffee',
    'reading',
    'family_time',
  ]);
  const [demoSelfieVerified, setDemoSelfieVerified] = useState(true);
  const [demoIdVerified, setDemoIdVerified] = useState(false);
  const [demoPhotoFile, setDemoPhotoFile] = useState<File | null>(null);

  const [batchModalOpen, setBatchModalOpen] = useState(false);
  const [batchCountry, setBatchCountry] = useState<CountryCode>('EG');
  const [batchCountPerGender, setBatchCountPerGender] = useState<number>(5);
  const [batchSeeding, setBatchSeeding] = useState(false);

  const [purgeDemoOpen, setPurgeDemoOpen] = useState(false);
  const [purgingDemo, setPurgingDemo] = useState(false);

  // Phase 11: Promote User to Dashboard Staff & Permanent User Deletion
  const [promoteModalOpen, setPromoteModalOpen] = useState(false);
  const [promoting, setPromoting] = useState(false);
  const [promoteForm, setPromoteForm] = useState<{
    email: string;
    password: string;
    fullName: string;
    role: AdminRole;
    gender: Gender;
    directPermissions: AdminPermissionCode[];
    reason: string;
  }>({
    email: '',
    password: '',
    fullName: '',
    role: 'support_agent',
    gender: 'male',
    directPermissions: [],
    reason: '',
  });
  const [deleteUserConfirmOpen, setDeleteUserConfirmOpen] = useState(false);
  const [deletingUser, setDeletingUser] = useState(false);

  const canManageDemo = hasAdminPermission(admin, 'users.demo');
  const canModifyStatus = hasAdminPermission(admin, 'users.moderate');
  const canManageCommerce = hasAdminPermission(admin, 'finance.manage');
  const canDeleteUsers = hasAdminPermission(admin, 'users.delete');
  const canManageStaff = hasAdminPermission(admin, 'staff.manage');

  // Deep-link ?search= from Ctrl+K Command Palette
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const q = new URLSearchParams(window.location.search).get('search');
    if (q) {
      setSearch(q);
      setPage(1);
    }
  }, []);

  const filteredGovernorates = useMemo(
    () => searchGovernoratesInCountry(demoCountry, demoGovQuery),
    [demoCountry, demoGovQuery]
  );

  const filteredCities = useMemo(
    () => (demoGovCode ? searchCitiesInCountry(demoCountry, demoCityQuery, demoGovCode) : []),
    [demoCountry, demoCityQuery, demoGovCode]
  );

  const loadUsers = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setError(null);
      try {
        const qs = new URLSearchParams({ page: String(page), limit: '20' });
        if (accountType !== 'all') qs.set('accountType', accountType);
        if (search.trim()) qs.set('search', search.trim());
        if (countryCode) qs.set('countryCode', countryCode);
        if (gender) qs.set('gender', gender);
        if (status) qs.set('status', status);
        if (selfieVerified) qs.set('selfieVerified', selfieVerified);
        if (idStatus) qs.set('idStatus', idStatus);

        const res = await adminApi<AdminUserListResponse>(`/users?${qs.toString()}`);
        setData(res);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'تعذّر تحميل قائمة الأعضاء.');
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [page, accountType, search, countryCode, gender, status, selfieVerified, idStatus]
  );

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const openUserDetail = async (userId: string, silent = false) => {
    setSelectedUserId(userId);
    if (!silent) setDetailLoading(true);
    setDetailError(null);
    try {
      const res = await adminApi<AdminUserDetailsResponse>(`/users/${userId}`);
      setDetail(res);
    } catch (err) {
      if (!silent) setDetail(null);
      setDetailError(err instanceof Error ? err.message : 'تعذّر تحميل تفاصيل الحساب.');
    } finally {
      if (!silent) setDetailLoading(false);
    }
  };

  const handleStatusUpdate = async (reason?: string) => {
    if (!detail || !targetStatus || !reason) return;
    setUpdatingStatus(true);
    try {
      await adminApi(`/users/${detail.id}/status`, {
        method: 'PATCH',
        json: { status: targetStatus, reason },
      });
      markSaved('user_status');
      pushToast({
        title: 'تم تحديث حالة الحساب بنجاح',
        description: `الحالة الجديدة: ${targetStatus}`,
        tone: targetStatus === 'banned' ? 'warning' : 'success',
      });
      setTargetStatus(null);
      await Promise.all([openUserDetail(detail.id, true), loadUsers(true)]);
    } catch (err) {
      pushToast({
        title: 'تعذّر تعديل حالة الحساب',
        description: err instanceof Error ? err.message : 'خطأ غير متوقع',
        tone: 'error',
      });
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleGrantBoost = async () => {
    if (!detail) return;
    if (boostReason.trim().length < 3) {
      pushToast({ title: 'يرجى إدخال سبب تعزيز الظهور (3 أحرف على الأقل)', tone: 'warning' });
      return;
    }
    setBoostLoading(true);
    try {
      const res = await UserBoostAdminApi.grant(detail.id, {
        durationMinutes: Number(boostMinutes),
        reason: boostReason.trim(),
      });
      markSaved('user_boost');
      pushToast({
        title: `تم منح تعزيز الظهور (Boost) لمدة ${res.durationMinutes} دقيقة`,
        description: 'وصل التحديث لحظياً للعضو عبر Socket.IO وسُجل في Audit Log.',
        tone: 'success',
      });
      setBoostReason('');
      await Promise.all([openUserDetail(detail.id, true), loadUsers(true)]);
    } catch (err) {
      pushToast({
        title: 'تعذّر منح تعزيز الظهور',
        description: err instanceof Error ? err.message : '',
        tone: 'error',
      });
    } finally {
      setBoostLoading(false);
    }
  };

  const handleGrantSubscription = async () => {
    if (!detail) return;
    if (grantReason.trim().length < 3) {
      pushToast({ title: 'يرجى إدخال سبب التفعيل (3 أحرف على الأقل)', tone: 'warning' });
      return;
    }
    setSubActionLoading(true);
    try {
      const res = await UserSubscriptionAdminApi.grant(detail.id, {
        tier: grantTier,
        durationDays: Number(grantDays),
        reason: grantReason.trim(),
      });
      markSaved('user_subscription');
      pushToast({
        title: `تم تفعيل الباقة (${PLAN_TIER_LOOKUPS[res.effectiveTier].ar}) لمدة ${grantDays} يوماً`,
        description: 'وصل التحديث لحظياً لحساب العضو عبر Socket.IO وسُجل في سجل التدقيق.',
        tone: 'success',
      });
      setGrantReason('');
      await Promise.all([openUserDetail(detail.id, true), loadUsers(true)]);
    } catch (err) {
      pushToast({
        title: 'تعذّر تفعيل الباقة',
        description: err instanceof Error ? err.message : '',
        tone: 'error',
      });
    } finally {
      setSubActionLoading(false);
    }
  };

  const handleRevokeSubscription = async (reason?: string) => {
    if (!detail || !reason) return;
    setSubActionLoading(true);
    try {
      const res = await UserSubscriptionAdminApi.revoke(detail.id, { reason });
      pushToast({
        title: 'تم سحب الاشتراك المدفوع بنجاح',
        description: res.isFreeFemalePrivilege
          ? 'تحتفظ المستخدمة بامتياز الفتاة الموثّقة المجاني الدائم.'
          : `الباقة الفعّالة الآن: ${PLAN_TIER_LOOKUPS[res.effectiveTier].ar}`,
        tone: 'warning',
      });
      setRevokeConfirmOpen(false);
      await Promise.all([openUserDetail(detail.id, true), loadUsers(true)]);
    } catch (err) {
      pushToast({
        title: 'تعذّر سحب الاشتراك',
        description: err instanceof Error ? err.message : '',
        tone: 'error',
      });
    } finally {
      setSubActionLoading(false);
    }
  };

  const resetDemoForm = () => {
    setDemoFirstName('');
    setDemoGender('female');
    setDemoAge('26');
    setDemoCountry('EG');
    setDemoGovQuery('');
    setDemoGovCode('');
    setDemoCityQuery('');
    setDemoCityCode('');
    setDemoHeightCm('165');
    setDemoWeightKg('58');
    setDemoPrayerLevel('five_daily');
    setDemoTimeline('six_to_twelve_months');
    setDemoEducation('');
    setDemoOccupation('');
    setDemoBio('');
    setDemoInterests(['coffee', 'reading', 'family_time']);
    setDemoSelfieVerified(true);
    setDemoIdVerified(false);
    setDemoPhotoFile(null);
  };

  const handleToggleDemoInterest = (code: InterestCode) => {
    setDemoInterests((prev) => {
      if (prev.includes(code)) return prev.filter((item) => item !== code);
      if (prev.length >= 8) return prev;
      return [...prev, code];
    });
  };

  const handleCreateDemoUser = async () => {
    const firstName = demoFirstName.trim();
    const age = Number(demoAge);
    const heightCm = Number(demoHeightCm);
    const weightKg = Number(demoWeightKg);

    if (firstName.length < 2) {
      pushToast({ title: 'يرجى إدخال الاسم الأول (حرفين على الأقل)', tone: 'warning' });
      return;
    }
    if (!Number.isInteger(age) || age < 18 || age > 80) {
      pushToast({ title: 'العمر يجب أن يكون رقماً صحيحاً بين 18 و 80', tone: 'warning' });
      return;
    }
    if (!demoGovCode) {
      pushToast({ title: 'يرجى اختيار المحافظة أولاً', tone: 'warning' });
      return;
    }
    if (!demoCityCode) {
      pushToast({ title: 'يرجى اختيار المدينة التابعة للمحافظة', tone: 'warning' });
      return;
    }
    if (!Number.isInteger(heightCm) || heightCm < 130 || heightCm > 230) {
      pushToast({ title: 'الطول إجباري ويجب أن يكون بين 130 و 230 سم', tone: 'warning' });
      return;
    }
    if (!Number.isInteger(weightKg) || weightKg < 35 || weightKg > 220) {
      pushToast({ title: 'الوزن إجباري ويجب أن يكون بين 35 و 220 كجم', tone: 'warning' });
      return;
    }

    setDemoSaving(true);
    try {
      const formData = new FormData();
      formData.append('firstName', firstName);
      formData.append('gender', demoGender);
      formData.append('age', String(age));
      formData.append('countryCode', demoCountry);
      formData.append('governorateCode', demoGovCode);
      formData.append('cityCode', demoCityCode);
      formData.append('heightCm', String(heightCm));
      formData.append('weightKg', String(weightKg));
      formData.append('prayerLevel', demoPrayerLevel);
      formData.append('marriageTimeline', demoTimeline);
      if (demoEducation.trim()) formData.append('education', demoEducation.trim());
      if (demoOccupation.trim()) formData.append('occupation', demoOccupation.trim());
      if (demoBio.trim()) formData.append('bio', demoBio.trim());
      if (demoInterests.length > 0) {
        formData.append('interests', JSON.stringify(demoInterests));
      }
      formData.append('selfieVerified', String(demoSelfieVerified));
      formData.append('idVerified', String(demoIdVerified));
      if (demoPhotoFile) {
        formData.append('photo', demoPhotoFile);
      }

      const created = await DemoUsersAdminApi.create(formData);
      pushToast({
        title: `تم إنشاء العضو التجريبي «${created.profile.firstName}» بنجاح`,
        description: 'أصبح الملف ظاهراً فوراً في شاشة «اكتشف» للأعضاء الحقيقيين من الجنس المقابل.',
        tone: 'success',
      });
      setDemoModalOpen(false);
      resetDemoForm();
      await loadUsers(true);
    } catch (err) {
      pushToast({
        title: 'تعذّر إنشاء العضو التجريبي',
        description: err instanceof Error ? err.message : 'خطأ غير متوقع',
        tone: 'error',
      });
    } finally {
      setDemoSaving(false);
    }
  };

  const handleSeedDemoBatch = async () => {
    setBatchSeeding(true);
    try {
      const res = await DemoUsersAdminApi.seedBatch({
        countryCode: batchCountry,
        countPerGender: batchCountPerGender,
      });
      pushToast({
        title: `تم توليد ${res.createdCount} عضواً تجريبياً بنجاح`,
        description: `تم توزيع ${res.countPerGender} شباب و${res.countPerGender} فتيات على محافظات ${COUNTRY_LOOKUPS[res.countryCode].name.ar}.`,
        tone: 'success',
      });
      setBatchModalOpen(false);
      setAccountType('demo');
      setPage(1);
      await loadUsers(true);
    } catch (err) {
      pushToast({
        title: 'تعذّر توليد الدفعة التجريبية',
        description: err instanceof Error ? err.message : '',
        tone: 'error',
      });
    } finally {
      setBatchSeeding(false);
    }
  };

  const handlePurgeDemoUsers = async () => {
    setPurgingDemo(true);
    try {
      const res = await DemoUsersAdminApi.purgeAll();
      pushToast({
        title: `تم مسح ${res.deletedCount} حساباً تجريبياً بنظافة تامة`,
        description: 'لم يتم المساس بأي حساب حقيقي، وتوثّقت العملية في سجل التدقيق.',
        tone: 'warning',
      });
      setPurgeDemoOpen(false);
      await loadUsers(true);
    } catch (err) {
      pushToast({
        title: 'تعذّر مسح الحسابات التجريبية',
        description: err instanceof Error ? err.message : '',
        tone: 'error',
      });
    } finally {
      setPurgingDemo(false);
    }
  };

  const openPromoteModal = () => {
    if (!detail) return;
    const g: Gender = detail.gender ?? 'male';
    setPromoteForm({
      email: '',
      password: '',
      fullName: detail.profile?.firstName || '',
      role: g === 'female' ? 'female_moderator' : 'support_agent',
      gender: g,
      directPermissions: [],
      reason: '',
    });
    setPromoteModalOpen(true);
  };

  const togglePromotePermission = (code: AdminPermissionCode) => {
    setPromoteForm((prev) => ({
      ...prev,
      directPermissions: prev.directPermissions.includes(code)
        ? prev.directPermissions.filter((c) => c !== code)
        : [...prev.directPermissions, code],
    }));
  };

  const handlePromoteSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!detail) return;
    setPromoting(true);
    try {
      const res = await UserLifecycleAdminApi.promoteToStaff(detail.id, {
        email: promoteForm.email.trim(),
        password: promoteForm.password,
        fullName: promoteForm.fullName.trim() || undefined,
        role: promoteForm.role,
        gender: promoteForm.gender,
        directPermissions:
          promoteForm.role === 'super_admin' ? [] : promoteForm.directPermissions,
        reason: promoteForm.reason.trim(),
      });
      pushToast({
        title: `تمت ترقية العضو إلى مشرف داشبورد (${res.staff.email})`,
        description: `الصلاحيات المفعّلة: ${res.staff.effectivePermissions.length} صلاحية • سُجّلت في سجل التدقيق.`,
        tone: 'success',
      });
      setPromoteModalOpen(false);
      await Promise.all([openUserDetail(detail.id, true), loadUsers(true)]);
    } catch (err) {
      pushToast({
        title: 'تعذّر ترقية العضو للداشبورد',
        description: err instanceof Error ? err.message : '',
        tone: 'error',
      });
    } finally {
      setPromoting(false);
    }
  };

  const handleDeleteUserPermanently = async (reason?: string) => {
    if (!detail || !reason) return;
    setDeletingUser(true);
    try {
      const res = await UserLifecycleAdminApi.deletePermanently(detail.id, reason);
      pushToast({
        title: 'تم حذف المستخدم وملفاته نهائياً',
        description: `تم تنظيف ${res.cleanedStorageObjects} ملف تخزين وتوثيق العملية في Audit Log.`,
        tone: 'warning',
      });
      setDeleteUserConfirmOpen(false);
      setSelectedUserId(null);
      setDetail(null);
      await loadUsers(true);
    } catch (err) {
      pushToast({
        title: 'تعذّر حذف المستخدم نهائياً',
        description: err instanceof Error ? err.message : '',
        tone: 'error',
      });
    } finally {
      setDeletingUser(false);
    }
  };

  const handleExportUsersCsv = () => {
    if (!data || data.items.length === 0) {
      pushToast({ title: 'لا توجد بيانات لتصديرها حالياً', tone: 'warning' });
      return;
    }
    const headers = [
      'المعرّف (UUID)',
      'الاسم الأول',
      'العمر',
      'الجنس',
      'الدولة',
      'المحافظة',
      'المدينة',
      'نوع الحساب',
      'الباقة الفعّالة',
      'توثيق السيلفي',
      'توثيق الهوية',
      'الجدية',
      'الحالة',
      'مشرف داشبورد',
      'تاريخ التسجيل',
    ];
    const rows = data.items.map((u) => [
      u.id,
      u.profile?.firstName ?? '',
      u.profile?.age ?? '',
      u.gender ? GENDER_LOOKUPS[u.gender].ar : '',
      COUNTRY_LOOKUPS[u.countryCode]?.name.ar ?? u.countryCode,
      u.profile?.governorateCode && GOVERNORATE_LOOKUPS[u.profile.governorateCode as GovernorateCode]
        ? GOVERNORATE_LOOKUPS[u.profile.governorateCode as GovernorateCode].nameAr
        : '',
      u.profile?.cityCode ? CITY_LOOKUPS[u.profile.cityCode]?.label.ar ?? u.profile.cityCode : '',
      u.isDemo ? 'تجريبي' : 'حقيقي',
      u.effectiveTier ? PLAN_TIER_LOOKUPS[u.effectiveTier].ar : 'المجانية',
      u.selfieVerified ? 'نعم' : 'لا',
      ID_VERIFICATION_STATUS_LOOKUPS[u.idStatus]?.ar ?? u.idStatus,
      u.seriousnessScore,
      u.status,
      u.linkedStaff ? `${ADMIN_ROLE_LOOKUPS[u.linkedStaff.role]?.ar ?? u.linkedStaff.role} (${u.linkedStaff.email})` : 'لا',
      u.createdAt,
    ]);
    downloadArabicCsv(`sola-users-page-${data.page}.csv`, headers, rows);
    pushToast({
      title: `تم تصدير ${rows.length} سجل عضو بترميز CSV عربي (UTF-8 BOM)`,
      tone: 'success',
    });
  };

  const statusTone = (st: string) => {
    if (st === 'active') return 'emerald' as const;
    if (st === 'suspended') return 'amber' as const;
    return 'rose' as const;
  };

  const tierTone = (tier?: string) => {
    if (tier === 'diamond') return 'info' as const;
    if (tier === 'gold') return 'gold' as const;
    return 'neutral' as const;
  };

  const detailInterests = detail?.interests ?? detail?.profile?.interests ?? [];
  const detailPrompts = detail?.prompts ?? detail?.profile?.prompts ?? [];

  return (
    <div>
      <PageHeader
        title="إدارة الأعضاء"
        subtitle="البحث وتصفية الحسابات ومتابعة النشاط والتوثيق والترقية للداشبورد والتحكم بالباقات وتعزيز الظهور"
        action={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportUsersCsv}
              disabled={!data || data.items.length === 0}
              className="exec-btn-secondary px-3.5 py-2 text-xs"
            >
              تصدير CSV
            </button>
            {canManageDemo ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    resetDemoForm();
                    setDemoModalOpen(true);
                  }}
                  className="exec-btn-primary px-3.5 py-2 text-xs"
                >
                  + إضافة عضو تجريبي لاكتشف
                </button>
                <button
                  type="button"
                  onClick={() => setBatchModalOpen(true)}
                  className="exec-btn-accent px-3.5 py-2 text-xs"
                >
                  توليد دفعة تجريبية
                </button>
                <button
                  type="button"
                  onClick={() => setPurgeDemoOpen(true)}
                  className="exec-btn-danger px-3.5 py-2 text-xs"
                >
                  مسح كل التجريبيين
                </button>
              </>
            ) : null}
          </div>
        }
      />

      {/* Quick Account Type Filter Pills (All / Real / Demo) */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <ExecutiveSegmentedControl<'all' | 'real' | 'demo'>
          value={accountType}
          onChange={(next) => {
            setAccountType(next);
            setPage(1);
          }}
          options={[
            { value: 'all', label: 'الكل' },
            { value: 'real', label: 'حقيقيون' },
            { value: 'demo', label: 'تجريبيون (Demo)' },
          ]}
        />
        {data ? (
          <div className="text-xs text-[var(--text-muted)] tabular-nums">
            إجمالي النتائج: <strong className="text-[var(--text)]">{data.total}</strong>
          </div>
        ) : null}
      </div>

      {/* Balanced Two-Row Executive Search & Filters Bar (Zero Label Truncation) */}
      <div className="exec-card mb-5 space-y-3 p-4">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <ExecutiveInput
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="بحث بالاسم الأول أو معرّف العضو (UUID)..."
            containerClassName="flex-1"
          />
          {search || countryCode || gender || status || selfieVerified || idStatus ? (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setCountryCode('');
                setGender('');
                setStatus('');
                setSelfieVerified('');
                setIdStatus('');
                setPage(1);
              }}
              className="exec-btn-secondary h-[42px] shrink-0 px-4 text-xs"
            >
              إعادة ضبط الفلاتر
            </button>
          ) : null}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5">
          <ExecutiveSearchSelect
            label="الدولة"
            value={countryCode}
            onChange={(val) => {
              setCountryCode(val);
              setPage(1);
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
            label="الجنس"
            value={gender}
            onChange={(val) => {
              setGender(val);
              setPage(1);
            }}
            searchable={false}
            placeholder="كل الجنسين"
            options={[
              { value: '', label: 'كل الجنسين' },
              { value: 'male', label: 'شاب' },
              { value: 'female', label: 'فتاة' },
            ]}
          />
          <ExecutiveSearchSelect
            label="حالة الحساب"
            value={status}
            onChange={(val) => {
              setStatus(val);
              setPage(1);
            }}
            searchable={false}
            placeholder="كل الحالات"
            options={[
              { value: '', label: 'كل الحالات' },
              { value: 'active', label: 'نشط (active)' },
              { value: 'suspended', label: 'موقوف (suspended)' },
              { value: 'banned', label: 'محظور (banned)' },
            ]}
          />
          <ExecutiveSearchSelect
            label="توثيق السيلفي"
            value={selfieVerified}
            onChange={(val) => {
              setSelfieVerified(val);
              setPage(1);
            }}
            searchable={false}
            placeholder="كل السيلفي"
            options={[
              { value: '', label: 'كل السيلفي' },
              { value: 'true', label: 'سيلفي موثّق' },
              { value: 'false', label: 'غير موثّق' },
            ]}
          />
          <ExecutiveSearchSelect
            label="توثيق الهوية"
            value={idStatus}
            onChange={(val) => {
              setIdStatus(val);
              setPage(1);
            }}
            searchable={false}
            placeholder="كل الهويات"
            options={[
              { value: '', label: 'كل الهويات' },
              { value: 'none', label: 'بدون توثيق' },
              { value: 'pending', label: 'قيد المراجعة' },
              { value: 'verified', label: 'هوية موثّقة' },
              { value: 'rejected', label: 'مرفوضة' },
            ]}
          />
        </div>
      </div>

      {error ? <ErrorBanner message={error} onRetry={() => void loadUsers()} /> : null}

      {loading ? (
        <DataTableSkeleton columns={8} rows={6} />
      ) : !data || data.items.length === 0 ? (
        <EmptyState
          title="لا توجد حسابات مطابقة"
          description="جرّب تغيير كلمات البحث أو إزالة بعض الفلاتر."
        />
      ) : (
        <>
          <div className="exec-table-wrap">
            <table className="min-w-full text-right text-xs tabular-nums">
              <thead className="exec-thead">
                <tr>
                  <th className="px-4 py-3 font-semibold">العضو والنشاط</th>
                  <th className="px-4 py-3 font-semibold">الدولة والجنس</th>
                  <th className="px-4 py-3 font-semibold">الباقة والتعزيز</th>
                  <th className="px-4 py-3 font-semibold">التوثيق</th>
                  <th className="px-4 py-3 font-semibold">الجدية</th>
                  <th className="px-4 py-3 font-semibold">الحالة</th>
                  <th className="px-4 py-3 font-semibold">التسجيل</th>
                  <th className="px-4 py-3 font-semibold">الإجراء</th>
                </tr>
              </thead>
              <tbody className="exec-tbody">
                {data.items.map((u) => (
                  <tr key={u.id}>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-2">
                        {u.isOnlineNow ? (
                          <span
                            title="متصل الآن"
                            className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#059669]"
                          />
                        ) : null}
                        <span className="font-semibold text-[var(--text)]">
                          {u.profile?.firstName || 'حساب غير مكتمل'}{' '}
                          {u.profile?.age ? `(${u.profile.age})` : ''}
                        </span>
                        {u.isDemo ? <Badge tone="amber">تجريبي</Badge> : null}
                        {u.linkedStaff ? <Badge tone="accent">مشرف داشبورد</Badge> : null}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-[10px] text-[var(--text-muted)]" dir="ltr">
                          {u.id.slice(0, 12)}…
                        </span>
                        {u.isOnlineNow ? <Badge tone="emerald">متصل الآن</Badge> : null}
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge tone={u.gender === 'female' ? 'brand' : 'info'}>
                          {u.gender ? GENDER_LOOKUPS[u.gender].ar : 'غير محدد'}
                        </Badge>
                        <span className="text-[var(--text-secondary)]">
                          {COUNTRY_LOOKUPS[u.countryCode]?.flag}{' '}
                          {u.profile?.governorateCode &&
                          GOVERNORATE_LOOKUPS[u.profile.governorateCode as GovernorateCode]
                            ? `${GOVERNORATE_LOOKUPS[u.profile.governorateCode as GovernorateCode].nameAr} • `
                            : ''}
                          {u.profile?.cityCode
                            ? CITY_LOOKUPS[u.profile.cityCode]?.label.ar
                            : COUNTRY_LOOKUPS[u.countryCode]?.name.ar}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge tone={tierTone(u.effectiveTier)}>
                          {u.effectiveTier ? PLAN_TIER_LOOKUPS[u.effectiveTier].ar : 'المجانية'}
                        </Badge>
                        {u.isBoosted ? (
                          <Badge tone="gold">
                            <BoltIcon className="h-3 w-3" />
                            معزّز (Boost)
                          </Badge>
                        ) : null}
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex flex-wrap gap-1">
                        <Badge tone={u.selfieVerified ? 'emerald' : 'neutral'}>
                          {u.selfieVerified ? 'سيلفي ✓' : 'سيلفي ✕'}
                        </Badge>
                        <Badge
                          tone={
                            u.idVerified
                              ? 'info'
                              : u.idStatus === 'pending'
                                ? 'amber'
                                : 'neutral'
                          }
                        >
                          {ID_VERIFICATION_STATUS_LOOKUPS[u.idStatus].ar}
                        </Badge>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 font-bold text-[var(--text)]">
                      {u.seriousnessScore}
                    </td>
                    <td className="px-4 py-3.5">
                      <Badge tone={statusTone(u.status)}>{u.status}</Badge>
                    </td>
                    <td className="px-4 py-3.5 text-[var(--text-secondary)]">
                      {formatDateAr(u.createdAt)}
                    </td>
                    <td className="px-4 py-3.5">
                      <button
                        type="button"
                        onClick={() => void openUserDetail(u.id)}
                        className="exec-btn-secondary px-3 py-1.5 text-xs"
                      >
                        ملخص الحساب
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

      {/* User Details Modal */}
      <ModalShell
        open={Boolean(selectedUserId)}
        title="ملخص حساب العضو (عرض محمي)"
        subtitle="لا تُعرض أرقام الجوال أو ولي الأمر أو الرسائل الخاصة أو الصور الأصلية"
        onClose={() => {
          setSelectedUserId(null);
          setDetail(null);
        }}
        maxWidth="max-w-4xl"
      >
        {detailLoading ? (
          <UserDetailDrawerSkeleton />
        ) : detailError ? (
          <ErrorBanner message={detailError} />
        ) : detail ? (
          <div className="space-y-5 text-xs">
            {/* Top Identity & Activity Summary */}
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="exec-subtle p-4">
                <div className="text-[var(--text-muted)]">العضو والنشاط</div>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-base font-bold text-[var(--text)]">
                  <span>
                    {detail.profile?.firstName || '—'} ({detail.profile?.age ?? '—'})
                  </span>
                  {detail.isDemo ? <Badge tone="amber">تجريبي</Badge> : null}
                  {detail.linkedStaff ? <Badge tone="accent">مشرف داشبورد</Badge> : null}
                  {detail.isOnlineNow ? <Badge tone="emerald">متصل الآن</Badge> : null}
                </div>
                <div className="mt-1 text-[var(--text-secondary)]">
                  {detail.gender ? GENDER_LOOKUPS[detail.gender].ar : '—'} •{' '}
                  {COUNTRY_LOOKUPS[detail.countryCode]?.name.ar}
                  {detail.profile?.governorateCode &&
                  GOVERNORATE_LOOKUPS[detail.profile.governorateCode as GovernorateCode]
                    ? ` • ${GOVERNORATE_LOOKUPS[detail.profile.governorateCode as GovernorateCode].nameAr}`
                    : ''}
                  {detail.profile?.cityCode
                    ? ` • ${CITY_LOOKUPS[detail.profile.cityCode]?.label.ar}`
                    : ''}
                </div>
                {(detail.profile?.heightCm || detail.profile?.weightKg || detail.profile?.prayerLevel) ? (
                  <div className="mt-1 text-[11px] text-[var(--text-secondary)]">
                    {detail.profile?.heightCm ? `${detail.profile.heightCm} سم` : '—'} •{' '}
                    {detail.profile?.weightKg ? `${detail.profile.weightKg} كجم` : '—'}
                    {detail.profile?.prayerLevel &&
                    PRAYER_LEVEL_LOOKUPS[detail.profile.prayerLevel as PrayerLevelCode]
                      ? ` • ${PRAYER_LEVEL_LOOKUPS[detail.profile.prayerLevel as PrayerLevelCode].ar}`
                      : ''}
                  </div>
                ) : null}
                <div className="mt-1 text-[11px] text-[var(--text-muted)]">
                  آخر نشاط: {formatDateAr(detail.lastActiveAt)}
                </div>
              </div>

              <div className="exec-subtle p-4">
                <div className="text-[var(--text-muted)]">الباقة وتعزيز الظهور</div>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <span className="text-base font-bold text-[var(--accent-text)]">
                    {PLAN_TIER_LOOKUPS[detail.entitlement.effectiveTier].ar}
                  </span>
                  {detail.isBoosted ? (
                    <Badge tone="gold">
                      <BoltIcon className="h-3 w-3" />
                      معزّز حتى {formatDateAr(detail.boostedUntil)}
                    </Badge>
                  ) : null}
                </div>
                <div className="mt-1 text-[var(--text-secondary)]">
                  {detail.entitlement.isFreeFemalePrivilege
                    ? 'امتياز مجاني دائم للفتاة الموثّقة'
                    : detail.entitlement.activeSubscription
                      ? `ينتهي: ${formatDateAr(detail.entitlement.activeSubscription.endsAt)}`
                      : 'بدون اشتراك مدفوع'}
                </div>
              </div>

              <div className="exec-subtle p-4">
                <div className="text-[var(--text-muted)]">سجل السلامة والجدية</div>
                <div className="mt-1 text-[var(--text)] tabular-nums">
                  بلاغات ضده: <strong>{detail.moderationSummary.reportsReceivedCount}</strong> •
                  الجدية: <strong>{detail.seriousnessScore}</strong>
                </div>
                <div className="mt-1 text-[var(--text-secondary)] tabular-nums">
                  مخالفات فلتر: <strong>{detail.moderationSummary.flaggedContentCount}</strong> •
                  اكتمال الملف: <strong>{detail.profile?.completionPct ?? 0}%</strong>
                </div>
              </div>
            </div>

            {/* Phase 9A: Interests & Prompts */}
            {(detailInterests.length > 0 || detailPrompts.length > 0) && (
              <div className="grid gap-4 md:grid-cols-2">
                <div className="exec-subtle p-4">
                  <div className="mb-2 font-bold text-[var(--text)]">
                    الاهتمامات ({detailInterests.length})
                  </div>
                  {detailInterests.length === 0 ? (
                    <p className="text-[var(--text-muted)]">لم يضف العضو اهتمامات بعد.</p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {detailInterests.map((code) => (
                        <Badge key={code} tone="accent">
                          {INTEREST_LOOKUPS[code as InterestCode]?.label.ar ?? code}
                        </Badge>
                      ))}
                    </div>
                  )}
                </div>

                <div className="exec-subtle p-4">
                  <div className="mb-2 font-bold text-[var(--text)]">
                    أسئلة التعريف (Prompts — {detailPrompts.length})
                  </div>
                  {detailPrompts.length === 0 ? (
                    <p className="text-[var(--text-muted)]">لا توجد إجابات Prompts مضافة.</p>
                  ) : (
                    <div className="space-y-2">
                      {detailPrompts.map((p, idx) => (
                        <div
                          key={`${p.promptCode}-${idx}`}
                          className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-2.5"
                        >
                          <div className="text-[11px] font-semibold text-[var(--text-muted)]">
                            {PROMPT_TEMPLATE_LOOKUPS[p.promptCode as PromptTemplateCode]?.prompt
                              .ar ?? p.promptCode}
                          </div>
                          <p className="mt-1 leading-relaxed text-[var(--text)]">{p.answer}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Blurred Photos Only */}
            {detail.photos.length > 0 ? (
              <div>
                <div className="mb-2 font-bold text-[var(--text)]">الصور المموّهة فقط</div>
                <div className="flex flex-wrap gap-3">
                  {detail.photos.map((p) => (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      key={p.id}
                      src={p.blurredUrl}
                      alt="صورة مموّهة"
                      className="h-20 w-20 rounded-xl border border-[var(--border)] object-cover"
                    />
                  ))}
                </div>
              </div>
            ) : null}

            {/* Grant Boost + Direct Subscription Controls (super_admin & finance_manager ONLY) */}
            {canManageCommerce ? (
              <div className="grid gap-4 lg:grid-cols-2">
                {/* Instant Boost Grant Card */}
                <div
                  className="space-y-3 rounded-2xl border p-4"
                  style={{
                    borderColor: 'var(--gold-border)',
                    backgroundColor: 'var(--gold-bg)',
                  }}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h4 className="flex items-center gap-1.5 text-sm font-bold text-[var(--text)]">
                        <BoltIcon className="h-4 w-4 text-[#D97706]" />
                        <span>تعزيز الظهور الفوري (Grant Boost)</span>
                      </h4>
                      <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                        يرفع ظهور العضو في صدارة المقترحات فوراً مع بث Socket.IO وسجل Audit Log
                      </p>
                    </div>
                    {detail.isBoosted ? <Badge tone="emerald">نشط الآن</Badge> : null}
                  </div>

                  <div>
                    <label className="block font-semibold text-[var(--text)]">
                      مدة التعزيز (15 - 1440 دقيقة)
                    </label>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      {[
                        { minutes: 30, label: '30 دقيقة' },
                        { minutes: 60, label: '60 دقيقة' },
                        { minutes: 1440, label: '24 ساعة' },
                      ].map((preset) => (
                        <button
                          key={preset.minutes}
                          type="button"
                          onClick={() => setBoostMinutes(preset.minutes)}
                          className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition ${
                            boostMinutes === preset.minutes
                              ? 'border-[#D97706] bg-[#D97706] text-white'
                              : 'border-[var(--border-strong)] bg-[var(--surface)] text-[var(--text)]'
                          }`}
                        >
                          {preset.label}
                        </button>
                      ))}
                      <input
                        type="number"
                        min={15}
                        max={1440}
                        value={boostMinutes}
                        onChange={(e) =>
                          setBoostMinutes(
                            Math.max(15, Math.min(1440, Number(e.target.value) || 30))
                          )
                        }
                        className="exec-input w-20 px-2 py-1.5 text-center text-xs tabular-nums"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-semibold text-[var(--text)]">
                      سبب منح التعزيز (إلزامي)
                    </label>
                    <input
                      type="text"
                      value={boostReason}
                      onChange={(e) => setBoostReason(e.target.value)}
                      placeholder="مثلاً: مكافأة توثيق أو تعويض خدمة عملاء..."
                      className="exec-input mt-1 w-full px-3 py-2 text-xs"
                    />
                  </div>

                  <button
                    type="button"
                    disabled={boostLoading || (!isSaved('user_boost') && boostReason.trim().length < 3)}
                    onClick={() => {
                      if (isSaved('user_boost')) return;
                      void handleGrantBoost();
                    }}
                    className={
                      isSaved('user_boost')
                        ? 'exec-btn-success w-full px-4 py-2 text-xs'
                        : 'exec-btn-primary w-full px-4 py-2 text-xs'
                    }
                  >
                    {boostLoading
                      ? 'جاري التفعيل...'
                      : isSaved('user_boost')
                        ? 'تم الحفظ ✓'
                        : `منح Boost الآن (${boostMinutes} دقيقة)`}
                  </button>
                </div>

                {/* Direct Subscription Grant / Revoke Card */}
                <div className="exec-subtle space-y-3 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-bold text-[var(--text)]">
                        التحكم المباشر بالباقة والاشتراك
                      </h4>
                      <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                        منح أو سحب فوري مع بث Socket.IO وتوثيق كامل
                      </p>
                    </div>
                    {detail.entitlement.isFreeFemalePrivilege ? (
                      <Badge tone="emerald">امتياز الفتاة الموثّقة</Badge>
                    ) : null}
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    {(
                      [
                        { value: 'gold' as const, label: 'الذهبية (Gold)' },
                        { value: 'diamond' as const, label: 'الماسية (Diamond)' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setGrantTier(opt.value)}
                        className={`rounded-lg border px-3 py-2 text-xs font-semibold transition ${
                          grantTier === opt.value
                            ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                            : 'border-[var(--border-strong)] bg-[var(--surface)] text-[var(--text)]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {[30, 90, 180, 365].map((days) => (
                      <button
                        key={days}
                        type="button"
                        onClick={() => setGrantDays(days)}
                        className={`rounded-lg border px-2 py-1 text-[11px] font-semibold ${
                          grantDays === days
                            ? 'border-[var(--brand)] bg-[var(--brand)] text-white'
                            : 'border-[var(--border-strong)] bg-[var(--surface)] text-[var(--text)]'
                        }`}
                      >
                        {days}ي
                      </button>
                    ))}
                    <input
                      type="number"
                      min={1}
                      max={730}
                      value={grantDays}
                      onChange={(e) =>
                        setGrantDays(Math.max(1, Math.min(730, Number(e.target.value) || 1)))
                      }
                      className="exec-input w-20 px-2 py-1 text-center text-xs tabular-nums"
                    />
                  </div>

                  <input
                    type="text"
                    value={grantReason}
                    onChange={(e) => setGrantReason(e.target.value)}
                    placeholder="سبب التفعيل المباشر (إلزامي)..."
                    className="exec-input w-full px-3 py-2 text-xs"
                  />

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <button
                      type="button"
                      disabled={subActionLoading || !detail.entitlement.activeSubscription}
                      onClick={() => setRevokeConfirmOpen(true)}
                      className="exec-btn-secondary px-3 py-2 text-xs text-[var(--danger-text)]"
                    >
                      سحب الاشتراك
                    </button>
                    <button
                      type="button"
                      disabled={
                        subActionLoading ||
                        (!isSaved('user_subscription') && grantReason.trim().length < 3)
                      }
                      onClick={() => {
                        if (isSaved('user_subscription')) return;
                        void handleGrantSubscription();
                      }}
                      className={
                        isSaved('user_subscription')
                          ? 'exec-btn-success px-4 py-2 text-xs'
                          : 'exec-btn-accent px-4 py-2 text-xs'
                      }
                    >
                      {subActionLoading
                        ? 'جاري التفعيل...'
                        : isSaved('user_subscription')
                          ? 'تم الحفظ ✓'
                          : `تفعيل ${PLAN_TIER_LOOKUPS[grantTier].ar} (${grantDays}ي)`}
                    </button>
                  </div>
                </div>
              </div>
            ) : null}

            {/* Account Status Moderation Actions */}
            {canModifyStatus ? (
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] pt-4">
                <div className="flex flex-wrap items-center gap-2 text-[var(--text-secondary)]">
                  <span>الحالة الحالية:</span>
                  <Badge tone={statusTone(detail.status)}>{detail.status}</Badge>
                  {isSaved('user_status') ? <Badge tone="emerald">تم الحفظ ✓</Badge> : null}
                </div>
                <div className="flex flex-wrap gap-2">
                  {detail.status !== 'active' ? (
                    <button
                      type="button"
                      onClick={() => setTargetStatus('active')}
                      className="exec-btn-success px-3.5 py-2 text-xs"
                    >
                      إعادة تفعيل الحساب
                    </button>
                  ) : null}
                  {detail.status !== 'suspended' ? (
                    <button
                      type="button"
                      onClick={() => setTargetStatus('suspended')}
                      className="exec-btn-secondary px-3.5 py-2 text-xs"
                    >
                      إيقاف مؤقت
                    </button>
                  ) : null}
                  {detail.status !== 'banned' ? (
                    <button
                      type="button"
                      onClick={() => setTargetStatus('banned')}
                      className="exec-btn-danger px-4 py-2 text-xs"
                    >
                      حظر دائم
                    </button>
                  ) : null}
                </div>
              </div>
            ) : null}

            {/* Phase 11 Super Admin Lifecycle Controls: Promote to Staff + Permanent Delete */}
            {canManageStaff || canDeleteUsers ? (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-subtle)] p-4">
                <div>
                  <div className="text-xs font-bold text-[var(--text)]">
                    إجراءات الإدارة العليا (الترقية والحذف النهائي)
                  </div>
                  <div className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                    {detail.linkedStaff
                      ? `مرتبط بحساب مشرف: ${detail.linkedStaff.email} (${ADMIN_ROLE_LOOKUPS[detail.linkedStaff.role]?.ar ?? detail.linkedStaff.role})`
                      : 'يمكنك ترقية هذا العضو مباشرةً إلى مشرف على الداشبورد أو حذف حسابه وملفاته نهائياً.'}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {canManageStaff && !detail.linkedStaff ? (
                    <button
                      type="button"
                      onClick={openPromoteModal}
                      className="exec-btn-accent px-3.5 py-2 text-xs"
                    >
                      ترقية إلى مشرف داشبورد
                    </button>
                  ) : null}
                  {canDeleteUsers ? (
                    <button
                      type="button"
                      onClick={() => setDeleteUserConfirmOpen(true)}
                      className="exec-btn-danger px-3.5 py-2 text-xs"
                    >
                      حذف المستخدم نهائياً
                    </button>
                  ) : null}
                </div>
              </div>
            ) : null}
          </div>
        ) : null}
      </ModalShell>

      {/* Phase 11: Promote Registered User to Dashboard Staff Modal */}
      <ModalShell
        open={promoteModalOpen}
        title="ترقية عضو إلى مشرف داشبورد"
        subtitle="ينشئ حساب إدارة مرتبطاً بحساب العضو مع إمكانية منحه صلاحيات مباشرة إضافية"
        onClose={() => !promoting && setPromoteModalOpen(false)}
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handlePromoteSubmit} className="space-y-4 text-xs">
          <div className="grid gap-3 sm:grid-cols-2">
            <ExecutiveInput
              label="البريد المؤسسي للمشرف"
              requiredMark
              type="email"
              required
              dir="ltr"
              value={promoteForm.email}
              onChange={(e) => setPromoteForm({ ...promoteForm, email: e.target.value })}
              placeholder="staff.member@sola.local"
            />
            <ExecutiveInput
              label="كلمة المرور (10 أحرف فأكثر)"
              requiredMark
              type="password"
              required
              minLength={10}
              dir="ltr"
              value={promoteForm.password}
              onChange={(e) => setPromoteForm({ ...promoteForm, password: e.target.value })}
              placeholder="••••••••••"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <ExecutiveInput
              label="الاسم الإداري"
              value={promoteForm.fullName}
              onChange={(e) => setPromoteForm({ ...promoteForm, fullName: e.target.value })}
              placeholder="الاسم الظاهر في اللوحة"
            />
            <ExecutiveSearchSelect
              label="الدور الأساسي (RBAC)"
              requiredMark
              searchable={false}
              value={promoteForm.role}
              onChange={(val) =>
                setPromoteForm({ ...promoteForm, role: val as AdminRole })
              }
              options={ADMIN_ROLES.map((r) => ({
                value: r,
                label: ADMIN_ROLE_LOOKUPS[r].ar,
              }))}
            />
            <ExecutiveSearchSelect
              label="نطاق الجنس"
              requiredMark
              searchable={false}
              value={promoteForm.gender}
              onChange={(val) =>
                setPromoteForm({ ...promoteForm, gender: val as Gender })
              }
              options={[
                { value: 'female', label: 'أنثى (طابور الفتيات)' },
                { value: 'male', label: 'ذكر (نطاق الذكور)' },
              ]}
            />
          </div>

          {promoteForm.role !== 'super_admin' ? (
            <div className="exec-subtle space-y-3 p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="font-bold text-[var(--text)]">
                  صلاحيات مباشرة إضافية فوق الدور الأساسي (اختياري)
                </div>
                <Badge tone="accent">{promoteForm.directPermissions.length} مضافة</Badge>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                {ADMIN_PERMISSION_GROUPS.map((grp) => {
                  const groupPerms = ADMIN_PERMISSION_CODES.filter(
                    (code) => ADMIN_PERMISSION_LOOKUPS[code].group === grp
                  );
                  if (groupPerms.length === 0) return null;
                  return (
                    <div
                      key={grp}
                      className="space-y-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3"
                    >
                      <div className="text-[11px] font-bold text-[var(--text-secondary)]">
                        {ADMIN_PERMISSION_GROUP_LOOKUPS[grp].ar}
                      </div>
                      {groupPerms.map((perm) => {
                        const inDefault = DEFAULT_ROLE_PERMISSIONS[promoteForm.role].includes(perm);
                        const checked = inDefault || promoteForm.directPermissions.includes(perm);
                        return (
                          <ExecutiveSwitch
                            key={perm}
                            checked={checked}
                            disabled={inDefault}
                            label={ADMIN_PERMISSION_LOOKUPS[perm].label.ar}
                            description={inDefault ? 'مشمولة افتراضياً في الدور' : undefined}
                            onChange={() => togglePromotePermission(perm)}
                          />
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}

          <ExecutiveInput
            label="سبب الترقية (إلزامي للتدقيق)"
            requiredMark
            required
            minLength={3}
            value={promoteForm.reason}
            onChange={(e) => setPromoteForm({ ...promoteForm, reason: e.target.value })}
            placeholder="مثلاً: تعيين مسؤول دعم فني من فريق التشغيل..."
          />

          <div className="flex items-center justify-end gap-2.5 border-t border-[var(--border)] pt-4">
            <button
              type="button"
              disabled={promoting}
              onClick={() => setPromoteModalOpen(false)}
              className="exec-btn-secondary px-4 py-2 text-xs"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={promoting || promoteForm.reason.trim().length < 3}
              className="exec-btn-primary px-5 py-2 text-xs"
            >
              {promoting ? 'جاري الترقية...' : 'تأكيد الترقية وإنشاء الحساب'}
            </button>
          </div>
        </form>
      </ModalShell>

      {/* Phase 11: Permanent User Deletion Double-Confirm Modal */}
      <ConfirmModal
        open={deleteUserConfirmOpen}
        title="حذف المستخدم نهائياً من النظام"
        description={`سيتم حذف حساب «${detail?.profile?.firstName || detail?.id || ''}» وجميع سجلاته ومحادثاته وصوره وملفاته من قاعدة البيانات والتخزين السحابي نهائياً دون إمكانية الاسترجاع، مع توثيق العملية في Audit Log.`}
        confirmLabel="حذف المستخدم نهائياً"
        danger
        loading={deletingUser}
        requireCheckboxLabel="أدرك تماماً أن الحذف نهائي ولا يمكن استرجاع بيانات هذا المستخدم."
        requireReason={{
          label: 'سبب الحذف النهائي (إلزامي)',
          placeholder: 'اكتب السبب الموثّق للحذف النهائي...',
          minLength: 5,
        }}
        onCancel={() => setDeleteUserConfirmOpen(false)}
        onConfirm={(reason) => handleDeleteUserPermanently(reason)}
      />

      <ConfirmModal
        open={revokeConfirmOpen}
        title="تأكيد سحب الاشتراك المدفوع"
        description="سيتم إيقاف الاشتراك النشط فوراً وإرسال تحديث مباشر لحساب العضو (تبقى مجانية الفتاة الموثّقة محفوظة إن انطبقت)."
        confirmLabel="سحب الاشتراك الآن"
        danger
        loading={subActionLoading}
        requireReason={{
          label: 'سبب سحب الاشتراك (إلزامي)',
          placeholder: 'مثلاً: استرداد المبلغ أو إلغاء بناءً على طلب العميل...',
          minLength: 3,
        }}
        onCancel={() => setRevokeConfirmOpen(false)}
        onConfirm={(reason) => handleRevokeSubscription(reason)}
      />

      <ConfirmModal
        open={Boolean(targetStatus)}
        title={`تأكيد تغيير حالة الحساب إلى (${targetStatus ?? ''})`}
        description={
          targetStatus === 'banned'
            ? 'سيُبطل وصول الحساب فوراً وتُسحب صلاحيات الصور ويُدرج الرقم والجهاز في قائمة الحظر الدائم.'
            : 'سيُوثّق هذا التغيير والسبب في سجل التدقيق غير القابل للتعديل.'
        }
        confirmLabel="تأكيد التحديث"
        danger={targetStatus !== 'active'}
        loading={updatingStatus}
        requireCheckboxLabel={
          targetStatus === 'banned'
            ? 'أؤكد تطبيق الحظر الدائم وحظر الرقم والجهاز في CooldownRegistry.'
            : undefined
        }
        requireReason={{
          label: 'سبب تعديل الحالة (إلزامي)',
          placeholder: 'اكتب السبب الإداري الموثّق...',
          minLength: 3,
        }}
        onCancel={() => setTargetStatus(null)}
        onConfirm={(reason) => handleStatusUpdate(reason)}
      />

      {/* Create Single Discover Demo Member Modal (super_admin only) */}
      <ModalShell
        open={demoModalOpen}
        title="إضافة عضو تجريبي لشاشة «اكتشف»"
        subtitle="ينشئ حساباً معزولاً (isDemo=true) برقم جوال وهمي (+999...) وصورة معالجة لملء بطاقات الاكتشاف وتجربة الفلاتر"
        onClose={() => !demoSaving && setDemoModalOpen(false)}
        maxWidth="max-w-3xl"
      >
        <div className="space-y-4 text-xs">
          {/* Identity Row */}
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="block font-semibold text-[var(--text)]">الاسم الأول *</label>
              <input
                type="text"
                value={demoFirstName}
                onChange={(e) => setDemoFirstName(e.target.value)}
                placeholder="مثال: سلمى أو أحمد"
                className="exec-input mt-1 w-full px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block font-semibold text-[var(--text)]">الجنس *</label>
              <select
                value={demoGender}
                onChange={(e) => {
                  const next = e.target.value as Gender;
                  setDemoGender(next);
                  setDemoHeightCm(next === 'female' ? '164' : '179');
                  setDemoWeightKg(next === 'female' ? '58' : '78');
                }}
                className="exec-input mt-1 w-full px-3 py-2 text-xs"
              >
                <option value="female">فتاة</option>
                <option value="male">شاب</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-[var(--text)]">العمر (18–80) *</label>
              <input
                type="number"
                min={18}
                max={80}
                value={demoAge}
                onChange={(e) => setDemoAge(e.target.value)}
                className="exec-input mt-1 w-full px-3 py-2 text-xs tabular-nums"
              />
            </div>
          </div>

          {/* Cascading Location Picker: Country -> Searchable Governorate -> Locked Searchable City */}
          <div className="exec-subtle space-y-3 p-4">
            <div className="font-bold text-[var(--text)]">
              الموقع الجغرافي المترابط (الدولة ← المحافظة ← المدينة) *
            </div>
            <div className="grid gap-3 md:grid-cols-3">
              {/* Step 1: Country */}
              <div>
                <label className="block font-semibold text-[var(--text)]">1. الدولة *</label>
                <select
                  value={demoCountry}
                  onChange={(e) => {
                    const nextCountry = e.target.value as CountryCode;
                    setDemoCountry(nextCountry);
                    setDemoGovQuery('');
                    setDemoGovCode('');
                    setDemoCityQuery('');
                    setDemoCityCode('');
                  }}
                  className="exec-input mt-1 w-full px-3 py-2 text-xs"
                >
                  {COUNTRY_CODES.map((c) => (
                    <option key={c} value={c}>
                      {COUNTRY_LOOKUPS[c].flag} {COUNTRY_LOOKUPS[c].name.ar}
                    </option>
                  ))}
                </select>
              </div>

              {/* Step 2: Searchable Governorate */}
              <div>
                <label className="block font-semibold text-[var(--text)]">
                  2. المحافظة / المنطقة * ({filteredGovernorates.length})
                </label>
                <input
                  type="text"
                  value={demoGovQuery}
                  onChange={(e) => setDemoGovQuery(e.target.value)}
                  placeholder="ابحث عن محافظة (مثال: الشرقية)..."
                  className="exec-input mt-1 w-full px-3 py-1.5 text-xs"
                />
                <select
                  value={demoGovCode}
                  onChange={(e) => {
                    const nextGov = e.target.value as GovernorateCode | '';
                    setDemoGovCode(nextGov);
                    setDemoCityQuery('');
                    setDemoCityCode('');
                  }}
                  className="exec-input mt-1.5 w-full px-3 py-2 text-xs"
                >
                  <option value="">— اختر المحافظة —</option>
                  {filteredGovernorates.map((g) => (
                    <option key={g.code} value={g.code}>
                      {g.nameAr} ({g.nameEn})
                    </option>
                  ))}
                </select>
              </div>

              {/* Step 3: Locked Searchable City */}
              <div>
                <label className="block font-semibold text-[var(--text)]">
                  3. المدينة * {demoGovCode ? `(${filteredCities.length})` : '(اختر المحافظة أولاً)'}
                </label>
                <input
                  type="text"
                  disabled={!demoGovCode}
                  value={demoCityQuery}
                  onChange={(e) => setDemoCityQuery(e.target.value)}
                  placeholder={
                    demoGovCode ? 'ابحث عن مدينة (مثال: الزقازيق)...' : 'مقفل حتى اختيار المحافظة'
                  }
                  className="exec-input mt-1 w-full px-3 py-1.5 text-xs disabled:cursor-not-allowed disabled:opacity-55"
                />
                <select
                  disabled={!demoGovCode}
                  value={demoCityCode}
                  onChange={(e) => setDemoCityCode(e.target.value as CityCode | '')}
                  className="exec-input mt-1.5 w-full px-3 py-2 text-xs disabled:cursor-not-allowed disabled:opacity-55"
                >
                  <option value="">
                    {demoGovCode ? '— اختر المدينة —' : '— اختر المحافظة أولاً —'}
                  </option>
                  {filteredCities.map((item) => (
                    <option key={item.city.code} value={item.city.code}>
                      {item.city.nameAr} ({item.city.nameEn})
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Mandatory Height, Weight & Prayer Level */}
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="block font-semibold text-[var(--text)]">الطول (130–230 سم) *</label>
              <input
                type="number"
                min={130}
                max={230}
                value={demoHeightCm}
                onChange={(e) => setDemoHeightCm(e.target.value)}
                className="exec-input mt-1 w-full px-3 py-2 text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="block font-semibold text-[var(--text)]">الوزن (35–220 كجم) *</label>
              <input
                type="number"
                min={35}
                max={220}
                value={demoWeightKg}
                onChange={(e) => setDemoWeightKg(e.target.value)}
                className="exec-input mt-1 w-full px-3 py-2 text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="block font-semibold text-[var(--text)]">مستوى الصلاة *</label>
              <select
                value={demoPrayerLevel}
                onChange={(e) => setDemoPrayerLevel(e.target.value as PrayerLevelCode)}
                className="exec-input mt-1 w-full px-3 py-2 text-xs"
              >
                {PRAYER_LEVEL_CODES.map((code) => (
                  <option key={code} value={code}>
                    {PRAYER_LEVEL_LOOKUPS[code].ar}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Marriage Timeline, Education & Occupation */}
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="block font-semibold text-[var(--text)]">المدة المتوقعة للزواج</label>
              <select
                value={demoTimeline}
                onChange={(e) => setDemoTimeline(e.target.value as MarriageTimelineCode)}
                className="exec-input mt-1 w-full px-3 py-2 text-xs"
              >
                {MARRIAGE_TIMELINE_CODES.map((code) => (
                  <option key={code} value={code}>
                    {MARRIAGE_TIMELINE_LOOKUPS[code].ar}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold text-[var(--text)]">المؤهل العلمي</label>
              <input
                type="text"
                value={demoEducation}
                onChange={(e) => setDemoEducation(e.target.value)}
                placeholder="مثال: بكالوريوس هندسة"
                className="exec-input mt-1 w-full px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block font-semibold text-[var(--text)]">المهنة</label>
              <input
                type="text"
                value={demoOccupation}
                onChange={(e) => setDemoOccupation(e.target.value)}
                placeholder="مثال: طبيبة / مهندس"
                className="exec-input mt-1 w-full px-3 py-2 text-xs"
              />
            </div>
          </div>

          {/* Bio & Optional Photo Upload */}
          <div className="grid gap-3 md:grid-cols-2">
            <div>
              <label className="block font-semibold text-[var(--text)]">النبذة التعريفية</label>
              <textarea
                rows={3}
                value={demoBio}
                onChange={(e) => setDemoBio(e.target.value)}
                placeholder="نبذة محترمة تعبّر عن الشخصية والقيم وتطلعات الزواج..."
                className="exec-input mt-1 w-full px-3 py-2 text-xs"
              />
            </div>
            <div className="space-y-2">
              <label className="block font-semibold text-[var(--text)]">
                صورة العضو (اختيارية — يُولَّد بورتريه نظيف تلقائياً عند تركها فارغة)
              </label>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => setDemoPhotoFile(e.target.files?.[0] ?? null)}
                className="exec-input w-full px-3 py-2 text-xs"
              />
              <div className="flex flex-wrap gap-4 pt-1">
                <label className="flex cursor-pointer items-center gap-2 text-[var(--text)]">
                  <input
                    type="checkbox"
                    checked={demoSelfieVerified}
                    onChange={(e) => setDemoSelfieVerified(e.target.checked)}
                    className="h-4 w-4"
                  />
                  <span>موثّق بالسيلفي الحي</span>
                </label>
                <label className="flex cursor-pointer items-center gap-2 text-[var(--text)]">
                  <input
                    type="checkbox"
                    checked={demoIdVerified}
                    onChange={(e) => setDemoIdVerified(e.target.checked)}
                    className="h-4 w-4"
                  />
                  <span>موثّق بالهوية الرسمية</span>
                </label>
              </div>
            </div>
          </div>

          {/* Interests Multi-Select */}
          <div>
            <label className="mb-1.5 block font-semibold text-[var(--text)]">
              الاهتمامات ({demoInterests.length}/8)
            </label>
            <div className="flex flex-wrap gap-1.5">
              {INTEREST_CODES.map((code) => {
                const active = demoInterests.includes(code);
                return (
                  <button
                    key={code}
                    type="button"
                    onClick={() => handleToggleDemoInterest(code)}
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                      active
                        ? 'border-[var(--brand)] bg-[var(--brand)] text-white'
                        : 'border-[var(--border-strong)] bg-[var(--surface)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {INTEREST_LOOKUPS[code].label.ar}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-[var(--border)] pt-4">
            <button
              type="button"
              disabled={demoSaving}
              onClick={() => setDemoModalOpen(false)}
              className="exec-btn-secondary px-4 py-2 text-xs"
            >
              إلغاء
            </button>
            <button
              type="button"
              disabled={demoSaving}
              onClick={() => void handleCreateDemoUser()}
              className="exec-btn-primary px-5 py-2 text-xs"
            >
              {demoSaving ? 'جاري الإنشاء والمعالجة...' : 'إنشاء العضو التجريبي'}
            </button>
          </div>
        </div>
      </ModalShell>

      {/* Seed Demo Batch Modal (super_admin only) */}
      <ModalShell
        open={batchModalOpen}
        title="توليد دفعة تجريبية سريعة لشاشة «اكتشف»"
        subtitle="يولّد شباباً وفتيات تجريبيين بأسماء عربية طبيعية موزّعين على محافظات الدولة وبصور معالجة تلقائياً"
        onClose={() => !batchSeeding && setBatchModalOpen(false)}
        maxWidth="max-w-md"
      >
        <div className="space-y-4 text-xs">
          <div>
            <label className="block font-semibold text-[var(--text)]">الدولة المستهدفة</label>
            <select
              value={batchCountry}
              onChange={(e) => setBatchCountry(e.target.value as CountryCode)}
              className="exec-input mt-1 w-full px-3 py-2 text-xs"
            >
              {COUNTRY_CODES.map((c) => (
                <option key={c} value={c}>
                  {COUNTRY_LOOKUPS[c].flag} {COUNTRY_LOOKUPS[c].name.ar}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-semibold text-[var(--text)]">
              عدد الأعضاء لكل جنس (1–10)
            </label>
            <input
              type="number"
              min={1}
              max={10}
              value={batchCountPerGender}
              onChange={(e) =>
                setBatchCountPerGender(Math.max(1, Math.min(10, Number(e.target.value) || 1)))
              }
              className="exec-input mt-1 w-full px-3 py-2 text-xs tabular-nums"
            />
            <p className="mt-1.5 text-[11px] text-[var(--text-muted)]">
              سيتم إنشاء <strong>{batchCountPerGender * 2}</strong> حساباً تجريبياً (
              {batchCountPerGender} شباب + {batchCountPerGender} فتيات) مع صور معالجة عبر Sharp.
            </p>
          </div>
          <div className="flex items-center justify-end gap-2.5 border-t border-[var(--border)] pt-3">
            <button
              type="button"
              disabled={batchSeeding}
              onClick={() => setBatchModalOpen(false)}
              className="exec-btn-secondary px-4 py-2 text-xs"
            >
              إلغاء
            </button>
            <button
              type="button"
              disabled={batchSeeding}
              onClick={() => void handleSeedDemoBatch()}
              className="exec-btn-accent px-5 py-2 text-xs"
            >
              {batchSeeding ? 'جاري التوليد...' : `توليد ${batchCountPerGender * 2} حساباً`}
            </button>
          </div>
        </div>
      </ModalShell>

      {/* Double-Confirmation Purge All Demo Users Modal (super_admin only) */}
      <ConfirmModal
        open={purgeDemoOpen}
        title="تأكيد مسح كل الحسابات التجريبية (Demo)"
        description="سيتم حذف جميع الحسابات الموسومة بـ (isDemo = true) نهائياً مع صورها وملفاتها المرتبطة وتوثيق العملية في سجل التدقيق. لن يتم المساس بأي حساب مستخدم حقيقي مطلقاً."
        confirmLabel="مسح كل التجريبيين الآن"
        danger
        loading={purgingDemo}
        requireCheckboxLabel="أؤكد أنني أرغب في حذف جميع الحسابات التجريبية (Demo) فقط تجهيزاً للإطلاق."
        requireReason={{
          label: 'تأكيد السبب قبل المسح (إلزامي)',
          placeholder: 'مثال: تنظيف البيئة قبل الإطلاق الرسمي...',
          minLength: 5,
        }}
        onCancel={() => setPurgeDemoOpen(false)}
        onConfirm={() => handlePurgeDemoUsers()}
      />
    </div>
  );
}
