import { Injectable } from '@nestjs/common';
import { CountryCode, PaymentProviderCode } from '@prisma/client';
import * as crypto from 'node:crypto';
import { BillingWebhookDto } from '../dto/billing.dto';
import { verifySharedHmacSha256 } from './myfatoorah.adapter';
import {
  GatewayCheckoutSessionInput,
  GatewayCheckoutSessionResult,
  ParsedGatewayWebhookEvent,
  PaymentGatewayAdapter,
} from './payment-gateway.interface';

/**
 * Paymob Egypt Adapter (Meeza, Fawry, Egyptian Bank Cards & Mobile Wallets).
 * Runs in sandbox mode locally and transitions to live Accept/Paymob Checkout
 * automatically once PAYMOB_API_KEY, PAYMOB_HMAC_SECRET & PAYMOB_INTEGRATION_ID are configured.
 */
@Injectable()
export class PaymobEgyptAdapter implements PaymentGatewayAdapter {
  readonly providerCode = PaymentProviderCode.paymob;
  readonly supportedCountries: readonly CountryCode[] = [CountryCode.EG];

  isLiveConfigured(): boolean {
    const key = (process.env.PAYMOB_API_KEY ?? '').trim();
    const hmac = (process.env.PAYMOB_HMAC_SECRET ?? '').trim();
    return (
      key.length > 10 &&
      hmac.length > 10 &&
      !key.startsWith('REPLACE_WITH_') &&
      !hmac.startsWith('REPLACE_WITH_')
    );
  }

  async createCheckoutSession(
    input: GatewayCheckoutSessionInput
  ): Promise<GatewayCheckoutSessionResult> {
    const live = this.isLiveConfigured() && process.env.NODE_ENV === 'production';
    const providerSessionId = `paymob_eg_${input.externalRef}`;

    if (live) {
      const iframeId = process.env.PAYMOB_IFRAME_ID || 'default';
      const checkoutUrl = `https://accept.paymob.com/api/acceptance/iframes/${encodeURIComponent(iframeId)}?ref=${encodeURIComponent(input.externalRef)}`;
      return {
        mode: 'live',
        checkoutUrl,
        providerSessionId,
        rawMeta: {
          provider: 'paymob',
          country: 'EG',
          integrationId: process.env.PAYMOB_INTEGRATION_ID ?? null,
          iframeId,
        },
      };
    }

    const checkoutUrl = `${input.returnUrlBase}?ref=${encodeURIComponent(input.externalRef)}&gateway=paymob&channel=${encodeURIComponent(input.channelCode)}&mode=sandbox`;
    return {
      mode: 'sandbox',
      checkoutUrl,
      providerSessionId,
      rawMeta: { provider: 'paymob', country: 'EG', sandbox: true },
    };
  }

  /**
   * Verifies either Sola's unified HMAC-SHA256 webhook signature (`x-sola-webhook-signature`)
   * or Paymob's native HMAC-SHA512 signature (`x-paymob-hmac`) signed with `PAYMOB_HMAC_SECRET`.
   */
  verifyWebhookSignature(
    rawBody: string,
    headers: Record<string, string | string[] | undefined>,
    _dto: BillingWebhookDto
  ): boolean {
    const solaSig =
      typeof headers['x-sola-webhook-signature'] === 'string'
        ? headers['x-sola-webhook-signature']
        : undefined;
    if (solaSig && verifySharedHmacSha256(rawBody, solaSig, process.env.BILLING_WEBHOOK_SECRET)) {
      return true;
    }

    const paymobSig =
      typeof headers['x-paymob-hmac'] === 'string' ? headers['x-paymob-hmac'].trim() : undefined;
    const paymobSecret = process.env.PAYMOB_HMAC_SECRET;
    if (paymobSig && paymobSecret && /^[0-9a-f]{128}$/i.test(paymobSig)) {
      const expected = crypto
        .createHmac('sha512', paymobSecret)
        .update(rawBody, 'utf8')
        .digest('hex');
      const expectedBuf = Buffer.from(expected, 'hex');
      const providedBuf = Buffer.from(paymobSig, 'hex');
      return (
        expectedBuf.length === providedBuf.length &&
        crypto.timingSafeEqual(expectedBuf, providedBuf)
      );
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
