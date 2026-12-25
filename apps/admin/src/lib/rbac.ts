import {
  ADMIN_ROLE_LOOKUPS,
  resolveEffectivePermissions,
  type AdminPermissionCode,
  type AdminRole,
  type Gender,
} from '@sola/shared';
import type { AdminSessionUser } from './types';

export type NavIconKey =
  | 'dashboard'
  | 'kyc'
  | 'reports'
  | 'support'
  | 'users'
  | 'questions'
  | 'filter'
  | 'campaigns'
  | 'finance'
  | 'settings';

export type NavGroupKey = 'command' | 'safety_members' | 'content_quality' | 'finance_system';

export interface AdminNavItem {
  href: string;
  label: string;
  description: string;
  icon: NavIconKey;
  group: NavGroupKey;
  roles: readonly AdminRole[];
  requiredPermissions: readonly AdminPermissionCode[];
}

export interface AdminNavGroup {
  key: NavGroupKey;
  label: string;
  items: AdminNavItem[];
}

export const ADMIN_NAV_GROUPS_META: ReadonlyArray<{ key: NavGroupKey; label: string }> = [
  { key: 'command', label: 'القيادة والمتابعة' },
  { key: 'safety_members', label: 'الأمان والأعضاء' },
  { key: 'content_quality', label: 'المحتوى والحملات' },
  { key: 'finance_system', label: 'المالية والنظام' },
];

export const ADMIN_NAV_ITEMS: readonly AdminNavItem[] = [
  {
    href: '/',
    label: 'لوحة المؤشرات',
    description: 'المؤشرات التنفيذية والتحليلات الزمنية وقمع الزواج',
    icon: 'dashboard',
    group: 'command',
    roles: [
      'super_admin',
      'female_moderator',
      'male_moderator',
      'kyc_officer',
      'finance_manager',
      'support_agent',
    ],
    requiredPermissions: ['dashboard.view'],
  },
  {
    href: '/users',
    label: 'إدارة الأعضاء',
    description: 'البحث، الحالة، الباقات، الترقية، وتعزيز الظهور',
    icon: 'users',
    group: 'safety_members',
    roles: [
      'super_admin',
      'female_moderator',
      'male_moderator',
      'kyc_officer',
      'finance_manager',
    ],
    requiredPermissions: ['users.view'],
  },
  {
    href: '/kyc',
    label: 'مراجعة التوثيق',
    description: 'الهويات والسيلفي الحي (معزول بالجنس)',
    icon: 'kyc',
    group: 'safety_members',
    roles: ['super_admin', 'kyc_officer'],
    requiredPermissions: ['kyc.review'],
  },
  {
    href: '/reports',
    label: 'طابور البلاغات',
    description: 'الحماية والإشراف المعزول بالجنس',
    icon: 'reports',
    group: 'safety_members',
    roles: ['super_admin', 'female_moderator', 'male_moderator'],
    requiredPermissions: ['reports.review'],
  },
  {
    href: '/support',
    label: 'الدعم الفني',
    description: 'تذاكر الأعضاء والتفعيل اللحظي',
    icon: 'support',
    group: 'safety_members',
    roles: [
      'super_admin',
      'support_agent',
      'finance_manager',
      'female_moderator',
      'male_moderator',
    ],
    requiredPermissions: ['support.manage'],
  },
  {
    href: '/questions',
    label: 'مكتبة الأسئلة',
    description: 'خزنة البداية، اليومية، واختبار التوافق',
    icon: 'questions',
    group: 'content_quality',
    roles: ['super_admin', 'female_moderator', 'male_moderator'],
    requiredPermissions: ['content.manage'],
  },
  {
    href: '/content-filter',
    label: 'فلتر المحتوى',
    description: 'قواعد الفلتر العربي وسجل المخالفات',
    icon: 'filter',
    group: 'content_quality',
    roles: ['super_admin', 'female_moderator', 'male_moderator'],
    requiredPermissions: ['content.manage'],
  },
  {
    href: '/campaigns',
    label: 'الحملات والمناسبات',
    description: 'الإعلانات، الأعياد، والعروض المنبثقة داخل التطبيق',
    icon: 'campaigns',
    group: 'content_quality',
    roles: ['super_admin'],
    requiredPermissions: ['campaigns.manage'],
  },
  {
    href: '/finance',
    label: 'المالية وقنوات الدفع',
    description: 'التسعير، القنوات الإقليمية، والتحويلات',
    icon: 'finance',
    group: 'finance_system',
    roles: ['super_admin', 'finance_manager'],
    requiredPermissions: ['finance.view', 'finance.manage'],
  },
  {
    href: '/settings',
    label: 'مركز التحكم والإعدادات',
    description: 'التحكم عن بُعد، الطاقم والصلاحيات، وسجل التدقيق',
    icon: 'settings',
    group: 'finance_system',
    roles: ['super_admin'],
    requiredPermissions: ['settings.manage', 'staff.manage'],
  },
] as const;

