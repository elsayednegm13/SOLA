import type {
  ChatStage,
  CityCode,
  GovernorateCode,
  InterestCode,
  LikesFilterCode,
  MarriageTimelineCode,
  MatchRequestStatus,
} from '@sola/shared';
import { apiRequest } from '../api-client';
import type { UserPhotoItem } from './media.api';
import type { ProfilePromptItem } from './profile.api';

export interface IncomingMatchRequestItem {
  requestId: string;
  introSentence: string;
  isPriority?: boolean;
  isSuperLike: boolean;
  superLikeNote?: string | null;
  status: MatchRequestStatus;
  expiresAt: string;
  createdAt: string;
  compatibilityScore: number;
  sender: {
    userId: string;
    firstName: string | null;
    age: number | null;
    governorateCode?: GovernorateCode | null;
    cityCode: CityCode | null;
    occupation: string | null;
    education: string | null;
    marriageTimeline: MarriageTimelineCode | null;
    interests: InterestCode[];
    prompts: ProfilePromptItem[];
    selfieVerified: boolean;
    idVerified: boolean;
    seriousnessScore: number;
    isOnlineNow: boolean;
    recentlyActive: boolean;
    isBoosted: boolean;
    isBlurred: boolean;
    photos: UserPhotoItem[];
  };
}

export interface IncomingRequestsResponse {
  filter?: LikesFilterCode;
  dailyCap: number;
  receivedToday: number;
  requests: IncomingMatchRequestItem[];
}

export interface OutgoingMatchRequestItem {
  requestId: string;
  introSentence: string;
  isPriority?: boolean;
  isSuperLike: boolean;
  superLikeNote?: string | null;
  status: MatchRequestStatus;
  selectedQuestionId: string | null;
  expiresAt: string;
  createdAt: string;
  respondedAt: string | null;
  receiver: {
    userId: string;
    firstName: string | null;
    age: number | null;
    cityCode: CityCode | null;
    selfieVerified: boolean;
    idVerified: boolean;
    isBlurred: boolean;
    photos: UserPhotoItem[];
  };
}

export interface OutgoingRequestsResponse {
  requests: OutgoingMatchRequestItem[];
}

export interface IcebreakerQuestionItem {
  id: string;
  code: string;
  category: { ar: string; en: string };
  text: { ar: string; en: string };
  sortOrder: number;
}

export interface AcceptMatchRequestResponse {
  requestId: string;
  status: MatchRequestStatus;
  conversationId: string;
  stage: ChatStage;
  icebreakerQuestionId: string;
}

export const RequestsApi = {
  getIncoming(filter?: LikesFilterCode): Promise<IncomingRequestsResponse> {
    const q = filter && filter !== 'all' ? `?filter=${encodeURIComponent(filter)}` : '';
    return apiRequest<IncomingRequestsResponse>(`/requests/incoming${q}`);
  },

  getOutgoing(): Promise<OutgoingRequestsResponse> {
    return apiRequest<OutgoingRequestsResponse>('/requests/outgoing');
  },

  getIcebreakerQuestions(): Promise<{ questions: IcebreakerQuestionItem[] }> {
    return apiRequest<{ questions: IcebreakerQuestionItem[] }>('/icebreaker/questions');
  },

  accept(requestId: string, selectedQuestionId: string): Promise<AcceptMatchRequestResponse> {
    return apiRequest<AcceptMatchRequestResponse>(`/requests/${requestId}/accept`, {
      method: 'POST',
      json: { selectedQuestionId },
    });
  },

  decline(
    requestId: string
  ): Promise<{ requestId: string; status: MatchRequestStatus; respondedAt: string }> {
    return apiRequest(`/requests/${requestId}/decline`, { method: 'POST' });
  },
};
