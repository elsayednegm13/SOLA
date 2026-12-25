import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  AdminRole,
  BillingProvider,
  ContentFilterCategory,
  ContentFilterMatchType,
  ContentFilterSeverity,
  CountryCode,
  FlaggedContentSource,
  Gender,
  PaymentTransactionStatus,
  QuestionKind,
} from '@prisma/client';
import { ADMIN_PERMISSION_CODES, type AdminPermissionCode } from '@sola/shared';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsDateString,
  IsDefined,
  IsEmail,
  IsEnum,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

const parseBool = ({ value }: { value: unknown }) => {
  if (value === true || value === 'true') return true;
  if (value === false || value === 'false') return false;
  return value;
};

// =============================================================================
// QUESTIONS & COMPATIBILITY QUIZ
// =============================================================================

export class AdminQuestionsQueryDto {
  @ApiPropertyOptional({ enum: QuestionKind })
  @IsOptional()
  @IsEnum(QuestionKind)
  kind?: QuestionKind;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @Transform(parseBool)
  @IsBoolean()
  includeInactive?: boolean;
}

export class CreateQuestionDto {
  @ApiPropertyOptional({ maxLength: 64 })
  @IsOptional()
  @IsString()
  @Length(2, 64)
  code?: string;

  @ApiProperty({ enum: QuestionKind })
  @IsEnum(QuestionKind)
  kind!: QuestionKind;

  @ApiProperty({ example: 'القيم والأسرة' })
  @IsString()
  @Length(2, 100)
  categoryAr!: string;

  @ApiProperty({ example: 'Values & Family' })
  @IsString()
  @Length(2, 100)
  categoryEn!: string;

  @ApiProperty()
  @IsString()
  @Length(5, 400)
  textAr!: string;

  @ApiProperty()
  @IsString()
  @Length(5, 400)
  textEn!: string;

  @ApiPropertyOptional({ default: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10000)
  sortOrder?: number;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateQuestionDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(2, 100)
  categoryAr?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(2, 100)
  categoryEn?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(5, 400)
  textAr?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(5, 400)
  textEn?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10000)
  sortOrder?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class QuizOptionDto {
  @ApiProperty({ example: 'option_a' })
  @IsString()
  @Length(1, 80)
  key!: string;

  @ApiProperty({ example: 'خيار عربي' })
  @IsString()
  @Length(1, 200)
  ar!: string;

  @ApiProperty({ example: 'English option' })
  @IsString()
  @Length(1, 200)
  en!: string;
}

export class CreateQuizQuestionDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(2, 64)
  code?: string;

  @ApiProperty()
  @IsString()
  @Length(5, 300)
  questionAr!: string;

  @ApiProperty()
  @IsString()
  @Length(5, 300)
  questionEn!: string;

  @ApiProperty({ type: [QuizOptionDto] })
  @IsArray()
  @ArrayMinSize(2)
  @ValidateNested({ each: true })
  @Type(() => QuizOptionDto)
  optionsJson!: QuizOptionDto[];

