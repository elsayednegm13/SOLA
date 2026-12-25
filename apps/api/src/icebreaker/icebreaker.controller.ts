import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { AuthenticatedUser, UserJwtGuard } from '../auth/guards/user-jwt.guard';
import { SubmitIcebreakerAnswerDto } from './dto/icebreaker.dto';
import { IcebreakerService } from './icebreaker.service';

@ApiTags('Starter Vault (Atomic Icebreaker)')
@ApiBearerAuth()
@UseGuards(UserJwtGuard)
@Controller('conversations')
export class IcebreakerController {
  constructor(private readonly icebreakerService: IcebreakerService) {}

  @Get(':conversationId/icebreaker')
  @ApiOperation({
    summary: 'Get Starter Vault state (partnerAnswer strictly null until both parties answer)',
  })
  getVault(
    @CurrentUser() user: AuthenticatedUser,
    @Param('conversationId', ParseUUIDPipe) conversationId: string
  ) {
    return this.icebreakerService.getIcebreakerVault(user.userId, conversationId);
  }

  @Post(':conversationId/icebreaker/answer')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Atomically submit icebreaker answer with FOR UPDATE lock; unlocks chat when both answer',
  })
  submitAnswer(
    @CurrentUser() user: AuthenticatedUser,
    @Param('conversationId', ParseUUIDPipe) conversationId: string,
    @Body() dto: SubmitIcebreakerAnswerDto
  ) {
    return this.icebreakerService.submitAnswer(user.userId, conversationId, dto);
  }
}
