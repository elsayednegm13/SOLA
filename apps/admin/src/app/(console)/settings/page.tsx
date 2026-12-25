'use client';

import {
  ADMIN_PERMISSION_CODES,
  ADMIN_PERMISSION_GROUP_LOOKUPS,
  ADMIN_PERMISSION_GROUPS,
  ADMIN_PERMISSION_LOOKUPS,
  ADMIN_ROLES,
  ADMIN_ROLE_LOOKUPS,
  COUNTRY_CODES,
  COUNTRY_LOOKUPS,
  DEFAULT_ROLE_PERMISSIONS,
  GENDER_LOOKUPS,
  type AdminPermissionCode,
  type AdminRole,
  type CountryCode,
  type Gender,
} from '@sola/shared';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useAdminSession } from '@/components/AdminSessionContext';
import { DataTableSkeleton, SettingsControlSkeleton } from '@/components/AdminSkeletons';
import { ConfirmModal } from '@/components/ConfirmModal';
import {
  ExecutiveInput,
  ExecutiveSearchSelect,
  ExecutiveSegmentedControl,
  ExecutiveSwitch,
} from '@/components/FormControls';
import { IntegrationsSettingsTab } from '@/components/settings/IntegrationsSettingsTab';
import { useToast } from '@/components/ToastProvider';
import {
  Badge,
  EmptyState,
  ErrorBanner,
  ModalShell,
  PageHeader,
  PaginationBar,
} from '@/components/UiPrimitives';
import { adminApi, formatDateAr, StaffPermissionsAdminApi } from '@/lib/admin-api';
import { useSavedFeedback } from '@/lib/useSavedFeedback';
import type { AuditLogsResponse, RemoteConfigItem, StaffItem } from '@/lib/types';

type SettingsTab = 'remote' | 'staff' | 'audit' | 'integrations';

function ToggleSwitch({
  checked,
  disabled,
  onChange,
  label,
}: {
  checked: boolean;
  disabled?: boolean;
  onChange: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={onChange}
      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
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
  );
}

