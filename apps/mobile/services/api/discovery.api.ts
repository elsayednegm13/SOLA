import type {
  ChatStage,
  CityCode,
  CompatibilityBreakdown,
  CountryCode,
  ExploreCategoryCode,
  Gender,
  GovernorateCode,
  InterestCode,
  LikesFilterCode,
  MarriageTimelineCode,
  PlanTier,
  PrayerLevelCode,
  SkinToneCode,
} from '@sola/shared';
import { apiRequest } from '../api-client';
import type { UserPhotoItem } from './media.api';
import type { BoostQuotaDto, ProfilePromptItem, SuperLikesQuotaDto } from './profile.api';

export interface ProposalItem {
  userId: string;
  gender: Gender;
  countryCode: CountryCode;
  firstName: string | null;
  age: number | null;
  governorateCode: GovernorateCode | null;
  cityCode: CityCode | null;
  effectiveCityCode: CityCode | null;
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
  selfieVerified: boolean;
  idVerified: boolean;
  seriousnessScore: number;
  compatibilityScore: number;
  compatibility?: CompatibilityBreakdown;
  isOnlineNow: boolean;
  recentlyActive: boolean;
  isBoosted: boolean;
  boostedUntil: string | null;
  isBlurred: boolean;
  revealStatus: 'owner' | 'public' | 'none' | 'requested' | 'approved' | 'revoked';
  photos: UserPhotoItem[];
  voiceBio: { url: string; durationSeconds: number | null } | null;
}

export interface ProposalsResponse {
  effectiveTier: PlanTier;
  exploreCategory: ExploreCategoryCode | null;
  quota: {
    likesUsed: number;
    likesLimit: number;
    remainingLikes: number;
    superLikes: SuperLikesQuotaDto;
    boosts: BoostQuotaDto;
  };
  proposals: ProposalItem[];
}

export interface TopPicksResponse {
  count: number;
  resetsAt: string;
  picks: ProposalItem[];
}

export interface ExploreCategoryItem {
  code: ExploreCategoryCode;
  title: { ar: string; en: string };
  description: { ar: string; en: string };
  icon: string;
  count: number;
}

export interface ExploreCategoriesResponse {
  categories: ExploreCategoryItem[];
}

export interface BoostStatusResponse {
  isActive: boolean;
  expiresAt: string | null;
  remainingSeconds: number;
  monthlyQuota: number;
  usedThisMonth: number;
  remainingThisMonth: number;
}

export interface ActivateBoostResponse extends BoostStatusResponse {
  boostId: string;
  startedAt: string;
}

export interface ShortlistResponse {
  weekStart: string;
  count: number;
  shortlist: ProposalItem[];
}

export interface LockedAdmirerItem {
  isLocked: true;
  isPriority?: boolean;
  isSuperLike: boolean;
  firstName: null;
  age: null;
  blurredUrl: string | null;
  receivedAt: string;
}

export interface UnlockedAdmirerItem {
  isLocked: false;
  isPriority?: boolean;
  isSuperLike: boolean;
  superLikeNote?: string | null;
  requestId: string;
  userId: string;
  firstName: string | null;
  age: number | null;
  governorateCode?: GovernorateCode | null;
  cityCode: CityCode | null;
  selfieVerified: boolean;
  idVerified: boolean;
  seriousnessScore: number;
  compatibilityScore: number;
  introSentence: string;
  interests: InterestCode[];
  prompts: ProfilePromptItem[];
  isOnlineNow: boolean;
  recentlyActive: boolean;
  isBoosted: boolean;
  isBlurred: boolean;
  photos: UserPhotoItem[];
  receivedAt: string;
}

export type AdmirersResponse =
  | { isLocked: true; filter?: LikesFilterCode; totalCount: number; admirers: LockedAdmirerItem[] }
  | { isLocked: false; filter?: LikesFilterCode; totalCount: number; admirers: UnlockedAdmirerItem[] };

export interface CompatibilityQuizOption {
  key: string;
  ar?: string;
  en?: string;
  label?: { ar: string; en: string };
}

export interface CompatibilityQuizQuestionItem {
  id: string;
  code: string;
  question: { ar: string; en: string };
  options: CompatibilityQuizOption[];
  weight: number;
  sortOrder: number;
  selectedOptionKey: string | null;
}

export interface CompatibilityQuizResponse {
  quizCompleted: boolean;
  questions: CompatibilityQuizQuestionItem[];
}

export interface CompatibilityReportResponse {
  targetUserId: string;
  overallScore: number;
  details: Array<{
    key: 'faith_and_values' | 'marriage_timeline' | 'lifestyle_and_family';
    label: { ar: string; en: string };
    score: number;
  }>;
  breakdown?: CompatibilityBreakdown;
}

export interface MutualMatchPartnerPreview {
  userId: string;
  firstName: string | null;
  age: number | null;
  cityCode: CityCode | null;
  selfieVerified: boolean;
  idVerified: boolean;
  isBlurred: boolean;
  photos: UserPhotoItem[];
}

