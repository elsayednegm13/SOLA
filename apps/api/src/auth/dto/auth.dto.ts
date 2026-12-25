import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  CITY_CODES,
  COUNTRY_CODES,
  CityCode,
  CountryCode,
  GENDERS,
  GOVERNORATE_CODES,
  Gender,
  GovernorateCode,
  LANGUAGES,
  Language,
  MARRIAGE_TIMELINE_CODES,
  MarriageTimelineCode,
  PRAYER_LEVEL_CODES,
  PrayerLevelCode,
  SKIN_TONE_CODES,
  SkinToneCode,
} from '@sola/shared';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class RequestOtpDto {
  @ApiProperty({ enum: COUNTRY_CODES, example: 'QA' })
  @IsIn(COUNTRY_CODES)
  countryCode!: CountryCode;

  @ApiProperty({ example: '55123456' })
  @IsString()
  @MinLength(7)
  @MaxLength(20)
  phone!: string;

  @ApiPropertyOptional({ example: 'ios-device-uuid-12345' })
  @IsOptional()
  @IsString()
  @MaxLength(128)
  deviceId?: string;

  @ApiPropertyOptional({ enum: LANGUAGES, default: 'ar' })
  @IsOptional()
  @IsIn(LANGUAGES)
  language?: Language;
}

export class VerifyOtpDto {
  @ApiProperty({ enum: COUNTRY_CODES, example: 'QA' })
  @IsIn(COUNTRY_CODES)
  countryCode!: CountryCode;

  @ApiProperty({ example: '55123456' })
  @IsString()
  @MinLength(7)
  @MaxLength(20)
  phone!: string;

  @ApiProperty({ example: '123456', description: '6-digit numeric OTP code' })
  @IsString()
  @Matches(/^\d{6}$/, { message: 'OTP must be exactly 6 digits.' })
  otp!: string;

  @ApiProperty({ example: 'ios-device-uuid-12345' })
  @IsString()
  @MinLength(3)
  @MaxLength(128)
  deviceId!: string;

  @ApiPropertyOptional({ enum: ['ios', 'android', 'web'], default: 'ios' })
  @IsOptional()
  @IsIn(['ios', 'android', 'web'])
  platform?: 'ios' | 'android' | 'web';

  @ApiPropertyOptional({ example: '1.0.0' })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  appVersion?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  pushToken?: string;

  @ApiPropertyOptional({ example: 'SOLA9A2B3C' })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  referralCode?: string;
}

export class RefreshTokenDto {
  @ApiProperty()
  @IsString()
  @MinLength(20)
  refreshToken!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(128)
  deviceId?: string;
}

export class LogoutDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  refreshToken?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(128)
  deviceId?: string;
}

export class CompleteOnboardingDto {
  @ApiProperty({ enum: GENDERS, example: 'female' })
  @IsIn(GENDERS)
  gender!: Gender;

  @ApiProperty({ enum: MARRIAGE_TIMELINE_CODES, example: 'six_to_twelve_months' })
  @IsIn(MARRIAGE_TIMELINE_CODES)
  marriageTimeline!: MarriageTimelineCode;

  @ApiProperty({ example: 'نورة' })
  @IsString()
  @MinLength(2)
  @MaxLength(40)
  firstName!: string;

  @ApiProperty({ example: 25, minimum: 18, maximum: 80 })
  @IsInt()
  @Min(18)
  @Max(80)
  age!: number;

  @ApiProperty({ enum: COUNTRY_CODES, example: 'QA' })
  @IsIn(COUNTRY_CODES)
  countryCode!: CountryCode;

  @ApiPropertyOptional({ enum: GOVERNORATE_CODES, example: 'qa_doha' })
  @IsOptional()
  @IsIn(GOVERNORATE_CODES)
  governorateCode?: GovernorateCode;

  @ApiProperty({ enum: CITY_CODES, example: 'doha' })
  @IsIn(CITY_CODES)
  cityCode!: CityCode;

  @ApiPropertyOptional({ example: 164, minimum: 130, maximum: 230 })
  @IsOptional()
  @IsInt()
  @Min(130)
  @Max(230)
  heightCm?: number;

  @ApiPropertyOptional({ example: 58, minimum: 35, maximum: 220 })
  @IsOptional()
  @IsInt()
  @Min(35)
  @Max(220)
  weightKg?: number;

  @ApiPropertyOptional({ enum: SKIN_TONE_CODES, example: 'wheatish' })
  @IsOptional()
  @IsIn(SKIN_TONE_CODES)
  skinTone?: SkinToneCode;

  @ApiPropertyOptional({ enum: PRAYER_LEVEL_CODES, example: 'five_daily' })
  @IsOptional()
  @IsIn(PRAYER_LEVEL_CODES)
  prayerLevel?: PrayerLevelCode;

  @ApiPropertyOptional({ example: 'لوسيل' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  neighborhood?: string;

  @ApiPropertyOptional({ enum: LANGUAGES, example: 'ar' })
  @IsOptional()
  @IsIn(LANGUAGES)
  language?: Language;
}

export class DeleteAccountDto {
  @ApiPropertyOptional({ description: 'Optional current deviceId to include in cooldown registry' })
  @IsOptional()
  @IsString()
  @MaxLength(128)
  deviceId?: string;
}
