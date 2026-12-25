import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsInt,
  IsUUID,
  Max,
  Min,
} from 'class-validator';

export class UploadVoiceBioDto {
  @ApiProperty({ example: 25, minimum: 1, maximum: 30, description: 'Voice bio length in seconds' })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(30)
  durationSeconds!: number;
}

export class RequestPhotoRevealDto {
  @ApiProperty({ format: 'uuid', description: 'Target user ID whose photos you want to request reveal for' })
  @IsUUID()
  targetUserId!: string;
}

export class ReorderPhotosDto {
  @ApiProperty({
    type: [String],
    description: 'Complete ordered list of the authenticated user photo UUIDs (index 0 becomes primary)',
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(6)
  @ArrayUnique()
  @IsUUID(undefined, { each: true })
  photoIds!: string[];
}
