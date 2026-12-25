import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  AdminRole,
  CountryCode,
  Gender,
  IdVerificationStatus,
  ReportReasonCode,
  ReportStatus,
  UserStatus,
} from '@prisma/client';
import {
  ADMIN_PERMISSION_CODES,
  type AdminPermissionCode,
  CITY_CODES,
  COUNTRY_CODES,
  CityCode,
  CountryCode as SharedCountryCode,
  GENDERS,
  GOVERNORATE_CODES,
  Gender as SharedGender,
  GovernorateCode,
  INTEREST_CODES,
  InterestCode,
  MARRIAGE_TIMELINE_CODES,
  MarriageTimelineCode,
  PRAYER_LEVEL_CODES,
  PrayerLevelCode,
  PROMPT_TEMPLATE_CODES,
  PromptTemplateCode,
  SKIN_TONE_CODES,
  SkinToneCode,
} from '@sola/shared';
import { plainToInstance, Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsEmail,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

export class AdminReportsQueryDto {
  @ApiPropertyOptional({ enum: ReportStatus })
  @IsOptional()
  @IsEnum(ReportStatus)
  status?: ReportStatus;

  @ApiPropertyOptional({ enum: ReportReasonCode })
  @IsOptional()
  @IsEnum(ReportReasonCode)
  reasonCode?: ReportReasonCode;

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

export type ReportModerationAction = 'dismiss' | 'warn' | 'suspend_user' | 'ban_user';

export class AdminReportActionDto {
  @ApiProperty({ enum: ['dismiss', 'warn', 'suspend_user', 'ban_user'] })
  @IsIn(['dismiss', 'warn', 'suspend_user', 'ban_user'])
  action!: ReportModerationAction;

  @ApiProperty({ minLength: 3, maxLength: 500 })
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @Length(3, 500)
  resolutionNote!: string;
}

export class AdminUsersQueryDto {
  @ApiPropertyOptional({ description: 'Search by exact user UUID or firstName substring' })
  @IsOptional()
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  search?: string;

  @ApiPropertyOptional({ enum: CountryCode })
  @IsOptional()
  @IsEnum(CountryCode)
  countryCode?: CountryCode;

  @ApiPropertyOptional({ enum: Gender })
  @IsOptional()
  @IsEnum(Gender)
  gender?: Gender;

  @ApiPropertyOptional({ enum: UserStatus })
  @IsOptional()
  @IsEnum(UserStatus)
  status?: UserStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }) => {
    if (value === true || value === 'true') return true;
    if (value === false || value === 'false') return false;
    return value;
  })
  @IsBoolean()
  selfieVerified?: boolean;

  @ApiPropertyOptional({ enum: IdVerificationStatus })
  @IsOptional()
  @IsEnum(IdVerificationStatus)
  idStatus?: IdVerificationStatus;

  @ApiPropertyOptional({
    enum: ['all', 'real', 'demo'],
    default: 'all',
    description: 'Filter real accounts vs Discover Demo accounts',
  })
  @IsOptional()
  @IsIn(['all', 'real', 'demo'])
  accountType?: 'all' | 'real' | 'demo';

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

export class AdminUpdateUserStatusDto {
  @ApiProperty({ enum: ['active', 'suspended', 'banned'] })
  @IsIn(['active', 'suspended', 'banned'])
  status!: 'active' | 'suspended' | 'banned';

  @ApiProperty({ minLength: 3, maxLength: 500 })
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @Length(3, 500)
  reason!: string;
}

export class AdminGrantBoostDto {
  @ApiPropertyOptional({
    default: 30,
    minimum: 15,
    maximum: 1440,
    description: 'Boost duration in minutes (15..1440, default 30)',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(15)
  @Max(1440)
  durationMinutes?: number;

  @ApiProperty({ minLength: 3, maxLength: 500 })
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @Length(3, 500)
  reason!: string;
}

function emptyToUndefined(value: unknown): unknown {
  if (typeof value === 'string' && value.trim() === '') return undefined;
  return value;
}

function parseOptionalBoolean(value: unknown): unknown {
  if (value === undefined || value === null || value === '') return undefined;
  if (value === true || value === 'true' || value === '1') return true;
  if (value === false || value === 'false' || value === '0') return false;
  return value;
}

function parseStringArrayInput(value: unknown): unknown {
  if (value === undefined || value === null || value === '') return undefined;
  if (Array.isArray(value)) return value;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return undefined;
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        return Array.isArray(parsed) ? parsed : value;
      } catch {
        return value;
      }
    }
    return trimmed
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return value;
}

