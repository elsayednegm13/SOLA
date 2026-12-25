import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  BillingCycle,
  CountryCode,
  ManualPaymentStatus,
  PaymentChannelType,
  PaymentProviderCode,
} from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Max,
  Min,
} from 'class-validator';

const parseBool = ({ value }: { value: unknown }) => {
  if (value === true || value === 'true') return true;
  if (value === false || value === 'false') return false;
  return value;
};

export class CountriesPlansQueryDto {
  @ApiPropertyOptional({ enum: ['web', 'android', 'ios'], default: 'web' })
  @IsOptional()
  @IsIn(['web', 'android', 'ios'])
  platform?: 'web' | 'android' | 'ios';
}

export class ValidateCouponDto {
  @ApiProperty({ example: 'SOLA10' })
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value))
  @Length(2, 40)
  code!: string;

  @ApiProperty({ enum: CountryCode })
  @IsEnum(CountryCode)
  countryCode!: CountryCode;

  @ApiProperty({ enum: ['gold', 'diamond'] })
  @IsIn(['gold', 'diamond'])
  tier!: 'gold' | 'diamond';

  @ApiProperty({ enum: BillingCycle })
  @IsEnum(BillingCycle)
  billingCycle!: BillingCycle;
}

export class VerifyIapDto {
  @ApiProperty({ enum: ['apple_iap', 'google_play'] })
  @IsIn(['apple_iap', 'google_play'])
  platform!: 'apple_iap' | 'google_play';

  @ApiProperty({ example: 'sandbox_apple_diamond_txn_001' })
  @IsString()
  @Length(6, 4096)
  receiptOrToken!: string;

  @ApiProperty({ example: 'com.sola.diamond.monthly.qa' })
  @IsString()
  @Length(3, 180)
  productId!: string;

  @ApiProperty({ enum: CountryCode })
  @IsEnum(CountryCode)
  countryCode!: CountryCode;
}

export class RestoreIapDto {
  @ApiProperty({ enum: ['apple_iap', 'google_play'] })
  @IsIn(['apple_iap', 'google_play'])
  platform!: 'apple_iap' | 'google_play';

  @ApiPropertyOptional({ example: 'sandbox_apple_diamond_txn_001' })
  @IsOptional()
  @IsString()
  @Length(6, 4096)
  receiptOrToken?: string;
}

export class CreateWebCheckoutDto {
  @ApiProperty({ enum: CountryCode })
  @IsEnum(CountryCode)
  countryCode!: CountryCode;

  @ApiProperty({ enum: ['gold', 'diamond'] })
  @IsIn(['gold', 'diamond'])
  tier!: 'gold' | 'diamond';

  @ApiProperty({ enum: BillingCycle })
  @IsEnum(BillingCycle)
  billingCycle!: BillingCycle;

  @ApiPropertyOptional({ example: 'qa_myfatoorah', description: 'Active PaymentChannel code' })
  @IsOptional()
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @Length(2, 64)
  channelCode?: string;

  @ApiPropertyOptional({ example: 'qpay', description: 'Legacy gateway code (backward compatible)' })
  @IsOptional()
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @Length(2, 40)
  gateway?: string;

  @ApiPropertyOptional({ example: 'SOLA10' })
  @IsOptional()
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value))
  @Length(2, 40)
  promoCode?: string;
}

export type BillingWebhookEventType =
  | 'payment.succeeded'
  | 'payment.failed'
  | 'subscription.renewed'
  | 'subscription.cancelled'
  | 'payment.refunded';

export class BillingWebhookDto {
  @ApiProperty({
    enum: [
      'payment.succeeded',
      'payment.failed',
      'subscription.renewed',
      'subscription.cancelled',
      'payment.refunded',
    ],
  })
  @IsIn([
    'payment.succeeded',
    'payment.failed',
    'subscription.renewed',
    'subscription.cancelled',
    'payment.refunded',
  ])
  event!: BillingWebhookEventType;

  @ApiProperty({ example: 'web_1234567890abcdef' })
  @IsString()
  @Length(4, 180)
  externalRef!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(2, 180)
  externalSubscriptionId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metadata?: Record<string, unknown>;
}

// =============================================================================
// MANUAL INSTANT TRANSFER DTOs
// =============================================================================

