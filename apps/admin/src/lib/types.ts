import type {
  AdminNotificationCategory,
  AdminPermissionCode,
  AdminRole,
  BillingCycle,
  CampaignCtaAction,
  CampaignFrequency,
  CampaignStatus,
  CampaignThemeCode,
  CampaignType,
  CityCode,
  CountryCode,
  Gender,
  GovernorateCode,
  IdDocType,
  IdVerificationStatus,
  IntegrationMode,
  IntegrationProviderCode,
  Language,
  ManualPaymentStatus,
  PaymentChannelType,
  PaymentProviderCode,
  PlanTier,
  PrayerLevelCode,
  ReportReasonCode,
  SupportTicketCategory,
  SupportTicketPriority,
  SupportTicketStatus,
} from '@sola/shared';

export interface AdminSessionUser {
  id: string;
  email: string;
  fullName: string;
  role: AdminRole;
  gender: Gender;
  avatarUrl?: string | null;
  kycDigestEnabled?: boolean;
  directPermissions: AdminPermissionCode[];
  revokedPermissions: AdminPermissionCode[];
  effectivePermissions: AdminPermissionCode[];
  linkedUserId?: string | null;
}

export interface HealthResponse {
  status: string;
  service?: string;
  version?: string;
  environment?: string;
  timestamp?: string;
  dependencies?: {
    database: 'up' | 'down';
    redis: 'up' | 'down';
    storage: 'up' | 'down';
  };
}

export interface DashboardOverview {
  generatedAt: string;
  users: {
    total: number;
    byGender: { male: number; female: number; unset: number };
    byCountry: Record<string, number>;
    selfieVerified: number;
    idVerified: number;
    suspended: number;
    banned: number;
  };
  funnel: {
    matchRequestsTotal: number;
    conversationsIcebreaker: number;
    conversationsChat: number;
    conversationsSeriousPending: number;
    conversationsSeriousConfirmed: number;
    conversationsClosed: number;
    familyStepUnlocked: number;
    waliContactShared: number;
  };
  engagement?: {
    totalSuperLikes: number;
    activeBoosts: number;
    totalBoosts: number;
    onlineNowUsers: number;
  };
  safety: {
    genderScope: 'all_including_female' | 'male_only';
    openReports: number;
    inReviewReports: number;
    pendingKyc: number;
    openSupportTickets?: number;
  };
  support?: {
    openSupportTickets: number;
  };
  finance: {
    activeSubscriptions: number;
    pendingManualTransfers?: number;
    revenueByCurrency: Array<{
      currencyCode: string;
      totalAmount: number;
      transactionCount: number;
    }>;
  } | null;
}

export interface KycQueueItem {
  requestId: string;
  userId: string;
  docType: IdDocType | null;
  docLast4: string | null;
  status: 'pending' | 'verified' | 'rejected';
  submittedAt: string;
  reviewedAt: string | null;
  applicant: {
    gender: Gender | null;
    countryCode: CountryCode;
    firstName: string | null;
    age: number | null;
    cityCode: CityCode | null;
  };
}

export interface KycQueueResponse {
  page: number;
  limit: number;
  total: number;
  items: KycQueueItem[];
}

export interface KycDetailsResponse {
  requestId: string;
  type: 'live_selfie' | 'government_id';
  docType: IdDocType | null;
  docLast4: string | null;
  fullName: string | null;
  status: 'pending' | 'verified' | 'rejected';
  rejectReason: string | null;
  submittedAt: string;
  reviewedAt: string | null;
  purgeScheduledAt: string | null;
  purgedAt: string | null;
  signedUrlExpiresInSeconds: number;
  frontImageUrl?: string | null;
  backImageUrl?: string | null;
  selfieImageUrl?: string | null;
  documents: {
    frontUrl: string | null;
    backUrl: string | null;
    selfieUrl: string | null;
    frontImageUrl?: string | null;
    backImageUrl?: string | null;
    selfieImageUrl?: string | null;
  };
  applicant: {
    userId: string;
    gender: Gender | null;
    countryCode: CountryCode;
    selfieVerified: boolean;
    firstName: string | null;
    age: number | null;
    cityCode: CityCode | null;
  };
}

