import {
  Body,
  Controller,
  Get,
  Ip,
  Param,
  ParseEnumPipe,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AdminRole, CountryCode } from '@prisma/client';
import {
  AdminPermissions,
  CurrentAdmin,
  RequireAdminRoles,
} from '../admin-auth/decorators/admin-auth.decorators';
import { AdminJwtGuard, AuthenticatedAdmin } from '../admin-auth/guards/admin-jwt.guard';
import { AdminRolesGuard } from '../admin-auth/guards/admin-roles.guard';
import { AdminFinanceService } from './admin-finance.service';
import {
  AdminTransactionsQueryDto,
  CreatePromoCodeDto,
  UpdateCountryPricingDto,
  UpdatePromoCodeDto,
} from './dto/admin-operations.dto';

@ApiTags('Admin — Finance, Pricing, Promo Codes & Transactions')
@ApiBearerAuth()
@UseGuards(AdminJwtGuard, AdminRolesGuard)
@RequireAdminRoles(AdminRole.super_admin, AdminRole.finance_manager)
@AdminPermissions('finance.view', 'finance.manage')
@Controller('admin')
export class AdminFinanceController {
  constructor(private readonly financeService: AdminFinanceService) {}

  @Get('pricing')
  @ApiOperation({ summary: 'List country pricing plans & store product IDs' })
  listPricing() {
    return this.financeService.listPricing();
  }

  @Patch('pricing/:countryCode')
  @AdminPermissions('finance.manage')
  @ApiOperation({ summary: 'Update country plan pricing, gateways, store product IDs, or active state' })
  updatePricing(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Param('countryCode', new ParseEnumPipe(CountryCode)) countryCode: CountryCode,
    @Body() dto: UpdateCountryPricingDto,
    @Ip() ip: string
  ) {
    return this.financeService.updatePricing(admin, countryCode, dto, ip);
  }

  @Get('promo-codes')
  @ApiOperation({ summary: 'List all promo codes' })
  listPromoCodes() {
    return this.financeService.listPromoCodes();
  }

  @Post('promo-codes')
  @AdminPermissions('finance.manage')
  @ApiOperation({ summary: 'Create a new promo code' })
  createPromoCode(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Body() dto: CreatePromoCodeDto,
    @Ip() ip: string
  ) {
    return this.financeService.createPromoCode(admin, dto, ip);
  }

  @Patch('promo-codes/:id')
  @AdminPermissions('finance.manage')
  @ApiOperation({ summary: 'Update promo code discount, cap, expiration, or active status' })
  updatePromoCode(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePromoCodeDto,
    @Ip() ip: string
  ) {
    return this.financeService.updatePromoCode(admin, id, dto, ip);
  }

  @Get('transactions')
  @ApiOperation({ summary: 'List payment transactions (paginated, filterable by status/country/provider)' })
  listTransactions(@Query() query: AdminTransactionsQueryDto) {
    return this.financeService.listTransactions(query);
  }
}
