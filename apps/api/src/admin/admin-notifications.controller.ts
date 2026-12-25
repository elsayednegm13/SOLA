import { Body, Controller, Get, HttpCode, HttpStatus, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { ADMIN_NOTIFICATION_CATEGORIES, type AdminNotificationCategory } from '@sola/shared';
import { IsBoolean, IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { CurrentAdmin } from '../admin-auth/decorators/admin-auth.decorators';
import { AdminJwtGuard, AuthenticatedAdmin } from '../admin-auth/guards/admin-jwt.guard';
import { AdminNotificationsService } from './admin-notifications.service';

export class AdminNotificationsQueryDto {
  @ApiPropertyOptional({ enum: ['all', ...ADMIN_NOTIFICATION_CATEGORIES], default: 'all' })
  @IsOptional()
  @IsIn(['all', ...ADMIN_NOTIFICATION_CATEGORIES])
  category?: 'all' | AdminNotificationCategory = 'all';
}

export class MarkAdminNotificationsReadDto {
  @ApiPropertyOptional({ example: 'kyc:pending' })
  @IsOptional()
  @IsString()
  @MaxLength(160)
  groupKey?: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  markAll?: boolean;
}

@ApiTags('Admin — Smart Grouped Notifications')
@ApiBearerAuth()
@UseGuards(AdminJwtGuard)
@Controller('admin/notifications')
export class AdminNotificationsController {
  constructor(private readonly notificationsService: AdminNotificationsService) {}

  @Get()
  @ApiOperation({
    summary:
      'Get deduplicated, grouped notifications scoped strictly by effectivePermissions and gender isolation',
  })
  getNotifications(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Query() query: AdminNotificationsQueryDto
  ) {
    return this.notificationsService.getNotifications(admin, query.category ?? 'all');
  }

  @Post('read')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Mark a notification group or all current notification groups as read' })
  markRead(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Body() dto: MarkAdminNotificationsReadDto
  ) {
    return this.notificationsService.markRead(admin, dto);
  }
}
