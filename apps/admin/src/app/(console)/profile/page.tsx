'use client';

import {
  ADMIN_PERMISSION_GROUP_LOOKUPS,
  ADMIN_PERMISSION_GROUPS,
  ADMIN_PERMISSION_LOOKUPS,
  ADMIN_ROLE_LOOKUPS,
  type AdminPermissionCode,
} from '@sola/shared';
import { useRouter } from 'next/navigation';
import { useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { useAdminSessionControl } from '@/components/AdminSessionContext';
import { ConfirmModal } from '@/components/ConfirmModal';
import { ExecutiveInput, ExecutiveSwitch } from '@/components/FormControls';
import { useToast } from '@/components/ToastProvider';
import { Badge, PageHeader } from '@/components/UiPrimitives';
import { AdminProfileApi } from '@/lib/admin-api';
import { getAdminEffectivePermissions } from '@/lib/rbac';
import { useSavedFeedback } from '@/lib/useSavedFeedback';

function evaluatePasswordStrength(pw: string): {
  score: number;
  label: string;
  barColor: string;
} {
  if (!pw) return { score: 0, label: '', barColor: 'var(--border)' };
  let score = 0;
  if (pw.length >= 8) score += 1;
  if (pw.length >= 12) score += 1;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score += 1;
  if (/\d/.test(pw) && /[^A-Za-z0-9]/.test(pw)) score += 1;

  if (score <= 1) return { score: 1, label: 'ضعيفة', barColor: '#dc2626' };
  if (score === 2) return { score: 2, label: 'مقبولة', barColor: '#d97706' };
  if (score === 3) return { score: 3, label: 'جيدة', barColor: '#0284c7' };
  return { score: 4, label: 'قوية جداً', barColor: '#059669' };
}

function EyeButton({
  shown,
  onToggle,
}: {
  shown: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={shown ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
      className="absolute right-2 flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--text)]"
    >
      {shown ? (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.8}
          className="h-4 w-4"
          aria-hidden="true"
        >
          <path
            d="M3 3l18 18M10.6 10.6a2 2 0 0 0 2.8 2.8M9.9 5.1A10.5 10.5 0 0 1 12 5c5 0 8.5 3.6 9.5 7-.4 1.3-1.2 2.6-2.3 3.7M6.3 6.3C4.4 7.7 3.1 9.7 2.5 12c1 3.4 4.5 7 9.5 7 1.6 0 3.1-.4 4.4-1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      ) : (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.8}
          className="h-4 w-4"
          aria-hidden="true"
        >
          <path
            d="M2.5 12C3.5 8.6 7 5 12 5s8.5 3.6 9.5 7c-1 3.4-4.5 7-9.5 7s-8.5-3.6-9.5-7Z"
            strokeLinejoin="round"
          />
          <circle cx="12" cy="12" r="3" />
        </svg>
      )}
    </button>
  );
}

export default function AdminProfilePage() {
  const router = useRouter();
  const { admin, updateAdmin } = useAdminSessionControl();
  const { pushToast } = useToast();
  const { markSaved, isSaved } = useSavedFeedback();
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Profile identity state
  const [fullName, setFullName] = useState(admin.fullName);
  const [kycDigestEnabled, setKycDigestEnabled] = useState(admin.kycDigestEnabled !== false);
  const [savingProfile, setSavingProfile] = useState(false);

  // Avatar state
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [deleteAvatarModalOpen, setDeleteAvatarModalOpen] = useState(false);
  const [deletingAvatar, setDeletingAvatar] = useState(false);

  // Password change state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  const effectivePermissions = useMemo(
    () => getAdminEffectivePermissions(admin),
    [admin]
  );

  const groupedPermissions = useMemo(() => {
    const permSet = new Set<AdminPermissionCode>(effectivePermissions);
    return ADMIN_PERMISSION_GROUPS.map((group) => ({
      group,
      label: ADMIN_PERMISSION_GROUP_LOOKUPS[group].ar,
      items: effectivePermissions
        .filter((code) => permSet.has(code) && ADMIN_PERMISSION_LOOKUPS[code]?.group === group)
        .map((code) => ADMIN_PERMISSION_LOOKUPS[code]),
    })).filter((g) => g.items.length > 0);
  }, [effectivePermissions]);

  const strength = useMemo(() => evaluatePasswordStrength(newPassword), [newPassword]);

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = fullName.trim();
    if (trimmed.length < 2) {
      pushToast({
        title: 'الاسم الكامل قصير جداً',
        description: 'يرجى إدخال اسم من حرفين على الأقل.',
        tone: 'error',
      });
      return;
    }

    setSavingProfile(true);
    try {
      const res = await AdminProfileApi.updateProfile({
        fullName: trimmed,
        kycDigestEnabled,
      });
      updateAdmin({
        fullName: res.admin.fullName,
        kycDigestEnabled: res.admin.kycDigestEnabled,
      });
      markSaved('profile');
      pushToast({
        title: 'تم تحديث بيانات ملفك الشخصي',
        description: 'انعكس التغيير مباشرةً في شريط الحساب وسجل التدقيق.',
        tone: 'success',
      });
    } catch (err) {
      pushToast({
        title: 'تعذّر حفظ التغييرات',
        description: err instanceof Error ? err.message : '',
        tone: 'error',
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleAvatarSelected = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      pushToast({
        title: 'صيغة الصورة غير مدعومة',
        description: 'المسموح فقط: PNG أو JPEG أو WebP.',
        tone: 'error',
      });
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      pushToast({
        title: 'حجم الصورة كبير جداً',
        description: 'الحد الأقصى لصورة الملف الشخصي هو 5 ميجابايت.',
        tone: 'error',
      });
      return;
    }

    setUploadingAvatar(true);
    try {
      const res = await AdminProfileApi.uploadAvatar(file);
      updateAdmin({ avatarUrl: res.avatarUrl });
      pushToast({
        title: 'تم تحديث صورتك الشخصية بنجاح',
        description: 'تمت معالجة الصورة وإزالة بيانات EXIF/GPS تلقائياً.',
        tone: 'success',
      });
    } catch (err) {
      pushToast({
        title: 'تعذّر رفع الصورة الشخصية',
        description: err instanceof Error ? err.message : '',
        tone: 'error',
      });
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleConfirmDeleteAvatar = async () => {
    setDeletingAvatar(true);
    try {
      await AdminProfileApi.deleteAvatar();
      updateAdmin({ avatarUrl: null });
      setDeleteAvatarModalOpen(false);
      pushToast({ title: 'تم حذف الصورة الشخصية', tone: 'info' });
    } catch (err) {
      pushToast({
        title: 'تعذّر حذف الصورة',
        description: err instanceof Error ? err.message : '',
        tone: 'error',
      });
    } finally {
      setDeletingAvatar(false);
    }
  };

  const reportPasswordError = (message: string) => {
    setPasswordError(message);
    pushToast({
      title: 'تعذّر تغيير كلمة المرور',
      description: message,
      tone: 'error',
    });
  };

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    setPasswordError(null);

    if (newPassword.length < 8) {
      reportPasswordError('كلمة المرور الجديدة يجب أن تتكون من 8 أحرف على الأقل.');
      return;
    }
    if (newPassword !== confirmPassword) {
      reportPasswordError('تأكيد كلمة المرور الجديدة غير متطابق.');
      return;
    }
    if (currentPassword === newPassword) {
      reportPasswordError('يرجى اختيار كلمة مرور جديدة مختلفة عن الحالية.');
      return;
    }

    setChangingPassword(true);
    try {
      const res = await AdminProfileApi.changePassword({
        currentPassword,
        newPassword,
      });

      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');

      if (res.reauthRequired) {
        router.replace('/login?passwordChanged=1');
        router.refresh();
        return;
      }

      pushToast({
        title: 'تم تغيير كلمة المرور وتأمين الجلسة',
        description: 'تم إبطال جميع الجلسات الأخرى تلقائياً وتجديد جلستك الحالية.',
        tone: 'success',
      });
    } catch (err) {
      reportPasswordError(err instanceof Error ? err.message : 'تعذّر تغيير كلمة المرور.');
    } finally {
      setChangingPassword(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="ملفي الشخصي والأمان"
        subtitle="إدارة صورتك الشخصية واسمك الإداري وكلمة المرور ومعاينة صلاحياتك الفعّالة"
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Card 1: Identity & Avatar (7 cols) */}
        <section className="exec-card p-6 lg:col-span-7">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-4">
            <div>
              <h2 className="text-base font-bold text-[var(--text)]">الهوية والصورة الشخصية</h2>
              <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                تظهر صورتك واسمك في الشريط العلوي وسجلات الرد على تذاكر الدعم
              </p>
            </div>
            <Badge tone={admin.gender === 'female' ? 'brand' : 'info'}>
              {ADMIN_ROLE_LOOKUPS[admin.role]?.ar ?? admin.role}
            </Badge>
          </div>

          {/* Avatar Row */}
          <div className="mb-6 flex flex-wrap items-center gap-4">
            {admin.avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={admin.avatarUrl}
                alt={admin.fullName}
                className="h-20 w-20 rounded-2xl border border-[var(--border-strong)] object-cover shadow-xs"
              />
            ) : (
              <div
                className="flex h-20 w-20 items-center justify-center rounded-2xl text-2xl font-bold text-white shadow-xs"
                style={{
                  backgroundColor: admin.gender === 'female' ? 'var(--brand)' : 'var(--accent)',
                }}
              >
                {admin.fullName.trim().slice(0, 1) || 'س'}
              </div>
            )}

            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => void handleAvatarSelected(e)}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={uploadingAvatar}
                  onClick={() => fileInputRef.current?.click()}
                  className="exec-btn-primary px-3.5 py-2 text-xs"
                >
                  {uploadingAvatar ? 'جاري الرفع...' : 'تغيير الصورة'}
                </button>
                {admin.avatarUrl ? (
                  <button
                    type="button"
                    disabled={deletingAvatar}
                    onClick={() => setDeleteAvatarModalOpen(true)}
                    className="exec-btn-danger px-3.5 py-2 text-xs"
                  >
                    حذف الصورة
                  </button>
                ) : null}
              </div>
              <p className="text-[11px] text-[var(--text-muted)]">
                PNG / JPEG / WebP (حتى 5MB) — يتم قصها تلقائياً إلى 256×256 وإزالة بيانات EXIF.
              </p>
            </div>
          </div>

          <form onSubmit={(e) => void handleSaveProfile(e)} className="space-y-4">
            <ExecutiveInput
              label="الاسم الكامل"
              requiredMark
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="الاسم الإداري الظاهر"
            />

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <ExecutiveInput
                label="البريد الإلكتروني (للقراءة فقط)"
                dir="ltr"
                value={admin.email}
                disabled
                className="text-left"
              />
              <ExecutiveInput
                label="الدور ونطاق العزل"
                value={`${ADMIN_ROLE_LOOKUPS[admin.role]?.ar ?? admin.role} • ${
                  admin.gender === 'female' ? 'نطاق نسائي' : 'نطاق ذكور'
                }`}
                disabled
              />
            </div>

            <div className="exec-subtle p-3.5">
              <ExecutiveSwitch
                checked={kycDigestEnabled}
                onChange={setKycDigestEnabled}
                label="تفعيل ملخص تنبيهات التوثيق"
                description="تجميع تنبيهات طلبات التوثيق المعلّقة ضمن بطاقة واحدة في مركز الإشعارات."
              />
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="submit"
                disabled={savingProfile}
                className={
                  isSaved('profile')
                    ? 'exec-btn-success px-5 py-2.5 text-xs'
                    : 'exec-btn-primary px-5 py-2.5 text-xs'
                }
              >
                {savingProfile
                  ? 'جاري الحفظ...'
                  : isSaved('profile')
                    ? 'تم الحفظ ✓'
                    : 'حفظ بيانات الملف'}
              </button>
            </div>
          </form>
        </section>

        {/* Card 2: Change Password (5 cols) */}
        <section className="exec-card p-6 lg:col-span-5">
          <div className="mb-5 border-b border-[var(--border)] pb-4">
            <h2 className="text-base font-bold text-[var(--text)]">تغيير كلمة المرور</h2>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              حماية مشدّدة للحساب وإبطال فوري للجلسات الأخرى
            </p>
          </div>

          <div
            className="mb-4 rounded-xl border p-3 text-xs leading-relaxed"
            style={{
              borderColor: 'var(--warn-border)',
              backgroundColor: 'var(--warn-bg)',
              color: 'var(--warn-text)',
            }}
          >
            عند تغيير كلمة المرور، يتم رفع <code dir="ltr">tokenVersion</code> وإبطال جميع الجلسات
            المفتوحة على الأجهزة الأخرى فوراً لحماية الحساب.
          </div>

          {passwordError ? (
            <div
              role="alert"
              className="mb-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs font-medium text-[var(--danger-text)]"
            >
              {passwordError}
            </div>
          ) : null}

          <form onSubmit={(e) => void handleChangePassword(e)} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[var(--text)]">
                كلمة المرور الحالية <span className="text-[var(--danger-text)]">*</span>
              </label>
              <div className="relative flex items-center">
                <input
                  type={showCurrent ? 'text' : 'password'}
                  required
                  minLength={8}
                  dir="ltr"
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={(e) => {
                    setCurrentPassword(e.target.value);
                    if (passwordError) setPasswordError(null);
                  }}
                  placeholder="••••••••••••"
                  className="h-[42px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--input-bg)] pl-3.5 pr-10 text-left text-xs text-[var(--text)] focus:border-[var(--brand)] focus:outline-none focus:ring-2 focus:ring-rose-500/20"
                />
                <EyeButton shown={showCurrent} onToggle={() => setShowCurrent((v) => !v)} />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[var(--text)]">
                كلمة المرور الجديدة <span className="text-[var(--danger-text)]">*</span>
              </label>
              <div className="relative flex items-center">
                <input
                  type={showNew ? 'text' : 'password'}
                  required
                  minLength={8}
                  dir="ltr"
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => {
                    setNewPassword(e.target.value);
                    if (passwordError) setPasswordError(null);
                  }}
                  placeholder="8 أحرف فأكثر مع أرقام ورموز"
                  className="h-[42px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--input-bg)] pl-3.5 pr-10 text-left text-xs text-[var(--text)] focus:border-[var(--brand)] focus:outline-none focus:ring-2 focus:ring-rose-500/20"
                />
                <EyeButton shown={showNew} onToggle={() => setShowNew((v) => !v)} />
              </div>

              {newPassword ? (
                <div className="mt-2 space-y-1">
                  <div className="grid grid-cols-4 gap-1">
                    {[1, 2, 3, 4].map((lvl) => (
                      <div
                        key={lvl}
                        className="h-1.5 rounded-full transition-colors"
                        style={{
                          backgroundColor:
                            lvl <= strength.score ? strength.barColor : 'var(--border)',
                        }}
                      />
                    ))}
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                    <span>قوة كلمة المرور</span>
                    <span className="font-semibold" style={{ color: strength.barColor }}>
                      {strength.label}
                    </span>
                  </div>
                </div>
              ) : null}
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[var(--text)]">
                تأكيد كلمة المرور الجديدة <span className="text-[var(--danger-text)]">*</span>
              </label>
              <div className="relative flex items-center">
                <input
                  type={showConfirm ? 'text' : 'password'}
                  required
                  minLength={8}
                  dir="ltr"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                    if (passwordError) setPasswordError(null);
                  }}
                  placeholder="أعد كتابة كلمة المرور الجديدة"
                  className="h-[42px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--input-bg)] pl-3.5 pr-10 text-left text-xs text-[var(--text)] focus:border-[var(--brand)] focus:outline-none focus:ring-2 focus:ring-rose-500/20"
                />
                <EyeButton shown={showConfirm} onToggle={() => setShowConfirm((v) => !v)} />
              </div>
            </div>

            <button
              type="submit"
              disabled={changingPassword}
              className="exec-btn-primary w-full py-2.5 text-xs"
            >
              {changingPassword ? 'جاري تحديث كلمة المرور...' : 'تحديث كلمة المرور الآن'}
            </button>
          </form>
        </section>
      </div>

      {/* Card 3: Read-Only Effective Permissions Matrix */}
      <section className="exec-card p-6">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-4">
          <div>
            <h2 className="text-base font-bold text-[var(--text)]">
              الدور والصلاحيات الفعّالة (للقراءة فقط)
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              تعرض جميع الصلاحيات المعتمدة لحسابك حالياً ضمن مصفوفة RBAC في سولا
            </p>
          </div>
          <Badge tone="emerald">{effectivePermissions.length} صلاحية فعّالة</Badge>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {groupedPermissions.map((grp) => (
            <div key={grp.group} className="exec-subtle p-4">
              <h3 className="mb-2.5 text-xs font-bold text-[var(--text)]">{grp.label}</h3>
              <ul className="space-y-2">
                {grp.items.map((perm) => (
                  <li key={perm.code} className="flex items-start gap-2 text-xs">
                    <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" />
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold text-[var(--text)]">{perm.label.ar}</div>
                      <div className="text-[11px] leading-snug text-[var(--text-muted)]">
                        {perm.description.ar}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      <ConfirmModal
        open={deleteAvatarModalOpen}
        title="حذف الصورة الشخصية؟"
        description="سيتم إزالة صورتك الشخصية نهائياً والعودة لعرض الأحرف الأولى من اسمك."
        confirmLabel="تأكيد الحذف"
        loading={deletingAvatar}
        onCancel={() => setDeleteAvatarModalOpen(false)}
        onConfirm={handleConfirmDeleteAvatar}
      />
    </div>
  );
}
