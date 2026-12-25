import { Body, Controller, Get, HttpCode, HttpStatus, Ip, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AdminRole } from '@prisma/client';
import { CurrentAdmin, RequireAdminRoles } from '../admin-auth/decorators/admin-auth.decorators';
import { AdminJwtGuard, AuthenticatedAdmin } from '../admin-auth/guards/admin-jwt.guard';
import { AdminRolesGuard } from '../admin-auth/guards/admin-roles.guard';
import {
  TestResendIntegrationDto,
  TestWhatsappIntegrationDto,
  UpdateResendIntegrationDto,
  UpdateWhatsappIntegrationDto,
} from './dto/integrations.dto';
import { IntegrationsService } from './integrations.service';
import { ResendEmailService } from './resend-email.service';
import { WhatsappCloudOtpProvider } from './whatsapp-cloud-otp.provider';

@ApiTags('Admin — Encrypted Integrations Hub (Super Admin Only)')
@ApiBearerAuth()
@UseGuards(AdminJwtGuard, AdminRolesGuard)
@RequireAdminRoles(AdminRole.super_admin)
@Controller('admin/integrations')
export class AdminIntegrationsController {
  constructor(
    private readonly integrationsService: IntegrationsService,
    private readonly whatsappProvider: WhatsappCloudOtpProvider,
    private readonly resendService: ResendEmailService
  ) {}

  @Get()
  @ApiOperation({
    summary: 'Get WhatsApp Cloud API & Resend configurations (secrets masked; super_admin only)',
  })
  getIntegrations() {
    return this.integrationsService.getAdminIntegrations();
  }

  @Patch('whatsapp')
  @ApiOperation({
    summary: 'Update WhatsApp Cloud API settings and AES-256-GCM encrypted token (super_admin only)',
  })
  updateWhatsapp(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Body() dto: UpdateWhatsappIntegrationDto,
    @Ip() ip: string
  ) {
    return this.integrationsService.updateWhatsappIntegration(admin, dto, ip);
  }

  @Patch('resend')
  @ApiOperation({
    summary: 'Update Resend email settings and AES-256-GCM encrypted API key (super_admin only)',
  })
  updateResend(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Body() dto: UpdateResendIntegrationDto,
    @Ip() ip: string
  ) {
    return this.integrationsService.updateResendIntegration(admin, dto, ip);
  }

  @Post('whatsapp/test')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Send a live or sandbox WhatsApp Cloud API test OTP' })
  testWhatsapp(@Body() dto: TestWhatsappIntegrationDto) {
    return this.whatsappProvider.sendTestOtp(dto.phoneE164, dto.language ?? 'ar');
  }

  @Post('resend/test')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Send a live or sandbox Resend test email' })
  testResend(@Body() dto: TestResendIntegrationDto) {
    return this.resendService.sendTestEmail(dto.toEmail);
  }
}
