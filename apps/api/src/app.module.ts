import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { AdminAuthModule } from './admin-auth/admin-auth.module';
import { AdminModule } from './admin/admin.module';
import { AuthModule } from './auth/auth.module';
import { BillingModule } from './billing/billing.module';
import { BootstrapConfigModule } from './bootstrap-config/bootstrap-config.module';
import { CampaignsModule } from './campaigns/campaigns.module';
import { ChatModule } from './chat/chat.module';
import { CommonModule } from './common/common.module';
import { DiscoveryModule } from './discovery/discovery.module';
import { HealthController } from './health/health.controller';
import { IcebreakerModule } from './icebreaker/icebreaker.module';
import { IntegrationsModule } from './integrations/integrations.module';
import { MediaModule } from './media/media.module';
import { PrismaModule } from './prisma/prisma.module';
import { PrivacyModule } from './privacy/privacy.module';
import { ProfileModule } from './profile/profile.module';
import { RealtimeModule } from './realtime/realtime.module';
import { RequestsModule } from './requests/requests.module';
import { StorageModule } from './storage/storage.module';
import { SupportModule } from './support/support.module';
import { VerificationModule } from './verification/verification.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env.local', '.env'],
    }),
    ScheduleModule.forRoot(),
    PrismaModule,
    CommonModule,
    StorageModule,
    IntegrationsModule,
    AuthModule,
    RealtimeModule,
    ProfileModule,
    MediaModule,
    VerificationModule,
    PrivacyModule,
    DiscoveryModule,
    RequestsModule,
    IcebreakerModule,
    ChatModule,
    BillingModule,
    SupportModule,
    CampaignsModule,
    BootstrapConfigModule,
    AdminAuthModule,
    AdminModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
