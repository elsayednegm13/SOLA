import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  RawBodyRequest,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { memoryStorage } from 'multer';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { AuthenticatedUser, UserJwtGuard } from '../auth/guards/user-jwt.guard';
import { BillingService } from './billing.service';
import {
  BillingWebhookDto,
  CountriesPlansQueryDto,
  CreateManualTransferDto,
  CreateWebCheckoutDto,
  RestoreIapDto,
  ValidateCouponDto,
  VerifyIapDto,
} from './dto/billing.dto';
import { ManualTransfersService } from './manual-transfers.service';

@ApiTags('Billing, Plans & Subscriptions')
@Controller()
export class BillingController {
  constructor(
    private readonly billingService: BillingService,
    private readonly manualTransfersService: ManualTransfersService
  ) {}

  @Get('config/countries-plans')
  @ApiOperation({
    summary:
      'Public list of active countries, currencies, plan prices, store product IDs & platform-filtered payment channels',
  })
  getCountriesPlans(@Query() query: CountriesPlansQueryDto) {
    return this.billingService.getCountriesPlans(query.platform ?? 'web');
  }

  @Get('billing/subscription')
  @ApiBearerAuth()
  @UseGuards(UserJwtGuard)
  @ApiOperation({
    summary: 'Get authenticated user effective tier, active subscription, and last 10 transactions',
  })
  getMySubscription(@CurrentUser() user: AuthenticatedUser) {
    return this.billingService.getMySubscription(user.userId);
  }

  @Post('billing/coupon/validate')
  @ApiBearerAuth()
  @UseGuards(UserJwtGuard)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Validate promo code and calculate discounted price for selected country/plan' })
  validateCoupon(@Body() dto: ValidateCouponDto) {
    return this.billingService.validateCoupon(dto);
  }

  @Post('billing/iap/verify')
  @ApiBearerAuth()
  @UseGuards(UserJwtGuard)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Verify Apple StoreKit / Google Play receipt idempotently (blocks payment for verified women)',
  })
  verifyIap(@CurrentUser() user: AuthenticatedUser, @Body() dto: VerifyIapDto) {
    return this.billingService.verifyIap(user.userId, dto);
  }

  @Post('billing/iap/restore')
  @ApiBearerAuth()
  @UseGuards(UserJwtGuard)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Restore and re-sync Apple/Google in-app subscription' })
  restoreIap(@CurrentUser() user: AuthenticatedUser, @Body() dto: RestoreIapDto) {
    return this.billingService.restoreIap(user.userId, dto);
  }

  @Post('billing/web-checkout/session')
  @ApiBearerAuth()
  @UseGuards(UserJwtGuard)
  @ApiOperation({
    summary:
      'Create hybrid regional web checkout session via channelCode or gateway (blocks payment for verified women)',
  })
  createWebCheckoutSession(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateWebCheckoutDto
  ) {
    return this.billingService.createWebCheckoutSession(user.userId, dto);
  }

  @Post('billing/manual-transfers')
  @ApiBearerAuth()
  @UseGuards(UserJwtGuard)
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('receiptImage', {
      storage: memoryStorage(),
      limits: { fileSize: 8 * 1024 * 1024 },
    })
  )
  @ApiOperation({
    summary:
      'Submit instant manual transfer request (InstaPay / Vodafone Cash / Bank / CliQ / STC Pay) with EXIF-stripped receipt & anti-duplicate reference protection',
  })
  submitManualTransfer(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateManualTransferDto,
    @UploadedFile() file?: Express.Multer.File
  ) {
    return this.manualTransfersService.submitManualTransfer(user.userId, dto, file);
  }

  @Get('billing/manual-transfers/me')
  @ApiBearerAuth()
  @UseGuards(UserJwtGuard)
  @ApiOperation({
    summary: 'List authenticated user manual transfer requests with statuses & short-lived receipt Signed URLs',
  })
  listMyManualTransfers(@CurrentUser() user: AuthenticatedUser) {
    return this.manualTransfersService.listMyManualTransfers(user.userId);
  }

  @Post('billing/webhooks/:provider')
  @HttpCode(HttpStatus.OK)
  @ApiHeader({
    name: 'x-sola-webhook-signature',
    required: false,
    description: 'HMAC-SHA256 hex signature of raw request body signed with BILLING_WEBHOOK_SECRET (or provider-native HMAC header)',
  })
  @ApiOperation({
    summary: 'HMAC signed server-to-server billing webhook routed via PaymentGatewayRegistry (idempotent settlement, renewal, refund)',
  })
  handleWebhook(
    @Param('provider') provider: string,
    @Body() dto: BillingWebhookDto,
    @Req() req: RawBodyRequest<Request>,
    @Headers('x-sola-webhook-signature') signature: string | undefined
  ) {
    const rawBody = req.rawBody ? req.rawBody.toString('utf8') : JSON.stringify(dto);
    return this.billingService.handleWebhook(
      provider,
      dto,
      rawBody,
      signature,
      req.headers as Record<string, string | string[] | undefined>
    );
  }

  @Post('billing/subscription/cancel')
  @ApiBearerAuth()
  @UseGuards(UserJwtGuard)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Cancel web/sandbox subscription or return App Store / Google Play management guidance',
  })
  cancelSubscription(@CurrentUser() user: AuthenticatedUser) {
    return this.billingService.cancelSubscription(user.userId);
  }
}
