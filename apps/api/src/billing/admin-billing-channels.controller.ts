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
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AdminRole } from '@prisma/client';
import {
  AdminPermissions,
  CurrentAdmin,
  RequireAdminRoles,
} from '../admin-auth/decorators/admin-auth.decorators';
import { AdminJwtGuard, AuthenticatedAdmin } from '../admin-auth/guards/admin-jwt.guard';
import { AdminRolesGuard } from '../admin-auth/guards/admin-roles.guard';
import {
  AdminGrantSubscriptionDto,
  AdminManualTransferDecisionDto,
  AdminManualTransfersQueryDto,
  AdminPaymentChannelsQueryDto,
  AdminRevokeSubscriptionDto,
  CreatePaymentChannelDto,
  UpdatePaymentChannelDto,
} from './dto/billing.dto';
import { ManualTransfersService } from './manual-transfers.service';
import { PaymentChannelsService } from './payment-channels.service';

@ApiTags('Admin — Payment Channels, Manual Transfers & Direct Subscriptions')
@ApiBearerAuth()
@UseGuards(AdminJwtGuard, AdminRolesGuard)
@RequireAdminRoles(AdminRole.super_admin, AdminRole.finance_manager)
@AdminPermissions('finance.manage')
@Controller('admin')
export class AdminBillingChannelsController {
  constructor(
    private readonly paymentChannelsService: PaymentChannelsService,
    private readonly manualTransfersService: ManualTransfersService
  ) {}

  // ===========================================================================
  // PAYMENT CHANNELS CRUD (PER-COUNTRY & PER-PLATFORM)
  // ===========================================================================

  @Get('payment-channels')
  @AdminPermissions('finance.view', 'finance.manage')
  @ApiOperation({ summary: 'List configurable payment channels (filterable by country, type & active state)' })
  listPaymentChannels(@Query() query: AdminPaymentChannelsQueryDto) {
    return this.paymentChannelsService.listAdminChannels(query);
  }

  @Post('payment-channels')
  @ApiOperation({ summary: 'Create a new payment channel for a country & target platforms' })
  createPaymentChannel(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Body() dto: CreatePaymentChannelDto,
    @Ip() ip: string
  ) {
    return this.paymentChannelsService.createChannel(admin, dto, ip);
  }

  @Patch('payment-channels/:id')
  @ApiOperation({ summary: 'Update payment channel labels, IBAN/wallet details, visibility flags, or order' })
  updatePaymentChannel(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePaymentChannelDto,
    @Ip() ip: string
  ) {
    return this.paymentChannelsService.updateChannel(admin, id, dto, ip);
  }

  @Delete('payment-channels/:id')
  @ApiOperation({ summary: 'Delete payment channel (soft-deactivates if linked to prior manual transfers)' })
  deletePaymentChannel(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Param('id', ParseUUIDPipe) id: string,
    @Ip() ip: string
  ) {
    return this.paymentChannelsService.deleteChannel(admin, id, ip);
  }

  // ===========================================================================
  // MANUAL TRANSFER REVIEW QUEUE & ATOMIC ACTIVATION
  // ===========================================================================

  @Get('manual-transfers')
  @AdminPermissions('finance.view', 'finance.manage')
  @ApiOperation({ summary: 'List manual instant transfer requests with short-lived receipt Signed URLs' })
  listManualTransfers(@Query() query: AdminManualTransfersQueryDto) {
    return this.manualTransfersService.listAdminManualTransfers(query);
  }

  @Post('manual-transfers/:requestId/decision')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Approve or reject a manual transfer atomically (FOR UPDATE lock + instant Socket.IO subscription sync)',
  })
  decideManualTransfer(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Param('requestId', ParseUUIDPipe) requestId: string,
    @Body() dto: AdminManualTransferDecisionDto,
    @Ip() ip: string
  ) {
    return this.manualTransfersService.decideManualTransfer(admin, requestId, dto, ip);
  }

  // ===========================================================================
  // DIRECT ADMIN SUBSCRIPTION GRANT & REVOKE
  // ===========================================================================

  @Post('users/:userId/subscription/grant')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Grant Gold or Diamond subscription directly for 1..730 days with audit log & live Socket.IO push',
  })
  grantSubscription(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Param('userId', ParseUUIDPipe) userId: string,
    @Body() dto: AdminGrantSubscriptionDto,
    @Ip() ip: string
  ) {
    return this.manualTransfersService.grantUserSubscription(admin, userId, dto, ip);
  }

  @Post('users/:userId/subscription/revoke')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Revoke active paid subscription immediately (preserves verified female permanent free privilege)',
  })
  revokeSubscription(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Param('userId', ParseUUIDPipe) userId: string,
    @Body() dto: AdminRevokeSubscriptionDto,
    @Ip() ip: string
  ) {
    return this.manualTransfersService.revokeUserSubscription(admin, userId, dto, ip);
  }
}