export class CreateManualTransferDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  channelId!: string;

  @ApiProperty({ enum: ['gold', 'diamond'] })
  @IsIn(['gold', 'diamond'])
  tier!: 'gold' | 'diamond';

  @ApiProperty({ enum: BillingCycle })
  @IsEnum(BillingCycle)
  billingCycle!: BillingCycle;

  @ApiProperty({ example: 'INSTA-998877' })
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @Length(3, 120)
  referenceNumber!: string;

  @ApiPropertyOptional({ example: 'SOLA10' })
  @IsOptional()
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value))
  @Length(2, 40)
  promoCode?: string;

  @ApiPropertyOptional({ maxLength: 500 })
  @IsOptional()
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @Length(1, 500)
  senderNote?: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @Transform(parseBool)
  @IsBoolean()
  openSupportTicket?: boolean;
}

export class AdminManualTransfersQueryDto {
  @ApiPropertyOptional({ enum: ManualPaymentStatus })
  @IsOptional()
  @IsEnum(ManualPaymentStatus)
  status?: ManualPaymentStatus;

  @ApiPropertyOptional({ enum: CountryCode })
  @IsOptional()
  @IsEnum(CountryCode)
  countryCode?: CountryCode;

  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ default: 20, minimum: 1, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}

export class AdminManualTransferDecisionDto {
  @ApiProperty({ enum: ['approved', 'rejected'] })
  @IsIn(['approved', 'rejected'])
  decision!: 'approved' | 'rejected';

  @ApiPropertyOptional({ maxLength: 500 })
  @IsOptional()
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @Length(3, 500)
  reviewNote?: string;
}

// =============================================================================
// ADMIN DIRECT SUBSCRIPTION GRANT / REVOKE DTOs
// =============================================================================

export class AdminGrantSubscriptionDto {
  @ApiProperty({ enum: ['gold', 'diamond'] })
  @IsIn(['gold', 'diamond'])
  tier!: 'gold' | 'diamond';

  @ApiProperty({ minimum: 1, maximum: 730, example: 30 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(730)
  durationDays!: number;

  @ApiProperty({ example: 'تفعيل مباشر بعد تأكيد التحويل البنكي' })
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @Length(3, 400)
  reason!: string;
}

export class AdminRevokeSubscriptionDto {
  @ApiProperty({ example: 'إلغاء بطلب العميل / استرداد المبلغ' })
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @Length(3, 400)
  reason!: string;
}

// =============================================================================
// ADMIN PAYMENT CHANNELS CRUD DTOs
// =============================================================================

export class AdminPaymentChannelsQueryDto {
  @ApiPropertyOptional({ enum: CountryCode })
  @IsOptional()
  @IsEnum(CountryCode)
  countryCode?: CountryCode;

  @ApiPropertyOptional({ enum: PaymentChannelType })
  @IsOptional()
  @IsEnum(PaymentChannelType)
  type?: PaymentChannelType;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @Transform(parseBool)
  @IsBoolean()
  includeInactive?: boolean;
}

export class CreatePaymentChannelDto {
  @ApiProperty({ enum: CountryCode })
  @IsEnum(CountryCode)
  countryCode!: CountryCode;

  @ApiProperty({ example: 'eg_orange_cash' })
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @Length(3, 64)
  code!: string;

  @ApiProperty({ example: 'أورنج كاش مصر' })
  @IsString()
  @Length(2, 140)
  nameAr!: string;

  @ApiProperty({ example: 'Orange Cash Egypt' })
  @IsString()
  @Length(2, 140)
  nameEn!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(1, 240)
  subtitleAr?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(1, 240)
  subtitleEn?: string;

  @ApiProperty({ enum: PaymentChannelType })
  @IsEnum(PaymentChannelType)
  type!: PaymentChannelType;

  @ApiProperty({ enum: PaymentProviderCode })
  @IsEnum(PaymentProviderCode)
  provider!: PaymentProviderCode;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(1, 160)
  accountTitle?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(1, 160)
  accountIdentifier?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(1, 800)
  instructionsAr?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(1, 800)
  instructionsEn?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  requiresReceipt?: boolean;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  requiresReference?: boolean;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  showOnWeb?: boolean;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  showOnAndroid?: boolean;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  showOnIos?: boolean;

  @ApiPropertyOptional({ default: 50 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(10000)
  sortOrder?: number;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdatePaymentChannelDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(2, 140)
  nameAr?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(2, 140)
  nameEn?: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  subtitleAr?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  subtitleEn?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  accountTitle?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  accountIdentifier?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  instructionsAr?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  instructionsEn?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  requiresReceipt?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  requiresReference?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  showOnWeb?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  showOnAndroid?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  showOnIos?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(10000)
  sortOrder?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
