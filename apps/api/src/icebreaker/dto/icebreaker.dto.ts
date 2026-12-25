import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength, MinLength } from 'class-validator';

export class SubmitIcebreakerAnswerDto {
  @ApiProperty({
    minLength: 8,
    maxLength: 320,
    example: 'السكينة تأتي من الصدق والرحمة والحوار الهادئ داخل البيت.',
  })
  @IsString()
  @MinLength(8)
  @MaxLength(320)
  answer!: string;
}
