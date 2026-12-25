import type { CityCode, ReportReasonCode } from '@sola/shared';
import { apiRequest } from '../api-client';

export interface PrivacySettingsResponse {
  blurMyPhotos: boolean;
  incognitoMode: boolean;
  waliMode: boolean;
  waliName: string | null;
  waliPhone: string | null;
  travelCityCode: CityCode | null;
  dailyRequestCap: number;
  pauseMatchmaking: boolean;
  blockedCities: CityCode[];
}

export interface UpdatePrivacyPayload {
  blurMyPhotos?: boolean;
  incognitoMode?: boolean;
  waliMode?: boolean;
  waliName?: string;
  waliPhone?: string;
  travelCityCode?: CityCode | null;
  dailyRequestCap?: number;
  pauseMatchmaking?: boolean;
  blockedCities?: CityCode[];
}

export interface BlockedUserItem {
  id: string;
  firstName: string | null;
  blockedAt: string;
}

export const PrivacyApi = {
  getMyPrivacy(): Promise<PrivacySettingsResponse> {
    return apiRequest<PrivacySettingsResponse>('/me/privacy');
  },

  updateMyPrivacy(payload: UpdatePrivacyPayload): Promise<PrivacySettingsResponse> {
    return apiRequest<PrivacySettingsResponse>('/me/privacy', {
      method: 'PATCH',
      json: payload,
    });
  },

  listBlockedUsers(): Promise<{ blockedUsers: BlockedUserItem[] }> {
    return apiRequest<{ blockedUsers: BlockedUserItem[] }>('/safety/blocked-users');
  },

  blockUser(payload: {
    targetUserId: string;
    reasonCode?: ReportReasonCode;
    details?: string;
    conversationId?: string;
  }) {
    return apiRequest('/safety/block', { method: 'POST', json: payload });
  },

  unblockUser(targetUserId: string): Promise<{ unblocked: boolean; targetUserId: string }> {
    return apiRequest(`/safety/blocked-users/${targetUserId}`, { method: 'DELETE' });
  },
};