  @ApiPropertyOptional({ default: 3 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(20)
  weight?: number;

  @ApiPropertyOptional({ default: 10 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1000)
  sortOrder?: number;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateQuizQuestionDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(5, 300)
  questionAr?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(5, 300)
  questionEn?: string;

  @ApiPropertyOptional({ type: [QuizOptionDto] })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(2)
  @ValidateNested({ each: true })
  @Type(() => QuizOptionDto)
  optionsJson?: QuizOptionDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(20)
  weight?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1000)
  sortOrder?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

// =============================================================================
// FINANCE: PRICING, PROMO CODES & TRANSACTIONS
// =============================================================================

export class UpdateCountryPricingDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(1)
  goldMonthlyPrice?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(1)
  goldSixMonthsPrice?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(1)
  diamondMonthlyPrice?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  appleGoldMonthlyProductId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  appleGoldSixMonthsProductId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  appleDiamondMonthlyProductId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  googleGoldMonthlyProductId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  googleGoldSixMonthsProductId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  googleDiamondMonthlyProductId?: string | null;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  enabledWebGateways?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class CreatePromoCodeDto {
  @ApiProperty({ example: 'RAMADAN20' })
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value))
  @Length(3, 40)
  code!: string;

  @ApiProperty({ minimum: 1, maximum: 90 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(90)
  discountPercent!: number;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  maxUses?: number | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsDateString()
  expiresAt?: string | null;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdatePromoCodeDto {
  @ApiPropertyOptional({ minimum: 1, maximum: 90 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(90)
  discountPercent?: number;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  maxUses?: number | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsDateString()
  expiresAt?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class AdminTransactionsQueryDto {
  @ApiPropertyOptional({ enum: PaymentTransactionStatus })
  @IsOptional()
  @IsEnum(PaymentTransactionStatus)
  status?: PaymentTransactionStatus;

  @ApiPropertyOptional({ enum: CountryCode })
  @IsOptional()
  @IsEnum(CountryCode)
  countryCode?: CountryCode;

  @ApiPropertyOptional({ enum: BillingProvider })
  @IsOptional()
  @IsEnum(BillingProvider)
  provider?: BillingProvider;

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

// =============================================================================
// CONTENT FILTER & FLAGGED LOGS
// =============================================================================

export class CreateContentFilterRuleDto {
  @ApiProperty({ example: 'كلمة_اختبار_محظورة' })
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @Length(2, 160)
  pattern!: string;

  @ApiProperty({ enum: ContentFilterMatchType, default: ContentFilterMatchType.word })
  @IsEnum(ContentFilterMatchType)
  matchType!: ContentFilterMatchType;

  @ApiProperty({ enum: ContentFilterCategory })
  @IsEnum(ContentFilterCategory)
  category!: ContentFilterCategory;

  @ApiPropertyOptional({ enum: ContentFilterSeverity, default: ContentFilterSeverity.block })
  @IsOptional()
  @IsEnum(ContentFilterSeverity)
  severity?: ContentFilterSeverity;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateContentFilterRuleDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @Length(2, 160)
  pattern?: string;

  @ApiPropertyOptional({ enum: ContentFilterMatchType })
  @IsOptional()
  @IsEnum(ContentFilterMatchType)
  matchType?: ContentFilterMatchType;

  @ApiPropertyOptional({ enum: ContentFilterCategory })
  @IsOptional()
  @IsEnum(ContentFilterCategory)
  category?: ContentFilterCategory;

  @ApiPropertyOptional({ enum: ContentFilterSeverity })
  @IsOptional()
  @IsEnum(ContentFilterSeverity)
  severity?: ContentFilterSeverity;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class AdminFlaggedLogsQueryDto {
  @ApiPropertyOptional({ enum: FlaggedContentSource })
  @IsOptional()
  @IsEnum(FlaggedContentSource)
  source?: FlaggedContentSource;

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

// =============================================================================
// SYSTEM: REMOTE CONFIG, STAFF & AUDIT LOGS (super_admin ONLY)
// =============================================================================

export class UpdateRemoteConfigDto {
  @ApiProperty({ description: 'JSON value for the remote configuration key' })
  @IsDefined()
  valueJson!: unknown;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(1, 300)
  description?: string;
}

export class CreateAdminStaffDto {
  @ApiProperty({ example: 'ops.female@sola.local' })
  @IsEmail()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  email!: string;

  @ApiProperty({ minLength: 10, maxLength: 100 })
  @IsString()
  @Length(10, 100)
  password!: string;

  @ApiProperty({ example: 'مشرفة العمليات' })
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @Length(2, 120)
  fullName!: string;

  @ApiProperty({ enum: AdminRole })
  @IsEnum(AdminRole)
  role!: AdminRole;

  @ApiProperty({ enum: Gender })
  @IsEnum(Gender)
  gender!: Gender;
}

export class UpdateAdminStaffDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @Length(2, 120)
  fullName?: string;

  @ApiPropertyOptional({ enum: AdminRole })
  @IsOptional()
  @IsEnum(AdminRole)
  role?: AdminRole;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateAdminStaffPermissionsDto {
  @ApiProperty({ enum: ADMIN_PERMISSION_CODES, isArray: true })
  @IsArray()
  @ArrayUnique()
  @IsIn(ADMIN_PERMISSION_CODES, { each: true })
  directPermissions!: AdminPermissionCode[];

  @ApiPropertyOptional({ enum: ADMIN_PERMISSION_CODES, isArray: true })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsIn(ADMIN_PERMISSION_CODES, { each: true })
  revokedPermissions?: AdminPermissionCode[];

  @ApiPropertyOptional({ enum: AdminRole })
  @IsOptional()
  @IsEnum(AdminRole)
  role?: AdminRole;

  @ApiPropertyOptional({ enum: Gender })
  @IsOptional()
  @IsEnum(Gender)
  gender?: Gender;

  @ApiPropertyOptional({ enum: Gender, description: 'Alias for gender scope' })
  @IsOptional()
  @IsEnum(Gender)
  genderScope?: Gender;

  @ApiProperty({ minLength: 3, maxLength: 500 })
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @Length(3, 500)
  reason!: string;
}

export class DeleteAdminStaffDto {
  @ApiPropertyOptional({ minLength: 3, maxLength: 500 })
  @IsOptional()
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @Length(3, 500)
  reason?: string;
}

export class AdminAuditLogsQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  adminUserId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  action?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  targetType?: string;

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
