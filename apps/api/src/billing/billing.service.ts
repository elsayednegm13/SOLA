import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import {
  BillingCycle,
  BillingProvider,
  CountryCode,
  CountryPricing,
  PaymentChannelType,
  PaymentTransactionStatus,
  PlanTier,
  Prisma,
  SubscriptionStatus,
} from '@prisma/client';
import { COUNTRY_LOOKUPS } from '@sola/shared';
import * as crypto from 'node:crypto';
import { EntitlementsService } from '../common/entitlements/entitlements.service';
import { PrismaService } from '../prisma/prisma.service';
import { RealtimeService } from '../realtime/realtime.service';
import {
  BillingWebhookDto,
  CreateWebCheckoutDto,
  RestoreIapDto,
  ValidateCouponDto,
  VerifyIapDto,
} from './dto/billing.dto';
import { PaymentGatewayRegistry } from './gateways/payment-gateway.registry';
import {
  IAP_VERIFIER_PROVIDER,
  IapReceiptVerifierProvider,
} from './iap/iap-verifier.interface';

const DAYS_MONTHLY = 30;
const DAYS_SIX_MONTHS = 180;

interface LockedTransactionRow {
  id: string;
  user_id: string;
  subscription_id: string | null;
  provider: string;
  status: string;
  promo_code: string | null;
  raw_payload_json: Record<string, unknown> | null;
}

