import type {
  AdminNotificationCategory,
  AdminPermissionCode,
  AdminRole,
  CampaignStatus,
  CampaignType,
  CountryCode,
  Gender,
  IntegrationMode,
  Language,
  ManualPaymentStatus,
  PaymentChannelType,
  PaymentProviderCode,
  SupportTicketCategory,
  SupportTicketPriority,
  SupportTicketStatus,
} from '@sola/shared';
import { mapAdminErrorMessage } from './rbac';
import type {
  ActivateFromTicketResponse,
  AdminBrandingResponse,
  AdminCampaignItem,
  AdminCampaignsListResponse,
  AdminFaviconUploadResponse,
  AdminIntegrationsResponse,
  AdminNotificationsResponse,
  AdminSessionUser,
  AdminSupportTicketDetail,
  AdminSupportTicketsResponse,
  AnalyticsRange,
  ChangePasswordResponse,
  DashboardAnalyticsResponse,
  DemoBatchSeededResponse,
  DemoUserCreatedResponse,
  DemoUsersPurgedResponse,
  ForgotPasswordResponse,
  GlobalSearchResponse,
  GrantBoostResponse,
  GrantSubscriptionResponse,
  IntegrationConfigItem,
  IntegrationTestResponse,
  ManualTransferDecisionResponse,
  ManualTransfersResponse,
  MarkNotificationsReadResponse,
  PaymentChannelItem,
  PermanentDeleteStaffResponse,
  PermanentDeleteUserResponse,
  PromoteUserToStaffResponse,
  QueuesSummaryResponse,
  ResendPublicConfig,
  ResetPasswordResponse,
  RevokeSubscriptionResponse,
  StaffItem,
  WhatsappPublicConfig,
} from './types';

export class AdminApiError extends Error {
  readonly status: number;
  readonly code?: string;
  readonly details?: unknown;

  constructor(status: number, message: string, code?: string, details?: unknown) {
    super(message);
    this.name = 'AdminApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

function extractMessage(body: unknown, status: number): { message: string; code?: string } {
  if (body && typeof body === 'object') {
    const obj = body as Record<string, unknown>;
    const code = typeof obj.error === 'string' ? obj.error : undefined;

    let rawMsg: string | undefined;
    if (typeof obj.message === 'string') {
      rawMsg = obj.message;
    } else if (Array.isArray(obj.message)) {
      rawMsg = obj.message.join(' • ');
    } else if (obj.message && typeof obj.message === 'object') {
      const bilingual = obj.message as { ar?: string; en?: string };
      rawMsg = bilingual.ar || bilingual.en;
    }

    return {
      code,
      message: mapAdminErrorMessage(
        code,
        rawMsg || (status === 403 ? 'ليس لديك صلاحية تنفيذ هذا الإجراء.' : undefined)
      ),
    };
  }

  if (status === 401) {
    return { message: 'انتهت جلستك الإدارية. يرجى تسجيل الدخول مجدداً.', code: 'UNAUTHORIZED' };
  }
  if (status === 403) {
    return { message: 'ليس لديك صلاحية الوصول لهذا المورد.', code: 'FORBIDDEN' };
  }

  return { message: `خطأ في الخادم (HTTP ${status}).` };
}

export async function apiRequest<T>(
  url: string,
  options: RequestInit & { json?: unknown } = {}
): Promise<T> {
  const { json, headers, ...rest } = options;
  const reqHeaders = new Headers(headers);

  let body = rest.body;
  if (json !== undefined) {
    reqHeaders.set('Content-Type', 'application/json');
    body = JSON.stringify(json);
  }

  const res = await fetch(url, {
    ...rest,
    body,
    headers: reqHeaders,
    credentials: 'include',
    cache: 'no-store',
  });

  const text = await res.text();
  let parsed: unknown = null;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = { message: text };
    }
  }

  if (!res.ok) {
    const { message, code } = extractMessage(parsed, res.status);
    if (
      res.status === 401 &&
      typeof window !== 'undefined' &&
      window.location.pathname !== '/login' &&
      window.location.pathname !== '/forgot-password'
    ) {
      window.location.href = '/login';
    }
    throw new AdminApiError(res.status, message, code, parsed);
  }

  return parsed as T;
}

