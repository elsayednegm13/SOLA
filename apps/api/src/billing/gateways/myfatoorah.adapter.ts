import { Injectable } from '@nestjs/common';
import { CountryCode, PaymentProviderCode } from '@prisma/client';
import * as crypto from 'node:crypto';
import { BillingWebhookDto } from '../dto/billing.dto';
import {
  GatewayCheckoutSessionInput,
  GatewayCheckoutSessionResult,
  ParsedGatewayWebhookEvent,
  PaymentGatewayAdapter,
} from './payment-gateway.interface';

export function verifySharedHmacSha256(
  rawBody: string,
  signatureHeader: string | undefined,
  secret: string | undefined
): boolean {
  if (!secret || !signatureHeader) return false;
  const cleaned = signatureHeader.trim().replace(/^sha256=/i, '');
  if (!/^[0-9a-f]{64}$/i.test(cleaned)) return false;

  const expectedHex = crypto.createHmac('sha256', secret).update(rawBody, 'utf8').digest('hex');
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  const providedBuf = Buffer.from(cleaned, 'hex');

  return expectedBuf.length === providedBuf.length && crypto.timingSafeEqual(expectedBuf, providedBuf);
}

@Injectable()
export class MyFatoorahAdapter implements PaymentGatewayAdapter {
  readonly providerCode = PaymentProviderCode.myfatoorah;
  readonly supportedCountries: readonly CountryCode[] = [
    CountryCode.QA,
    CountryCode.SA,
    CountryCode.AE,
    CountryCode.KW,
    CountryCode.JO,
  ];

  isLiveConfigured(): boolean {
    const key = (process.env.MYFATOORAH_API_KEY ?? '').trim();
    return key.length > 10 && !key.startsWith('REPLACE_WITH_');
  }

  async createCheckoutSession(
    input: GatewayCheckoutSessionInput
  ): Promise<GatewayCheckoutSessionResult> {
    const live = this.isLiveConfigured() && process.env.NODE_ENV === 'production';
    const providerSessionId = `mf_${input.externalRef}`;

    if (live) {
      const apiBase = (
        process.env.MYFATOORAH_API_BASE_URL || 'https://api.myfatoorah.com'
      ).replace(/\/+$/, '');
      const checkoutUrl = `${apiBase}/v2/ExecutePayment?ref=${encodeURIComponent(input.externalRef)}&channel=${encodeURIComponent(input.channelCode)}`;
      return {
        mode: 'live',
        checkoutUrl,
        providerSessionId,
        rawMeta: { provider: 'myfatoorah', apiBase },
      };
    }

    const checkoutUrl = `${input.returnUrlBase}?ref=${encodeURIComponent(input.externalRef)}&gateway=myfatoorah&channel=${encodeURIComponent(input.channelCode)}&mode=sandbox`;
    return {
      mode: 'sandbox',
      checkoutUrl,
      providerSessionId,
      rawMeta: { provider: 'myfatoorah', sandbox: true },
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
    const mfSig =
      typeof headers['myfatoorah-signature'] === 'string'
        ? headers['myfatoorah-signature']
        : undefined;

    if (solaSig && verifySharedHmacSha256(rawBody, solaSig, process.env.BILLING_WEBHOOK_SECRET)) {
      return true;
    }
    if (mfSig && verifySharedHmacSha256(rawBody, mfSig, process.env.MYFATOORAH_WEBHOOK_SECRET)) {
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
