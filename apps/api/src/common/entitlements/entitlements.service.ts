import { Injectable } from '@nestjs/common';
import { Gender, PlanTier, SubscriptionStatus } from '@prisma/client';
import { BUSINESS_RULES } from '@sola/shared';

export interface EntitlementUserInput {
  gender: Gender | null;
  selfieVerified: boolean;
  idVerified: boolean;
}

export interface ActiveSubscriptionInput {
  tier: PlanTier;
  status: SubscriptionStatus;
  endsAt: Date;
}

export interface ResolvedEntitlement {
  effectiveTier: PlanTier;
  isFreeFemalePrivilege: boolean;
}

@Injectable()
export class EntitlementsService {
  /**
   * Core Sola business rule:
   * Verified women (live selfie or government ID verified) receive Diamond tier privileges free forever.
   * Unverified women remain on 'free' until actual camera/ID verification succeeds.
   */
  resolveEffectiveTier(
    user: EntitlementUserInput,
    activeSubscription?: ActiveSubscriptionInput | null
  ): ResolvedEntitlement {
    if (user.gender === Gender.female && (user.selfieVerified || user.idVerified)) {
      return {
        effectiveTier: PlanTier.diamond,
        isFreeFemalePrivilege: true,
      };
    }

    const now = new Date();
    if (
      activeSubscription &&
      (activeSubscription.status === SubscriptionStatus.active ||
        activeSubscription.status === SubscriptionStatus.grace_period) &&
      activeSubscription.endsAt > now
    ) {
      return {
        effectiveTier: activeSubscription.tier,
        isFreeFemalePrivilege: false,
      };
    }

    return {
      effectiveTier: PlanTier.free,
      isFreeFemalePrivilege: false,
    };
  }

  getDailyLikesLimit(effectiveTier: PlanTier, configuredFreeLimit?: number | null): number {
    if (effectiveTier === PlanTier.free) {
      return configuredFreeLimit && configuredFreeLimit > 0
        ? configuredFreeLimit
        : BUSINESS_RULES.FREE_DAILY_PROPOSALS_LIMIT;
    }
    return BUSINESS_RULES.PREMIUM_DAILY_PROPOSALS_LIMIT;
  }

  getWeeklySuperLikesLimit(effectiveTier: PlanTier): number {
    if (effectiveTier === PlanTier.diamond) return BUSINESS_RULES.SUPER_LIKE_WEEKLY_QUOTA.diamond;
    if (effectiveTier === PlanTier.gold) return BUSINESS_RULES.SUPER_LIKE_WEEKLY_QUOTA.gold;
    return BUSINESS_RULES.SUPER_LIKE_WEEKLY_QUOTA.free;
  }

  getMonthlyBoostsLimit(effectiveTier: PlanTier): number {
    if (effectiveTier === PlanTier.diamond) return BUSINESS_RULES.BOOST_MONTHLY_QUOTA.diamond;
    if (effectiveTier === PlanTier.gold) return BUSINESS_RULES.BOOST_MONTHLY_QUOTA.gold;
    return BUSINESS_RULES.BOOST_MONTHLY_QUOTA.free;
  }
}
