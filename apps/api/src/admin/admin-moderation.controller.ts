import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Ip,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AdminRole } from '@prisma/client';
import { MEDIA_CONSTRAINTS } from '@sola/shared';
import { memoryStorage } from 'multer';
import {
  AdminPermissions,
  CurrentAdmin,
  RequireAdminRoles,
} from '../admin-auth/decorators/admin-auth.decorators';
import { AdminJwtGuard, AuthenticatedAdmin } from '../admin-auth/guards/admin-jwt.guard';
import { AdminRolesGuard } from '../admin-auth/guards/admin-roles.guard';
import { AdminModerationService } from './admin-moderation.service';
import {
  AdminCreateDemoUserDto,
  AdminGrantBoostDto,
  AdminReportActionDto,
  AdminReportsQueryDto,
  AdminSeedDemoBatchDto,
  AdminUpdateUserStatusDto,
  AdminUsersQueryDto,
  DeleteUserPermanentlyDto,
  PromoteUserToStaffDto,
} from './dto/admin-moderation.dto';

@ApiTags('Admin — Moderation, Reports & Users')
@ApiBearerAuth()
@UseGuards(AdminJwtGuard, AdminRolesGuard)
@Controller('admin')
export class AdminModerationController {
  constructor(private readonly moderationService: AdminModerationService) {}

  @Get('reports')
  @RequireAdminRoles(AdminRole.super_admin, AdminRole.female_moderator, AdminRole.male_moderator)
  @AdminPermissions('reports.review')
  @ApiOperation({
    summary:
      'List safety reports automatically scoped by admin gender (female queue strictly isolated)',
  })
  listReports(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Query() query: AdminReportsQueryDto
  ) {
    return this.moderationService.listReports(admin, query);
  }

  @Get('reports/:reportId')
  @RequireAdminRoles(AdminRole.super_admin, AdminRole.female_moderator, AdminRole.male_moderator)
  @AdminPermissions('reports.review')
  @ApiOperation({
    summary:
      'Inspect report details & last 20 blurred-only messages (403 FEMALE_MODERATOR_REQUIRED for male admins on female reports)',
  })
  getReportDetails(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Param('reportId', ParseUUIDPipe) reportId: string,
    @Ip() ip: string
  ) {
    return this.moderationService.getReportDetails(admin, reportId, ip);
  }

  @Post('reports/:reportId/action')
  @HttpCode(HttpStatus.OK)
  @RequireAdminRoles(AdminRole.super_admin, AdminRole.female_moderator, AdminRole.male_moderator)
  @AdminPermissions('reports.review')
  @ApiOperation({
    summary:
      'Execute moderation action (dismiss, warn, suspend_user, ban_user) with permanent ban cooldown & audit log',
  })
  actOnReport(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Param('reportId', ParseUUIDPipe) reportId: string,
    @Body() dto: AdminReportActionDto,
    @Ip() ip: string
  ) {
    return this.moderationService.actOnReport(admin, reportId, dto, ip);
  }

  @Get('users')
  @RequireAdminRoles(
    AdminRole.super_admin,
    AdminRole.female_moderator,
    AdminRole.male_moderator,
    AdminRole.kyc_officer,
    AdminRole.finance_manager
  )
  @AdminPermissions('users.view')
  @ApiOperation({
    summary:
      'Search & filter users (including accountType=all|real|demo) without exposing phone/Wali PII',
  })
  listUsers(@Query() query: AdminUsersQueryDto) {
    return this.moderationService.listUsers(query);
  }

  @Post('users/demo')
  @HttpCode(HttpStatus.CREATED)
  @RequireAdminRoles(AdminRole.super_admin)
  @AdminPermissions('users.demo')
  @ApiConsumes('multipart/form-data', 'application/json')
  @UseInterceptors(
    FileInterceptor('photo', {
      storage: memoryStorage(),
      limits: { fileSize: MEDIA_CONSTRAINTS.MAX_PROFILE_PHOTO_BYTES },
    })
  )
  @ApiOperation({
    summary:
      'Create a single Discover Demo account (users.demo / super_admin, JSON or multipart with optional photo)',
  })
  createDemoUser(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Body() dto: AdminCreateDemoUserDto,
    @UploadedFile() photo: Express.Multer.File | undefined,
    @Ip() ip: string
  ) {
    return this.moderationService.createDemoUser(admin, dto, photo, ip);
  }

