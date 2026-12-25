import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { INTEGRATION_MODES, type IntegrationMode, LANGUAGES, type Language } from '@sola/shared';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsEmail,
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

export class UpdateWhatsappIntegrationDto {
  @ApiPropertyOptional({ enum: INTEGRATION_MODES, example: 'sandbox' })
  @IsOptional()
  @IsIn(INTEGRATION_MODES)
  mode?: IntegrationMode;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  @ApiPropertyOptional({
    description: 'Meta WhatsApp Cloud API permanent access token (encrypted at rest via AES-256-GCM)',
  })
  @IsOptional()
  @IsString()
  @MinLength(8)
  @MaxLength(1024)
  accessToken?: string;

  @ApiPropertyOptional({ example: '123456789012345' })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  phoneNumberId?: string;

  @ApiPropertyOptional({ example: '987654321098765' })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  businessAccountId?: string;

  @ApiPropertyOptional({ example: 'sola_otp_auth' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  templateName?: string;

  @ApiPropertyOptional({ example: 'ar' })
  @IsOptional()
  @IsString()
  @MaxLength(16)
  templateLanguage?: string;

  @ApiPropertyOptional({ example: 'v21.0' })
  @IsOptional()
  @IsString()
  @Matches(/^v\d+\.\d+$/, { message: 'apiVersion must match format v21.0' })
  apiVersion?: string;

  @ApiPropertyOptional({ example: 60, minimum: 0, maximum: 300 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(300)
  resendCooldownSec?: number;

  @ApiPropertyOptional({ example: 4, minimum: 1, maximum: 50 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  maxPerPhonePerHour?: number;

  @ApiPropertyOptional({ example: 6, minimum: 1, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  maxPerPhonePerDay?: number;

  @ApiPropertyOptional({ example: 12, minimum: 1, maximum: 200 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  maxPerDevicePerDay?: number;

  @ApiPropertyOptional({ example: 500, minimum: 1, maximum: 100000 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100000)
  globalHourlyCap?: number;
}

export class UpdateResendIntegrationDto {
  @ApiPropertyOptional({ enum: INTEGRATION_MODES, example: 'sandbox' })
  @IsOptional()
  @IsIn(INTEGRATION_MODES)
  mode?: IntegrationMode;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  @ApiPropertyOptional({
    description: 'Resend API key (re_..., encrypted at rest via AES-256-GCM)',
  })
  @IsOptional()
  @IsString()
  @MinLength(8)
  @MaxLength(512)
  apiKey?: string;

  @ApiPropertyOptional({ example: 'Sola Console' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  fromName?: string;

  @ApiPropertyOptional({ example: 'no-reply@sola.app' })
  @IsOptional()
  @IsEmail()
  @MaxLength(160)
  fromEmail?: string;

  @ApiPropertyOptional({ example: 'support@sola.app' })
  @IsOptional()
  @IsEmail()
  @MaxLength(160)
  replyToEmail?: string;
}

export class TestWhatsappIntegrationDto {
  @ApiProperty({ example: '+97455123456' })
  @IsString()
  @Matches(/^\+[1-9]\d{7,15}$/, {
    message: 'phoneE164 must be a valid E.164 phone number starting with +.',
  })
  phoneE164!: string;

  @ApiPropertyOptional({ enum: LANGUAGES, default: 'ar' })
  @IsOptional()
  @IsIn(LANGUAGES)
  language?: Language;
}

export class TestResendIntegrationDto {
  @ApiProperty({ example: 'admin@sola.local' })
  @IsEmail()
  @MaxLength(160)
  toEmail!: string;
}
