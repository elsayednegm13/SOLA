import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { MESSAGE_REACTION_EMOJIS, type MessageReactionEmoji } from '@sola/shared';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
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

export type ConversationFilter = 'all' | 'icebreaker' | 'chat' | 'serious';

export class ListConversationsQueryDto {
  @ApiPropertyOptional({
    enum: ['all', 'icebreaker', 'chat', 'serious'],
    default: 'all',
  })
  @IsOptional()
  @IsIn(['all', 'icebreaker', 'chat', 'serious'])
  filter?: ConversationFilter;
}

export class GetMessagesQueryDto {
  @ApiPropertyOptional({ description: 'Message UUID cursor for fetching older messages' })
  @IsOptional()
  @IsUUID()
  cursor?: string;

  @ApiPropertyOptional({ default: 30, minimum: 1, maximum: 50 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number;
}

export class SendMessageDto {
  @ApiProperty({ minLength: 1, maxLength: 1000 })
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @Length(1, 1000)
  text!: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  isDailyAnswer?: boolean;
}

export class BehaviorRatingDto {
  @ApiProperty({ minimum: 1, maximum: 5, example: 5 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(5)
  stars!: number;
}

export class SetMessageReactionDto {
  @ApiPropertyOptional({
    enum: MESSAGE_REACTION_EMOJIS,
    nullable: true,
    example: '❤️',
    description: 'Set a respectful emoji reaction, or pass null to remove your reaction',
  })
  @IsOptional()
  @ValidateIf((_obj, value) => value !== null && value !== undefined)
  @IsIn(MESSAGE_REACTION_EMOJIS)
  emoji!: MessageReactionEmoji | null;
}
