import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { LIKES_FILTER_CODES, type LikesFilterCode } from '@sola/shared';
import { IsIn, IsOptional, IsUUID } from 'class-validator';

export class AcceptMatchRequestDto {
  @ApiProperty({ format: 'uuid', description: 'Selected icebreaker QuestionBank ID' })
  @IsUUID()
  selectedQuestionId!: string;
}

export class IncomingRequestsQueryDto {
  @ApiPropertyOptional({ enum: LIKES_FILTER_CODES, default: 'all' })
  @IsOptional()
  @IsIn(LIKES_FILTER_CODES)
  filter?: LikesFilterCode = 'all';
}
