import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { AuthenticatedUser, UserJwtGuard } from '../auth/guards/user-jwt.guard';
import { AcceptMatchRequestDto, IncomingRequestsQueryDto } from './dto/requests.dto';
import { RequestsService } from './requests.service';

@ApiTags('Protected Inbox & Icebreaker Questions')
@ApiBearerAuth()
@UseGuards(UserJwtGuard)
@Controller()
export class RequestsController {
  constructor(private readonly requestsService: RequestsService) {}

  @Get('requests/incoming')
  @ApiOperation({
    summary:
      'Get protected inbox sorted by isPriority -> isSuperLike -> idVerified -> selfieVerified -> seriousness -> compatibility, with optional Likes You filters',
  })
  getIncoming(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: IncomingRequestsQueryDto
  ) {
    return this.requestsService.getIncomingRequests(user.userId, query.filter ?? 'all');
  }

  @Get('requests/outgoing')
  @ApiOperation({ summary: 'Get match requests sent by the authenticated user' })
  getOutgoing(@CurrentUser() user: AuthenticatedUser) {
    return this.requestsService.getOutgoingRequests(user.userId);
  }

  @Get('icebreaker/questions')
  @ApiOperation({ summary: 'List active shared icebreaker questions from QuestionBank' })
  getIcebreakerQuestions() {
    return this.requestsService.getIcebreakerQuestions();
  }

  @Post('requests/:requestId/accept')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Accept incoming request, enforce active_chat_cap, and create Conversation in icebreaker stage',
  })
  acceptRequest(
    @CurrentUser() user: AuthenticatedUser,
    @Param('requestId', ParseUUIDPipe) requestId: string,
    @Body() dto: AcceptMatchRequestDto
  ) {
    return this.requestsService.acceptRequest(user.userId, requestId, dto);
  }

  @Post('requests/:requestId/decline')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Decline incoming match request' })
  declineRequest(
    @CurrentUser() user: AuthenticatedUser,
    @Param('requestId', ParseUUIDPipe) requestId: string
  ) {
    return this.requestsService.declineRequest(user.userId, requestId);
  }
}
