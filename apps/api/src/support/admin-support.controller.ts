import {
  Body,
  Controller,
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
import { memoryStorage } from 'multer';
import {
  AdminPermissions,
  CurrentAdmin,
  RequireAdminRoles,
} from '../admin-auth/decorators/admin-auth.decorators';
import { AdminJwtGuard, AuthenticatedAdmin } from '../admin-auth/guards/admin-jwt.guard';
import { AdminRolesGuard } from '../admin-auth/guards/admin-roles.guard';
import {
  AdminActivateFromTicketDto,
  AdminSupportTicketsQueryDto,
  AdminUpdateSupportStatusDto,
  CreateSupportMessageDto,
} from './dto/support.dto';
import { SupportService } from './support.service';

@ApiTags('Admin — Customer Support Center')
@ApiBearerAuth()
@UseGuards(AdminJwtGuard, AdminRolesGuard)
@RequireAdminRoles(
  AdminRole.super_admin,
  AdminRole.support_agent,
  AdminRole.finance_manager,
  AdminRole.female_moderator,
  AdminRole.male_moderator
)
@AdminPermissions('support.manage')
@Controller('admin/support/tickets')
export class AdminSupportController {
  constructor(private readonly supportService: SupportService) {}

  @Get()
  @ApiOperation({
    summary:
      'List support tickets scoped strictly by admin role & gender (finance=billing only; female safety=female moderators only)',
  })
  listTickets(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Query() query: AdminSupportTicketsQueryDto
  ) {
    return this.supportService.listAdminTickets(admin, query);
  }

  @Get(':ticketId')
  @ApiOperation({
    summary: 'Get ticket thread, linked manual transfer receipt Signed URL & non-PII user subscription context',
  })
  getTicketDetails(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Param('ticketId', ParseUUIDPipe) ticketId: string
  ) {
    return this.supportService.getAdminTicketDetails(admin, ticketId);
  }

  @Post(':ticketId/messages')
  @ApiConsumes('multipart/form-data', 'application/json')
  @UseInterceptors(
    FileInterceptor('attachment', {
      storage: memoryStorage(),
      limits: { fileSize: 8 * 1024 * 1024 },
    })
  )
  @ApiOperation({
    summary: 'Reply to support ticket as staff, log to AdminAuditLog & push live support:message.new over Socket.IO',
  })
  replyAsAdmin(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Param('ticketId', ParseUUIDPipe) ticketId: string,
    @Body() dto: CreateSupportMessageDto,
    @Ip() ip: string,
    @UploadedFile() file?: Express.Multer.File
  ) {
    return this.supportService.replyAsAdmin(admin, ticketId, dto, file, ip);
  }

  @Patch(':ticketId/status')
  @ApiOperation({ summary: 'Update support ticket status, priority, or assigned staff member' })
  updateStatus(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Param('ticketId', ParseUUIDPipe) ticketId: string,
    @Body() dto: AdminUpdateSupportStatusDto,
    @Ip() ip: string
  ) {
    return this.supportService.updateTicketStatus(admin, ticketId, dto, ip);
  }

  @Post(':ticketId/activate-subscription')
  @HttpCode(HttpStatus.OK)
  @RequireAdminRoles(AdminRole.super_admin, AdminRole.finance_manager)
  @AdminPermissions('finance.manage')
  @ApiOperation({
    summary:
      'One-click subscription activation directly inside a support ticket (approves linked pending manual transfer or grants plan)',
  })
  activateSubscriptionFromTicket(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Param('ticketId', ParseUUIDPipe) ticketId: string,
    @Body() dto: AdminActivateFromTicketDto,
    @Ip() ip: string
  ) {
    return this.supportService.activateSubscriptionFromTicket(admin, ticketId, dto, ip);
  }
}