export function getAdminEffectivePermissions(
  adminOrRole: AdminSessionUser | AdminRole
): AdminPermissionCode[] {
  if (typeof adminOrRole === 'string') {
    return resolveEffectivePermissions(adminOrRole);
  }
  if (adminOrRole.role === 'super_admin') {
    return resolveEffectivePermissions('super_admin');
  }
  if (Array.isArray(adminOrRole.effectivePermissions) && adminOrRole.effectivePermissions.length > 0) {
    return adminOrRole.effectivePermissions;
  }
  return resolveEffectivePermissions(
    adminOrRole.role,
    adminOrRole.directPermissions,
    adminOrRole.revokedPermissions
  );
}

export function hasAdminPermission(
  admin: AdminSessionUser,
  permission: AdminPermissionCode
): boolean {
  if (admin.role === 'super_admin') return true;
  return getAdminEffectivePermissions(admin).includes(permission);
}

export function hasAnyAdminPermission(
  admin: AdminSessionUser,
  permissions: readonly AdminPermissionCode[]
): boolean {
  if (admin.role === 'super_admin') return true;
  const effective = getAdminEffectivePermissions(admin);
  return permissions.some((p) => effective.includes(p));
}

export function getAllowedNavItems(adminOrRole: AdminSessionUser | AdminRole): AdminNavItem[] {
  const effective = getAdminEffectivePermissions(adminOrRole);
  return ADMIN_NAV_ITEMS.filter((item) =>
    item.requiredPermissions.some((perm) => effective.includes(perm))
  );
}

export function getAllowedNavGroups(adminOrRole: AdminSessionUser | AdminRole): AdminNavGroup[] {
  const allowed = getAllowedNavItems(adminOrRole);
  return ADMIN_NAV_GROUPS_META.map((groupMeta) => ({
    key: groupMeta.key,
    label: groupMeta.label,
    items: allowed.filter((item) => item.group === groupMeta.key),
  })).filter((g) => g.items.length > 0);
}

export function getNavItemForPathname(pathname: string): AdminNavItem | undefined {
  return ADMIN_NAV_ITEMS.find((item) =>
    item.href === '/' ? pathname === '/' : pathname === item.href || pathname.startsWith(`${item.href}/`)
  );
}

export function canAccessRoute(adminOrRole: AdminSessionUser | AdminRole, pathname: string): boolean {
  const match = getNavItemForPathname(pathname);
  if (!match) return true;
  const effective = getAdminEffectivePermissions(adminOrRole);
  return match.requiredPermissions.some((perm) => effective.includes(perm));
}

export function getSupportScopeBadge(admin: AdminSessionUser): string {
  switch (admin.role) {
    case 'super_admin':
      return 'كل التذاكر + تفعيل مباشر';
    case 'support_agent':
      return 'كل التذاكر (خدمة العملاء)';
    case 'finance_manager':
      return 'تذاكر الاشتراكات والتحويلات';
    case 'female_moderator':
      return 'التذاكر غير المالية (تشمل أمان الفتيات)';
    case 'male_moderator':
      return 'التذاكر غير المالية (نطاق الذكور للأمان)';
    default:
      return hasAdminPermission(admin, 'support.manage') ? 'صلاحية دعم مخصصة' : 'غير مصرح';
  }
}

export function getAdminBadgeLabel(admin: AdminSessionUser): string {
  const roleLabel = ADMIN_ROLE_LOOKUPS[admin.role]?.ar ?? admin.role;
  const extraCount = admin.directPermissions?.length ?? 0;
  const extraSuffix = extraCount > 0 && admin.role !== 'super_admin' ? ` (+${extraCount} مباشرة)` : '';
  if (admin.role === 'support_agent') {
    return `${roleLabel} • كل تذاكر العملاء${extraSuffix}`;
  }
  if (admin.role === 'finance_manager') {
    return `${roleLabel} • المالية والاشتراكات${extraSuffix}`;
  }
  if (admin.gender === 'female') {
    if (admin.role === 'female_moderator') {
      return `مشرفة نسائية • طابور الفتيات المحمي${extraSuffix}`;
    }
    if (admin.role === 'kyc_officer') {
      return `مسؤولة توثيق نسائية • صلاحية مراجعة الفتيات${extraSuffix}`;
    }
    return `${roleLabel} • صلاحية نسائية كاملة${extraSuffix}`;
  }
  return `${roleLabel} • نطاق الذكور فقط للبيانات الحساسة${extraSuffix}`;
}