export type ReportStatus = 'open' | 'in_review' | 'resolved' | 'dismissed';
export type ReportActionType = 'dismiss' | 'warn' | 'suspend_user' | 'ban_user';

export interface ReportListItem {
  id: string;
  status: ReportStatus;
  reasonCode: ReportReasonCode;
  details: string | null;
  conversationId: string | null;
  resolutionNote: string | null;
  createdAt: string;
  resolvedAt: string | null;
  reporter: {
    userId: string;
    gender: Gender | null;
    countryCode: CountryCode;
    firstName: string | null;
    age: number | null;
    cityCode: CityCode | null;
  };
  reportedUser: {
    userId: string;
    gender: Gender | null;
    countryCode: CountryCode;
    status: 'active' | 'suspended' | 'banned' | 'deleted';
    seriousnessScore: number;
    firstName: string | null;
    age: number | null;
    cityCode: CityCode | null;
  };
}

export interface ReportListResponse {
  page: number;
  limit: number;
  total: number;
  items: ReportListItem[];
}

export interface ReportDetailsResponse {
  id: string;
  status: ReportStatus;
  reasonCode: ReportReasonCode;
  details: string | null;
  conversationId: string | null;
  resolutionNote: string | null;
  createdAt: string;
  resolvedAt: string | null;
  reporter: {
    userId: string;
    gender: Gender | null;
    countryCode: CountryCode;
    selfieVerified: boolean;
    idVerified: boolean;
    firstName: string | null;
    age: number | null;
    cityCode: CityCode | null;
  };
  reportedUser: {
    userId: string;
    gender: Gender | null;
    countryCode: CountryCode;
    status: 'active' | 'suspended' | 'banned' | 'deleted';
    selfieVerified: boolean;
    idVerified: boolean;
    seriousnessScore: number;
    firstName: string | null;
    age: number | null;
    cityCode: CityCode | null;
  };
  recentMessages: Array<{
    id: string;
    senderId: string | null;
    senderType: 'user' | 'system';
    content: string | null;
    hasMedia: boolean;
    mediaBlurredUrl: string | null;
    mediaOriginalUrl: null;
    createdAt: string;
  }>;
}

export type UserAccountStatus = 'active' | 'suspended' | 'banned' | 'deleted';

export interface LinkedStaffSummary {
  id: string;
  email: string;
  fullName?: string;
  role: AdminRole;
  gender?: Gender;
  isActive: boolean;
}

export interface AdminUserListItem {
  id: string;
  countryCode: CountryCode;
  gender: Gender | null;
  language: Language;
  status: UserAccountStatus;
  isDemo?: boolean;
  linkedStaff?: LinkedStaffSummary | null;
  onboardingCompleted: boolean;
  selfieVerified: boolean;
  idVerified: boolean;
  idStatus: IdVerificationStatus;
  seriousnessScore: number;
  lastActiveAt: string | null;
  isOnlineNow?: boolean;
  recentlyActive?: boolean;
  isBoosted?: boolean;
  boostedUntil?: string | null;
  effectiveTier?: PlanTier;
  createdAt: string;
  profile: {
    firstName: string | null;
    age: number | null;
    governorateCode?: GovernorateCode | string | null;
    cityCode: CityCode | null;
    heightCm?: number | null;
    weightKg?: number | null;
    prayerLevel?: PrayerLevelCode | null;
    completionPct: number;
  } | null;
}

export interface AdminUserListResponse {
  page: number;
  limit: number;
  total: number;
  items: AdminUserListItem[];
}

export interface AdminUserPromptItem {
  promptCode: string;
  answer: string;
}

