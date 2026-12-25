import { Injectable, Logger } from '@nestjs/common';
import * as crypto from 'node:crypto';
import { IntegrationsService } from './integrations.service';

export interface ResendSendResult {
  ok: boolean;
  mode: 'sandbox' | 'live';
  enabled: boolean;
  providerMessageId: string | null;
  errorMessage: string | null;
}

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

@Injectable()
export class ResendEmailService {
  private readonly logger = new Logger(ResendEmailService.name);

  constructor(private readonly integrationsService: IntegrationsService) {}

  private buildRtlHtmlTemplate(params: {
    title: string;
    greeting: string;
    bodyParagraph: string;
    highlightCode?: string;
    footerNote: string;
  }): string {
    const codeBlock = params.highlightCode
      ? `<div style="margin:24px 0;padding:18px 24px;background:#FFF1F4;border:1px solid #FECDD3;border-radius:14px;text-align:center;">
           <span style="font-family:monospace,sans-serif;font-size:30px;font-weight:700;letter-spacing:8px;color:#E11D48;">${escapeHtml(params.highlightCode)}</span>
         </div>`
      : '';

    return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head><meta charset="utf-8" /></head>
<body style="margin:0;padding:24px;background:#F8FAFC;font-family:'IBM Plex Sans Arabic',Tahoma,Arial,sans-serif;color:#0F172A;direction:rtl;">
  <div style="max-width:520px;margin:0 auto;background:#FFFFFF;border:1px solid #E2E8F0;border-radius:16px;overflow:hidden;">
    <div style="padding:20px 24px;background:#111418;color:#FFFFFF;border-bottom:3px solid #E11D48;">
      <strong style="font-size:20px;letter-spacing:0.5px;">Sola</strong>
      <span style="font-size:12px;color:#94A3B8;margin-right:8px;">بوابة الإدارة والأمان</span>
    </div>
    <div style="padding:28px 24px;line-height:1.8;">
      <h2 style="margin:0 0 12px;font-size:18px;color:#0F172A;">${escapeHtml(params.title)}</h2>
      <p style="margin:0 0 10px;font-size:14px;color:#334155;">${escapeHtml(params.greeting)}</p>
      <p style="margin:0;font-size:14px;color:#334155;">${escapeHtml(params.bodyParagraph)}</p>
      ${codeBlock}
      <p style="margin:20px 0 0;font-size:12px;color:#64748B;">${escapeHtml(params.footerNote)}</p>
    </div>
  </div>
</body>
</html>`;
  }

  async sendEmail(params: {
    to: string;
    subject: string;
    html: string;
    text: string;
    isTest?: boolean;
  }): Promise<ResendSendResult> {
    const cfg = await this.integrationsService.getResendRuntimeConfig();
    const isTest = Boolean(params.isTest);

    if (!cfg.enabled || cfg.mode !== 'live') {
      const mockId = `sandbox_resend_${crypto.randomBytes(6).toString('hex')}`;
      await this.integrationsService.recordDeliveryResult('resend_email', true, null, isTest);
      return {
        ok: true,
        mode: cfg.mode,
        enabled: cfg.enabled,
        providerMessageId: mockId,
        errorMessage: null,
      };
    }

    if (!cfg.apiKey || !cfg.publicConfig.fromEmail) {
      const err = 'Missing Resend API key or fromEmail in live configuration.';
      await this.integrationsService.recordDeliveryResult('resend_email', false, err, isTest);
      return {
        ok: false,
        mode: 'live',
        enabled: true,
        providerMessageId: null,
        errorMessage: err,
      };
    }

    const fromHeader = cfg.publicConfig.fromName
      ? `${cfg.publicConfig.fromName} <${cfg.publicConfig.fromEmail}>`
      : cfg.publicConfig.fromEmail;

    try {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${cfg.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: fromHeader,
          to: [params.to],
          subject: params.subject,
          html: params.html,
          text: params.text,
          ...(cfg.publicConfig.replyToEmail
            ? { reply_to: cfg.publicConfig.replyToEmail }
            : {}),
        }),
        signal: AbortSignal.timeout(10_000),
      });

      const body = (await res.json().catch(() => ({}))) as {
        id?: string;
        message?: string;
        name?: string;
      };

      if (!res.ok) {
        const errMsg = body.message || `Resend API error (HTTP ${res.status})`;
        this.logger.warn(`Resend email delivery failed: ${errMsg}`);
        await this.integrationsService.recordDeliveryResult('resend_email', false, errMsg, isTest);
        return {
          ok: false,
          mode: 'live',
          enabled: true,
          providerMessageId: null,
          errorMessage: errMsg,
        };
      }

      const providerMessageId = body.id ?? null;
      await this.integrationsService.recordDeliveryResult('resend_email', true, null, isTest);
      return {
        ok: true,
        mode: 'live',
        enabled: true,
        providerMessageId,
        errorMessage: null,
      };
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Resend network timeout';
      this.logger.warn(`Resend email exception: ${errMsg}`);
      await this.integrationsService.recordDeliveryResult('resend_email', false, errMsg, isTest);
      return {
        ok: false,
        mode: 'live',
        enabled: true,
        providerMessageId: null,
        errorMessage: errMsg,
      };
    }
  }

  async sendAdminPasswordResetEmail(params: {
    toEmail: string;
    fullName: string;
    code: string;
    expiresMinutes: number;
  }): Promise<ResendSendResult> {
    const html = this.buildRtlHtmlTemplate({
      title: 'رمز استعادة كلمة مرور لوحة تحكم سولا',
      greeting: `مرحباً ${params.fullName}،`,
      bodyParagraph: `تلقينا طلباً لاستعادة كلمة مرور حسابك الإداري في سولا. استخدم الرمز التالي خلال ${params.expiresMinutes} دقيقة لإتمام التعيين:`,
      highlightCode: params.code,
      footerNote:
        'إذا لم تطلب استعادة كلمة المرور، يرجى تجاهل هذه الرسالة وإبلاغ مسؤول النظام فوراً. سيتم إبطال جميع الجلسات النشطة فور تغيير كلمة المرور.',
    });

    return this.sendEmail({
      to: params.toEmail,
      subject: 'رمز استعادة كلمة المرور — بوابة إدارة سولا',
      html,
      text: `رمز استعادة كلمة مرور لوحة تحكم سولا: ${params.code} (صالح لمدة ${params.expiresMinutes} دقيقة).`,
      isTest: false,
    });
  }

  async sendTestEmail(toEmail: string): Promise<ResendSendResult> {
    const html = this.buildRtlHtmlTemplate({
      title: 'رسالة اختبار تكامل البريد الإلكتروني (Resend)',
      greeting: 'مرحباً فريق إدارة سولا،',
      bodyParagraph:
        'تم التحقق من إعدادات الربط مع خدمة Resend بنجاح. هذه رسالة اختبار رسمية من مركز التكاملات المشفّر.',
      footerNote: 'بوابة إدارة سولا — مركز التكاملات والاتصالات',
    });

    return this.sendEmail({
      to: toEmail,
      subject: 'اختبار تكامل Resend — بوابة إدارة سولا',
      html,
      text: 'تم التحقق من إعدادات تكامل Resend لبوابة إدارة سولا بنجاح.',
      isTest: true,
    });
  }
}