export function getGenderScopeLabel(gender: Gender): { title: string; subtitle: string; isFemale: boolean } {
  if (gender === 'female') {
    return {
      isFemale: true,
      title: 'صلاحية مشرفة نسائية مفعّلة',
      subtitle:
        'يسمح حسابك بمراجعة طابور الفتيات المحمي بالكامل مع توثيق كل عرض وقرار في سجل التدقيق غير القابل للتعديل.',
    };
  }
  return {
    isFemale: false,
    title: 'عزل تلقائي لطابور الفتيات (حساب مشرف ذكر)',
    subtitle:
      'للالتزام بالخصوصية الشرعية، تُخفى تلقائياً جميع بلاغات وطلبات توثيق الفتيات عن الحسابات الذكورية وتُحصر بالمشرفات النسائيات فقط.',
  };
}

export function mapAdminErrorMessage(errorCode?: string, fallback?: string): string {
  switch (errorCode) {
    case 'FEMALE_MODERATOR_REQUIRED':
      return 'تم حجب الوصول تلقائياً: تذاكر الأمان وبلاغات الفتيات محصورة حصرياً بالمشرفات النسائيات.';
    case 'FEMALE_REVIEWER_REQUIRED':
      return 'تم حجب الوصول تلقائياً: طلبات توثيق الفتيات معزولة وحصرية لمسؤولات التوثيق النسائيات فقط.';
    case 'FINANCE_CATEGORY_ONLY':
      return 'صلاحية مدير المالية مقصورة على تذاكر الاشتراكات والتحويلات (billing_activation) فقط.';
    case 'MODERATOR_CATEGORY_FORBIDDEN':
      return 'تذاكر الاشتراكات والتحويلات المالية مقصورة على مدير المالية والدعم الفني والمدير العام.';
    case 'TICKET_CLOSED':
      return 'تم إغلاق هذه التذكرة ولا يمكن إضافة ردود جديدة عليها.';
    case 'ALREADY_REVIEWED':
      return 'تمت مراجعة طلب التحويل هذا واتخاذ قرار بشأنه مسبقاً.';
    case 'REVIEW_NOTE_REQUIRED':
      return 'يرجى كتابة سبب واضح للرفض (3 أحرف على الأقل).';
    case 'ACTIVATION_DETAILS_REQUIRED':
      return 'يرجى تحديد الباقة والمدة بالأيام وسبب التفعيل المباشر.';
    case 'GENDER_SCOPE_FORBIDDEN':
      return 'لا يسمح دورك بتعديل حالة مستخدمين خارج نطاق الجنس المصرح لك.';
    case 'CANNOT_DEACTIVATE_SELF':
      return 'لا يمكنك تعطيل حسابك النشط كمدير عام للنظام.';
    case 'CANNOT_REMOVE_LAST_SUPER_ADMIN':
      return 'لا يمكن تعطيل أو تخفيض صلاحية آخر مدير عام نشط في النظام.';
    case 'CANNOT_DELETE_SELF':
      return 'لا يمكنك حذف حسابك الشخصي النشط نهائياً.';
    case 'CANNOT_DELETE_LAST_SUPER_ADMIN':
      return 'لا يمكن حذف آخر مدير عام (super_admin) نشط في النظام.';
    case 'CANNOT_REVOKE_OWN_SUPER_ADMIN':
      return 'لا يمكنك سحب صلاحيات السوبر أدمن من حسابك الشخصي.';
    case 'USER_ALREADY_STAFF':
      return 'هذا العضو مرتبط بالفعل بحساب مشرف على لوحة التحكم.';
    case 'EMAIL_ALREADY_EXISTS':
      return 'البريد الإلكتروني مستخدم بالفعل لحساب مشرف آخر.';
    case 'REASON_REQUIRED':
      return 'يرجى إدخال سبب واضح للإجراء (3 أحرف على الأقل).';
    case 'KYC_ALREADY_DECIDED':
      return 'تم اتخاذ قرار مسبقاً بشأن طلب التوثيق هذا.';
    case 'REPORT_ALREADY_CLOSED':
      return 'تمت معالجة وإغلاق هذا البلاغ مسبقاً.';
    case 'REJECT_REASON_REQUIRED':
      return 'يرجى إدخال سبب واضح للرفض (5 أحرف على الأقل).';
    case 'INVALID_SCHEDULE':
      return 'يجب أن يكون تاريخ انتهاء الحملة بعد تاريخ بدايتها.';
    case 'INVALID_CTA_URL':
      return 'يجب أن يبدأ الرابط الخارجي بـ https:// وبصيغة صالحة.';
    case 'CAMPAIGN_NOT_FOUND':
      return 'الحملة غير موجودة أو تم حذفها بالفعل.';
    default:
      return fallback || 'حدث خطأ غير متوقع أثناء الاتصال بالخادم.';
  }
}