function parsePromptArrayInput(value: unknown): unknown {
  if (value === undefined || value === null || value === '') return undefined;
  let arr: unknown = value;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return undefined;
    try {
      arr = JSON.parse(trimmed);
    } catch {
      return value;
    }
  }
  if (!Array.isArray(arr)) return value;
  return arr.map((item) =>
    item && typeof item === 'object' ? plainToInstance(DemoPromptItemDto, item) : item
  );
}

export class DemoPromptItemDto {
  @ApiProperty({ enum: PROMPT_TEMPLATE_CODES })
  @IsIn(PROMPT_TEMPLATE_CODES)
  promptCode!: PromptTemplateCode;

  @ApiProperty({ minLength: 4, maxLength: 180 })
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @MinLength(4)
  @MaxLength(180)
  answer!: string;
}

export class AdminCreateDemoUserDto {
  @ApiProperty({ example: 'سلمى' })
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @MinLength(2)
  @MaxLength(40)
  firstName!: string;

  @ApiProperty({ enum: GENDERS, example: 'female' })
  @IsIn(GENDERS)
  gender!: SharedGender;

  @ApiProperty({ example: 26, minimum: 18, maximum: 80 })
  @Type(() => Number)
  @IsInt()
  @Min(18)
  @Max(80)
  age!: number;

  @ApiProperty({ enum: COUNTRY_CODES, example: 'EG' })
  @IsIn(COUNTRY_CODES)
  countryCode!: SharedCountryCode;

  @ApiPropertyOptional({ enum: GOVERNORATE_CODES, example: 'eg_sharqia' })
  @Transform(({ value }) => emptyToUndefined(value))
  @IsOptional()
  @IsIn(GOVERNORATE_CODES)
  governorateCode?: GovernorateCode;

  @ApiProperty({ enum: CITY_CODES, example: 'zagazig' })
  @IsIn(CITY_CODES)
  cityCode!: CityCode;

  @ApiProperty({ example: 165, minimum: 130, maximum: 230 })
  @Type(() => Number)
  @IsInt()
  @Min(130)
  @Max(230)
  heightCm!: number;

  @ApiProperty({ example: 58, minimum: 35, maximum: 220 })
  @Type(() => Number)
  @IsInt()
  @Min(35)
  @Max(220)
  weightKg!: number;

  @ApiProperty({ enum: PRAYER_LEVEL_CODES, example: 'five_daily' })
  @IsIn(PRAYER_LEVEL_CODES)
  prayerLevel!: PrayerLevelCode;

  @ApiPropertyOptional({ enum: MARRIAGE_TIMELINE_CODES, default: 'six_to_twelve_months' })
  @Transform(({ value }) => emptyToUndefined(value))
  @IsOptional()
  @IsIn(MARRIAGE_TIMELINE_CODES)
  marriageTimeline?: MarriageTimelineCode;

  @ApiPropertyOptional({ enum: SKIN_TONE_CODES, default: 'wheatish' })
  @Transform(({ value }) => emptyToUndefined(value))
  @IsOptional()
  @IsIn(SKIN_TONE_CODES)
  skinTone?: SkinToneCode;

  @ApiPropertyOptional({ example: 'بكالوريوس هندسة معمارية' })
  @Transform(({ value }) => emptyToUndefined(value))
  @IsOptional()
  @IsString()
  @MaxLength(120)
  education?: string;

  @ApiPropertyOptional({ example: 'مهندسة معمارية' })
  @Transform(({ value }) => emptyToUndefined(value))
  @IsOptional()
  @IsString()
  @MaxLength(120)
  occupation?: string;

