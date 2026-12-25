import type {
  BillingCycle,
  CityCode,
  CountryCode,
  Gender,
  GovernorateCode,
  IdVerificationStatus,
  InterestCode,
  Language,
  MarriageTimelineCode,
  PlanTier,
  PrayerLevelCode,
  ProfileStrengthSummary,
  PromptTemplateCode,
  SkinToneCode,
} from '@sola/shared';
import { apiRequest } from '../api-client';

export interface ProfilePromptItem {
  promptCode: PromptTemplateCode;
  answer: string;
}

export interface SuperLikesQuotaDto {
  weeklyQuota: number;
  usedThisWeek: number;
  remainingThisWeek: number;
  resetAt: string;
}

export interface BoostQuotaDto {
  isActive: boolean;
  expiresAt: string | null;
  remainingSeconds?: number;
  monthlyQuota: number;
  usedThisMonth: number;
  remainingThisMonth: number;
}

export interface MeResponse {
  user: {
    id: string;
    countryCode: CountryCode;
    gender: Gender | null;
    language: Language;
    status: string;
    onboardingCompleted: boolean;
    seriousnessScore: number;
    referralCode: string;
    inviteCount: number;
    lastActiveAt: string | null;
    isOnlineNow: boolean;
    recentlyActive: boolean;
    createdAt: string;
  };
  verification: {
    selfieVerified: boolean;
    selfieVerifiedAt: string | null;
    idVerified: boolean;
    idStatus: IdVerificationStatus;
  };
  entitlements: {
    effectiveTier: PlanTier;
    isFreeFemalePrivilege: boolean;
    dailyLikesLimit: number;
    superLikes: SuperLikesQuotaDto;
    boosts: BoostQuotaDto;
    activeSubscription: {
      tier: PlanTier;
      billingCycle: BillingCycle;
      provider: string;
      status: string;
      endsAt: string;
    } | null;
  };
  profile: {
    firstName: string | null;
    age: number | null;
    governorateCode: GovernorateCode | null;
    cityCode: CityCode | null;
    neighborhood: string | null;
    heightCm: number | null;
    weightKg: number | null;
    skinTone: SkinToneCode | null;
    prayerLevel: PrayerLevelCode | null;
    religiousPractice: string | null;
    education: string | null;
    occupation: string | null;
    maritalStatus: string | null;
    childrenStatus: string | null;
    marriageTimeline: MarriageTimelineCode | null;
    bio: string | null;
    values: string[];
    interests: InterestCode[];
    prompts: ProfilePromptItem[];
    isBoosted: boolean;
    boostedUntil: string | null;
    hasVoiceBio: boolean;
    voiceBioSeconds: number | null;
    completionPct: number;
    quizCompleted: boolean;
    updatedAt: string;
  } | null;
  profileStrength?: ProfileStrengthSummary;
  privacySummary: {
    blurMyPhotos: boolean;
    incognitoMode: boolean;
    waliMode: boolean;
    hasWaliContact: boolean;
    travelCityCode: CityCode | null;
    dailyRequestCap: number;
    pauseMatchmaking: boolean;
    blockedCities: CityCode[];
  } | null;
}

export interface UpdateProfilePayload {
  firstName?: string;
  age?: number;
  governorateCode?: GovernorateCode;
  cityCode?: CityCode;
  neighborhood?: string;
  heightCm?: number;
  weightKg?: number;
  skinTone?: SkinToneCode;
  prayerLevel?: PrayerLevelCode;
  religiousPractice?: string;
  education?: string;
  occupation?: string;
  maritalStatus?: string;
  childrenStatus?: string;
  marriageTimeline?: MarriageTimelineCode;
  bio?: string;
  values?: string[];
  interests?: InterestCode[];
  prompts?: ProfilePromptItem[];
  language?: Language;
}

export interface InvitesResponse {
  referralCode: string;
  inviteCount: number;
}

export const ProfileApi = {
  getMe(): Promise<MeResponse> {
    return apiRequest<MeResponse>('/me');
  },

  updateProfile(payload: UpdateProfilePayload): Promise<MeResponse> {
    return apiRequest<MeResponse>('/me/profile', {
      method: 'PATCH',
      json: payload,
    });
  },

  updateMyProfile(payload: UpdateProfilePayload): Promise<MeResponse> {
    return apiRequest<MeResponse>('/me/profile', {
      method: 'PATCH',
      json: payload,
    });
  },

  registerDevice(payload: {
    deviceId: string;
    platform: 'ios' | 'android' | 'web';
    pushToken?: string;
    appVersion?: string;
  }) {
    return apiRequest('/me/devices', { method: 'POST', json: payload });
  },

  getInvites(): Promise<InvitesResponse> {
    return apiRequest<InvitesResponse>('/me/invites');
  },
};