export default function SettingsPage() {
  const currentAdmin = useAdminSession();
  const { pushToast } = useToast();
  const { markSaved, isSaved } = useSavedFeedback();
  const [tab, setTab] = useState<SettingsTab>('remote');

  const [configs, setConfigs] = useState<RemoteConfigItem[]>([]);
  const [staff, setStaff] = useState<StaffItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogsResponse | null>(null);
  const [expandedAuditId, setExpandedAuditId] = useState<string | null>(null);

  const [auditAdminId, setAuditAdminId] = useState('');
  const [auditAction, setAuditAction] = useState('');
  const [auditTargetType, setAuditTargetType] = useState('');
  const [auditPage, setAuditPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Remote config structured state (3 Executive Sections)
  const [rcState, setRcState] = useState({
    require_icebreaker_before_chat: true,
    free_daily_likes_limit: 5,
    active_chat_cap: 3,
    play_store_review_safe_mode: true,
    maintenance_mode: false,
    enabled_countries: [...COUNTRY_CODES] as CountryCode[],
    min_ios_version: '1.0.0',
    min_android_version: '1.0.0',
  });
  const [maintenanceConfirmOpen, setMaintenanceConfirmOpen] = useState(false);
  const [disableSafeModeConfirmOpen, setDisableSafeModeConfirmOpen] = useState(false);
  const [savingKey, setSavingKey] = useState<string | null>(null);

  // Staff modal
  const [staffModalOpen, setStaffModalOpen] = useState(false);
  const [editingStaff, setEditingStaff] = useState<StaffItem | null>(null);
  const [staffForm, setStaffForm] = useState({
    email: '',
    password: '',
    fullName: '',
    role: 'female_moderator' as AdminRole,
    gender: 'female' as Gender,
    isActive: true,
  });
  const [savingStaff, setSavingStaff] = useState(false);

  // Phase 11: Direct Permissions Matrix Modal & Permanent Staff Delete
  const [permModalStaff, setPermModalStaff] = useState<StaffItem | null>(null);
  const [permRole, setPermRole] = useState<AdminRole>('support_agent');
  const [permGender, setPermGender] = useState<Gender>('male');
  const [permEffectiveSet, setPermEffectiveSet] = useState<Set<AdminPermissionCode>>(new Set());
  const [permReason, setPermReason] = useState('');
  const [savingPerms, setSavingPerms] = useState(false);

  const [deleteStaffTarget, setDeleteStaffTarget] = useState<StaffItem | null>(null);
  const [deletingStaff, setDeletingStaff] = useState(false);

  const loadData = useCallback(
    async (silent = false) => {
      if (tab === 'integrations') {
        if (!silent) setLoading(false);
        return;
      }
      if (!silent) setLoading(true);
      setError(null);
      try {
        if (tab === 'remote') {
          const res = await adminApi<{ configs: RemoteConfigItem[] }>('/remote-config');
          setConfigs(res.configs);
          const map = new Map(res.configs.map((c) => [c.key, c.valueJson]));
          setRcState({
            require_icebreaker_before_chat: map.has('require_icebreaker_before_chat')
              ? Boolean(map.get('require_icebreaker_before_chat'))
              : true,
            free_daily_likes_limit: Number(map.get('free_daily_likes_limit') ?? 5),
            active_chat_cap: Number(map.get('active_chat_cap') ?? 3),
            play_store_review_safe_mode: map.has('play_store_review_safe_mode')
              ? Boolean(map.get('play_store_review_safe_mode'))
              : true,
            maintenance_mode: Boolean(map.get('maintenance_mode') ?? false),
            enabled_countries: Array.isArray(map.get('enabled_countries'))
              ? (map.get('enabled_countries') as CountryCode[])
              : [...COUNTRY_CODES],
            min_ios_version: String(map.get('min_ios_version') ?? '1.0.0'),
            min_android_version: String(map.get('min_android_version') ?? '1.0.0'),
          });
        } else if (tab === 'staff') {
          const res = await adminApi<{ staff: StaffItem[] }>('/staff');
          setStaff(res.staff);
        } else {
          const qs = new URLSearchParams({ page: String(auditPage), limit: '20' });
          if (auditAdminId) qs.set('adminUserId', auditAdminId);
          if (auditAction.trim()) qs.set('action', auditAction.trim());
          if (auditTargetType.trim()) qs.set('targetType', auditTargetType.trim());
          const [logsRes, staffRes] = await Promise.all([
            adminApi<AuditLogsResponse>(`/audit-logs?${qs.toString()}`),
            adminApi<{ staff: StaffItem[] }>('/staff'),
          ]);
          setAuditLogs(logsRes);
          setStaff(staffRes.staff);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'تعذّر تحميل إعدادات النظام.');
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [tab, auditAdminId, auditAction, auditTargetType, auditPage]
  );

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const saveRemoteKey = async (key: string, valueJson: unknown) => {
    setSavingKey(key);
    try {
      await adminApi(`/remote-config/${encodeURIComponent(key)}`, {
        method: 'PATCH',
        json: { valueJson },
      });
      markSaved(key);
      pushToast({
        title: `تم تحديث ${key} لحظياً`,
        description: 'انعكس التغيير فوراً في GET /api/v1/config/bootstrap وسُجل في Audit Log.',
        tone: 'success',
      });
      await loadData(true);
    } catch (err) {
      pushToast({
        title: 'تعذّر حفظ الإعداد',
        description: err instanceof Error ? err.message : '',
        tone: 'error',
      });
    } finally {
      setSavingKey(null);
    }
  };

  const toggleCountry = (code: CountryCode) => {
    setRcState((prev) => {
      const exists = prev.enabled_countries.includes(code);
      const next = exists
        ? prev.enabled_countries.filter((c) => c !== code)
        : [...prev.enabled_countries, code];
      return { ...prev, enabled_countries: next };
    });
  };

  const openCreateStaff = () => {
    setEditingStaff(null);
    setStaffForm({
      email: '',
      password: '',
      fullName: '',
      role: 'female_moderator',
      gender: 'female',
      isActive: true,
    });
    setStaffModalOpen(true);
  };

  const openEditStaff = (member: StaffItem) => {
    setEditingStaff(member);
    setStaffForm({
      email: member.email,
      password: '',
      fullName: member.fullName,
      role: member.role,
      gender: member.gender,
      isActive: member.isActive,
    });
    setStaffModalOpen(true);
  };

  const saveStaff = async (e: FormEvent) => {
    e.preventDefault();
    setSavingStaff(true);
    try {
      if (editingStaff) {
        await adminApi(`/staff/${editingStaff.id}`, {
          method: 'PATCH',
          json: {
            fullName: staffForm.fullName,
            role: staffForm.role,
            isActive: staffForm.isActive,
          },
        });
        pushToast({ title: 'تم تحديث بيانات المشرف', tone: 'success' });
      } else {
        await adminApi('/staff', {
          method: 'POST',
          json: {
            email: staffForm.email,
            password: staffForm.password,
            fullName: staffForm.fullName,
            role: staffForm.role,
            gender: staffForm.gender,
          },
        });
        pushToast({ title: 'تم إنشاء حساب المشرف الجديد', tone: 'success' });
      }
      setStaffModalOpen(false);
      await loadData(true);
    } catch (err) {
      pushToast({
        title: 'تعذّر حفظ بيانات المشرف',
        description: err instanceof Error ? err.message : '',
        tone: 'error',
      });
    } finally {
      setSavingStaff(false);
    }
  };

  const openDirectPermissionsModal = (member: StaffItem) => {
    setPermModalStaff(member);
    setPermRole(member.role);
    setPermGender(member.gender);
    setPermEffectiveSet(new Set(member.effectivePermissions));
    setPermReason('');
  };

  const handlePermRoleChange = (nextRole: AdminRole) => {
    setPermRole(nextRole);
    setPermEffectiveSet(new Set(DEFAULT_ROLE_PERMISSIONS[nextRole]));
  };

  const togglePermCode = (code: AdminPermissionCode) => {
    if (permRole === 'super_admin') return;
    setPermEffectiveSet((prev) => {
      const next = new Set(prev);
      if (next.has(code)) next.delete(code);
      else next.add(code);
      return next;
    });
  };

  const saveDirectPermissions = async (e: FormEvent) => {
    e.preventDefault();
    if (!permModalStaff) return;
    setSavingPerms(true);
    try {
      const defaults = new Set<AdminPermissionCode>(DEFAULT_ROLE_PERMISSIONS[permRole]);
      const directPermissions: AdminPermissionCode[] =
        permRole === 'super_admin'
          ? []
          : ADMIN_PERMISSION_CODES.filter((c) => permEffectiveSet.has(c) && !defaults.has(c));
      const revokedPermissions: AdminPermissionCode[] =
        permRole === 'super_admin'
          ? []
          : ADMIN_PERMISSION_CODES.filter((c) => defaults.has(c) && !permEffectiveSet.has(c));

      await StaffPermissionsAdminApi.updatePermissions(permModalStaff.id, {
        role: permRole,
        gender: permGender,
        directPermissions,
        revokedPermissions,
        reason: permReason.trim(),
      });
      pushToast({
        title: `تم تحديث صلاحيات «${permModalStaff.fullName}» لحظياً`,
        description: 'سرت الصلاحيات الجديدة فوراً على الـ API ولوحة التحكم وتوثّقت في Audit Log.',
        tone: 'success',
      });
      setPermModalStaff(null);
      await loadData(true);
    } catch (err) {
      pushToast({
        title: 'تعذّر تحديث الصلاحيات المباشرة',
        description: err instanceof Error ? err.message : '',
        tone: 'error',
      });
    } finally {
      setSavingPerms(false);
    }
  };

  const handleConfirmDeleteStaff = async (reason?: string) => {
    if (!deleteStaffTarget || !reason) return;
    setDeletingStaff(true);
    try {
      await StaffPermissionsAdminApi.deleteStaff(deleteStaffTarget.id, reason);
      pushToast({
        title: `تم حذف المشرف «${deleteStaffTarget.fullName}» نهائياً`,
        description: 'تم إبطال جلساته وحفظ سجلات التدقيق التاريخية بنظافة.',
        tone: 'warning',
      });
      setDeleteStaffTarget(null);
      await loadData(true);
    } catch (err) {
      pushToast({
        title: 'تعذّر حذف المشرف نهائياً',
        description: err instanceof Error ? err.message : '',
        tone: 'error',
      });
    } finally {
      setDeletingStaff(false);
    }
  };

  const activeSuperAdminCount = staff.filter(
    (s) => s.role === 'super_admin' && s.isActive
  ).length;

  return (
    <div>
      <PageHeader
        title="مركز التحكم والإعدادات التنفيذية"
        subtitle="التحكم الحي بسلوك التطابق (Tinder vs Icebreaker)، أمان المتاجر، الإصدارات، الطاقم، وسجل التدقيق (super_admin فقط)"
        action={
          tab === 'staff' ? (
            <button
              type="button"
              onClick={openCreateStaff}
              className="exec-btn-primary px-4 py-2 text-xs"
            >
              + إضافة مشرف جديد
            </button>
          ) : undefined
        }
      />

      {/* Executive Segmented Tabs */}
      <div className="mb-6">
        <ExecutiveSegmentedControl<SettingsTab>
          value={tab}
          onChange={setTab}
          options={[
            { value: 'remote', label: 'التحكم عن بُعد (Remote Config)' },
            { value: 'staff', label: 'طاقم الإدارة والصلاحيات (Staff)', badge: staff.length || undefined },
            ...(currentAdmin.role === 'super_admin'
              ? [{ value: 'integrations' as const, label: 'التكاملات والهوية (WhatsApp • Resend • Favicon)' }]
              : []),
            { value: 'audit', label: 'سجل التدقيق (Immutable Audit Logs)' },
          ]}
        />
      </div>

      {tab === 'integrations' && currentAdmin.role === 'super_admin' ? (
        <IntegrationsSettingsTab />
      ) : null}

      {tab !== 'integrations' && error ? (
        <ErrorBanner message={error} onRetry={() => void loadData()} />
      ) : null}

      {tab === 'integrations' ? null : loading ? (
        tab === 'remote' ? (
          <SettingsControlSkeleton />
        ) : (
          <DataTableSkeleton columns={tab === 'staff' ? 6 : 4} rows={6} />
        )
      ) : tab === 'remote' ? (
        <div className="space-y-6">
          {/* SECTION 1: Matching & Experience Rules (Tinder vs Icebreaker) */}
          <section className="exec-card p-6">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-4">
              <div>
                <h2 className="text-base font-bold text-[var(--text)]">
                  القسم 1 — قواعد التجربة والتطابق (Tinder vs Icebreaker)
                </h2>
                <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                  تحكّم فوري بمسار التطابق المتبادل وحدود الاستخدام اليومي بدون تحديث التطبيق
                </p>
              </div>
              <Badge tone="brand">تأثير فوري</Badge>
            </div>

            <div className="space-y-4">
              {/* require_icebreaker_before_chat Toggle Card */}
              <div className="exec-subtle flex flex-wrap items-start justify-between gap-4 p-4">
                <div className="max-w-2xl">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-bold text-[var(--text)]">
                      إلزام خزنة سؤال البداية قبل المحادثة
                    </h3>
                    <code
                      dir="ltr"
                      className="rounded bg-[var(--code-bg)] px-2 py-0.5 font-mono text-[11px] text-[var(--accent-text)]"
                    >
                      require_icebreaker_before_chat
                    </code>
                    <Badge tone={rcState.require_icebreaker_before_chat ? 'info' : 'emerald'}>
                      {rcState.require_icebreaker_before_chat
                        ? 'خزنة البداية أولاً'
                        : 'محادثة فورية مثل Tinder'}
                    </Badge>
                    {isSaved('require_icebreaker_before_chat') ? (
                      <Badge tone="emerald">تم الحفظ ✓</Badge>
                    ) : null}
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                    عند التفعيل يمر التطابق بخزنة سؤال البداية أولاً؛ وعند التعطيل تفتح المحادثة
                    فوراً مثل Tinder بمجرد حدوث التطابق المتبادل.
                  </p>
                </div>
                <ToggleSwitch
                  checked={rcState.require_icebreaker_before_chat}
                  disabled={savingKey === 'require_icebreaker_before_chat'}
                  label="تبديل إلزام خزنة سؤال البداية"
                  onChange={() =>
                    void saveRemoteKey(
                      'require_icebreaker_before_chat',
                      !rcState.require_icebreaker_before_chat
                    )
                  }
                />
              </div>

              {/* Numeric Limits */}
              <div className="grid gap-4 md:grid-cols-2">
                <div className="exec-subtle flex flex-wrap items-end justify-between gap-3 p-4">
                  <div>
                    <label className="block text-xs font-bold text-[var(--text)]">
                      الإعجابات اليومية للباقة المجانية
                    </label>
                    <div className="mt-0.5 font-mono text-[11px] text-[var(--text-muted)]" dir="ltr">
                      free_daily_likes_limit
                    </div>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={rcState.free_daily_likes_limit}
                      onChange={(e) =>
                        setRcState({ ...rcState, free_daily_likes_limit: Number(e.target.value) })
                      }
                      className="exec-input mt-2 w-32 px-3 py-2 text-sm font-bold tabular-nums"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={savingKey === 'free_daily_likes_limit'}
                    onClick={() =>
                      void saveRemoteKey('free_daily_likes_limit', rcState.free_daily_likes_limit)
                    }
                    className={
                      isSaved('free_daily_likes_limit')
                        ? 'exec-btn-success px-4 py-2 text-xs'
                        : 'exec-btn-accent px-4 py-2 text-xs'
                    }
                  >
                    {savingKey === 'free_daily_likes_limit'
                      ? 'جاري الحفظ...'
                      : isSaved('free_daily_likes_limit')
                        ? 'تم الحفظ ✓'
                        : 'حفظ الحد'}
                  </button>
                </div>

                <div className="exec-subtle flex flex-wrap items-end justify-between gap-3 p-4">
                  <div>
                    <label className="block text-xs font-bold text-[var(--text)]">
                      سقف المحادثات النشطة المتزامنة
                    </label>
                    <div className="mt-0.5 font-mono text-[11px] text-[var(--text-muted)]" dir="ltr">
                      active_chat_cap
                    </div>
                    <input
                      type="number"
                      min={1}
                      max={25}
                      value={rcState.active_chat_cap}
                      onChange={(e) =>
                        setRcState({ ...rcState, active_chat_cap: Number(e.target.value) })
                      }
                      className="exec-input mt-2 w-32 px-3 py-2 text-sm font-bold tabular-nums"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={savingKey === 'active_chat_cap'}
                    onClick={() => void saveRemoteKey('active_chat_cap', rcState.active_chat_cap)}
                    className={
                      isSaved('active_chat_cap')
                        ? 'exec-btn-success px-4 py-2 text-xs'
                        : 'exec-btn-accent px-4 py-2 text-xs'
                    }
                  >
                    {savingKey === 'active_chat_cap'
                      ? 'جاري الحفظ...'
                      : isSaved('active_chat_cap')
                        ? 'تم الحفظ ✓'
                        : 'حفظ السقف'}
                  </button>
                </div>
              </div>
            </div>
          </section>

          {/* SECTION 2: Store Safety, Countries & Operations */}
          <section className="exec-card p-6">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-4">
              <div>
                <h2 className="text-base font-bold text-[var(--text)]">
                  القسم 2 — أمان المتاجر والدول والتشغيل
                </h2>
                <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                  حماية الامتثال لسياسات Google Play وApp Store، وضع الصيانة، ونطاق الدول المفعّلة
                </p>
              </div>
              <Badge tone="amber">إعدادات تشغيلية حساسة</Badge>
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
              {/* Play Store / App Store Review Safe Mode */}
              <div
                className="flex flex-col justify-between gap-4 rounded-xl border p-4"
                style={
                  rcState.play_store_review_safe_mode
                    ? { borderColor: 'var(--ok-border)', backgroundColor: 'var(--ok-bg)' }
                    : { borderColor: 'var(--warn-border)', backgroundColor: 'var(--warn-bg)' }
                }
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-[var(--text)]">
                      وضع أمان مراجعة المتاجر
                    </h3>
                    <Badge tone={rcState.play_store_review_safe_mode ? 'emerald' : 'amber'}>
                      {rcState.play_store_review_safe_mode ? 'مفعّل ✓' : 'معطّل'}
                    </Badge>
                  </div>
                  <code
                    dir="ltr"
                    className="mt-1 inline-block font-mono text-[11px] text-[var(--text-muted)]"
                  >
                    play_store_review_safe_mode
                  </code>
                  <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                    عند التفعيل تُخفى قنوات الدفع الخارجية والتحويل اليدوي تلقائياً على Android/iOS
                    وتبقى متاجر Google Play / App Store فقط لضمان قبول التطبيق في المراجعة.
                  </p>
                </div>
                <div>
                  <button
                    type="button"
                    disabled={savingKey === 'play_store_review_safe_mode'}
                    onClick={() =>
                      rcState.play_store_review_safe_mode
                        ? setDisableSafeModeConfirmOpen(true)
                        : void saveRemoteKey('play_store_review_safe_mode', true)
                    }
                    className={
                      rcState.play_store_review_safe_mode
                        ? 'exec-btn-secondary px-4 py-2 text-xs'
                        : 'exec-btn-success px-4 py-2 text-xs'
                    }
                  >
                    {rcState.play_store_review_safe_mode
                      ? 'تعطيل وضع المراجعة (مع تأكيد مزدوج)'
                      : 'تفعيل وضع أمان المتاجر'}
                  </button>
                </div>
              </div>

              {/* Maintenance Mode */}
              <div
                className="flex flex-col justify-between gap-4 rounded-xl border p-4"
                style={
                  rcState.maintenance_mode
                    ? { borderColor: 'var(--danger-border)', backgroundColor: 'var(--danger-bg)' }
                    : { borderColor: 'var(--border)', backgroundColor: 'var(--surface-subtle)' }
                }
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-[var(--text)]">وضع الصيانة العام</h3>
                    <Badge tone={rcState.maintenance_mode ? 'rose' : 'emerald'}>
                      {rcState.maintenance_mode ? 'الصيانة مفعّلة' : 'التطبيق يعمل'}
                    </Badge>
                  </div>
                  <code
                    dir="ltr"
                    className="mt-1 inline-block font-mono text-[11px] text-[var(--text-muted)]"
                  >
                    maintenance_mode
                  </code>
                  <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                    عند تفعيل الصيانة يتوقف دخول الأعضاء في تطبيق الموبايل وتظهر شاشة صيانة رسمية
                    حتى إنهاء الصيانة من هنا.
                  </p>
                </div>
                <div>
                  <button
                    type="button"
                    disabled={savingKey === 'maintenance_mode'}
                    onClick={() =>
                      rcState.maintenance_mode
                        ? void saveRemoteKey('maintenance_mode', false)
                        : setMaintenanceConfirmOpen(true)
                    }
                    className={
                      rcState.maintenance_mode
                        ? 'exec-btn-success px-4 py-2 text-xs'
                        : 'exec-btn-danger px-4 py-2 text-xs'
                    }
                  >
                    {rcState.maintenance_mode
                      ? 'إنهاء الصيانة وتشغيل التطبيق'
                      : 'تفعيل وضع الصيانة العام'}
                  </button>
                </div>
              </div>
            </div>

            {/* Interactive Country Chips */}
            <div className="exec-subtle mt-4 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-[var(--text)]">
                    الدول المفعّلة في المنصة (enabled_countries)
                  </h3>
                  <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                    اختر الدول المتاحة للتسجيل والباقات ثم احفظ القائمة
                  </p>
                </div>
                <button
                  type="button"
                  disabled={savingKey === 'enabled_countries' || rcState.enabled_countries.length === 0}
                  onClick={() => void saveRemoteKey('enabled_countries', rcState.enabled_countries)}
                  className={
                    isSaved('enabled_countries')
                      ? 'exec-btn-success px-4 py-2 text-xs'
                      : 'exec-btn-accent px-4 py-2 text-xs'
                  }
                >
                  {savingKey === 'enabled_countries'
                    ? 'جاري الحفظ...'
                    : isSaved('enabled_countries')
                      ? 'تم الحفظ ✓'
                      : 'حفظ قائمة الدول'}
                </button>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {COUNTRY_CODES.map((code) => {
                  const active = rcState.enabled_countries.includes(code);
                  return (
                    <button
                      key={code}
                      type="button"
                      onClick={() => toggleCountry(code)}
                      className="inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition"
                      style={
                        active
                          ? {
                              borderColor: 'var(--brand-border)',
                              backgroundColor: 'var(--brand-soft)',
                              color: 'var(--brand-text)',
                            }
                          : {
                              borderColor: 'var(--border)',
                              backgroundColor: 'var(--surface)',
                              color: 'var(--text-muted)',
                            }
                      }
                    >
                      <span>{COUNTRY_LOOKUPS[code].flag}</span>
                      <span>{COUNTRY_LOOKUPS[code].name.ar}</span>
                      <span>{active ? '✓' : '+'}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* SECTION 3: Mobile App Versions (Force Update) */}
          <section className="exec-card p-6">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-4">
              <div>
                <h2 className="text-base font-bold text-[var(--text)]">
                  القسم 3 — إصدارات تطبيق الموبايل (Force Update)
                </h2>
                <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                  الحد الأدنى الإلزامي لإصدارات Android وiOS (إجمالي المفاتيح المخزنة: {configs.length})
                </p>
              </div>
              <Badge tone="neutral">SemVer</Badge>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div className="exec-subtle flex flex-wrap items-end justify-between gap-3 p-4">
                <div>
                  <label className="block text-xs font-bold text-[var(--text)]">
                    أدنى إصدار Android (min_android_version)
                  </label>
                  <input
                    dir="ltr"
                    value={rcState.min_android_version}
                    onChange={(e) => setRcState({ ...rcState, min_android_version: e.target.value })}
                    className="exec-input mt-2 w-40 px-3 py-2 font-mono text-sm"
                  />
                </div>
                <button
                  type="button"
                  disabled={savingKey === 'min_android_version'}
                  onClick={() =>
                    void saveRemoteKey('min_android_version', rcState.min_android_version)
                  }
                  className={
                    isSaved('min_android_version')
                      ? 'exec-btn-success px-4 py-2 text-xs'
                      : 'exec-btn-accent px-4 py-2 text-xs'
                  }
                >
                  {savingKey === 'min_android_version'
                    ? 'جاري الحفظ...'
                    : isSaved('min_android_version')
                      ? 'تم الحفظ ✓'
                      : 'تحديث Android'}
                </button>
              </div>

              <div className="exec-subtle flex flex-wrap items-end justify-between gap-3 p-4">
                <div>
                  <label className="block text-xs font-bold text-[var(--text)]">
                    أدنى إصدار iOS (min_ios_version)
                  </label>
                  <input
                    dir="ltr"
                    value={rcState.min_ios_version}
                    onChange={(e) => setRcState({ ...rcState, min_ios_version: e.target.value })}
                    className="exec-input mt-2 w-40 px-3 py-2 font-mono text-sm"
                  />
                </div>
                <button
                  type="button"
                  disabled={savingKey === 'min_ios_version'}
                  onClick={() => void saveRemoteKey('min_ios_version', rcState.min_ios_version)}
                  className={
                    isSaved('min_ios_version')
                      ? 'exec-btn-success px-4 py-2 text-xs'
                      : 'exec-btn-accent px-4 py-2 text-xs'
                  }
                >
                  {savingKey === 'min_ios_version'
                    ? 'جاري الحفظ...'
                    : isSaved('min_ios_version')
                      ? 'تم الحفظ ✓'
                      : 'تحديث iOS'}
                </button>
              </div>
            </div>
          </section>
        </div>
      ) : tab === 'staff' ? (
        <div className="exec-table-wrap">
          <table className="min-w-full text-right text-xs tabular-nums">
            <thead className="exec-thead">
              <tr>
                <th className="px-4 py-3 font-semibold">المشرف</th>
                <th className="px-4 py-3 font-semibold">الدور والصلاحيات المباشرة</th>
                <th className="px-4 py-3 font-semibold">الجنس (نطاق العزل)</th>
                <th className="px-4 py-3 font-semibold">الحالة</th>
                <th className="px-4 py-3 font-semibold">آخر دخول</th>
                <th className="px-4 py-3 font-semibold">التحكم</th>
              </tr>
            </thead>
            <tbody className="exec-tbody">
              {staff.map((m) => {
                const isSelf = m.id === currentAdmin.id;
                const isLastSuper = m.role === 'super_admin' && m.isActive && activeSuperAdminCount <= 1;
                const disableDelete = isSelf || isLastSuper;
                return (
                  <tr key={m.id}>
                    <td className="px-4 py-3.5">
                      <div className="flex flex-wrap items-center gap-1.5 font-semibold text-[var(--text)]">
                        <span>{m.fullName}</span>
                        {isSelf ? <Badge tone="accent">أنت</Badge> : null}
                        {m.linkedUserId ? <Badge tone="info">مرقّى من التطبيق</Badge> : null}
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)]" dir="ltr">
                        {m.email}
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="font-semibold text-[var(--text)]">
                        {ADMIN_ROLE_LOOKUPS[m.role]?.ar}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-1">
                        <Badge tone="neutral">{m.effectivePermissions.length} صلاحية مفعّلة</Badge>
                        {m.directPermissions.map((code) => (
                          <Badge key={`+${code}`} tone="emerald">
                            + {ADMIN_PERMISSION_LOOKUPS[code]?.label.ar ?? code}
                          </Badge>
                        ))}
                        {m.revokedPermissions.map((code) => (
                          <Badge key={`-${code}`} tone="rose">
                            - {ADMIN_PERMISSION_LOOKUPS[code]?.label.ar ?? code}
                          </Badge>
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <Badge tone={m.gender === 'female' ? 'brand' : 'info'}>
                        {m.gender === 'female' ? 'أنثى (طابور الفتيات)' : GENDER_LOOKUPS[m.gender].ar}
                      </Badge>
                    </td>
                    <td className="px-4 py-3.5">
                      <Badge tone={m.isActive ? 'emerald' : 'rose'}>
                        {m.isActive ? 'نشط' : 'معطّل'}
                      </Badge>
                    </td>
                    <td className="px-4 py-3.5 text-[var(--text-secondary)]">
                      {formatDateAr(m.lastLoginAt)}
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openDirectPermissionsModal(m)}
                          className="exec-btn-accent px-2.5 py-1.5 text-xs"
                        >
                          الصلاحيات المباشرة
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditStaff(m)}
                          className="exec-btn-secondary px-2.5 py-1.5 text-xs"
                        >
                          تعديل
                        </button>
                        <button
                          type="button"
                          disabled={disableDelete}
                          title={
                            isSelf
                              ? 'لا يمكنك حذف حسابك الشخصي'
                              : isLastSuper
                                ? 'لا يمكن حذف آخر مدير عام نشط'
                                : 'حذف المشرف نهائياً'
                          }
                          onClick={() => setDeleteStaffTarget(m)}
                          className="exec-btn-danger px-2.5 py-1.5 text-xs"
                        >
                          حذف نهائي
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div>
          <div className="exec-card mb-4 grid gap-3 p-3.5 sm:grid-cols-3">
            <ExecutiveSearchSelect
              value={auditAdminId}
              onChange={(val) => {
                setAuditAdminId(val);
                setAuditPage(1);
              }}
              placeholder="كل المشرفين"
              options={[
                { value: '', label: 'كل المشرفين' },
                ...staff.map((m) => ({
                  value: m.id,
                  label: m.fullName,
                  sublabel: m.email,
                })),
              ]}
            />
            <ExecutiveInput
              dir="ltr"
              value={auditAction}
              onChange={(e) => {
                setAuditAction(e.target.value);
                setAuditPage(1);
              }}
              placeholder="action (e.g. ADMIN_STAFF_PERMISSIONS_UPDATED)"
            />
            <ExecutiveInput
              dir="ltr"
              value={auditTargetType}
              onChange={(e) => {
                setAuditTargetType(e.target.value);
                setAuditPage(1);
              }}
              placeholder="targetType (e.g. admin_user, user, report)"
            />
          </div>

          {!auditLogs || auditLogs.items.length === 0 ? (
            <EmptyState
              title="لا توجد سجلات مطابقة"
              description="سجل التدقيق غير القابل للتعديل فارغ ضمن الفلاتر الحالية."
            />
          ) : (
            <>
              <div className="space-y-2.5">
                {auditLogs.items.map((log) => {
                  const expanded = expandedAuditId === log.id;
                  return (
                    <div key={log.id} className="exec-card p-4 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge tone="accent">{log.action}</Badge>
                          <span className="font-bold text-[var(--text)]">{log.admin.fullName}</span>
                          <span className="text-[var(--text-muted)]" dir="ltr">
                            ({log.admin.email})
                          </span>
                          <span className="text-[var(--text-secondary)]">
                            • {log.targetType}
                            {log.targetId ? `:${log.targetId.slice(0, 12)}` : ''}
                          </span>
                        </div>
                        <div className="flex items-center gap-3 text-[11px] text-[var(--text-muted)] tabular-nums">
                          <span dir="ltr">IP: {log.ipAddress || '—'}</span>
                          <span>{formatDateAr(log.createdAt)}</span>
                          {log.metadataJson ? (
                            <button
                              type="button"
                              onClick={() => setExpandedAuditId(expanded ? null : log.id)}
                              className="exec-btn-secondary px-2.5 py-1 text-[11px]"
                            >
                              {expanded ? 'إخفاء التفاصيل' : 'عرض JSON'}
                            </button>
                          ) : null}
                        </div>
                      </div>
                      {expanded && log.metadataJson ? (
                        <pre
                          dir="ltr"
                          className="mt-3 overflow-x-auto rounded-xl border border-[var(--border)] bg-[var(--code-bg)] p-3 font-mono text-[11px] text-[var(--text)]"
                        >
                          {JSON.stringify(log.metadataJson, null, 2)}
                        </pre>
                      ) : null}
                    </div>
                  );
                })}
              </div>
              <PaginationBar
                page={auditLogs.page}
                limit={auditLogs.limit}
                total={auditLogs.total}
                onPageChange={setAuditPage}
              />
            </>
          )}
        </div>
      )}

      {/* Safe Mode Disable Confirm */}
      <ConfirmModal
        open={disableSafeModeConfirmOpen}
        title="تعطيل وضع أمان مراجعة المتاجر (play_store_review_safe_mode)"
        description="عند تعطيل هذا المفتاح، ستظهر قنوات الدفع الخارجية والتحويل اليدوي التي فعّلت لها خيار Android أو iOS داخل التطبيق. تأكد من إبقائه مفعّلاً أثناء فترات مراجعة Google Play و App Store."
        confirmLabel="تعطيل وضع المراجعة"
        danger
        loading={savingKey === 'play_store_review_safe_mode'}
        requireCheckboxLabel="أدرك تأثير تعطيل وضع المراجعة على ظهور قنوات الدفع في Android/iOS."
        onCancel={() => setDisableSafeModeConfirmOpen(false)}
        onConfirm={async () => {
          await saveRemoteKey('play_store_review_safe_mode', false);
          setDisableSafeModeConfirmOpen(false);
        }}
      />

      {/* Maintenance Mode Double Confirm */}
      <ConfirmModal
        open={maintenanceConfirmOpen}
        title="تفعيل وضع الصيانة العام (maintenance_mode)"
        description="سيؤدي تفعيل وضع الصيانة إلى إيقاف استخدام التطبيق عن جميع المستخدمين حتى يتم تعطيله مجدداً."
        confirmLabel="تفعيل الصيانة الآن"
        danger
        loading={savingKey === 'maintenance_mode'}
        requireCheckboxLabel="أؤكد تفعيل وضع الصيانة العام على جميع تطبيقات سولا."
        onCancel={() => setMaintenanceConfirmOpen(false)}
        onConfirm={async () => {
          await saveRemoteKey('maintenance_mode', true);
          setMaintenanceConfirmOpen(false);
        }}
      />

      {/* Staff Modal */}
      <ModalShell
        open={staffModalOpen}
        title={editingStaff ? `تعديل صلاحية ${editingStaff.fullName}` : 'إضافة مشرف إداري جديد'}
        onClose={() => setStaffModalOpen(false)}
        maxWidth="max-w-lg"
      >
        <form onSubmit={saveStaff} className="space-y-4 text-xs">
          <div>
            <label className="block font-semibold text-[var(--text)]">الاسم الكامل</label>
            <input
              required
              value={staffForm.fullName}
              onChange={(e) => setStaffForm({ ...staffForm, fullName: e.target.value })}
              className="exec-input mt-1 w-full px-3 py-2"
            />
          </div>

          {!editingStaff ? (
            <>
              <div>
                <label className="block font-semibold text-[var(--text)]">البريد المؤسسي</label>
                <input
                  type="email"
                  required
                  dir="ltr"
                  value={staffForm.email}
                  onChange={(e) => setStaffForm({ ...staffForm, email: e.target.value })}
                  className="exec-input mt-1 w-full px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-semibold text-[var(--text)]">
                  كلمة المرور الأولية (10 أحرف فأكثر)
                </label>
                <input
                  type="password"
                  required
                  minLength={10}
                  dir="ltr"
                  value={staffForm.password}
                  onChange={(e) => setStaffForm({ ...staffForm, password: e.target.value })}
                  className="exec-input mt-1 w-full px-3 py-2"
                />
              </div>
            </>
          ) : null}

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block font-semibold text-[var(--text)]">الدور (RBAC Role)</label>
              <select
                value={staffForm.role}
                onChange={(e) => setStaffForm({ ...staffForm, role: e.target.value as AdminRole })}
                className="exec-input mt-1 w-full px-2.5 py-2"
              >
                {ADMIN_ROLES.map((role) => (
                  <option key={role} value={role}>
                    {ADMIN_ROLE_LOOKUPS[role].ar}
                  </option>
                ))}
              </select>
            </div>
            {!editingStaff ? (
              <div>
                <label className="block font-semibold text-[var(--text)]">
                  الجنس (لعزل طابور الفتيات)
                </label>
                <select
                  value={staffForm.gender}
                  onChange={(e) => setStaffForm({ ...staffForm, gender: e.target.value as Gender })}
                  className="exec-input mt-1 w-full px-2.5 py-2"
                >
                  <option value="female">أنثى (صلاحية طابور الفتيات)</option>
                  <option value="male">ذكر (نطاق الذكور فقط)</option>
                </select>
              </div>
            ) : (
              <label className="flex items-center gap-2 self-end pb-2 text-sm text-[var(--text)]">
                <input
                  type="checkbox"
                  checked={staffForm.isActive}
                  onChange={(e) => setStaffForm({ ...staffForm, isActive: e.target.checked })}
                  className="h-4 w-4 accent-[var(--brand)]"
                />
                <span>الحساب نشط</span>
              </label>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setStaffModalOpen(false)}
              className="exec-btn-secondary px-4 py-2 text-xs"
            >
              إلغاء
            </button>
            <button type="submit" disabled={savingStaff} className="exec-btn-primary px-5 py-2 text-xs">
              {savingStaff ? 'جاري الحفظ...' : 'حفظ'}
            </button>
          </div>
        </form>
      </ModalShell>
      {/* Phase 11: Direct Permissions Matrix Modal */}
      <ModalShell
        open={Boolean(permModalStaff)}
        title={`مصفوفة الصلاحيات المباشرة — ${permModalStaff?.fullName ?? ''}`}
        subtitle="يمكنك منح صلاحيات إضافية فوق الدور الأساسي أو سحب صلاحيات محددة (تبقى قاعدة عزل طابور الفتيات للذكور غير قابلة للتجاوز)"
        onClose={() => !savingPerms && setPermModalStaff(null)}
        maxWidth="max-w-3xl"
      >
        {permModalStaff ? (
          <form onSubmit={saveDirectPermissions} className="space-y-4 text-xs">
            <div className="grid gap-3 sm:grid-cols-2">
              <ExecutiveSearchSelect
                label="الدور الأساسي (RBAC Role)"
                searchable={false}
                disabled={permModalStaff.id === currentAdmin.id}
                value={permRole}
                onChange={(val) => handlePermRoleChange(val as AdminRole)}
                options={ADMIN_ROLES.map((r) => ({
                  value: r,
                  label: ADMIN_ROLE_LOOKUPS[r].ar,
                }))}
              />
              <ExecutiveSearchSelect
                label="نطاق الجنس (عزل طابور الفتيات)"
                searchable={false}
                value={permGender}
                onChange={(val) => setPermGender(val as Gender)}
                options={[
                  { value: 'female', label: 'أنثى (صلاحية طابور الفتيات)' },
                  { value: 'male', label: 'ذكر (نطاق الذكور فقط)' },
                ]}
              />
            </div>

            {permRole === 'super_admin' ? (
              <div
                className="rounded-xl border p-3.5 text-xs"
                style={{
                  borderColor: 'var(--info-border)',
                  backgroundColor: 'var(--info-bg)',
                  color: 'var(--info-text)',
                }}
              >
                حساب <strong>المدير العام (super_admin)</strong> يمتلك جميع الصلاحيات الـ 13
                بشكل كامل ودائم.
              </div>
            ) : (
              <div className="grid gap-3 md:grid-cols-2">
                {ADMIN_PERMISSION_GROUPS.map((grp) => {
                  const groupPerms = ADMIN_PERMISSION_CODES.filter(
                    (c) => ADMIN_PERMISSION_LOOKUPS[c].group === grp
                  );
                  if (groupPerms.length === 0) return null;
                  const defaults = DEFAULT_ROLE_PERMISSIONS[permRole];
                  return (
                    <div
                      key={grp}
                      className="space-y-3 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-3.5"
                    >
                      <div className="border-b border-[var(--border)] pb-2 text-xs font-bold text-[var(--text)]">
                        {ADMIN_PERMISSION_GROUP_LOOKUPS[grp].ar}
                      </div>
                      {groupPerms.map((code) => {
                        const lookup = ADMIN_PERMISSION_LOOKUPS[code];
                        const active = permEffectiveSet.has(code);
                        const isRoleDefault = defaults.includes(code);
                        const tag =
                          active && !isRoleDefault
                            ? 'ممنوحة مباشرة (+)'
                            : !active && isRoleDefault
                              ? 'مسحوبة من الدور (-)'
                              : isRoleDefault
                                ? 'افتراضية بالدور'
                                : undefined;
                        return (
                          <ExecutiveSwitch
                            key={code}
                            checked={active}
                            label={lookup.label.ar}
                            description={tag ? `${tag} • ${lookup.description.ar}` : lookup.description.ar}
                            onChange={() => togglePermCode(code)}
                          />
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            )}

            <ExecutiveInput
              label="سبب تعديل الصلاحيات (إلزامي للتدقيق)"
              requiredMark
              required
              minLength={3}
              value={permReason}
              onChange={(e) => setPermReason(e.target.value)}
              placeholder="مثلاً: منح صلاحية مراجعة المحتوى لدعم فريق الإشراف..."
            />

            <div className="flex items-center justify-end gap-2.5 border-t border-[var(--border)] pt-3">
              <button
                type="button"
                disabled={savingPerms}
                onClick={() => setPermModalStaff(null)}
                className="exec-btn-secondary px-4 py-2 text-xs"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={savingPerms || permReason.trim().length < 3}
                className="exec-btn-primary px-5 py-2 text-xs"
              >
                {savingPerms ? 'جاري الحفظ...' : 'حفظ الصلاحيات المباشرة'}
              </button>
            </div>
          </form>
        ) : null}
      </ModalShell>

      {/* Phase 11: Permanent Staff Delete Double-Confirm Modal */}
      <ConfirmModal
        open={Boolean(deleteStaffTarget)}
        title={`حذف المشرف «${deleteStaffTarget?.fullName ?? ''}» نهائياً`}
        description={`سيتم حذف حساب المشرف (${deleteStaffTarget?.email ?? ''}) وإبطال جميع جلساته فوراً، مع الاحتفاظ بسجلات التدقيق التاريخية غير القابلة للتعديل.`}
        confirmLabel="حذف المشرف نهائياً"
        danger
        loading={deletingStaff}
        requireCheckboxLabel="أؤكد حذف حساب هذا المشرف نهائياً ولا يمكن التراجع عن الإجراء."
        requireReason={{
          label: 'سبب حذف المشرف (إلزامي)',
          placeholder: 'مثلاً: انتهاء فترة التكليف أو مغادرة الفريق...',
          minLength: 5,
        }}
        onCancel={() => setDeleteStaffTarget(null)}
        onConfirm={(reason) => handleConfirmDeleteStaff(reason)}
      />
    </div>
  );
}
