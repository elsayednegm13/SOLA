import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  BUSINESS_RULES,
  CITY_CODES,
  CityCode,
  REPORT_REASON_CODES,
  ReportReasonCode,
} from '@sola/shared';
import {
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';

export class UpdatePrivacyDto {
  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  blurMyPhotos?: boolean;

  @ApiPropertyOptional({ example: false, description: 'Requires Gold/Diamond or verified female' })
  @IsOptional()
  @IsBoolean()
  incognitoMode?: boolean;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  waliMode?: boolean;

  @ApiPropertyOptional({ example: 'والدي محمد' })
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  waliName?: string;

  @ApiPropertyOptional({ example: '55112233' })
  @IsOptional()
  @IsString()
  @MinLength(7)
  @MaxLength(24)
  waliPhone?: string;

  @ApiPropertyOptional({
    enum: CITY_CODES,
    nullable: true,
    description: 'Set to null to disable travel mode; non-null requires Gold/Diamond or verified female',
  })
  @IsOptional()
  @ValidateIf((_o, value) => value !== null)
  @IsIn(CITY_CODES)
  travelCityCode?: CityCode | null;

  @ApiPropertyOptional({ enum: BUSINESS_RULES.ALLOWED_DAILY_REQUEST_CAPS, example: 10 })
  @IsOptional()
  @IsInt()
  @IsIn(BUSINESS_RULES.ALLOWED_DAILY_REQUEST_CAPS)
  dailyRequestCap?: number;

  @ApiPropertyOptional({ example: false })
  @IsOptional()
  @IsBoolean()
  pauseMatchmaking?: boolean;

  @ApiPropertyOptional({ enum: CITY_CODES, isArray: true, example: ['riyadh'] })
  @IsOptional()
  @IsArray()
  @IsIn(CITY_CODES, { each: true })
  blockedCities?: CityCode[];
}

export class BlockUserDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  targetUserId!: string;

  @ApiPropertyOptional({ enum: REPORT_REASON_CODES })
  @IsOptional()
  @IsIn(REPORT_REASON_CODES)
  reasonCode?: ReportReasonCode;

  @ApiPropertyOptional({ maxLength: 500 })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  details?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  conversationId?: string;
}