export function adminApi<T>(
  path: string,
  options: RequestInit & { json?: unknown } = {}
): Promise<T> {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return apiRequest<T>(`/api/admin${normalized}`, options);
}

export const PaymentChannelsAdminApi = {
  list(params?: { countryCode?: CountryCode; type?: PaymentChannelType; includeInactive?: boolean }) {
    const qs = new URLSearchParams();
    if (params?.countryCode) qs.set('countryCode', params.countryCode);
    if (params?.type) qs.set('type', params.type);
    if (params?.includeInactive) qs.set('includeInactive', 'true');
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return adminApi<{ channels: PaymentChannelItem[] }>(`/payment-channels${suffix}`);
  },
  create(payload: {
    countryCode: CountryCode;
    code: string;
    nameAr: string;
    nameEn: string;
    subtitleAr?: string;
    subtitleEn?: string;
    type: PaymentChannelType;
    provider: PaymentProviderCode;
    accountTitle?: string;
    accountIdentifier?: string;
    instructionsAr?: string;
    instructionsEn?: string;
    requiresReceipt?: boolean;
    requiresReference?: boolean;
    showOnWeb?: boolean;
    showOnAndroid?: boolean;
    showOnIos?: boolean;
    sortOrder?: number;
    isActive?: boolean;
  }) {
    return adminApi<PaymentChannelItem>('/payment-channels', { method: 'POST', json: payload });
  },
  update(id: string, payload: Partial<Omit<PaymentChannelItem, 'id' | 'countryCode' | 'code' | 'type' | 'provider' | 'createdAt' | 'updatedAt'>>) {
    return adminApi<PaymentChannelItem>(`/payment-channels/${id}`, { method: 'PATCH', json: payload });
  },
  remove(id: string) {
    return adminApi<{ deleted: boolean; softDeactivated: boolean }>(`/payment-channels/${id}`, {
      method: 'DELETE',
    });
  },
};

export const ManualTransfersAdminApi = {
  list(params?: { status?: ManualPaymentStatus; countryCode?: CountryCode; page?: number; limit?: number }) {
    const qs = new URLSearchParams({
      page: String(params?.page ?? 1),
      limit: String(params?.limit ?? 20),
    });
    if (params?.status) qs.set('status', params.status);
    if (params?.countryCode) qs.set('countryCode', params.countryCode);
    return adminApi<ManualTransfersResponse>(`/manual-transfers?${qs.toString()}`);
  },
  decide(requestId: string, payload: { decision: 'approved' | 'rejected'; reviewNote?: string }) {
    return adminApi<ManualTransferDecisionResponse>(`/manual-transfers/${requestId}/decision`, {
      method: 'POST',
      json: payload,
    });
  },
};

export const UserSubscriptionAdminApi = {
  grant(userId: string, payload: { tier: 'gold' | 'diamond'; durationDays: number; reason: string }) {
    return adminApi<GrantSubscriptionResponse>(`/users/${userId}/subscription/grant`, {
      method: 'POST',
      json: payload,
    });
  },
  revoke(userId: string, payload: { reason: string }) {
    return adminApi<RevokeSubscriptionResponse>(`/users/${userId}/subscription/revoke`, {
      method: 'POST',
      json: payload,
    });
  },
};

export const UserBoostAdminApi = {
  grant(userId: string, payload: { durationMinutes?: number; reason: string }) {
    return adminApi<GrantBoostResponse>(`/users/${userId}/boost/grant`, {
      method: 'POST',
      json: payload,
    });
  },
};

export const DemoUsersAdminApi = {
  create(payload: FormData | Record<string, unknown>) {
    if (payload instanceof FormData) {
      return adminApi<DemoUserCreatedResponse>('/users/demo', {
        method: 'POST',
        body: payload,
      });
    }
    return adminApi<DemoUserCreatedResponse>('/users/demo', {
      method: 'POST',
      json: payload,
    });
  },
  seedBatch(payload: { countryCode?: CountryCode; countPerGender?: number }) {
    return adminApi<DemoBatchSeededResponse>('/users/demo/seed-batch', {
      method: 'POST',
      json: payload,
    });
  },
  purgeAll() {
    return adminApi<DemoUsersPurgedResponse>('/users/demo', {
      method: 'DELETE',
    });
  },
};

