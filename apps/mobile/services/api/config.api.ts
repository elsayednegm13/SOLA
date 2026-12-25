import type {
  CityCode,
  CountryCode,
  ExploreCategoryCode,
  InterestCode,
  PaymentChannelType,
  PaymentProviderCode,
  PromptTemplateCode,
} from '@sola/shared';
import { Platform } from 'react-native';
import { apiRequest } from '../api-client';

export interface PaymentChannelDto {
  id: string;
  code: string;
  name: { ar: string; en: string };
  subtitle: { ar: string | null; en: string | null };
  type: PaymentChannelType;
  provider: PaymentProviderCode;
  accountTitle: string | null;
  accountIdentifier: string | null;
  instructions: { ar: string | null; en: string | null };
  requiresReceipt: boolean;
  requiresReference: boolean;
  showOnWeb: boolean;
  showOnAndroid: boolean;
  showOnIos: boolean;
  sortOrder: number;
}

export interface BootstrapCountryConfig {
  countryCode: CountryCode;
  dialCode: string;
  flag: string;
  name: { ar: string; en: string };
  defaultCity?: CityCode;
  currencyCode: string;
  currencySymbol: { ar: string; en: string };
  pricing: {
    goldMonthly: number;
    goldSixMonths: number;
    diamondMonthly: number;
  };
  storeProducts: {
    apple: {
      goldMonthly: string | null;
      goldSixMonths: string | null;
      diamondMonthly: string | null;
    };
    google: {
      goldMonthly: string | null;
      goldSixMonths: string | null;
      diamondMonthly: string | null;
    };
  };
  enabledWebGateways: string[];
  channels?: PaymentChannelDto[];
}

export interface CountriesPlansResponse {
  platform: 'web' | 'android' | 'ios';
  playStoreReviewSafeMode: boolean;
  countries: Array<BootstrapCountryConfig & { channels: PaymentChannelDto[] }>;
}

export interface BootstrapConfigResponse {
  countries: BootstrapCountryConfig[];
  remoteConfig: {
    maintenance_mode?: boolean;
    play_store_review_safe_mode?: boolean;
    require_icebreaker_before_chat?: boolean;
    free_daily_likes_limit?: number;
    active_chat_cap?: number;
    enabled_countries?: CountryCode[];
    min_ios_version?: string;
    min_android_version?: string;
    [key: string]: unknown;
  };
  lookups?: {
    exploreCategories?: Record<
      ExploreCategoryCode,
      {
        code: ExploreCategoryCode;
        title: { ar: string; en: string };
        description: { ar: string; en: string };
        icon: string;
      }
    >;
    interests?: Record<
      InterestCode,
      {
        code: InterestCode;
        label: { ar: string; en: string };
        icon: string;
      }
    >;
    promptTemplates?: Record<
      PromptTemplateCode,
      {
        code: PromptTemplateCode;
        prompt: { ar: string; en: string };
      }
    >;
    [key: string]: unknown;
  };
}

export function getClientPlatform(): 'web' | 'android' | 'ios' {
  if (Platform.OS === 'ios') return 'ios';
  if (Platform.OS === 'android') return 'android';
  return 'web';
}

export const ConfigApi = {
  getBootstrap(): Promise<BootstrapConfigResponse> {
    return apiRequest<BootstrapConfigResponse>('/config/bootstrap', { skipAuth: true });
  },

  getCountriesPlans(
    platform: 'web' | 'android' | 'ios' = getClientPlatform()
  ): Promise<CountriesPlansResponse> {
    return apiRequest<CountriesPlansResponse>(
      `/config/countries-plans?platform=${encodeURIComponent(platform)}`,
      { skipAuth: true }
    );
  },
};
