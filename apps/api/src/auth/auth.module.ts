import { Global, Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { WhatsappCloudOtpProvider } from '../integrations/whatsapp-cloud-otp.provider';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { UserJwtGuard } from './guards/user-jwt.guard';
import { SMS_PROVIDER } from './sms/sms-provider.interface';

@Global()
@Module({
  imports: [JwtModule.register({})],
  controllers: [AuthController],
  providers: [
    AuthService,
    UserJwtGuard,
    {
      provide: SMS_PROVIDER,
      useExisting: WhatsappCloudOtpProvider,
    },
  ],
  exports: [UserJwtGuard, JwtModule],
})
export class AuthModule {}