export interface AdminUserDetailsResponse {
  id: string;
  countryCode: CountryCode;
  gender: Gender | null;
  language: Language;
  status: UserAccountStatus;
  isDemo?: boolean;
  linkedStaff?: LinkedStaffSummary | null;
  onboardingCompleted: boolean;
  selfieVerified: boolean;
  selfieVerifiedAt: string | null;
  idVerified: boolean;
  idStatus: IdVerificationStatus;
  seriousnessScore: number;
  inviteCount: number;
  lastActiveAt: string | null;
  isOnlineNow?: boolean;
  recentlyActive?: boolean;
  isBoosted?: boolean;
  boostedUntil?: string | null;
  interests?: string[];
  prompts?: AdminUserPromptItem[];
  createdAt: string;
  deletedAt: string | null;
  profile: {
    firstName: string | null;
    age: number | null;
    governorateCode?: GovernorateCode | string | null;
    cityCode: CityCode | null;
    neighborhood: string | null;
    heightCm?: number | null;
    weightKg?: number | null;
    education: string | null;
    occupation: string | null;
    marriageTimeline: string | null;
    prayerLevel: string | null;
    completionPct: number;
    quizCompleted: boolean;
    interests?: string[];
    prompts?: AdminUserPromptItem[];
    boostedUntil?: string | null;
  } | null;
  entitlement: {
    effectiveTier: PlanTier;
    isFreeFemalePrivilege: boolean;
    activeSubscription: {
      id: string;
      tier: PlanTier;
      billingCycle: BillingCycle;
      provider: string;
      status: string;
      startsAt: string;
      endsAt: string;
    } | null;
  };
  moderationSummary: {
    reportsReceivedCount: number;
    reportsFiledCount: number;
    flaggedContentCount: number;
  };
  photos: Array<{
    id: string;
    isPrimary: boolean;
    blurredUrl: string;
    createdAt: string;
  }>;
}

export interface QuestionItem {
  id: string;
  code: string;
  kind: 'icebreaker' | 'daily';
  categoryAr: string;
  categoryEn: string;
  textAr: string;
  textEn: string;
  sortOrder: number;
  isActive: boolean;
}

export interface QuizOption {
  key: string;
  ar: string;
  en: string;
}

export interface QuizQuestionItem {
  id: string;
  code: string;
  questionAr: string;
  questionEn: string;
  optionsJson: QuizOption[];
  weight: number;
  sortOrder: number;
  isActive: boolean;
}

export type ContentFilterMatchType = 'word' | 'regex';
export type ContentFilterCategory = 'profanity' | 'solicitation' | 'contact_leak' | 'external_app';
export type ContentFilterSeverity = 'block' | 'flag';
export type FlaggedSource = 'bio' | 'intro' | 'icebreaker' | 'chat';

export interface FilterRuleItem {
  id: string;
  pattern: string;
  matchType: ContentFilterMatchType;
  category: ContentFilterCategory;
  severity: ContentFilterSeverity;
  isActive: boolean;
}

export interface FlaggedLogItem {
  id: string;
  userId: string;
  source: FlaggedSource;
  originalText: string;
  matchedRule: string;
  createdAt: string;
  user: {
    id: string;
    gender: Gender | null;
    countryCode: CountryCode;
    status: UserAccountStatus;
    firstName: string | null;
  };
}

export interface FlaggedLogsResponse {
  page: number;
  limit: number;
  total: number;
  items: FlaggedLogItem[];
}

export interface CountryPricingItem {
  countryCode: CountryCode;
  currencyCode: string;
  currencySymbolAr: string;
  currencySymbolEn: string;
  goldMonthlyPrice: number;
  goldSixMonthsPrice: number;
  diamondMonthlyPrice: number;
  appleGoldMonthlyProductId: string | null;
  appleGoldSixMonthsProductId: string | null;
  appleDiamondMonthlyProductId: string | null;
  googleGoldMonthlyProductId: string | null;
  googleGoldSixMonthsProductId: string | null;
  googleDiamondMonthlyProductId: string | null;
  enabledWebGateways: string[];
  isActive: boolean;
}

export interface PromoCodeItem {
  id: string;
  code: string;
  discountPercent: number;
  maxUses: number | null;
  currentUses: number;
  expiresAt: string | null;
  isActive: boolean;
}

