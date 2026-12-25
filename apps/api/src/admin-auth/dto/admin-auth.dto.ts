import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsEmail,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

export class AdminLoginDto {
  @ApiProperty({ example: 'mod.female@sola.local' })
  @IsEmail()
  email!: string;

  @ApiProperty({ example: 'SolaAdminDev!2026' })
  @IsString()
  @MinLength(8)
  password!: string;
}

export class AdminRefreshDto {
  @ApiProperty()
  @IsString()
  @MinLength(20)
  refreshToken!: string;
}

export class AdminForgotPasswordDto {
  @ApiProperty({ example: 'superadmin@sola.local' })
  @IsEmail()
  @MaxLength(160)
  email!: string;
}

export class AdminResetPasswordDto {
  @ApiProperty({ example: 'superadmin@sola.local' })
  @IsEmail()
  @MaxLength(160)
  email!: string;

  @ApiProperty({ example: '482910', description: '6-digit password reset verification code' })
  @IsString()
  @Matches(/^\d{6}$/, { message: 'Reset code must be exactly 6 digits.' })
  code!: string;

  @ApiProperty({ example: 'NewStrongPass!2026', minLength: 8 })
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  newPassword!: string;
}

export class UpdateAdminProfileDto {
  @ApiPropertyOptional({ example: 'أحمد العتيبي' })
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  fullName?: string;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  kycDigestEnabled?: boolean;
}

export class ChangeAdminPasswordDto {
  @ApiProperty({ minLength: 8 })
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  currentPassword!: string;

  @ApiProperty({ minLength: 8 })
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  newPassword!: string;
}
