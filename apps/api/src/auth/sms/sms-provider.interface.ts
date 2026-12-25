export const SMS_PROVIDER = Symbol('SMS_PROVIDER');

export interface SmsSendResult {
  channel: 'dev' | 'whatsapp_cloud';
  delivered: boolean;
  providerMessageId?: string;
}

export interface SmsProvider {
  sendOtp(
    phoneE164: string,
    otpCode: string,
    ttlSeconds: number,
    language?: 'ar' | 'en'
  ): Promise<SmsSendResult>;
}