export interface TransactionItem {
  id: string;
  userId: string;
  subscriptionId: string | null;
  provider: string;
  countryCode: CountryCode;
  currencyCode: string;
  amount: number;
  discountAmount: number;
  promoCode: string | null;
  status: 'pending' | 'succeeded' | 'failed' | 'refunded';
  externalRef: string;
  createdAt: string;
  user: {
    id: string;
    gender: Gender | null;
    countryCode: CountryCode;
    firstName: string | null;
  };
}

export interface TransactionsResponse {
  page: number;
  limit: number;
  total: number;
  items: TransactionItem[];
}

export interface RemoteConfigItem {
  key: string;
  valueJson: unknown;
  description: string | null;
  updatedByAdminId: string | null;
  updatedAt: string;
  updatedByAdmin: { id: string; email: string; fullName: string } | null;
}

export interface StaffItem {
  id: string;
  email: string;
  fullName: string;
  role: AdminRole;
  gender: Gender;
  isActive: boolean;
  directPermissions: AdminPermissionCode[];
  revokedPermissions: AdminPermissionCode[];
  effectivePermissions: AdminPermissionCode[];
  linkedUserId: string | null;
  lastLoginAt: string | null;
  createdAt: string;
}

export interface AuditLogItem {
  id: string;
  action: string;
  targetType: string;
  targetId: string | null;
  metadataJson: Record<string, unknown> | null;
  ipAddress: string | null;
  createdAt: string;
  admin: {
    id: string;
    email: string;
    fullName: string;
    role: AdminRole;
    gender: Gender;
  };
}

export interface AuditLogsResponse {
  page: number;
  limit: number;
  total: number;
  items: AuditLogItem[];
}

// =============================================================================
// PHASE 8: PAYMENT CHANNELS, MANUAL TRANSFERS, DIRECT GRANTS & SUPPORT CENTER
// =============================================================================