  @Post('users/demo/seed-batch')
  @HttpCode(HttpStatus.CREATED)
  @RequireAdminRoles(AdminRole.super_admin)
  @AdminPermissions('users.demo')
  @ApiOperation({
    summary: 'Seed a balanced batch of realistic Arabic Demo users for Discover (users.demo)',
  })
  seedDemoBatch(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Body() dto: AdminSeedDemoBatchDto,
    @Ip() ip: string
  ) {
    return this.moderationService.seedDemoBatch(admin, dto, ip);
  }

  @Delete('users/demo')
  @HttpCode(HttpStatus.OK)
  @RequireAdminRoles(AdminRole.super_admin)
  @AdminPermissions('users.demo')
  @ApiOperation({
    summary:
      'Purge ALL Demo users (isDemo=true ONLY) & clean storage objects without touching real users',
  })
  purgeDemoUsers(@CurrentAdmin() admin: AuthenticatedAdmin, @Ip() ip: string) {
    return this.moderationService.purgeDemoUsers(admin, ip);
  }

  @Get('users/:userId')
  @RequireAdminRoles(
    AdminRole.super_admin,
    AdminRole.female_moderator,
    AdminRole.male_moderator,
    AdminRole.kyc_officer,
    AdminRole.finance_manager
  )
  @AdminPermissions('users.view')
  @ApiOperation({
    summary:
      'Get user moderation summary (blurred thumbnails only, zero phone/Wali/private chat exposure)',
  })
  getUserDetails(@Param('userId', ParseUUIDPipe) userId: string) {
    return this.moderationService.getUserDetails(userId);
  }

  @Post('users/:userId/boost/grant')
  @HttpCode(HttpStatus.OK)
  @RequireAdminRoles(AdminRole.super_admin, AdminRole.finance_manager)
  @AdminPermissions('finance.manage')
  @ApiOperation({
    summary:
      'Grant an instant profile boost (15..1440 min) with ProfileBoostLog, AdminAuditLog & Socket.IO push',
  })
  grantUserBoost(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Param('userId', ParseUUIDPipe) userId: string,
    @Body() dto: AdminGrantBoostDto,
    @Ip() ip: string
  ) {
    return this.moderationService.grantUserBoost(admin, userId, dto, ip);
  }

  @Patch('users/:userId/status')
  @RequireAdminRoles(AdminRole.super_admin, AdminRole.female_moderator, AdminRole.male_moderator)
  @AdminPermissions('users.moderate')
  @ApiOperation({
    summary:
      'Update user status (active/suspended/banned) with token revocation & CooldownRegistry sync',
  })
  updateUserStatus(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Param('userId', ParseUUIDPipe) userId: string,
    @Body() dto: AdminUpdateUserStatusDto,
    @Ip() ip: string
  ) {
    return this.moderationService.updateUserStatus(admin, userId, dto, ip);
  }

  @Post('users/:userId/promote-to-staff')
  @HttpCode(HttpStatus.CREATED)
  @RequireAdminRoles(AdminRole.super_admin)
  @AdminPermissions('staff.manage')
  @ApiOperation({
    summary:
      'Promote a registered mobile user directly into a dashboard AdminUser with optional direct permissions',
  })
  promoteUserToStaff(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Param('userId', ParseUUIDPipe) userId: string,
    @Body() dto: PromoteUserToStaffDto,
    @Ip() ip: string
  ) {
    return this.moderationService.promoteUserToStaff(admin, userId, dto, ip);
  }

  @Delete('users/:userId')
  @HttpCode(HttpStatus.OK)
  @RequireAdminRoles(AdminRole.super_admin)
  @AdminPermissions('users.delete')
  @ApiOperation({
    summary:
      'Permanently delete a user atomically inside a transaction, clean S3/R2/MinIO media & record audit log',
  })
  deleteUserPermanently(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Param('userId', ParseUUIDPipe) userId: string,
    @Body() dto: DeleteUserPermanentlyDto | undefined,
    @Query('reason') queryReason: string | undefined,
    @Ip() ip: string
  ) {
    return this.moderationService.deleteUserPermanently(
      admin,
      userId,
      dto?.reason ?? queryReason,
      ip
    );
  }
}
