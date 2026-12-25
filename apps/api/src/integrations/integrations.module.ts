import { Global, Module } from '@nestjs/common';
import { DevConsoleSmsProvider } from '../auth/sms/dev-console-sms.provider';
import { AdminIntegrationsController } from './admin-integrations.controller';
import { IntegrationsService } from './integrations.service';
import { ResendEmailService } from './resend-email.service';
import { WhatsappCloudOtpProvider } from './whatsapp-cloud-otp.provider';

@Global()
@Module({
  controllers: [AdminIntegrationsController],
  providers: [
    IntegrationsService,
    DevConsoleSmsProvider,
    WhatsappCloudOtpProvider,
    ResendEmailService,
  ],
  exports: [
    IntegrationsService,
    DevConsoleSmsProvider,
    WhatsappCloudOtpProvider,
    ResendEmailService,
  ],
})
export class IntegrationsModule {}