@Injectable()
export class BillingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly entitlements: EntitlementsService,
    private readonly gatewayRegistry: PaymentGatewayRegistry,
    private readonly realtime: RealtimeService,
    @Inject(IAP_VERIFIER_PROVIDER)
    private readonly iapVerifier: IapReceiptVerifierProvider
  ) {}

  private mapGatewayToProvider(gateway: string): BillingProvider {
    switch (gateway.toLowerCase()) {
      case 'qpay':
      case 'skipcash':
        return BillingProvider.qpay;
      case 'myfatoorah':
      case 'mada':
      case 'stc_pay':
      case 'knet':
      case 'cliq':
      case 'card':
        return BillingProvider.myfatoorah;
      case 'paymob':
        return BillingProvider.paymob;
      case 'fawry':
      case 'meeza':
        return BillingProvider.fawry;
      case 'tap':
        return BillingProvider.tap;
      case 'manual_transfer':
      case 'instapay':
      case 'vodafone_cash':
      case 'bank_transfer':
        return BillingProvider.manual_transfer;
      case 'web_sandbox':
        return BillingProvider.web_sandbox;
      default:
        return BillingProvider.web_sandbox;
    }
  }

  private resolvePlanBasePrice(
    pricing: CountryPricing,
    tier: 'gold' | 'diamond',
    billingCycle: BillingCycle
  ): number {
    if (tier === 'diamond') {
      if (billingCycle !== BillingCycle.monthly) {
        throw new BadRequestException({
          statusCode: 400,
          error: 'INVALID_PLAN_CYCLE',
          message: 'Diamond plan is billed monthly only.',
        });
      }
      return Number(pricing.diamondMonthlyPrice);
    }

    return billingCycle === BillingCycle.six_months
      ? Number(pricing.goldSixMonthsPrice)
      : Number(pricing.goldMonthlyPrice);
  }

  private computeDurationMs(billingCycle: BillingCycle): number {
    const days = billingCycle === BillingCycle.six_months ? DAYS_SIX_MONTHS : DAYS_MONTHLY;
    return days * 24 * 60 * 60 * 1000;
  }

  private async assertNotFreeForVerifiedFemale(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, gender: true, selfieVerified: true, idVerified: true },
    });
    if (!user) throw new NotFoundException('User not found.');

    const entitlement = this.entitlements.resolveEffectiveTier(user, null);
    if (entitlement.isFreeFemalePrivilege) {
      throw new ConflictException({
        statusCode: 409,
        error: 'ALREADY_FREE_FOR_VERIFIED_FEMALE',
        message: {
          ar: 'مزايا الباقة الماسية مجانية بالكامل للفتيات الموثّقات في سولا؛ لا حاجة للدفع.',
          en: 'Diamond privileges are permanently free for verified women on Sola; payment is not required.',
        },
      });
    }

    return user;
  }

  private async getActiveCountryPricing(countryCode: CountryCode): Promise<CountryPricing> {
    const cp = await this.prisma.countryPricing.findFirst({
      where: { countryCode, isActive: true },
    });
    if (!cp) {
      throw new NotFoundException({
        statusCode: 404,
        error: 'COUNTRY_PRICING_NOT_FOUND',
        message: `Pricing is not active for country ${countryCode}.`,
      });
    }
    return cp;
  }

  private async evaluatePromoCode(code: string, basePrice: number) {
    const normalized = code.trim().toUpperCase();
    const promo = await this.prisma.promoCode.findUnique({
      where: { code: normalized },
    });

    const now = new Date();
    if (!promo || !promo.isActive) {
      return {
        valid: false as const,
        reason: 'PROMO_NOT_FOUND_OR_INACTIVE',
        code: normalized,
        discountPercent: 0,
        basePrice,
        discountAmount: 0,
        finalPrice: basePrice,
      };
    }

    if (promo.expiresAt && promo.expiresAt <= now) {
      return {
        valid: false as const,
        reason: 'PROMO_EXPIRED',
        code: promo.code,
        discountPercent: 0,
        basePrice,
        discountAmount: 0,
        finalPrice: basePrice,
      };
    }

    if (promo.maxUses !== null && promo.currentUses >= promo.maxUses) {
      return {
        valid: false as const,
        reason: 'PROMO_MAX_USES_REACHED',
        code: promo.code,
        discountPercent: 0,
        basePrice,
        discountAmount: 0,
        finalPrice: basePrice,
      };
    }

    const discountAmount = Number(((basePrice * promo.discountPercent) / 100).toFixed(2));
    const finalPrice = Number(Math.max(0, basePrice - discountAmount).toFixed(2));

    return {
      valid: true as const,
      promoId: promo.id,
      code: promo.code,
      discountPercent: promo.discountPercent,
      basePrice,
      discountAmount,
      finalPrice,
    };
  }

  // ===========================================================================
  // 1. PUBLIC: COUNTRIES, PLANS & DYNAMIC PLATFORM-AWARE PAYMENT CHANNELS
  // ===========================================================================

  async getCountriesPlans(platform: 'web' | 'android' | 'ios' = 'web') {
    const [rows, allChannels, safeModeRow] = await Promise.all([
      this.prisma.countryPricing.findMany({
        where: { isActive: true },
        orderBy: { countryCode: 'asc' },
      }),
      this.prisma.paymentChannel.findMany({
        where: { isActive: true },
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      }),
      this.prisma.appRemoteConfig.findUnique({
        where: { key: 'play_store_review_safe_mode' },
      }),
    ]);

    // Fail-safe: default to true if key is absent so Play Store / App Store compliance holds
    const playStoreReviewSafeMode = safeModeRow ? safeModeRow.valueJson === true : true;

    const channelsByCountry = new Map<CountryCode, typeof allChannels>();
    for (const ch of allChannels) {
      const visibleOnPlatform =
        platform === 'android'
          ? ch.showOnAndroid
          : platform === 'ios'
          ? ch.showOnIos
          : ch.showOnWeb;

      if (!visibleOnPlatform) continue;

      if (
        (platform === 'android' || platform === 'ios') &&
        playStoreReviewSafeMode &&
        ch.type !== PaymentChannelType.store_iap
      ) {
        continue;
      }

      const list = channelsByCountry.get(ch.countryCode) ?? [];
      list.push(ch);
      channelsByCountry.set(ch.countryCode, list);
    }

    return {
      platform,
      playStoreReviewSafeMode,
      countries: rows.map((cp) => {
        const meta = COUNTRY_LOOKUPS[cp.countryCode];
        const countryChannels = channelsByCountry.get(cp.countryCode) ?? [];
        return {
          countryCode: cp.countryCode,
          name: meta.name,
          dialCode: meta.dialCode,
          flag: meta.flag,
          currencyCode: cp.currencyCode,
          currencySymbol: { ar: cp.currencySymbolAr, en: cp.currencySymbolEn },
          pricing: {
            goldMonthly: Number(cp.goldMonthlyPrice),
            goldSixMonths: Number(cp.goldSixMonthsPrice),
            diamondMonthly: Number(cp.diamondMonthlyPrice),
          },
          storeProducts: {
            apple: {
              goldMonthly: cp.appleGoldMonthlyProductId,
              goldSixMonths: cp.appleGoldSixMonthsProductId,
              diamondMonthly: cp.appleDiamondMonthlyProductId,
            },
            google: {
              goldMonthly: cp.googleGoldMonthlyProductId,
              goldSixMonths: cp.googleGoldSixMonthsProductId,
              diamondMonthly: cp.googleDiamondMonthlyProductId,
            },
          },
          enabledWebGateways: Array.isArray(cp.enabledWebGateways) ? cp.enabledWebGateways : [],
          channels: countryChannels.map((ch) => ({
            id: ch.id,
            code: ch.code,
            name: { ar: ch.nameAr, en: ch.nameEn },
            subtitle: { ar: ch.subtitleAr, en: ch.subtitleEn },
            type: ch.type,
            provider: ch.provider,
            accountTitle: ch.accountTitle,
            accountIdentifier: ch.accountIdentifier,
            instructions: { ar: ch.instructionsAr, en: ch.instructionsEn },
            requiresReceipt: ch.requiresReceipt,
            requiresReference: ch.requiresReference,
            showOnWeb: ch.showOnWeb,
            showOnAndroid: ch.showOnAndroid,
            showOnIos: ch.showOnIos,
            sortOrder: ch.sortOrder,
          })),
        };
      }),
    };
  }

  // ===========================================================================
  // 2. USER SUBSCRIPTION & TRANSACTIONS
  // ===========================================================================

  async getMySubscription(userId: string) {
    const now = new Date();
    const [user, activeSub, latestSub, transactions] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: userId },
        select: { id: true, gender: true, selfieVerified: true, idVerified: true },
      }),
      this.prisma.subscription.findFirst({
        where: {
          userId,
          status: { in: [SubscriptionStatus.active, SubscriptionStatus.grace_period] },
          endsAt: { gt: now },
        },
        orderBy: { endsAt: 'desc' },
      }),
      this.prisma.subscription.findFirst({
        where: { userId },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.paymentTransaction.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take: 10,
      }),
    ]);

    if (!user) throw new NotFoundException('User not found.');

    const entitlement = this.entitlements.resolveEffectiveTier(user, activeSub);

    const formatSub = (sub: typeof activeSub) =>
      sub
        ? {
            id: sub.id,
            tier: sub.tier,
            billingCycle: sub.billingCycle,
            provider: sub.provider,
            status: sub.status,
            startsAt: sub.startsAt,
            endsAt: sub.endsAt,
            cancelledAt: sub.cancelledAt,
            createdAt: sub.createdAt,
          }
        : null;

    return {
      effectiveTier: entitlement.effectiveTier,
      isFreeFemalePrivilege: entitlement.isFreeFemalePrivilege,
      activeSubscription: formatSub(activeSub),
      latestSubscription: formatSub(latestSub),
      transactions: transactions.map((t) => ({
        id: t.id,
        subscriptionId: t.subscriptionId,
        provider: t.provider,
        countryCode: t.countryCode,
        currencyCode: t.currencyCode,
        amount: Number(t.amount),
        discountAmount: Number(t.discountAmount),
        promoCode: t.promoCode,
        status: t.status,
        externalRef: t.externalRef,
        createdAt: t.createdAt,
      })),
    };
  }

  // ===========================================================================
  // 3. COUPON VALIDATION
  // ===========================================================================

  async validateCoupon(dto: ValidateCouponDto) {
    const cp = await this.getActiveCountryPricing(dto.countryCode);
    const basePrice = this.resolvePlanBasePrice(cp, dto.tier, dto.billingCycle);
    const evaluated = await this.evaluatePromoCode(dto.code, basePrice);

    return {
      valid: evaluated.valid,
      ...(!evaluated.valid ? { reason: evaluated.reason } : {}),
      code: evaluated.code,
      discountPercent: evaluated.discountPercent,
      basePrice: evaluated.basePrice,
      discountAmount: evaluated.discountAmount,
      finalPrice: evaluated.finalPrice,
      currencyCode: cp.currencyCode,
    };
  }

  // ===========================================================================
  // 4. IN-APP PURCHASE VERIFICATION (APPLE STOREKIT / GOOGLE PLAY)
  // ===========================================================================

  async verifyIap(userId: string, dto: VerifyIapDto) {
    const user = await this.assertNotFreeForVerifiedFemale(userId);
    const cp = await this.getActiveCountryPricing(dto.countryCode);

    const verified = await this.iapVerifier.verifyReceipt({
      platform: dto.platform,
      receiptOrToken: dto.receiptOrToken,
      productId: dto.productId,
    });

    if (!verified || !verified.valid) {
      throw new BadRequestException({
        statusCode: 400,
        error: 'INVALID_RECEIPT',
        message: {
          ar: 'إيصال الشراء غير صالح أو تعذّر التحقق منه من المتجر.',
          en: 'Invalid or unverifiable in-app purchase receipt.',
        },
      });
    }

    const basePrice = this.resolvePlanBasePrice(cp, verified.tier, verified.billingCycle);
    const provider =
      dto.platform === 'apple_iap' ? BillingProvider.apple_iap : BillingProvider.google_play;

    const result = await this.prisma.$transaction(async (tx) => {
      const existingTxn = await tx.paymentTransaction.findUnique({
        where: { externalRef: verified.externalRef },
        include: { subscription: true },
      });

      if (existingTxn) {
        if (existingTxn.userId !== userId) {
          throw new ConflictException({
            statusCode: 409,
            error: 'RECEIPT_ALREADY_CLAIMED',
            message: 'This store receipt is already associated with another account.',
          });
        }

        return {
          alreadyProcessed: true,
          subscription: existingTxn.subscription,
          transactionId: existingTxn.id,
        };
      }

      // Expire any previous active subscriptions before activating new tier
      await tx.subscription.updateMany({
        where: {
          userId,
          status: { in: [SubscriptionStatus.active, SubscriptionStatus.grace_period] },
        },
        data: { status: SubscriptionStatus.expired },
      });

      const sub = await tx.subscription.create({
        data: {
          userId,
          tier: verified.tier,
          billingCycle: verified.billingCycle,
          provider,
          externalSubscriptionId: verified.externalSubscriptionId,
          status: SubscriptionStatus.active,
          startsAt: verified.startsAt,
          endsAt: verified.endsAt,
        },
      });

      const txn = await tx.paymentTransaction.create({
        data: {
          userId,
          subscriptionId: sub.id,
          provider,
          countryCode: dto.countryCode,
          currencyCode: cp.currencyCode,
          amount: basePrice,
          discountAmount: 0,
          status: PaymentTransactionStatus.succeeded,
          externalRef: verified.externalRef,
          rawPayloadJson: verified.rawPayload as Prisma.InputJsonValue,
        },
      });

      return {
        alreadyProcessed: false,
        subscription: sub,
        transactionId: txn.id,
      };
    });

    const entitlement = this.entitlements.resolveEffectiveTier(user, result.subscription);

    return {
      verified: true,
      alreadyProcessed: result.alreadyProcessed,
      transactionId: result.transactionId,
      effectiveTier: entitlement.effectiveTier,
      isFreeFemalePrivilege: entitlement.isFreeFemalePrivilege,
      subscription: result.subscription
        ? {
            id: result.subscription.id,
            tier: result.subscription.tier,
            billingCycle: result.subscription.billingCycle,
            provider: result.subscription.provider,
            status: result.subscription.status,
            startsAt: result.subscription.startsAt,
            endsAt: result.subscription.endsAt,
          }
        : null,
    };
  }

  // ===========================================================================
  // 5. IN-APP PURCHASE RESTORE
  // ===========================================================================

  async restoreIap(userId: string, dto: RestoreIapDto) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, gender: true, selfieVerified: true, idVerified: true },
    });
    if (!user) throw new NotFoundException('User not found.');

    const provider =
      dto.platform === 'apple_iap' ? BillingProvider.apple_iap : BillingProvider.google_play;
    const now = new Date();

    if (dto.receiptOrToken) {
      const verified = await this.iapVerifier.verifyReceipt({
        platform: dto.platform,
        receiptOrToken: dto.receiptOrToken,
      });

      if (!verified || !verified.valid) {
        throw new BadRequestException({
          statusCode: 400,
          error: 'INVALID_RECEIPT',
          message: 'Unable to restore: receipt is invalid.',
        });
      }

      const existingSub = await this.prisma.subscription.findFirst({
        where: {
          userId,
          provider,
          externalSubscriptionId: verified.externalSubscriptionId,
        },
        orderBy: { endsAt: 'desc' },
      });

      if (existingSub && existingSub.endsAt > now) {
        const synced =
          existingSub.status === SubscriptionStatus.active
            ? existingSub
            : await this.prisma.subscription.update({
                where: { id: existingSub.id },
                data: { status: SubscriptionStatus.active, cancelledAt: null },
              });

        const entitlement = this.entitlements.resolveEffectiveTier(user, synced);
        return {
          restored: true,
          effectiveTier: entitlement.effectiveTier,
          isFreeFemalePrivilege: entitlement.isFreeFemalePrivilege,
          activeSubscription: {
            id: synced.id,
            tier: synced.tier,
            billingCycle: synced.billingCycle,
            provider: synced.provider,
            status: synced.status,
            startsAt: synced.startsAt,
            endsAt: synced.endsAt,
          },
        };
      }
    }

    const activeSub = await this.prisma.subscription.findFirst({
      where: {
        userId,
        provider,
        status: { in: [SubscriptionStatus.active, SubscriptionStatus.grace_period] },
        endsAt: { gt: now },
      },
      orderBy: { endsAt: 'desc' },
    });

    const entitlement = this.entitlements.resolveEffectiveTier(user, activeSub);
    return {
      restored: Boolean(activeSub),
      effectiveTier: entitlement.effectiveTier,
      isFreeFemalePrivilege: entitlement.isFreeFemalePrivilege,
      activeSubscription: activeSub
        ? {
            id: activeSub.id,
            tier: activeSub.tier,
            billingCycle: activeSub.billingCycle,
            provider: activeSub.provider,
            status: activeSub.status,
            startsAt: activeSub.startsAt,
            endsAt: activeSub.endsAt,
          }
        : null,
    };
  }

  // ===========================================================================
  // 6. WEB CHECKOUT SESSION (HYBRID REGIONAL GATEWAYS + SANDBOX)
  // ===========================================================================

  async createWebCheckoutSession(userId: string, dto: CreateWebCheckoutDto) {
    await this.assertNotFreeForVerifiedFemale(userId);
    const cp = await this.getActiveCountryPricing(dto.countryCode);

    if (!dto.channelCode && !dto.gateway) {
      throw new BadRequestException({
        statusCode: 400,
        error: 'PAYMENT_CHANNEL_REQUIRED',
        message: 'Provide either channelCode or gateway.',
      });
    }

    let resolvedGateway: string;
    let resolvedChannelCode: string;
    let adapter = this.gatewayRegistry.resolveByProviderParam('web_sandbox')!;

    if (dto.channelCode) {
      const channel = await this.prisma.paymentChannel.findUnique({
        where: { code: dto.channelCode },
      });

      if (
        !channel ||
        !channel.isActive ||
        channel.countryCode !== dto.countryCode ||
        channel.type !== PaymentChannelType.online_gateway
      ) {
        throw new BadRequestException({
          statusCode: 400,
          error: 'INVALID_PAYMENT_CHANNEL',
          message: `Online payment channel "${dto.channelCode}" is not active for ${dto.countryCode}.`,
        });
      }

      resolvedGateway = channel.provider;
      resolvedChannelCode = channel.code;
      adapter = this.gatewayRegistry.resolveForGateway(channel.provider, dto.countryCode);
    } else {
      const gatewayInput = dto.gateway!;
      const enabledGateways = Array.isArray(cp.enabledWebGateways)
        ? (cp.enabledWebGateways as string[]).map((g) => g.toLowerCase())
        : [];

      const activeOnlineChannels = await this.prisma.paymentChannel.findMany({
        where: {
          countryCode: dto.countryCode,
          type: PaymentChannelType.online_gateway,
          isActive: true,
        },
      });
      const matchedChannel = activeOnlineChannels.find(
        (ch) => ch.code === gatewayInput || ch.provider === gatewayInput
      );

      const isSandboxAllowed =
        gatewayInput === 'web_sandbox' &&
        (process.env.NODE_ENV !== 'production' || process.env.ALLOW_WEB_SANDBOX === 'true');
      if (!isSandboxAllowed && !enabledGateways.includes(gatewayInput) && !matchedChannel) {
        throw new BadRequestException({
          statusCode: 400,
          error: 'UNSUPPORTED_GATEWAY',
          message: `Gateway "${gatewayInput}" is not enabled for ${dto.countryCode}.`,
        });
      }

      resolvedGateway = matchedChannel ? matchedChannel.provider : gatewayInput;
      resolvedChannelCode = matchedChannel ? matchedChannel.code : gatewayInput;
      adapter = matchedChannel
        ? this.gatewayRegistry.resolveForGateway(matchedChannel.provider, dto.countryCode)
        : this.gatewayRegistry.resolveByProviderParam(gatewayInput) ?? adapter;
    }

    const basePrice = this.resolvePlanBasePrice(cp, dto.tier, dto.billingCycle);
    let discountAmount = 0;
    let finalPrice = basePrice;
    let appliedPromoCode: string | null = null;
    let discountPercent = 0;

    if (dto.promoCode) {
      const evaluated = await this.evaluatePromoCode(dto.promoCode, basePrice);
      if (!evaluated.valid) {
        throw new BadRequestException({
          statusCode: 400,
          error: 'INVALID_PROMO_CODE',
          reason: evaluated.reason,
          message: 'Promo code is invalid, expired, or has reached its maximum usage limit.',
        });
      }
      discountAmount = evaluated.discountAmount;
      finalPrice = evaluated.finalPrice;
      appliedPromoCode = evaluated.code;
      discountPercent = evaluated.discountPercent;
    }

    const provider = this.mapGatewayToProvider(resolvedGateway);
    const externalRef = `web_${crypto.randomUUID().replace(/-/g, '')}`;

    const checkoutBase = (
      process.env.WEB_CHECKOUT_BASE_URL ||
      `${(process.env.APP_PUBLIC_URL || 'http://localhost:8000').replace(/\/+$/, '')}/checkout`
    ).replace(/\/+$/, '');

    const gatewaySession = await adapter.createCheckoutSession({
      externalRef,
      countryCode: dto.countryCode,
      currencyCode: cp.currencyCode,
      amount: finalPrice,
      tier: dto.tier,
      billingCycle: dto.billingCycle,
      channelCode: resolvedChannelCode,
      userId,
      returnUrlBase: checkoutBase,
    });

    const txn = await this.prisma.paymentTransaction.create({
      data: {
        userId,
        provider,
        countryCode: dto.countryCode,
        currencyCode: cp.currencyCode,
        amount: finalPrice,
        discountAmount,
        promoCode: appliedPromoCode,
        status: PaymentTransactionStatus.pending,
        externalRef,
        rawPayloadJson: {
          tier: dto.tier,
          billingCycle: dto.billingCycle,
          gateway: resolvedGateway,
          channelCode: resolvedChannelCode,
          mode: gatewaySession.mode,
          providerSessionId: gatewaySession.providerSessionId,
          adapterMeta: (gatewaySession.rawMeta ?? null) as Prisma.InputJsonValue,
          basePrice,
          discountPercent,
        } as Prisma.InputJsonValue,
      },
    });

    return {
      transactionId: txn.id,
      externalRef: txn.externalRef,
      checkoutUrl: gatewaySession.checkoutUrl,
      mode: gatewaySession.mode,
      providerSessionId: gatewaySession.providerSessionId,
      channelCode: resolvedChannelCode,
      tier: dto.tier,
      billingCycle: dto.billingCycle,
      gateway: resolvedGateway,
      provider: txn.provider,
      basePrice,
      discountAmount,
      amount: finalPrice,
      currencyCode: cp.currencyCode,
      promoCode: appliedPromoCode,
      status: txn.status,
    };
  }

  // ===========================================================================
  // 7. SIGNED WEBHOOK HANDLER (ADAPTER REGISTRY + HMAC-SHA256 + IDEMPOTENT TX)
  // ===========================================================================

  verifyWebhookSignature(rawBody: string, signatureHeader: string | undefined): void {
    const secret = process.env.BILLING_WEBHOOK_SECRET;
    if (!secret || !signatureHeader) {
      throw new UnauthorizedException({
        statusCode: 401,
        error: 'INVALID_WEBHOOK_SIGNATURE',
        message: 'Missing or invalid webhook HMAC signature.',
      });
    }

    const cleaned = signatureHeader.trim().replace(/^sha256=/i, '');
    if (!/^[0-9a-f]{64}$/i.test(cleaned)) {
      throw new UnauthorizedException({
        statusCode: 401,
        error: 'INVALID_WEBHOOK_SIGNATURE',
        message: 'Malformed webhook HMAC signature.',
      });
    }

    const expectedHex = crypto.createHmac('sha256', secret).update(rawBody, 'utf8').digest('hex');
    const expectedBuf = Buffer.from(expectedHex, 'hex');
    const providedBuf = Buffer.from(cleaned, 'hex');

    if (expectedBuf.length !== providedBuf.length || !crypto.timingSafeEqual(expectedBuf, providedBuf)) {
      throw new UnauthorizedException({
        statusCode: 401,
        error: 'INVALID_WEBHOOK_SIGNATURE',
        message: 'Webhook HMAC signature verification failed.',
      });
    }
  }

  async handleWebhook(
    providerParam: string,
    dto: BillingWebhookDto,
    rawBody: string,
    signatureHeader: string | undefined,
    headers?: Record<string, string | string[] | undefined>
  ) {
    const adapter = this.gatewayRegistry.resolveByProviderParam(providerParam);
    const normalizedHeaders: Record<string, string | string[] | undefined> = {
      ...(headers ?? {}),
      ...(signatureHeader ? { 'x-sola-webhook-signature': signatureHeader } : {}),
    };

    if (adapter) {
      const verified = adapter.verifyWebhookSignature(rawBody, normalizedHeaders, dto);
      if (!verified) {
        throw new UnauthorizedException({
          statusCode: 401,
          error: 'INVALID_WEBHOOK_SIGNATURE',
          message: 'Webhook signature verification failed.',
        });
      }
    } else {
      this.verifyWebhookSignature(rawBody, signatureHeader);
    }

    const parsed = adapter ? adapter.parseWebhookEvent(dto) : dto;

    const outcome = await this.prisma.$transaction(async (tx) => {
      // Acquire exclusive row lock on payment transaction for strict idempotency under concurrent retries
      const locked = await tx.$queryRaw<LockedTransactionRow[]>`
        SELECT
          id,
          user_id,
          subscription_id,
          provider::text AS provider,
          status::text AS status,
          promo_code,
          raw_payload_json
        FROM payment_transactions
        WHERE external_ref = ${parsed.externalRef}
        FOR UPDATE
      `;

      const row = locked[0];
      if (!row) {
        throw new NotFoundException({
          statusCode: 404,
          error: 'TRANSACTION_NOT_FOUND',
          message: `Transaction not found for externalRef "${parsed.externalRef}".`,
        });
      }

      const rawMeta = (row.raw_payload_json ?? {}) as Record<string, unknown>;
      const tier: PlanTier =
        rawMeta.tier === PlanTier.diamond ? PlanTier.diamond : PlanTier.gold;
      const billingCycle: BillingCycle =
        rawMeta.billingCycle === BillingCycle.six_months
          ? BillingCycle.six_months
          : BillingCycle.monthly;
      const now = new Date();

      if (parsed.event === 'payment.succeeded') {
        if (row.status === PaymentTransactionStatus.succeeded) {
          return {
            notifyUserId: null as string | null,
            response: {
              received: true,
              alreadyProcessed: true,
              provider: providerParam,
              event: parsed.event,
              externalRef: parsed.externalRef,
              status: PaymentTransactionStatus.succeeded,
              subscriptionId: row.subscription_id,
            },
          };
        }

        // Atomically increment promo code usage if attached
        if (row.promo_code) {
          const promo = await tx.promoCode.findUnique({ where: { code: row.promo_code } });
          if (promo) {
            if (promo.maxUses !== null && promo.currentUses >= promo.maxUses) {
              throw new ConflictException({
                statusCode: 409,
                error: 'PROMO_MAX_USES_REACHED',
                message: 'Promo code usage cap reached during payment settlement.',
              });
            }
            await tx.promoCode.update({
              where: { id: promo.id },
              data: { currentUses: { increment: 1 } },
            });
          }
        }

        // Expire any older active subscriptions for this user
        await tx.subscription.updateMany({
          where: {
            userId: row.user_id,
            status: { in: [SubscriptionStatus.active, SubscriptionStatus.grace_period] },
          },
          data: { status: SubscriptionStatus.expired },
        });

        const endsAt = new Date(now.getTime() + this.computeDurationMs(billingCycle));
        const sub = await tx.subscription.create({
          data: {
            userId: row.user_id,
            tier,
            billingCycle,
            provider: row.provider as BillingProvider,
            externalSubscriptionId: parsed.externalSubscriptionId ?? parsed.externalRef,
            status: SubscriptionStatus.active,
            startsAt: now,
            endsAt,
          },
        });

        await tx.paymentTransaction.update({
          where: { id: row.id },
          data: {
            status: PaymentTransactionStatus.succeeded,
            subscriptionId: sub.id,
            rawPayloadJson: {
              ...rawMeta,
              lastWebhookEvent: parsed.event,
              webhookProvider: providerParam,
              ...(parsed.metadata ? { webhookMetadata: parsed.metadata } : {}),
            } as Prisma.InputJsonValue,
          },
        });

        return {
          notifyUserId: row.user_id,
          notifyPayload: {
            status: 'active',
            source: 'webhook',
            provider: providerParam,
            effectiveTier: sub.tier,
            subscriptionId: sub.id,
            endsAt: sub.endsAt,
          },
          response: {
            received: true,
            alreadyProcessed: false,
            provider: providerParam,
            event: parsed.event,
            externalRef: parsed.externalRef,
            status: PaymentTransactionStatus.succeeded,
            subscriptionId: sub.id,
            tier: sub.tier,
            endsAt: sub.endsAt,
          },
        };
      }

      if (parsed.event === 'payment.failed') {
        if (row.status === PaymentTransactionStatus.failed) {
          return {
            notifyUserId: null as string | null,
            response: {
              received: true,
              alreadyProcessed: true,
              event: parsed.event,
              externalRef: parsed.externalRef,
              status: PaymentTransactionStatus.failed,
            },
          };
        }

        await tx.paymentTransaction.update({
          where: { id: row.id },
          data: { status: PaymentTransactionStatus.failed },
        });

        return {
          notifyUserId: null as string | null,
          response: {
            received: true,
            alreadyProcessed: false,
            event: parsed.event,
            externalRef: parsed.externalRef,
            status: PaymentTransactionStatus.failed,
          },
        };
      }

      if (parsed.event === 'payment.refunded') {
        if (row.status === PaymentTransactionStatus.refunded) {
          return {
            notifyUserId: null as string | null,
            response: {
              received: true,
              alreadyProcessed: true,
              event: parsed.event,
              externalRef: parsed.externalRef,
              status: PaymentTransactionStatus.refunded,
            },
          };
        }

        await tx.paymentTransaction.update({
          where: { id: row.id },
          data: { status: PaymentTransactionStatus.refunded },
        });

        if (row.subscription_id) {
          await tx.subscription.update({
            where: { id: row.subscription_id },
            data: { status: SubscriptionStatus.expired, endsAt: now },
          });
        }

        return {
          notifyUserId: row.user_id,
          notifyPayload: {
            status: 'refunded',
            source: 'webhook',
            provider: providerParam,
          },
          response: {
            received: true,
            alreadyProcessed: false,
            event: parsed.event,
            externalRef: parsed.externalRef,
            status: PaymentTransactionStatus.refunded,
            subscriptionRevoked: Boolean(row.subscription_id),
          },
        };
      }

      if (parsed.event === 'subscription.renewed') {
        if (!row.subscription_id) {
          throw new BadRequestException('No linked subscription to renew.');
        }
        const sub = await tx.subscription.findUniqueOrThrow({
          where: { id: row.subscription_id },
        });
        const baseStart = sub.endsAt > now ? sub.endsAt : now;
        const nextEndsAt = new Date(baseStart.getTime() + this.computeDurationMs(sub.billingCycle));

        const updated = await tx.subscription.update({
          where: { id: sub.id },
          data: {
            status: SubscriptionStatus.active,
            endsAt: nextEndsAt,
            cancelledAt: null,
          },
        });

        return {
          notifyUserId: row.user_id,
          notifyPayload: {
            status: 'active',
            source: 'webhook_renewal',
            effectiveTier: updated.tier,
            subscriptionId: updated.id,
            endsAt: updated.endsAt,
          },
          response: {
            received: true,
            alreadyProcessed: false,
            event: parsed.event,
            subscriptionId: updated.id,
            endsAt: updated.endsAt,
          },
        };
      }

      // subscription.cancelled
      if (!row.subscription_id) {
        return {
          notifyUserId: null as string | null,
          response: {
            received: true,
            alreadyProcessed: true,
            event: parsed.event,
            subscriptionId: null,
          },
        };
      }

      const cancelled = await tx.subscription.update({
        where: { id: row.subscription_id },
        data: {
          status: SubscriptionStatus.cancelled,
          cancelledAt: now,
        },
      });

      return {
        notifyUserId: row.user_id,
        notifyPayload: {
          status: 'cancelled',
          source: 'webhook',
          subscriptionId: cancelled.id,
        },
        response: {
          received: true,
          alreadyProcessed: false,
          event: parsed.event,
          subscriptionId: cancelled.id,
          status: cancelled.status,
        },
      };
    });

    if (outcome.notifyUserId && outcome.notifyPayload) {
      this.realtime.emitToUser(outcome.notifyUserId, 'subscription:updated', outcome.notifyPayload);
    }

    return outcome.response;
  }

  // ===========================================================================
  // 8. CANCEL SUBSCRIPTION (STORE POLICY COMPLIANT)
  // ===========================================================================

  async cancelSubscription(userId: string) {
    const now = new Date();
    const activeSub = await this.prisma.subscription.findFirst({
      where: {
        userId,
        status: { in: [SubscriptionStatus.active, SubscriptionStatus.grace_period] },
        endsAt: { gt: now },
      },
      orderBy: { endsAt: 'desc' },
    });

    if (!activeSub) {
      throw new NotFoundException({
        statusCode: 404,
        error: 'NO_ACTIVE_SUBSCRIPTION',
        message: 'No active subscription found to cancel.',
      });
    }

    if (activeSub.provider === BillingProvider.apple_iap) {
      return {
        cancelled: false,
        managedByStore: true,
        provider: activeSub.provider,
        manageUrl: 'https://apps.apple.com/account/subscriptions',
        message: {
          ar: 'تُدار اشتراكات Apple عبر إعدادات حسابك في App Store.',
          en: 'Apple in-app subscriptions are managed directly via App Store account settings.',
        },
      };
    }

    if (activeSub.provider === BillingProvider.google_play) {
      return {
        cancelled: false,
        managedByStore: true,
        provider: activeSub.provider,
        manageUrl: 'https://play.google.com/store/account/subscriptions',
        message: {
          ar: 'تُدار اشتراكات Google Play عبر إعدادات حسابك في متجر Google Play.',
          en: 'Google Play in-app subscriptions are managed directly via Google Play subscriptions.',
        },
      };
    }

    const updated = await this.prisma.subscription.update({
      where: { id: activeSub.id },
      data: {
        status: SubscriptionStatus.cancelled,
        cancelledAt: now,
      },
    });

    return {
      cancelled: true,
      managedByStore: false,
      subscriptionId: updated.id,
      status: updated.status,
      cancelledAt: updated.cancelledAt,
    };
  }
}
