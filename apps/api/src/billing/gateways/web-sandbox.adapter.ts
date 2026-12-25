import { Injectable } from '@nestjs/common';
import { CountryCode, PaymentProviderCode } from '@prisma/client';
import { BillingWebhookDto } from '../dto/billing.dto';
import { verifySharedHmacSha256 } from './myfatoorah.adapter';
import {
  GatewayCheckoutSessionInput,
  GatewayCheckoutSessionResult,
  ParsedGatewayWebhookEvent,
  PaymentGatewayAdapter,
} from './payment-gateway.interface';

@Injectable()
export class WebSandboxAdapter implements PaymentGatewayAdapter {
  readonly providerCode = PaymentProviderCode.web_sandbox;
  readonly supportedCountries: readonly CountryCode[] = [
    CountryCode.QA,
    CountryCode.SA,
    CountryCode.AE,
    CountryCode.KW,
    CountryCode.JO,
    CountryCode.EG,
  ];

  isLiveConfigured(): boolean {
    return false;
  }

  async createCheckoutSession(
    input: GatewayCheckoutSessionInput
  ): Promise<GatewayCheckoutSessionResult> {
    const checkoutUrl = `${input.returnUrlBase}?ref=${encodeURIComponent(input.externalRef)}&gateway=${encodeURIComponent(input.channelCode)}&mode=sandbox`;
    return {
      mode: 'sandbox',
      checkoutUrl,
      providerSessionId: `sandbox_${input.externalRef}`,
      rawMeta: { provider: 'web_sandbox', sandbox: true },
    };
  }

  verifyWebhookSignature(
    rawBody: string,
    headers: Record<string, string | string[] | undefined>,
    _dto: BillingWebhookDto
  ): boolean {
    const solaSig =
      typeof headers['x-sola-webhook-signature'] === 'string'
        ? headers['x-sola-webhook-signature']
        : undefined;
    return verifySharedHmacSha256(rawBody, solaSig, process.env.BILLING_WEBHOOK_SECRET);
  }

  parseWebhookEvent(dto: BillingWebhookDto): ParsedGatewayWebhookEvent {
    return {
      event: dto.event,
      externalRef: dto.externalRef,
      externalSubscriptionId: dto.externalSubscriptionId,
      metadata: dto.metadata,
    };
  }
}
