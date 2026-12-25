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
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AdminRole } from '@prisma/client';
import { memoryStorage } from 'multer';
import {
  AdminPermissions,
  CurrentAdmin,
  RequireAdminRoles,
} from '../admin-auth/decorators/admin-auth.decorators';
import { AdminJwtGuard, AuthenticatedAdmin } from '../admin-auth/guards/admin-jwt.guard';
import { AdminRolesGuard } from '../admin-auth/guards/admin-roles.guard';
import { AdminSystemService } from './admin-system.service';
import {
  AdminAuditLogsQueryDto,
  CreateAdminStaffDto,
  DeleteAdminStaffDto,
  UpdateAdminStaffDto,
  UpdateAdminStaffPermissionsDto,
  UpdateRemoteConfigDto,
} from './dto/admin-operations.dto';

@ApiTags('Admin — Remote Config, Staff & Immutable Audit Logs')
@ApiBearerAuth()
@UseGuards(AdminJwtGuard, AdminRolesGuard)
@RequireAdminRoles(AdminRole.super_admin)
@Controller('admin')
export class AdminSystemController {
  constructor(private readonly systemService: AdminSystemService) {}

  @Get('remote-config')
  @AdminPermissions('settings.manage')
  @ApiOperation({ summary: 'List all live AppRemoteConfig keys (settings.manage / super_admin)' })
  listRemoteConfig() {
    return this.systemService.listRemoteConfig();
  }

  @Patch('remote-config/:key')
  @AdminPermissions('settings.manage')
  @ApiOperation({
    summary:
      'Update AppRemoteConfig key immediately reflected in /config/bootstrap (settings.manage / super_admin)',
  })
  updateRemoteConfig(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Param('key') key: string,
    @Body() dto: UpdateRemoteConfigDto,
    @Ip() ip: string
  ) {
    return this.systemService.updateRemoteConfig(admin, key, dto, ip);
  }

  @Get('staff')
  @AdminPermissions('staff.manage')
  @ApiOperation({
    summary:
      'List all admin staff accounts with direct/revoked/effective permissions without password hashes',
  })
  listStaff() {
    return this.systemService.listStaff();
  }

  @Post('staff')
  @AdminPermissions('staff.manage')
  @ApiOperation({
    summary: 'Create a new admin staff account with explicit role & gender (staff.manage)',
  })
  createStaff(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Body() dto: CreateAdminStaffDto,
    @Ip() ip: string
  ) {
    return this.systemService.createStaff(admin, dto, ip);
  }

  @Patch('staff/:adminId')
  @AdminPermissions('staff.manage')
  @ApiOperation({
    summary:
      'Update admin staff role/active state (blocks self-deactivation & removing last super_admin)',
  })
  updateStaff(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Param('adminId', ParseUUIDPipe) adminId: string,
    @Body() dto: UpdateAdminStaffDto,
    @Ip() ip: string
  ) {
    return this.systemService.updateStaff(admin, adminId, dto, ip);
  }

  @Patch('staff/:staffId/permissions')
  @AdminPermissions('staff.manage')
  @ApiOperation({
    summary:
      'Update direct/revoked permissions, role, or gender scope for a staff member with audit log',
  })
  updateStaffPermissions(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Param('staffId', ParseUUIDPipe) staffId: string,
    @Body() dto: UpdateAdminStaffPermissionsDto,
    @Ip() ip: string
  ) {
    return this.systemService.updateStaffPermissions(admin, staffId, dto, ip);
  }

  @Delete('staff/:staffId')
  @HttpCode(HttpStatus.OK)
  @AdminPermissions('staff.manage')
  @ApiOperation({
    summary:
      'Permanently delete a staff account (blocks self-delete & last super_admin, preserves audit logs)',
  })
  deleteStaff(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Param('staffId', ParseUUIDPipe) staffId: string,
    @Body() dto: DeleteAdminStaffDto | undefined,
    @Query('reason') queryReason: string | undefined,
    @Ip() ip: string
  ) {
    return this.systemService.deleteStaff(admin, staffId, dto?.reason ?? queryReason, ip);
  }

  @Get('audit-logs')
  @AdminPermissions('settings.manage')
  @ApiOperation({
    summary: 'Read-only paginated Immutable AdminAuditLog viewer (settings.manage / super_admin)',
  })
  listAuditLogs(@Query() query: AdminAuditLogsQueryDto) {
    return this.systemService.listAuditLogs(query);
  }

  @Post('settings/favicon')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: 1024 * 1024 }, // MediaProcessor enforces strict 512KB bilingual error
    })
  )
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: { file: { type: 'string', format: 'binary' } },
      required: ['file'],
    },
  })
  @ApiOperation({
    summary: 'Upload custom dashboard favicon (PNG/WebP/ICO max 512KB; super_admin only)',
  })
  uploadFavicon(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @UploadedFile() file: Express.Multer.File,
    @Ip() ip: string
  ) {
    return this.systemService.uploadAdminFavicon(admin, file, ip);
  }

  @Delete('settings/favicon')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Reset custom dashboard favicon to default (super_admin only)' })
  deleteFavicon(@CurrentAdmin() admin: AuthenticatedAdmin, @Ip() ip: string) {
    return this.systemService.deleteAdminFavicon(admin, ip);
  }
}