export interface LikeProfileResponse {
  matched: boolean;
  isMutualMatch: boolean;
  isPriority?: boolean;
  isSuperLike: boolean;
  superLikeNote?: string | null;
  requestId: string;
  status: string;
  expiresAt?: string;
  conversationId?: string;
  stage?: ChatStage;
  partnerPreview?: MutualMatchPartnerPreview;
  compatibilityScore: number;
  quota: {
    likesUsed: number;
    likesLimit: number;
    remainingLikes: number;
    superLikesUsedThisWeek: number;
    superLikesWeeklyLimit: number;
    remainingSuperLikesThisWeek: number;
  };
}

export const DiscoveryApi = {
  getCompatibilityQuiz(): Promise<CompatibilityQuizResponse> {
    return apiRequest<CompatibilityQuizResponse>('/compatibility-quiz');
  },

  submitCompatibilityQuiz(
    answers: Array<{ questionId: string; selectedOptionKey: string }>
  ): Promise<{ quizCompleted: boolean; savedAnswersCount: number }> {
    return apiRequest('/compatibility-quiz', { method: 'POST', json: { answers } });
  },

  getExploreCategories(): Promise<ExploreCategoriesResponse> {
    return apiRequest<ExploreCategoriesResponse>('/discovery/explore-categories');
  },

  getBoostStatus(): Promise<BoostStatusResponse> {
    return apiRequest<BoostStatusResponse>('/discovery/boost/status');
  },

  activateBoost(): Promise<ActivateBoostResponse> {
    return apiRequest<ActivateBoostResponse>('/discovery/boost/activate', {
      method: 'POST',
    });
  },

  getProposals(params?: {
    governorateCode?: GovernorateCode;
    cityCode?: CityCode;
    verifiedOnly?: boolean;
    minAge?: number;
    maxAge?: number;
    exploreCategory?: ExploreCategoryCode;
    limit?: number;
  }): Promise<ProposalsResponse> {
    const qs = new URLSearchParams();
    if (params?.governorateCode) qs.set('governorateCode', params.governorateCode);
    if (params?.cityCode) qs.set('cityCode', params.cityCode);
    if (params?.verifiedOnly) qs.set('verifiedOnly', 'true');
    if (params?.minAge) qs.set('minAge', String(params.minAge));
    if (params?.maxAge) qs.set('maxAge', String(params.maxAge));
    if (params?.exploreCategory) qs.set('exploreCategory', params.exploreCategory);
    if (params?.limit) qs.set('limit', String(params.limit));
    const q = qs.toString();
    return apiRequest<ProposalsResponse>(`/discovery/proposals${q ? `?${q}` : ''}`);
  },

  getTopPicks(): Promise<TopPicksResponse> {
    return apiRequest<TopPicksResponse>('/discovery/top-picks');
  },

  getShortlist(): Promise<ShortlistResponse> {
    return apiRequest<ShortlistResponse>('/discovery/shortlist');
  },

  getAdmirers(filter?: LikesFilterCode): Promise<AdmirersResponse> {
    const q = filter && filter !== 'all' ? `?filter=${encodeURIComponent(filter)}` : '';
    return apiRequest<AdmirersResponse>(`/discovery/admirers${q}`);
  },

  getCompatibilityReport(userId: string): Promise<CompatibilityReportResponse> {
    return apiRequest<CompatibilityReportResponse>(`/profiles/${userId}/compatibility`);
  },

  likeProfile(
    targetUserId: string,
    introSentenceOrOptions?:
      | string
      | { introSentence?: string; isSuperLike?: boolean; superLikeNote?: string },
    isSuperLike?: boolean
  ): Promise<LikeProfileResponse> {
    const payload: {
      targetUserId: string;
      introSentence?: string;
      isSuperLike?: boolean;
      superLikeNote?: string;
    } = { targetUserId };

    if (typeof introSentenceOrOptions === 'string') {
      if (introSentenceOrOptions.trim()) {
        payload.introSentence = introSentenceOrOptions.trim();
      }
      if (isSuperLike !== undefined) {
        payload.isSuperLike = isSuperLike;
      }
    } else if (introSentenceOrOptions) {
      if (introSentenceOrOptions.introSentence?.trim()) {
        payload.introSentence = introSentenceOrOptions.introSentence.trim();
      }
      if (introSentenceOrOptions.isSuperLike !== undefined) {
        payload.isSuperLike = introSentenceOrOptions.isSuperLike;
      }
      if (introSentenceOrOptions.superLikeNote?.trim()) {
        payload.superLikeNote = introSentenceOrOptions.superLikeNote.trim();
      }
    }

    return apiRequest<LikeProfileResponse>('/discovery/like', {
      method: 'POST',
      json: payload,
    });
  },

  passProfile(targetUserId: string): Promise<{ passed: boolean; targetUserId: string }> {
    return apiRequest('/discovery/pass', { method: 'POST', json: { targetUserId } });
  },

  undoLastPass(): Promise<{ restored: boolean; restoredUserId: string }> {
    return apiRequest('/discovery/undo', { method: 'POST' });
  },
};
