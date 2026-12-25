import { Injectable, Logger } from '@nestjs/common';
import { SmsProvider, SmsSendResult } from './sms-provider.interface';

@Injectable()
export class DevConsoleSmsProvider implements SmsProvider {
  private readonly logger = new Logger(DevConsoleSmsProvider.name);

  async sendOtp(
    phoneE164: string,
    otpCode: string,
    ttlSeconds: number,
    _language?: 'ar' | 'en'
  ): Promise<SmsSendResult> {
    // Staging trial gate: ENABLE_DEV_OTP_RESPONSE=true explicitly opts in to
    // the dev provider even under NODE_ENV=production (no real SMS yet).
    // The OTP code itself is returned to the client only; never log it in
    // production.
    const stagingTrial = process.env.ENABLE_DEV_OTP_RESPONSE === 'true';
    if (process.env.NODE_ENV === 'production' && !stagingTrial) {
      throw new Error('DevConsoleSmsProvider cannot be used in production.');
    }
    const masked =
      phoneE164.length > 6
        ? `${phoneE164.slice(0, 4)}****${phoneE164.slice(-2)}`
        : '****';
    if (process.env.NODE_ENV === 'production') {
      this.logger.warn(`[STAGING SMS] Dev OTP issued for ${masked} (TTL: ${ttlSeconds}s)`);
    } else {
      this.logger.log(`[DEV SMS] OTP for ${masked}: ${otpCode} (TTL: ${ttlSeconds}s)`);
    }

    return {
      channel: 'dev',
      delivered: true,
    };
  }
}
