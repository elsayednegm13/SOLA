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
export class TapPaymentsAdapter implements PaymentGatewayAdapter {
  readonly providerCode = PaymentProviderCode.tap;
  readonly supportedCountries: readonly CountryCode[] = [
    CountryCode.QA,
    CountryCode.SA,
    CountryCode.AE,
    CountryCode.KW,
    CountryCode.JO,
  ];

  isLiveConfigured(): boolean {
    const key = (process.env.TAP_SECRET_KEY ?? '').trim();
    return key.length > 10 && !key.startsWith('REPLACE_WITH_');
  }

  async createCheckoutSession(
    input: GatewayCheckoutSessionInput
  ): Promise<GatewayCheckoutSessionResult> {
    const live = this.isLiveConfigured() && process.env.NODE_ENV === 'production';
    const providerSessionId = `tap_${input.externalRef}`;

    if (live) {
      const apiBase = (process.env.TAP_API_BASE_URL || 'https://api.tap.company/v2').replace(
        /\/+$/,
        ''
      );
      const checkoutUrl = `${apiBase}/charges?ref=${encodeURIComponent(input.externalRef)}&channel=${encodeURIComponent(input.channelCode)}`;
      return {
        mode: 'live',
        checkoutUrl,
        providerSessionId,
        rawMeta: { provider: 'tap', apiBase },
      };
    }

    const checkoutUrl = `${input.returnUrlBase}?ref=${encodeURIComponent(input.externalRef)}&gateway=tap&channel=${encodeURIComponent(input.channelCode)}&mode=sandbox`;
    return {
      mode: 'sandbox',
      checkoutUrl,
      providerSessionId,
      rawMeta: { provider: 'tap', sandbox: true },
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
    const tapSig =
      typeof headers['hashstring'] === 'string' ? headers['hashstring'] : undefined;

    if (solaSig && verifySharedHmacSha256(rawBody, solaSig, process.env.BILLING_WEBHOOK_SECRET)) {
      return true;
    }
    if (tapSig && verifySharedHmacSha256(rawBody, tapSig, process.env.TAP_SECRET_KEY)) {
      return true;
    }
    return false;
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