export const SupportAdminApi = {
  list(params?: {
    status?: SupportTicketStatus;
    category?: SupportTicketCategory;
    countryCode?: CountryCode;
    search?: string;
    page?: number;
    limit?: number;
  }) {
    const qs = new URLSearchParams({
      page: String(params?.page ?? 1),
      limit: String(params?.limit ?? 20),
    });
    if (params?.status) qs.set('status', params.status);
    if (params?.category) qs.set('category', params.category);
    if (params?.countryCode) qs.set('countryCode', params.countryCode);
    if (params?.search?.trim()) qs.set('search', params.search.trim());
    return adminApi<AdminSupportTicketsResponse>(`/support/tickets?${qs.toString()}`);
  },
  getDetail(ticketId: string) {
    return adminApi<AdminSupportTicketDetail>(`/support/tickets/${ticketId}`);
  },
  sendReply(ticketId: string, content: string) {
    return adminApi(`/support/tickets/${ticketId}/messages`, {
      method: 'POST',
      json: { content },
    });
  },
  updateStatus(
    ticketId: string,
    payload: { status: SupportTicketStatus; priority?: SupportTicketPriority; assignedAdminId?: string | null }
  ) {
    return adminApi(`/support/tickets/${ticketId}/status`, {
      method: 'PATCH',
      json: payload,
    });
  },
  activateSubscription(
    ticketId: string,
    payload: { tier?: 'gold' | 'diamond'; durationDays?: number; reason?: string }
  ) {
    return adminApi<ActivateFromTicketResponse>(`/support/tickets/${ticketId}/activate-subscription`, {
      method: 'POST',
      json: payload,
    });
  },
};

export const DashboardAdminApi = {
  getAnalytics(range: AnalyticsRange = '30d') {
    return adminApi<DashboardAnalyticsResponse>(`/dashboard/analytics?range=${range}`);
  },
  getQueuesSummary() {
    return adminApi<QueuesSummaryResponse>('/dashboard/queues-summary');
  },
  globalSearch(query: string) {
    return adminApi<GlobalSearchResponse>(`/search?q=${encodeURIComponent(query)}`);
  },
};

export const StaffPermissionsAdminApi = {
  updatePermissions(
    staffId: string,
    payload: {
      directPermissions: AdminPermissionCode[];
      revokedPermissions?: AdminPermissionCode[];
      role?: AdminRole;
      gender?: Gender;
      reason: string;
    }
  ) {
    return adminApi<StaffItem>(`/staff/${staffId}/permissions`, {
      method: 'PATCH',
      json: payload,
    });
  },
  deleteStaff(staffId: string, reason: string) {
    return adminApi<PermanentDeleteStaffResponse>(`/staff/${staffId}`, {
      method: 'DELETE',
      json: { reason },
    });
  },
};

export const UserLifecycleAdminApi = {
  promoteToStaff(
    userId: string,
    payload: {
      email: string;
      password: string;
      fullName?: string;
      role: AdminRole;
      gender: Gender;
      directPermissions?: AdminPermissionCode[];
      reason: string;
    }
  ) {
    return adminApi<PromoteUserToStaffResponse>(`/users/${userId}/promote-to-staff`, {
      method: 'POST',
      json: payload,
    });
  },
  deletePermanently(userId: string, reason: string) {
    return adminApi<PermanentDeleteUserResponse>(`/users/${userId}`, {
      method: 'DELETE',
      json: { reason },
    });
  },
};

export const CampaignsAdminApi = {
  list(params?: { status?: CampaignStatus; type?: CampaignType; q?: string }) {
    const qs = new URLSearchParams();
    if (params?.status) qs.set('status', params.status);
    if (params?.type) qs.set('type', params.type);
    if (params?.q?.trim()) qs.set('q', params.q.trim());
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return adminApi<AdminCampaignsListResponse>(`/campaigns${suffix}`);
  },
  create(payload: FormData | Record<string, unknown>) {
    if (payload instanceof FormData) {
      return adminApi<AdminCampaignItem>('/campaigns', {
        method: 'POST',
        body: payload,
      });
    }
    return adminApi<AdminCampaignItem>('/campaigns', {
      method: 'POST',
      json: payload,
    });
  },
  update(id: string, payload: FormData | Record<string, unknown>) {
    if (payload instanceof FormData) {
      return adminApi<AdminCampaignItem>(`/campaigns/${id}`, {
        method: 'PATCH',
        body: payload,
      });
    }
    return adminApi<AdminCampaignItem>(`/campaigns/${id}`, {
      method: 'PATCH',
      json: payload,
    });
  },
  remove(id: string) {
    return adminApi<{ deleted: boolean; id: string }>(`/campaigns/${id}`, {
      method: 'DELETE',
    });
  },
};

