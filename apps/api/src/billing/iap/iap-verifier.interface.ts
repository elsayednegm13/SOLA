import { BillingCycle, PlanTier } from '@prisma/client';

export const IAP_VERIFIER_PROVIDER = Symbol('IAP_VERIFIER_PROVIDER');

export type IapPlatform = 'apple_iap' | 'google_play';

export interface VerifyIapInput {
  platform: IapPlatform;
  receiptOrToken: string;
  productId?: string;
}

export interface VerifiedIapReceipt {
  valid: boolean;
  externalRef: string;
  externalSubscriptionId: string;
  tier: Exclude<PlanTier, 'free'>;
  billingCycle: BillingCycle;
  startsAt: Date;
  endsAt: Date;
  rawPayload: Record<string, unknown>;
}

export interface IapReceiptVerifierProvider {
  verifyReceipt(input: VerifyIapInput): Promise<VerifiedIapReceipt | null>;
}
