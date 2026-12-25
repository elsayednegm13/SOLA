import type {
  BillingCycle,
  CountryCode,
  ManualPaymentStatus,
  PaymentProviderCode,
  PlanTier,
  SupportTicketStatus,
} from '@sola/shared';
import { apiRequest, appendFileToFormData } from '../api-client';
import {
  ConfigApi,
  getClientPlatform,
  type CountriesPlansResponse,
  type PaymentChannelDto,
} from './config.api';

export type { CountriesPlansResponse, PaymentChannelDto };

export interface SubscriptionSummary {
  id: string;
  tier: PlanTier;
  billingCycle: BillingCycle;
  provider: string;
  status: string;
  startsAt: string;
  endsAt: string;
  cancelledAt?: string | null;
  createdAt?: string;
}

export interface PaymentTransactionItem {
  id: string;
  subscriptionId: string | null;
  provider: string;
  countryCode: CountryCode;
  currencyCode: string;
  amount: number;
  discountAmount: number;
  promoCode: string | null;
  status: string;
  externalRef: string;
  createdAt: string;
}

export interface MySubscriptionResponse {
  effectiveTier: PlanTier;
  isFreeFemalePrivilege: boolean;
  activeSubscription: SubscriptionSummary | null;
  latestSubscription: SubscriptionSummary | null;
  transactions: PaymentTransactionItem[];
}

export interface CouponValidationResponse {
  valid: boolean;
  reason?: string;
  code: string;
  discountPercent: number;
  basePrice: number;
  discountAmount: number;
  finalPrice: number;
  currencyCode: string;
}

export interface VerifyIapResponse {
  verified: boolean;
  alreadyProcessed: boolean;
  transactionId: string;
  effectiveTier: PlanTier;
  isFreeFemalePrivilege: boolean;
  subscription: SubscriptionSummary | null;
}

export interface RestoreIapResponse {
  restored: boolean;
  effectiveTier: PlanTier;
  isFreeFemalePrivilege: boolean;
  activeSubscription: SubscriptionSummary | null;
}

export interface WebCheckoutSessionResponse {
  transactionId: string;
  externalRef: string;
  checkoutUrl: string;
  mode?: 'sandbox' | 'live';
  providerSessionId?: string;
  channelCode?: string;
  tier: 'gold' | 'diamond';
  billingCycle: BillingCycle;
  gateway: string;
  provider: string;
  basePrice: number;
  discountAmount: number;
  amount: number;
  currencyCode: string;
  promoCode: string | null;
  status: string;
}

export interface CancelSubscriptionResponse {
  cancelled: boolean;
  managedByStore: boolean;
  provider?: string;
  manageUrl?: string;
  message?: { ar: string; en: string };
  subscriptionId?: string;
  status?: string;
  cancelledAt?: string;
}

export interface SubmitManualTransferResponse {
  id: string;
  channelId: string;
  channelCode: string;
  channelName: { ar: string; en: string };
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
  receiptUrl: string | null;
  supportTicket: { id: string; ticketNumber: string } | null;
  createdAt: string;
}

export interface MyManualTransferItem {
  id: string;
  channel: {
    id: string;
    code: string;
    provider: PaymentProviderCode;
    name: { ar: string; en: string };
  };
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
  receiptUrl: string | null;
  supportTicket: { id: string; ticketNumber: string; status: SupportTicketStatus } | null;
  createdAt: string;
}

export const BillingApi = {
  getCountriesPlans(
    platform: 'web' | 'android' | 'ios' = getClientPlatform()
  ): Promise<CountriesPlansResponse> {
    return ConfigApi.getCountriesPlans(platform);
  },

  getSubscription(): Promise<MySubscriptionResponse> {
    return apiRequest<MySubscriptionResponse>('/billing/subscription');
  },

  validateCoupon(payload: {
    code: string;
    countryCode: CountryCode;
    tier: 'gold' | 'diamond';
    billingCycle: BillingCycle;
  }): Promise<CouponValidationResponse> {
    return apiRequest<CouponValidationResponse>('/billing/coupon/validate', {
      method: 'POST',
      json: payload,
    });
  },

  verifyIap(payload: {
    platform: 'apple_iap' | 'google_play';
    receiptOrToken: string;
    productId: string;
    countryCode: CountryCode;
  }): Promise<VerifyIapResponse> {
    return apiRequest<VerifyIapResponse>('/billing/iap/verify', { method: 'POST', json: payload });
  },

  restoreIap(payload: {
    platform: 'apple_iap' | 'google_play';
    receiptOrToken?: string;
  }): Promise<RestoreIapResponse> {
    return apiRequest<RestoreIapResponse>('/billing/iap/restore', { method: 'POST', json: payload });
  },

  createWebCheckoutSession(payload: {
    countryCode: CountryCode;
    tier: 'gold' | 'diamond';
    billingCycle: BillingCycle;
    channelCode?: string;
    gateway?: string;
    promoCode?: string;
  }): Promise<WebCheckoutSessionResponse> {
    return apiRequest<WebCheckoutSessionResponse>('/billing/web-checkout/session', {
      method: 'POST',
      json: payload,
    });
  },

  async submitManualTransfer(payload: {
    channelId: string;
    tier: 'gold' | 'diamond';
    billingCycle: BillingCycle;
    referenceNumber: string;
    promoCode?: string;
    senderNote?: string;
    openSupportTicket?: boolean;
    receiptImage?: { uri: string; filename?: string; mimeType?: string } | null;
  }): Promise<SubmitManualTransferResponse> {
    const formData = new FormData();
    formData.append('channelId', payload.channelId);
    formData.append('tier', payload.tier);
    formData.append('billingCycle', payload.billingCycle);
    formData.append('referenceNumber', payload.referenceNumber.trim());
    if (payload.promoCode?.trim()) {
      formData.append('promoCode', payload.promoCode.trim().toUpperCase());
    }
    if (payload.senderNote?.trim()) {
      formData.append('senderNote', payload.senderNote.trim());
    }
    formData.append('openSupportTicket', payload.openSupportTicket ? 'true' : 'false');

    if (payload.receiptImage?.uri) {
      await appendFileToFormData(
        formData,
        'receiptImage',
        payload.receiptImage.uri,
        payload.receiptImage.filename || 'transfer_receipt.jpg',
        payload.receiptImage.mimeType || 'image/jpeg'
      );
    }

    return apiRequest<SubmitManualTransferResponse>('/billing/manual-transfers', {
      method: 'POST',
      formData,
    });
  },

  listMyManualTransfers(): Promise<{ requests: MyManualTransferItem[] }> {
    return apiRequest<{ requests: MyManualTransferItem[] }>('/billing/manual-transfers/me');
  },

  cancelSubscription(): Promise<CancelSubscriptionResponse> {
    return apiRequest<CancelSubscriptionResponse>('/billing/subscription/cancel', {
      method: 'POST',
    });
  },
};
