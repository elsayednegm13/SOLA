import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  CITY_CODES,
  CityCode,
  EXPLORE_CATEGORY_CODES,
  ExploreCategoryCode,
  GOVERNORATE_CODES,
  GovernorateCode,
  LIKES_FILTER_CODES,
  type LikesFilterCode,
} from '@sola/shared';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

export class QuizAnswerItemDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  questionId!: string;

  @ApiProperty({ example: 'independent_near_family' })
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  selectedOptionKey!: string;
}

export class SubmitQuizDto {
  @ApiProperty({ type: [QuizAnswerItemDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => QuizAnswerItemDto)
  answers!: QuizAnswerItemDto[];
}

export class ProposalsQueryDto {
  @ApiPropertyOptional({
    enum: GOVERNORATE_CODES,
    description: 'Filter by governorate/region (requires Gold/Diamond or verified female)',
  })
  @IsOptional()
  @IsIn(GOVERNORATE_CODES)
  governorateCode?: GovernorateCode;

  @ApiPropertyOptional({ enum: CITY_CODES, description: 'Requires Gold/Diamond or verified female' })
  @IsOptional()
  @IsIn(CITY_CODES)
  cityCode?: CityCode;

  @ApiPropertyOptional({ description: 'Filter to ID-verified profiles only (requires Gold/Diamond or verified female)' })
  @IsOptional()
  @Transform(({ value }) => {
    if (value === undefined || value === null || value === '') return undefined;
    return value === true || value === 'true';
  })
  @IsBoolean()
  verifiedOnly?: boolean;

  @ApiPropertyOptional({ minimum: 18, maximum: 80, description: 'Requires Gold/Diamond or verified female' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(18)
  @Max(80)
  minAge?: number;

  @ApiPropertyOptional({ minimum: 18, maximum: 80, description: 'Requires Gold/Diamond or verified female' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(18)
  @Max(80)
  maxAge?: number;

  @ApiPropertyOptional({
    enum: EXPLORE_CATEGORY_CODES,
    description: 'Explore category filter (available to all tiers)',
  })
  @IsOptional()
  @IsIn(EXPLORE_CATEGORY_CODES)
  exploreCategory?: ExploreCategoryCode;

  @ApiPropertyOptional({ default: 10, minimum: 1, maximum: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(20)
  limit?: number = 10;
}

export class LikeProfileDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  targetUserId!: string;

  @ApiPropertyOptional({
    minLength: 10,
    maxLength: 180,
    example: 'السلام عليكم، أعجبني توافقنا في القيم وأتطلع لتعارف جاد وواضح بإذن الله.',
  })
  @IsOptional()
  @IsString()
  @MinLength(10)
  @MaxLength(180)
  introSentence?: string;

  @ApiPropertyOptional({
    default: false,
    description: 'Send as a priority Super Like (counts against weekly tier quota)',
  })
  @IsOptional()
  @IsBoolean()
  isSuperLike?: boolean;

  @ApiPropertyOptional({
    maxLength: 140,
    description: 'Optional respectful note attached to a Super Like (max 140 chars; requires isSuperLike=true)',
    example: 'أعجبني وضوحك واهتمامك بالأسرة والالتزام.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(140)
  superLikeNote?: string;
}

export class AdmirersQueryDto {
  @ApiPropertyOptional({ enum: LIKES_FILTER_CODES, default: 'all' })
  @IsOptional()
  @IsIn(LIKES_FILTER_CODES)
  filter?: LikesFilterCode = 'all';
}

export class PassProfileDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  targetUserId!: string;
}