export const IntegrationsAdminApi = {
  get() {
    return adminApi<AdminIntegrationsResponse>('/integrations');
  },
  updateWhatsapp(payload: {
    mode?: IntegrationMode;
    enabled?: boolean;
    accessToken?: string;
    phoneNumberId?: string;
    businessAccountId?: string;
    templateName?: string;
    templateLanguage?: string;
    apiVersion?: string;
    resendCooldownSec?: number;
    maxPerPhonePerHour?: number;
    maxPerPhonePerDay?: number;
    maxPerDevicePerDay?: number;
    globalHourlyCap?: number;
  }) {
    return adminApi<{ integration: IntegrationConfigItem<WhatsappPublicConfig> }>(
      '/integrations/whatsapp',
      { method: 'PATCH', json: payload }
    );
  },
  updateResend(payload: {
    mode?: IntegrationMode;
    enabled?: boolean;
    apiKey?: string;
    fromName?: string;
    fromEmail?: string;
    replyToEmail?: string;
  }) {
    return adminApi<{ integration: IntegrationConfigItem<ResendPublicConfig> }>(
      '/integrations/resend',
      { method: 'PATCH', json: payload }
    );
  },
  testWhatsapp(payload: { phoneE164: string; language?: Language }) {
    return adminApi<IntegrationTestResponse>('/integrations/whatsapp/test', {
      method: 'POST',
      json: payload,
    });
  },
  testResend(payload: { toEmail: string }) {
    return adminApi<IntegrationTestResponse>('/integrations/resend/test', {
      method: 'POST',
      json: payload,
    });
  },
};

export const BrandingAdminApi = {
  getPublic() {
    return apiRequest<AdminBrandingResponse>('/api/branding/info');
  },
  uploadFavicon(file: File) {
    const form = new FormData();
    form.append('file', file);
    return adminApi<AdminFaviconUploadResponse>('/settings/favicon', {
      method: 'POST',
      body: form,
    });
  },
  deleteFavicon() {
    return adminApi<{ deleted: boolean; faviconUrl: null }>('/settings/favicon', {
      method: 'DELETE',
    });
  },
};

export const AdminNotificationsApi = {
  list(category: 'all' | AdminNotificationCategory = 'all') {
    const qs = category === 'all' ? '' : `?category=${encodeURIComponent(category)}`;
    return adminApi<AdminNotificationsResponse>(`/notifications${qs}`);
  },
  markRead(payload: { groupKey?: string; markAll?: boolean }) {
    return adminApi<MarkNotificationsReadResponse>('/notifications/read', {
      method: 'POST',
      json: payload,
    });
  },
};

export const AdminProfileApi = {
  updateProfile(payload: { fullName?: string; kycDigestEnabled?: boolean }) {
    return adminApi<{ admin: AdminSessionUser }>('/profile', {
      method: 'PATCH',
      json: payload,
    });
  },
  uploadAvatar(file: File) {
    const form = new FormData();
    form.append('file', file);
    return adminApi<{ avatarUrl: string }>('/profile/avatar', {
      method: 'POST',
      body: form,
    });
  },
  deleteAvatar() {
    return adminApi<{ deleted: boolean; avatarUrl: null }>('/profile/avatar', {
      method: 'DELETE',
    });
  },
  changePassword(payload: { currentPassword: string; newPassword: string }) {
    return apiRequest<ChangePasswordResponse>('/api/auth/change-password', {
      method: 'PATCH',
      json: payload,
    });
  },
};

export const AdminPasswordResetApi = {
  forgotPassword(email: string) {
    return apiRequest<ForgotPasswordResponse>('/api/auth/forgot-password', {
      method: 'POST',
      json: { email },
    });
  },
  resetPassword(payload: { email: string; code: string; newPassword: string }) {
    return apiRequest<ResetPasswordResponse>('/api/auth/reset-password', {
      method: 'POST',
      json: payload,
    });
  },
};

export function formatDateAr(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('ar-QA', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(d);
}