  @ApiPropertyOptional({ example: 'عزباء' })
  @Transform(({ value }) => emptyToUndefined(value))
  @IsOptional()
  @IsString()
  @MaxLength(60)
  maritalStatus?: string;

  @ApiPropertyOptional({ example: 'القومية' })
  @Transform(({ value }) => emptyToUndefined(value))
  @IsOptional()
  @IsString()
  @MaxLength(100)
  neighborhood?: string;

  @ApiPropertyOptional({ example: 'أبحث عن زواج هادئ وجاد يقوم على المودة والاحترام.' })
  @Transform(({ value }) => emptyToUndefined(value))
  @IsOptional()
  @IsString()
  @MaxLength(500)
  bio?: string;

  @ApiPropertyOptional({ enum: INTEREST_CODES, isArray: true })
  @Transform(({ value }) => parseStringArrayInput(value))
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(8)
  @ArrayUnique()
  @IsIn(INTEREST_CODES, { each: true })
  interests?: InterestCode[];

  @ApiPropertyOptional({ type: [DemoPromptItemDto] })
  @Transform(({ value }) => parsePromptArrayInput(value))
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(3)
  @ValidateNested({ each: true })
  prompts?: DemoPromptItemDto[];

  @ApiPropertyOptional({ default: true })
  @Transform(({ value }) => parseOptionalBoolean(value))
  @IsOptional()
  @IsBoolean()
  selfieVerified?: boolean;

  @ApiPropertyOptional({ enum: ['verified', 'none'] })
  @Transform(({ value }) => emptyToUndefined(value))
  @IsOptional()
  @IsIn(['verified', 'none'])
  selfieVerificationStatus?: 'verified' | 'none';

  @ApiPropertyOptional({ default: false })
  @Transform(({ value }) => parseOptionalBoolean(value))
  @IsOptional()
  @IsBoolean()
  idVerified?: boolean;

  @ApiPropertyOptional()
  @Transform(({ value }) => parseOptionalBoolean(value))
  @IsOptional()
  @IsBoolean()
  blurMyPhotos?: boolean;
}

export class AdminSeedDemoBatchDto {
  @ApiPropertyOptional({ enum: COUNTRY_CODES, default: 'EG' })
  @Transform(({ value }) => emptyToUndefined(value))
  @IsOptional()
  @IsIn(COUNTRY_CODES)
  countryCode?: SharedCountryCode;

  @ApiPropertyOptional({
    default: 5,
    minimum: 1,
    maximum: 10,
    description: 'Number of demo accounts to create per gender (1..10, default 5)',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10)
  countPerGender?: number;
}

export class PromoteUserToStaffDto {
  @ApiProperty({ example: 'promoted.mod@sola.local' })
  @IsEmail()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  email!: string;

  @ApiProperty({ minLength: 10, maxLength: 100 })
  @IsString()
  @Length(10, 100)
  password!: string;

  @ApiPropertyOptional({ example: 'أحمد المشرف' })
  @Transform(({ value }) => emptyToUndefined(value))
  @IsOptional()
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @Length(2, 120)
  fullName?: string;

  @ApiProperty({ enum: AdminRole })
  @IsEnum(AdminRole)
  role!: AdminRole;

  @ApiPropertyOptional({ enum: Gender })
  @IsOptional()
  @IsEnum(Gender)
  gender?: Gender;

  @ApiPropertyOptional({ enum: Gender, description: 'Alias for gender scope' })
  @IsOptional()
  @IsEnum(Gender)
  genderScope?: Gender;

  @ApiPropertyOptional({ enum: ADMIN_PERMISSION_CODES, isArray: true })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsIn(ADMIN_PERMISSION_CODES, { each: true })
  directPermissions?: AdminPermissionCode[];

  @ApiProperty({ minLength: 3, maxLength: 500 })
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @Length(3, 500)
  reason!: string;
}

export class DeleteUserPermanentlyDto {
  @ApiPropertyOptional({ minLength: 3, maxLength: 500 })
  @IsOptional()
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @Length(3, 500)
  reason?: string;
}