export interface PaymentChannelItem {
  id: string;
  countryCode: CountryCode;
  code: string;
  nameAr: string;
  nameEn: string;
  subtitleAr: string | null;
  subtitleEn: string | null;
  type: PaymentChannelType;
  provider: PaymentProviderCode;
  accountTitle: string | null;
  accountIdentifier: string | null;
  instructionsAr: string | null;
  instructionsEn: string | null;
  requiresReceipt: boolean;
  requiresReference: boolean;
  showOnWeb: boolean;
  showOnAndroid: boolean;
  showOnIos: boolean;
  sortOrder: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ManualTransferItem {
  id: string;
  countryCode: CountryCode;
  tier: PlanTier;
  billingCycle: BillingCycle;
  amount: number;
  discountAmount: number;
  currencyCode: string;
  promoCode: string | null;
  referenceNumber: string;
  senderNote: string | null;
  status: ManualPaymentStatus;
  reviewNote: string | null;
  reviewedAt: string | null;
  subscriptionId: string | null;
  transactionId: string | null;
  createdAt: string;
  receiptUrl: string | null;
  user: {
    id: string;
    firstName: string | null;
    gender: Gender | null;
    countryCode: CountryCode;
    selfieVerified: boolean;
    idVerified: boolean;
  };
  channel: {
    id: string;
    code: string;
    provider: PaymentProviderCode;
    nameAr: string;
    nameEn: string;
    accountIdentifier: string | null;
  };
  reviewedByAdmin: { id: string; fullName: string; email: string } | null;
  supportTicket: { id: string; ticketNumber: string; status: SupportTicketStatus } | null;
}

export interface ManualTransfersResponse {
  page: number;
  limit: number;
  total: number;
  items: ManualTransferItem[];
}

export interface ManualTransferDecisionResponse {
  requestId: string;
  status: ManualPaymentStatus;
  reviewNote: string | null;
  reviewedAt: string | null;
  effectiveTier: PlanTier;
  subscriptionId: string | null;
  transactionId: string | null;
}

export interface GrantSubscriptionResponse {
  granted: boolean;
  userId: string;
  effectiveTier: PlanTier;
  isFreeFemalePrivilege: boolean;
  subscription: {
    id: string;
    tier: PlanTier;
    billingCycle: BillingCycle;
    provider: string;
    status: string;
    startsAt: string;
    endsAt: string;
    grantedByAdminId: string | null;
    grantReason: string | null;
  };
}

export interface GrantBoostResponse {
  granted: boolean;
  userId: string;
  boostLogId: string;
  durationMinutes: number;
  startedAt: string;
  boostedUntil: string;
  isBoosted: boolean;
  source: string;
  reason: string;
}

export interface RevokeSubscriptionResponse {
  revoked: boolean;
  revokedCount: number;
  userId: string;
  effectiveTier: PlanTier;
  isFreeFemalePrivilege: boolean;
}

export interface AdminSupportTicketListItem {
  id: string;
  ticketNumber: string;
  category: SupportTicketCategory;
  priority: SupportTicketPriority;
  status: SupportTicketStatus;
  subject: string;
  unreadByAdmin: number;
  messageCount: number;
  lastMessageAt: string;
  createdAt: string;
  assignedAdmin: { id: string; fullName: string; role: AdminRole } | null;
  user: {
    id: string;
    firstName: string | null;
    gender: Gender | null;
    countryCode: CountryCode;
    selfieVerified: boolean;
    idVerified: boolean;
  };
  manualPaymentRequest: {
    id: string;
    status: ManualPaymentStatus;
    tier: PlanTier;
    billingCycle: BillingCycle;
    amount: number;
    currencyCode: string;
    referenceNumber: string;
  } | null;
}

export interface AdminSupportTicketsResponse {
  page: number;
  limit: number;
  total: number;
  summary: {
    openCount: number;
    inProgressCount: number;
    waitingUserCount: number;
    activeTotal: number;
  };
  items: AdminSupportTicketListItem[];
}

export interface AdminSupportMessageItem {
  id: string;
  senderType: 'user' | 'admin' | 'system';
  senderAdmin: { id: string; fullName: string; role: AdminRole } | null;
  content: string;
  attachmentUrl: string | null;
  createdAt: string;
}

export interface AdminSupportTicketDetail {
  id: string;
  ticketNumber: string;
  category: SupportTicketCategory;
  priority: SupportTicketPriority;
  status: SupportTicketStatus;
  subject: string;
  unreadByAdmin: number;
  unreadByUser: number;
  lastMessageAt: string;
  closedAt: string | null;
  createdAt: string;
  assignedAdmin: { id: string; fullName: string; email: string; role: AdminRole } | null;
  userContext: {
    id: string;
    firstName: string | null;
    cityCode: CityCode | null;
    gender: Gender | null;
    countryCode: CountryCode;
    accountStatus: UserAccountStatus;
    selfieVerified: boolean;
    idVerified: boolean;
    idStatus: IdVerificationStatus;
    effectiveTier: PlanTier;
    isFreeFemalePrivilege: boolean;
    activeSubscription: {
      id: string;
      tier: PlanTier;
      billingCycle: BillingCycle;
      provider: string;
      status: string;
      endsAt: string;
    } | null;
    createdAt: string;
  };
  manualPaymentRequest: {
    id: string;
    status: ManualPaymentStatus;
    tier: PlanTier;
    billingCycle: BillingCycle;
    amount: number;
    discountAmount: number;
    currencyCode: string;
    promoCode: string | null;
    referenceNumber: string;
    senderNote: string | null;
    reviewNote: string | null;
    reviewedAt: string | null;
    channel: {
      id: string;
      code: string;
      nameAr: string;
      nameEn: string;
      provider: PaymentProviderCode;
      accountIdentifier: string | null;
    };
    receiptUrl: string | null;
    createdAt: string;
  } | null;
  messages: AdminSupportMessageItem[];
}

export interface ActivateFromTicketResponse {
  activated: boolean;
  mode: 'manual_transfer_approved' | 'direct_grant';
  ticketId: string;
  ticketNumber: string;
  effectiveTier: PlanTier;
}

export interface DemoUserCreatedResponse {
  id: string;
  isDemo: boolean;
  countryCode: CountryCode;
  gender: Gender;
  status: UserAccountStatus;
  selfieVerified: boolean;
  idVerified: boolean;
  profile: {
    firstName: string | null;
    age: number | null;
    governorateCode: string | null;
    cityCode: CityCode | null;
    heightCm: number | null;
    weightKg: number | null;
    prayerLevel: PrayerLevelCode | null;
    marriageTimeline: string | null;
    bio: string | null;
    interests: string[];
    prompts: AdminUserPromptItem[];
    completionPct: number;
  };
  photo: {
    id: string;
    blurredUrl: string;
  };
  createdAt: string;
}

export interface DemoBatchSeededResponse {
  createdCount: number;
  countryCode: CountryCode;
  countPerGender: number;
  users: DemoUserCreatedResponse[];
}

export interface DemoUsersPurgedResponse {
  deletedCount: number;
}

// =============================================================================
// PHASE 11: ANALYTICS, QUEUES SUMMARY, CTRL+K SEARCH, PROMOTE & DELETIONS
// =============================================================================

export type AnalyticsRange = '7d' | '30d' | '90d';

export interface AnalyticsSeriesPoint {
  date: string;
  signups: number;
  matches: number;
  verifiedKyc: number;
  revenue: number | null;
}

export interface DashboardAnalyticsResponse {
  range: AnalyticsRange;
  days: number;
  generatedAt: string;
  canViewFinance: boolean;
  totals: {
    signups: number;
    matches: number;
    verifiedKyc: number;
    revenue: number | null;
  };
  previousTotals: {
    signups: number;
    matches: number;
    verifiedKyc: number;
    revenue: number | null;
  };
  growthPct: {
    signups: number;
    matches: number;
    verifiedKyc: number;
    revenue: number | null;
  };
  dailySignups: Array<{ date: string; count: number }>;
  dailyMatches: Array<{ date: string; count: number }>;
  dailyVerifiedKyc: Array<{ date: string; count: number }>;
  dailyRevenue: Array<{ date: string; amount: number }> | null;
  series: AnalyticsSeriesPoint[];
}

export interface QueuesSummaryResponse {
  generatedAt: string;
  pendingKyc: number;
  openReports: number;
  openSupportTickets: number;
  pendingTransfers: number;
}

export interface GlobalSearchResponse {
  query: string;
  users: Array<{
    id: string;
    firstName: string | null;
    age: number | null;
    countryCode: CountryCode;
    cityCode: CityCode | null;
    gender: Gender | null;
    status: UserAccountStatus;
    isDemo: boolean;
    href: string;
  }>;
  supportTickets: Array<{
    id: string;
    ticketNumber: string;
    subject: string;
    status: SupportTicketStatus;
    category: SupportTicketCategory;
    priority: SupportTicketPriority;
    href: string;
  }>;
  manualTransfers: Array<{
    id: string;
    referenceNumber: string;
    amount: number;
    currencyCode: string;
    status: ManualPaymentStatus;
    tier: PlanTier;
    userFirstName: string | null;
    href: string;
  }>;
}

export interface PromoteUserToStaffResponse {
  promoted: boolean;
  userId: string;
  staff: StaffItem;
}

export interface PermanentDeleteUserResponse {
  deleted: boolean;
  userId: string;
  cleanedStorageObjects: number;
  reason: string;
}

export interface PermanentDeleteStaffResponse {
  deleted: boolean;
  staffId: string;
  email: string;
  reason: string;
}

// =============================================================================
// PHASE 12A: IN-APP CAMPAIGNS, OCCASIONS & OFFERS
// =============================================================================

export type CampaignScheduleState = 'live' | 'scheduled' | 'ended';

export interface CampaignStats {
  viewsCount: number;
  uniqueUsersCount: number;
  clicksCount: number;
  dismissalsCount: number;
  ctrPct: number;
}

export interface AdminCampaignItem {
  id: string;
  type: CampaignType;
  themeCode: CampaignThemeCode;
  status: CampaignStatus;
  scheduleState: CampaignScheduleState;
  titleAr: string;
  titleEn: string;
  bodyAr: string;
  bodyEn: string;
  badgeAr: string | null;
  badgeEn: string | null;
  imageObjectKey: string | null;
  imageUrl: string | null;
  ctaLabelAr: string | null;
  ctaLabelEn: string | null;
  ctaAction: CampaignCtaAction;
  ctaExternalUrl: string | null;
  dismissLabelAr: string | null;
  dismissLabelEn: string | null;
  priority: number;
  frequency: CampaignFrequency;
  startsAt: string;
  endsAt: string;
  targetCountries: CountryCode[];
  targetGenders: Gender[];
  targetTiers: PlanTier[];
  createdByAdmin: {
    id: string;
    fullName: string;
    email: string;
  } | null;
  createdAt: string;
  updatedAt: string;
  stats: CampaignStats;
}

export interface AdminCampaignsListResponse {
  summary: {
    activeCount: number;
    totalViews: number;
    totalClicks: number;
    avgCtrPct: number;
  };
  campaigns: AdminCampaignItem[];
}

// =============================================================================
// PHASE 13.3: ENCRYPTED INTEGRATIONS, BRANDING, PROFILE, RESET & NOTIFICATIONS
// =============================================================================

export interface WhatsappPublicConfig {
  phoneNumberId: string;
  businessAccountId: string;
  templateName: string;
  templateLanguage: string;
  apiVersion: string;
  resendCooldownSec: number;
  maxPerPhonePerHour: number;
  maxPerPhonePerDay: number;
  maxPerDevicePerDay: number;
  globalHourlyCap: number;
}

export interface ResendPublicConfig {
  fromName: string;
  fromEmail: string;
  replyToEmail: string;
}

export interface IntegrationConfigItem<TPublic> {
  provider: IntegrationProviderCode;
  mode: IntegrationMode;
  enabled: boolean;
  hasSecret: boolean;
  secretHint: string | null;
  publicConfig: TPublic;
  sentSuccessCount: number;
  sentFailureCount: number;
  lastTestedAt: string | null;
  lastErrorMessage: string | null;
  updatedByAdminId: string | null;
  updatedAt: string | null;
}

export interface AdminIntegrationsResponse {
  whatsapp: IntegrationConfigItem<WhatsappPublicConfig>;
  resend: IntegrationConfigItem<ResendPublicConfig>;
}

export interface IntegrationTestResponse {
  ok: boolean;
  mode: IntegrationMode;
  enabled: boolean;
  providerMessageId: string | null;
  errorMessage: string | null;
}

export interface AdminBrandingResponse {
  faviconUrl: string | null;
  consoleTitle: string | null;
  updatedAt: string | null;
}

export interface AdminFaviconUploadResponse {
  faviconUrl: string;
  updatedAt: string;
}

export interface AdminNotificationItem {
  groupKey: string;
  category: AdminNotificationCategory;
  title: { ar: string; en: string };
  summary: { ar: string; en: string };
  count: number;
  unread: boolean;
  latestActivityAt: string;
  href: string;
  meta?: Record<string, unknown>;
}

export interface AdminNotificationsResponse {
  unreadTotal: number;
  countsByCategory: Record<AdminNotificationCategory, number>;
  items: AdminNotificationItem[];
}

export interface MarkNotificationsReadResponse {
  ok: boolean;
  markedCount: number;
  groupKey?: string;
  readAt: string;
}

export interface ForgotPasswordResponse {
  ok: boolean;
  message: { ar: string; en: string };
  sandboxCode?: string;
}

export interface ResetPasswordResponse {
  ok: boolean;
  passwordReset: boolean;
}

export interface ChangePasswordResponse {
  ok: boolean;
  reauthRequired: boolean;
  passwordChangedAt?: string | null;
}
