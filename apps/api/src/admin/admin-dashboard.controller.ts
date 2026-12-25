import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { AdminPermissions, CurrentAdmin } from '../admin-auth/decorators/admin-auth.decorators';
import { AdminJwtGuard, AuthenticatedAdmin } from '../admin-auth/guards/admin-jwt.guard';
import { AdminRolesGuard } from '../admin-auth/guards/admin-roles.guard';
import { AdminDashboardService } from './admin-dashboard.service';

@ApiTags('Admin — Executive Dashboard, Analytics & Command Search')
@ApiBearerAuth()
@UseGuards(AdminJwtGuard, AdminRolesGuard)
@AdminPermissions('dashboard.view')
@Controller('admin')
export class AdminDashboardController {
  constructor(private readonly dashboardService: AdminDashboardService) {}

  @Get('dashboard/overview')
  @ApiOperation({
    summary:
      'Executive overview metrics (gender-scoped safety metrics; finance strictly finance.view/manage)',
  })
  getOverview(@CurrentAdmin() admin: AuthenticatedAdmin) {
    return this.dashboardService.getOverview(admin);
  }

  @Get('dashboard/analytics')
  @ApiQuery({ name: 'range', required: false, enum: ['7d', '30d', '90d'] })
  @ApiOperation({
    summary:
      'Daily time-series analytics (signups, matches, verified KYC, and permission-gated revenue) + period growth %',
  })
  getAnalytics(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Query('range') range?: string
  ) {
    return this.dashboardService.getAnalytics(admin, range);
  }

  @Get('dashboard/queues-summary')
  @ApiOperation({
    summary:
      'Lightweight live sidebar queue counters scoped strictly by effectivePermissions and admin gender',
  })
  getQueuesSummary(@CurrentAdmin() admin: AuthenticatedAdmin) {
    return this.dashboardService.getQueuesSummary(admin);
  }

  @Get('search')
  @ApiQuery({ name: 'q', required: true, description: 'Search query (users, support tickets, manual transfers)' })
  @ApiOperation({
    summary:
      'Permission-scoped universal Ctrl+K command palette search across members, support tickets & manual transfers',
  })
  globalSearch(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Query('q') q?: string
  ) {
    return this.dashboardService.globalSearch(admin, q ?? '');
  }
}
