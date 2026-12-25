import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  CountryCode,
  SupportTicketCategory,
  SupportTicketPriority,
  SupportTicketStatus,
} from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import {
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Max,
  Min,
  ValidateIf,
} from 'class-validator';

export class CreateSupportTicketDto {
  @ApiProperty({ enum: SupportTicketCategory })
  @IsEnum(SupportTicketCategory)
  category!: SupportTicketCategory;

  @ApiProperty({ example: 'تفعيل اشتراك الباقة الذهبية بعد التحويل' })
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @Length(3, 150)
  subject!: string;

  @ApiProperty({ example: 'قمت بتحويل المبلغ عبر إنستاباي وأرفقت صورة الإيصال.' })
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @Length(3, 2000)
  message!: string;

  @ApiPropertyOptional({ enum: SupportTicketPriority })
  @IsOptional()
  @IsEnum(SupportTicketPriority)
  priority?: SupportTicketPriority;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  manualPaymentRequestId?: string;
}

export class CreateSupportMessageDto {
  @ApiProperty({ example: 'تم استلام ردكم، شكراً لتعاونكم.' })
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @Length(1, 2000)
  content!: string;
}

export class AdminSupportTicketsQueryDto {
  @ApiPropertyOptional({ enum: SupportTicketStatus })
  @IsOptional()
  @IsEnum(SupportTicketStatus)
  status?: SupportTicketStatus;

  @ApiPropertyOptional({ enum: SupportTicketCategory })
  @IsOptional()
  @IsEnum(SupportTicketCategory)
  category?: SupportTicketCategory;

  @ApiPropertyOptional({ enum: CountryCode })
  @IsOptional()
  @IsEnum(CountryCode)
  countryCode?: CountryCode;

  @ApiPropertyOptional({ description: 'Search by ticket number, subject, or user firstName' })
  @IsOptional()
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @Length(1, 100)
  search?: string;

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

export class AdminUpdateSupportStatusDto {
  @ApiProperty({ enum: SupportTicketStatus })
  @IsEnum(SupportTicketStatus)
  status!: SupportTicketStatus;

  @ApiPropertyOptional({ enum: SupportTicketPriority })
  @IsOptional()
  @IsEnum(SupportTicketPriority)
  priority?: SupportTicketPriority;

  @ApiPropertyOptional({ nullable: true, format: 'uuid' })
  @IsOptional()
  @ValidateIf((_obj, value) => value !== null)
  @IsUUID()
  assignedAdminId?: string | null;
}

export class AdminActivateFromTicketDto {
  @ApiPropertyOptional({
    enum: ['gold', 'diamond'],
    description: 'Required when ticket has no linked pending ManualPaymentRequest',
  })
  @IsOptional()
  @IsIn(['gold', 'diamond'])
  tier?: 'gold' | 'diamond';

  @ApiPropertyOptional({
    minimum: 1,
    maximum: 730,
    example: 30,
    description: 'Required when ticket has no linked pending ManualPaymentRequest',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(730)
  durationDays?: number;

  @ApiPropertyOptional({ example: 'تفعيل مباشر بعد التحقق داخل التذكرة' })
  @IsOptional()
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @Length(3, 400)
  reason?: string;
}
