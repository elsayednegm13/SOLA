import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ID_DOC_TYPES, IdDocType } from '@sola/shared';
import { Type } from 'class-transformer';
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

export class SubmitSelfieDto {
  @ApiProperty({ description: 'Single-use session token from POST /verification/selfie/session' })
  @IsString()
  @MinLength(16)
  @MaxLength(128)
  sessionToken!: string;
}

export class SubmitIdVerificationDto {
  @ApiProperty({ enum: ID_DOC_TYPES, example: 'national_id' })
  @IsIn(ID_DOC_TYPES)
  docType!: IdDocType;

  @ApiProperty({ example: 'نورة محمد العلي' })
  @IsString()
  @MinLength(3)
  @MaxLength(120)
  fullName!: string;

  @ApiPropertyOptional({ example: '4821', description: 'Optional last 4 digits of document' })
  @IsOptional()
  @IsString()
  @Matches(/^\d{4}$/, { message: 'last4 must be exactly 4 digits.' })
  last4?: string;
}

export class AdminKycQueueQueryDto {
  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional({ default: 20, minimum: 1, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 20;

  @ApiPropertyOptional({ enum: ['pending', 'verified', 'rejected'], default: 'pending' })
  @IsOptional()
  @IsIn(['pending', 'verified', 'rejected'])
  status?: 'pending' | 'verified' | 'rejected' = 'pending';
}

export class AdminKycDecisionDto {
  @ApiProperty({ enum: ['verified', 'rejected'], example: 'verified' })
  @IsIn(['verified', 'rejected'])
  decision!: 'verified' | 'rejected';

  @ApiPropertyOptional({ example: 'الصورة غير واضحة، يرجى إعادة التصوير بإضاءة جيدة.' })
  @IsOptional()
  @IsString()
  @MinLength(5)
  @MaxLength(500)
  rejectReason?: string;
}
