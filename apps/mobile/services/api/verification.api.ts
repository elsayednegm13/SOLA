import type { IdDocType, IdVerificationStatus, PlanTier } from '@sola/shared';
import { apiRequest, appendFileToFormData } from '../api-client';

export type SelfieChallenge = 'look_straight' | 'turn_slightly_left' | 'smile_naturally';

export interface SelfieSessionResponse {
  sessionToken: string;
  challenge: SelfieChallenge;
  expiresInSeconds: number;
}

export interface SubmitSelfieResponse {
  selfieVerified: boolean;
  selfieVerifiedAt: string;
  seriousnessScore: number;
  completionPct: number;
  effectiveTier: PlanTier;
  isFreeFemalePrivilege: boolean;
}

export interface VerificationStatusResponse {
  selfieVerified: boolean;
  selfieVerifiedAt: string | null;
  idVerified: boolean;
  idStatus: IdVerificationStatus;
  latestIdRequest: {
    id: string;
    docType: IdDocType | null;
    status: 'pending' | 'verified' | 'rejected';
    rejectReason: string | null;
    createdAt: string;
    reviewedAt: string | null;
  } | null;
}

export const VerificationApi = {
  createSelfieSession(): Promise<SelfieSessionResponse> {
    return apiRequest<SelfieSessionResponse>('/verification/selfie/session', { method: 'POST' });
  },

  async submitSelfie(sessionToken: string, selfieUri: string): Promise<SubmitSelfieResponse> {
    const formData = new FormData();
    formData.append('sessionToken', sessionToken);
    await appendFileToFormData(
      formData,
      'selfieImage',
      selfieUri,
      `selfie_${Date.now()}.jpg`,
      'image/jpeg'
    );
    return apiRequest<SubmitSelfieResponse>('/verification/selfie/submit', {
      method: 'POST',
      formData,
    });
  },

  async submitGovernmentId(params: {
    docType: IdDocType;
    fullName: string;
    last4?: string;
    frontUri: string;
    backUri?: string | null;
  }): Promise<{ requestId: string; docType: IdDocType; status: string; submittedAt: string }> {
    const formData = new FormData();
    formData.append('docType', params.docType);
    formData.append('fullName', params.fullName.trim());
    if (params.last4 && params.last4.trim().length === 4) {
      formData.append('last4', params.last4.trim());
    }
    await appendFileToFormData(
      formData,
      'frontImage',
      params.frontUri,
      `id_front_${Date.now()}.jpg`,
      'image/jpeg'
    );
    if (params.backUri) {
      await appendFileToFormData(
        formData,
        'backImage',
        params.backUri,
        `id_back_${Date.now()}.jpg`,
        'image/jpeg'
      );
    }
    return apiRequest('/verification/id/submit', { method: 'POST', formData });
  },

  getStatus(): Promise<VerificationStatusResponse> {
    return apiRequest<VerificationStatusResponse>('/verification/status');
  },
};
