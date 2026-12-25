import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  CITY_CODES,
  CityCode,
  GOVERNORATE_CODES,
  GovernorateCode,
  INTEREST_CODES,
  InterestCode,
  LANGUAGES,
  Language,
  MARRIAGE_TIMELINE_CODES,
  MarriageTimelineCode,
  PRAYER_LEVEL_CODES,
  PrayerLevelCode,
  PROMPT_TEMPLATE_CODES,
  PromptTemplateCode,
  SKIN_TONE_CODES,
  SkinToneCode,
} from '@sola/shared';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

export class ProfilePromptItemDto {
  @ApiProperty({ enum: PROMPT_TEMPLATE_CODES, example: 'ideal_weekend' })
  @IsIn(PROMPT_TEMPLATE_CODES)
  promptCode!: PromptTemplateCode;

  @ApiProperty({
    minLength: 4,
    maxLength: 180,
    example: 'قهوة هادئة صباح الجمعة ثم جلسة عائلية دافئة وقراءة كتاب ممتع.',
  })
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @MinLength(4)
  @MaxLength(180)
  answer!: string;
}

export class UpdateProfileDto {
  @ApiPropertyOptional({ example: 'نورة' })
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(40)
  firstName?: string;

  @ApiPropertyOptional({ example: 26, minimum: 18, maximum: 80 })
  @IsOptional()
  @IsInt()
  @Min(18)
  @Max(80)
  age?: number;

  @ApiPropertyOptional({ enum: GOVERNORATE_CODES, example: 'eg_sharqia' })
  @IsOptional()
  @IsIn(GOVERNORATE_CODES)
  governorateCode?: GovernorateCode;

  @ApiPropertyOptional({ enum: CITY_CODES, example: 'doha' })
  @IsOptional()
  @IsIn(CITY_CODES)
  cityCode?: CityCode;

  @ApiPropertyOptional({ example: 'لوسيل' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  neighborhood?: string;

  @ApiPropertyOptional({ example: 165, minimum: 130, maximum: 230 })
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

  @ApiPropertyOptional({ example: 'محافظة وملتزمة بالفرائض' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  religiousPractice?: string;

  @ApiPropertyOptional({ example: 'ماجستير هندسة معمارية' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  education?: string;

  @ApiPropertyOptional({ example: 'مهندسة تصميم حضري' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  occupation?: string;

  @ApiPropertyOptional({ example: 'عزباء' })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  maritalStatus?: string;

  @ApiPropertyOptional({ example: 'ترغب بالأطفال بإذن الله' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  childrenStatus?: string;

  @ApiPropertyOptional({ enum: MARRIAGE_TIMELINE_CODES, example: 'six_to_twelve_months' })
  @IsOptional()
  @IsIn(MARRIAGE_TIMELINE_CODES)
  marriageTimeline?: MarriageTimelineCode;

  @ApiPropertyOptional({ example: 'أبحث عن زواج جاد وهادئ يقوم على المودة والرحمة.' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  bio?: string;

  @ApiPropertyOptional({ type: [String], example: ['الاحترام المتبادل', 'تقدير الأسرة'] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(5)
  @IsString({ each: true })
  @MaxLength(40, { each: true })
  values?: string[];

  @ApiPropertyOptional({
    enum: INTEREST_CODES,
    isArray: true,
    maxItems: 8,
    example: ['coffee', 'reading', 'travel', 'family_time'],
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(8)
  @ArrayUnique()
  @IsIn(INTEREST_CODES, { each: true })
  interests?: InterestCode[];

  @ApiPropertyOptional({ type: [ProfilePromptItemDto], maxItems: 3 })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(3)
  @ValidateNested({ each: true })
  @Type(() => ProfilePromptItemDto)
  prompts?: ProfilePromptItemDto[];

  @ApiPropertyOptional({ enum: LANGUAGES, example: 'ar' })
  @IsOptional()
  @IsIn(LANGUAGES)
  language?: Language;
}

export class RegisterDeviceDto {
  @ApiProperty({ example: 'ios-device-uuid-12345' })
  @IsString()
  @MinLength(3)
  @MaxLength(128)
  deviceId!: string;

  @ApiProperty({ enum: ['ios', 'android', 'web'], example: 'ios' })
  @IsIn(['ios', 'android', 'web'])
  platform!: 'ios' | 'android' | 'web';

  @ApiPropertyOptional({ example: 'ExponentPushToken[xxxxxxxxxxxxxxxxxxxxxx]' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  pushToken?: string;

  @ApiPropertyOptional({ example: '1.0.0' })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  appVersion?: string;
}
