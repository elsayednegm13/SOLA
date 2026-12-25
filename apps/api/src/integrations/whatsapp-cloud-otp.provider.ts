import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import * as crypto from 'node:crypto';
import { DevConsoleSmsProvider } from '../auth/sms/dev-console-sms.provider';
import { SmsProvider, SmsSendResult } from '../auth/sms/sms-provider.interface';
import { IntegrationsService } from './integrations.service';

export interface WhatsappTestResult {
  ok: boolean;
  mode: 'sandbox' | 'live';
  enabled: boolean;
  providerMessageId: string | null;
  errorMessage: string | null;
}

@Injectable()
export class WhatsappCloudOtpProvider implements SmsProvider {
  private readonly logger = new Logger(WhatsappCloudOtpProvider.name);

  constructor(
    private readonly integrationsService: IntegrationsService,
    private readonly devFallbackProvider: DevConsoleSmsProvider
  ) {}

  private async dispatchMetaTemplate(params: {
    apiVersion: string;
    phoneNumberId: string;
    accessToken: string;
    toDigits: string;
    templateName: string;
    templateLanguage: string;
    otpCode: string;
  }): Promise<{ ok: boolean; providerMessageId: string | null; errorMessage: string | null }> {
    const url = `https://graph.facebook.com/${params.apiVersion}/${params.phoneNumberId}/messages`;

    const payload = {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: params.toDigits,
      type: 'template',
      template: {
        name: params.templateName,
        language: { code: params.templateLanguage },
        components: [
          {
            type: 'body',
            parameters: [{ type: 'text', text: params.otpCode }],
          },
          {
            type: 'button',
            sub_type: 'url',
            index: '0',
            parameters: [{ type: 'text', text: params.otpCode }],
          },
        ],
      },
    };

    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${params.accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(10_000),
      });

      const body = (await res.json().catch(() => ({}))) as {
        messages?: Array<{ id?: string }>;
        error?: { message?: string; code?: number };
      };

      if (!res.ok) {
        const errMsg =
          body.error?.message || `Meta WhatsApp Cloud API error (HTTP ${res.status})`;
        return { ok: false, providerMessageId: null, errorMessage: errMsg };
      }

      const messageId = body.messages?.[0]?.id ?? null;
      return { ok: true, providerMessageId: messageId, errorMessage: null };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Meta WhatsApp network timeout';
      return { ok: false, providerMessageId: null, errorMessage: msg };
    }
  }

  async sendOtp(
    phoneE164: string,
    otpCode: string,
    ttlSeconds: number,
    language?: 'ar' | 'en'
  ): Promise<SmsSendResult> {
    const cfg = await this.integrationsService.getWhatsappRuntimeConfig();

    if (!cfg.enabled || cfg.mode !== 'live') {
      return this.devFallbackProvider.sendOtp(phoneE164, otpCode, ttlSeconds, language);
    }

    if (!cfg.accessToken || !cfg.publicConfig.phoneNumberId) {
      await this.integrationsService.recordDeliveryResult(
        'whatsapp_cloud',
        false,
        'Missing accessToken or phoneNumberId in live WhatsApp configuration.'
      );
      throw new ServiceUnavailableException({
        statusCode: 503,
        error: 'WHATSAPP_OTP_MISCONFIGURED',
        message: {
          ar: 'خدمة إرسال رمز التحقق غير مهيأة حالياً. يرجى المحاولة لاحقاً.',
          en: 'OTP delivery provider is not configured properly. Please try again later.',
        },
      });
    }

    const toDigits = phoneE164.replace(/[^\d]/g, '');
    const templateLanguage = cfg.publicConfig.templateLanguage || language || 'ar';

    const result = await this.dispatchMetaTemplate({
      apiVersion: cfg.publicConfig.apiVersion,
      phoneNumberId: cfg.publicConfig.phoneNumberId,
      accessToken: cfg.accessToken,
      toDigits,
      templateName: cfg.publicConfig.templateName,
      templateLanguage,
      otpCode,
    });

    await this.integrationsService.recordDeliveryResult(
      'whatsapp_cloud',
      result.ok,
      result.errorMessage,
      false
    );

    if (!result.ok) {
      this.logger.warn(`WhatsApp Cloud OTP failed: ${result.errorMessage}`);
      throw new ServiceUnavailableException({
        statusCode: 503,
        error: 'WHATSAPP_OTP_DELIVERY_FAILED',
        message: {
          ar: 'تعذّر إرسال رمز التحقق عبر واتساب حالياً. يرجى المحاولة بعد قليل.',
          en: 'Could not deliver OTP via WhatsApp right now. Please retry shortly.',
        },
      });
    }

    return {
      channel: 'whatsapp_cloud',
      delivered: true,
      providerMessageId: result.providerMessageId ?? undefined,
    };
  }

  async sendTestOtp(phoneE164: string, language: 'ar' | 'en' = 'ar'): Promise<WhatsappTestResult> {
    const cfg = await this.integrationsService.getWhatsappRuntimeConfig();

    if (!cfg.enabled || cfg.mode !== 'live') {
      const mockId = `sandbox_wa_${crypto.randomBytes(6).toString('hex')}`;
      await this.integrationsService.recordDeliveryResult('whatsapp_cloud', true, null, true);
      return {
        ok: true,
        mode: cfg.mode,
        enabled: cfg.enabled,
        providerMessageId: mockId,
        errorMessage: null,
      };
    }

    if (!cfg.accessToken || !cfg.publicConfig.phoneNumberId) {
      const err = 'Missing accessToken or phoneNumberId for live WhatsApp test.';
      await this.integrationsService.recordDeliveryResult('whatsapp_cloud', false, err, true);
      return {
        ok: false,
        mode: 'live',
        enabled: true,
        providerMessageId: null,
        errorMessage: err,
      };
    }

    const testCode = String(crypto.randomInt(100000, 1000000));
    const result = await this.dispatchMetaTemplate({
      apiVersion: cfg.publicConfig.apiVersion,
      phoneNumberId: cfg.publicConfig.phoneNumberId,
      accessToken: cfg.accessToken,
      toDigits: phoneE164.replace(/[^\d]/g, ''),
      templateName: cfg.publicConfig.templateName,
      templateLanguage: cfg.publicConfig.templateLanguage || language,
      otpCode: testCode,
    });

    await this.integrationsService.recordDeliveryResult(
      'whatsapp_cloud',
      result.ok,
      result.errorMessage,
      true
    );

    return {
      ok: result.ok,
      mode: 'live',
      enabled: true,
      providerMessageId: result.providerMessageId,
      errorMessage: result.errorMessage,
    };
  }
}
