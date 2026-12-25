import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AdminRole } from '@prisma/client';
import { Request } from 'express';
import {
  AdminPermissions,
  CurrentAdmin,
  RequireAdminRoles,
} from '../admin-auth/decorators/admin-auth.decorators';
import { AdminJwtGuard, AuthenticatedAdmin } from '../admin-auth/guards/admin-jwt.guard';
import { AdminRolesGuard } from '../admin-auth/guards/admin-roles.guard';
import { AdminKycDecisionDto, AdminKycQueueQueryDto } from './dto/verification.dto';
import { VerificationService } from './verification.service';

@ApiTags('Admin KYC Review (Gender-Isolated)')
@ApiBearerAuth()
@UseGuards(AdminJwtGuard, AdminRolesGuard)
@RequireAdminRoles(AdminRole.super_admin, AdminRole.kyc_officer)
@AdminPermissions('kyc.review')
@Controller('admin/kyc')
export class AdminKycController {
  constructor(private readonly verificationService: VerificationService) {}

  @Get('queue')
  @ApiOperation({ summary: 'Paginated KYC review queue automatically filtered by reviewer gender isolation' })
  listQueue(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Query() query: AdminKycQueueQueryDto
  ) {
    return this.verificationService.adminListKycQueue(admin, query);
  }

  @Get(':requestId')
  @ApiOperation({
    summary: 'Inspect KYC details with 60s signed URLs (403 for male admin on female applicant) + audit log',
  })
  getDetails(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Param('requestId', ParseUUIDPipe) requestId: string,
    @Req() req: Request
  ) {
    const ip =
      (req.headers['x-forwarded-for'] as string | undefined)?.split(',')[0]?.trim() ||
      req.ip ||
      '127.0.0.1';
    return this.verificationService.adminGetKycDetails(admin, requestId, ip);
  }

  @Post(':requestId/decision')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Approve or reject a KYC request (schedules 72h auto-purge + audit log)',
  })
  decide(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Param('requestId', ParseUUIDPipe) requestId: string,
    @Body() dto: AdminKycDecisionDto,
    @Req() req: Request
  ) {
    const ip =
      (req.headers['x-forwarded-for'] as string | undefined)?.split(',')[0]?.trim() ||
      req.ip ||
      '127.0.0.1';
    return this.verificationService.adminDecideKyc(admin, requestId, dto, ip);
  }
}
