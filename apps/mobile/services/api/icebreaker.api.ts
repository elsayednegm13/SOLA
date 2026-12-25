import type { ChatStage, CityCode } from '@sola/shared';
import { apiRequest } from '../api-client';
import type { UserPhotoItem } from './media.api';

export interface IcebreakerVaultResponse {
  conversationId: string;
  stage: ChatStage;
  question: {
    id: string;
    code: string;
    category: { ar: string; en: string };
    text: { ar: string; en: string };
  };
  isRevealed: boolean;
  revealedAt: string | null;
  myAnswer: string | null;
  partnerHasAnswered: boolean;
  partnerAnswer: string | null;
  partner: {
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

export interface SubmitIcebreakerAnswerResponse {
  conversationId: string;
  stage: ChatStage;
  isRevealed: boolean;
  revealedAt: string | null;
  myAnswer: string;
  partnerHasAnswered: boolean;
  partnerAnswer: string | null;
}

export const IcebreakerApi = {
  getVault(conversationId: string): Promise<IcebreakerVaultResponse> {
    return apiRequest<IcebreakerVaultResponse>(`/conversations/${conversationId}/icebreaker`);
  },

  submitAnswer(conversationId: string, answer: string): Promise<SubmitIcebreakerAnswerResponse> {
    return apiRequest<SubmitIcebreakerAnswerResponse>(
      `/conversations/${conversationId}/icebreaker/answer`,
      {
        method: 'POST',
        json: { answer },
      }
    );
  },
};
