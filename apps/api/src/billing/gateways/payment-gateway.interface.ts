import { BillingCycle, CountryCode, PaymentProviderCode } from '@prisma/client';
import { BillingWebhookDto, BillingWebhookEventType } from '../dto/billing.dto';

export interface GatewayCheckoutSessionInput {
  externalRef: string;
  countryCode: CountryCode;
  currencyCode: string;
  amount: number;
  tier: 'gold' | 'diamond';
  billingCycle: BillingCycle;
  channelCode: string;
  userId: string;
  returnUrlBase: string;
}

export interface GatewayCheckoutSessionResult {
  mode: 'sandbox' | 'live';
  checkoutUrl: string;
  providerSessionId: string;
  rawMeta?: Record<string, unknown>;
}

export interface ParsedGatewayWebhookEvent {
  event: BillingWebhookEventType;
  externalRef: string;
  externalSubscriptionId?: string;
  metadata?: Record<string, unknown>;
}

export interface PaymentGatewayAdapter {
  readonly providerCode: PaymentProviderCode;
  readonly supportedCountries: readonly CountryCode[];
  isLiveConfigured(): boolean;
  createCheckoutSession(
    input: GatewayCheckoutSessionInput
  ): Promise<GatewayCheckoutSessionResult>;
  verifyWebhookSignature(
    rawBody: string,
    headers: Record<string, string | string[] | undefined>,
    dto: BillingWebhookDto
  ): boolean;
  parseWebhookEvent(dto: BillingWebhookDto): ParsedGatewayWebhookEvent;
}
