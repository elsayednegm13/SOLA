import { Injectable } from '@nestjs/common';
import { BillingCycle, PlanTier } from '@prisma/client';
import * as crypto from 'node:crypto';
import {
  IapReceiptVerifierProvider,
  VerifiedIapReceipt,
  VerifyIapInput,
} from './iap-verifier.interface';

const DAYS_MONTHLY = 30;
const DAYS_SIX_MONTHS = 180;

@Injectable()
export class DevSandboxIapVerifierProvider implements IapReceiptVerifierProvider {
  async verifyReceipt(input: VerifyIapInput): Promise<VerifiedIapReceipt | null> {
    const token = (input.receiptOrToken ?? '').trim();
    if (!token) return null;

    // Never accept sandbox tokens in strict production unless explicitly enabled
    if (process.env.NODE_ENV === 'production' && process.env.ALLOW_SANDBOX_IAP !== 'true') {
      return null;
    }

    const expectedPrefix = input.platform === 'apple_iap' ? 'sandbox_apple_' : 'sandbox_google_';
    if (!token.startsWith(expectedPrefix) || token.length < expectedPrefix.length + 4) {
      return null;
    }

    const hint = `${input.productId ?? ''} ${token}`.toLowerCase();
    const isDiamond = hint.includes('diamond');
    const isSixMonths = !isDiamond && (hint.includes('6m') || hint.includes('six_months'));

    const tier: Exclude<PlanTier, 'free'> = isDiamond ? PlanTier.diamond : PlanTier.gold;
    const billingCycle: BillingCycle = isSixMonths
      ? BillingCycle.six_months
      : BillingCycle.monthly;

    const startsAt = new Date();
    const durationDays = billingCycle === BillingCycle.six_months ? DAYS_SIX_MONTHS : DAYS_MONTHLY;
    const endsAt = new Date(startsAt.getTime() + durationDays * 24 * 60 * 60 * 1000);

    const digest = crypto
      .createHash('sha256')
      .update(`${input.platform}:${token}`)
      .digest('hex')
      .slice(0, 32);

    return {
      valid: true,
      externalRef: `iap_${input.platform}_${digest}`,
      externalSubscriptionId: `sub_${input.platform}_${digest.slice(0, 20)}`,
      tier,
      billingCycle,
      startsAt,
      endsAt,
      rawPayload: {
        sandbox: true,
        platform: input.platform,
        productId: input.productId ?? null,
        tier,
        billingCycle,
      },
    };
  }
}
