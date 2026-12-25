import type {
  CityCode,
  CountryCode,
  Gender,
  GovernorateCode,
  Language,
  MarriageTimelineCode,
  PrayerLevelCode,
  SkinToneCode,
} from '@sola/shared';
import { Platform } from 'react-native';
import { apiRequest } from '../api-client';
import { TokenStorage } from '../token-storage';

export interface RequestOtpResponse {
  sent: boolean;
  expiresInSeconds: number;
  devOtp?: string;
}

export interface VerifyOtpResponse {
  accessToken: string;
  refreshToken: string;
  expiresInSeconds: number;
  isNewUser: boolean;
  user: {
    id: string;
    countryCode: CountryCode;
    gender: Gender | null;
    onboardingCompleted: boolean;
    selfieVerified: boolean;
    idVerified: boolean;
  };
}

export interface CompleteOnboardingPayload {
  gender: Gender;
  marriageTimeline: MarriageTimelineCode;
  firstName: string;
  age: number;
  countryCode: CountryCode;
  governorateCode?: GovernorateCode;
  cityCode: CityCode;
  language?: Language;
  neighborhood?: string;
  heightCm?: number;
  weightKg?: number;
  skinTone?: SkinToneCode;
  prayerLevel?: PrayerLevelCode;
}

export const AuthApi = {
  async requestOtp(countryCode: CountryCode, phone: string): Promise<RequestOtpResponse> {
    const deviceId = await TokenStorage.getOrCreateDeviceId();
    return apiRequest<RequestOtpResponse>('/auth/otp/request', {
      method: 'POST',
      skipAuth: true,
      json: { countryCode, phone, deviceId },
    });
  },

  async verifyOtp(params: {
    countryCode: CountryCode;
    phone: string;
    otp: string;
    referralCode?: string;
  }): Promise<VerifyOtpResponse> {
    const deviceId = await TokenStorage.getOrCreateDeviceId();
    const platform =
      Platform.OS === 'ios' ? 'ios' : Platform.OS === 'android' ? 'android' : 'web';

    return apiRequest<VerifyOtpResponse>('/auth/otp/verify', {
      method: 'POST',
      skipAuth: true,
      json: {
        countryCode: params.countryCode,
        phone: params.phone,
        otp: params.otp,
        deviceId,
        platform,
        appVersion: '1.0.0',
        ...(params.referralCode ? { referralCode: params.referralCode } : {}),
      },
    });
  },

  completeOnboarding(payload: CompleteOnboardingPayload): Promise<{ onboardingCompleted: boolean }> {
    return apiRequest('/onboarding/complete', {
      method: 'POST',
      json: payload,
    });
  },

  async logout(): Promise<void> {
    const [refreshToken, deviceId] = await Promise.all([
      TokenStorage.getRefreshToken(),
      TokenStorage.getOrCreateDeviceId(),
    ]);
    try {
      await apiRequest('/auth/logout', {
        method: 'POST',
        json: {
          ...(refreshToken ? { refreshToken } : {}),
          deviceId,
        },
      });
    } catch {
      // Clear local credentials regardless of network outcome
    } finally {
      await TokenStorage.clearTokens();
    }
  },

  async deleteAccount(): Promise<{ deleted: boolean }> {
    const deviceId = await TokenStorage.getOrCreateDeviceId();
    const res = await apiRequest<{ deleted: boolean }>('/account', {
      method: 'DELETE',
      json: { deviceId },
    });
    await TokenStorage.clearTokens();
    return res;
  },
};
