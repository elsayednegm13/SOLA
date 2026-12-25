import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { memoryStorage } from 'multer';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { AuthenticatedUser, UserJwtGuard } from '../auth/guards/user-jwt.guard';
import { ChatService } from './chat.service';
import {
  BehaviorRatingDto,
  GetMessagesQueryDto,
  ListConversationsQueryDto,
  SendMessageDto,
  SetMessageReactionDto,
} from './dto/chat.dto';

@ApiTags('Conversations, Chat & Family Step')
@ApiBearerAuth()
@UseGuards(UserJwtGuard)
@Controller('conversations')
export class ChatController {
  constructor(private readonly chatService: ChatService) {}

  @Get()
  @ApiOperation({
    summary: 'List user conversations with unread counts, partner photos via PhotoAccessService & stage metadata',
  })
  listConversations(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListConversationsQueryDto
  ) {
    return this.chatService.listConversations(user.userId, query);
  }

  @Get(':conversationId/messages')
  @ApiOperation({
    summary: 'Get cursor-paginated chat messages (zero-leak blurred photos) & active daily question',
  })
  getMessages(
    @CurrentUser() user: AuthenticatedUser,
    @Param('conversationId', ParseUUIDPipe) conversationId: string,
    @Query() query: GetMessagesQueryDto
  ) {
    return this.chatService.getMessages(user.userId, conversationId, query);
  }

  @Post(':conversationId/messages')
  @ApiOperation({
    summary: 'Send text message or daily question answer (requires live selfie verification & Arabic content filter)',
  })
  sendTextMessage(
    @CurrentUser() user: AuthenticatedUser,
    @Param('conversationId', ParseUUIDPipe) conversationId: string,
    @Body() dto: SendMessageDto
  ) {
    return this.chatService.sendTextMessage(user.userId, conversationId, dto);
  }

  @Post(':conversationId/messages/image')
  @UseInterceptors(
    FileInterceptor('image', {
      storage: memoryStorage(),
      limits: { fileSize: 8 * 1024 * 1024 },
    })
  )
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: { image: { type: 'string', format: 'binary' } },
      required: ['image'],
    },
  })
  @ApiOperation({
    summary: 'Send blurred chat image (EXIF-stripped server-side; receiver must explicitly reveal)',
  })
  sendImageMessage(
    @CurrentUser() user: AuthenticatedUser,
    @Param('conversationId', ParseUUIDPipe) conversationId: string,
    @UploadedFile() file: Express.Multer.File
  ) {
    return this.chatService.sendImageMessage(user.userId, conversationId, file);
  }

  @Post(':conversationId/messages/:messageId/reveal')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Recipient explicitly reveals a received blurred chat photo and obtains a short-lived signed URL',
  })
  revealImageMessage(
    @CurrentUser() user: AuthenticatedUser,
    @Param('conversationId', ParseUUIDPipe) conversationId: string,
    @Param('messageId', ParseUUIDPipe) messageId: string
  ) {
    return this.chatService.revealImageMessage(user.userId, conversationId, messageId);
  }

  @Put(':conversationId/messages/:messageId/reaction')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Set or remove a respectful emoji reaction on a message and broadcast chat:message.reaction',
  })
  setMessageReaction(
    @CurrentUser() user: AuthenticatedUser,
    @Param('conversationId', ParseUUIDPipe) conversationId: string,
    @Param('messageId', ParseUUIDPipe) messageId: string,
    @Body() dto: SetMessageReactionDto
  ) {
    return this.chatService.setMessageReaction(user.userId, conversationId, messageId, dto);
  }

  @Post(':conversationId/read')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Mark unread partner messages in this conversation as read' })
  markAsRead(
    @CurrentUser() user: AuthenticatedUser,
    @Param('conversationId', ParseUUIDPipe) conversationId: string
  ) {
    return this.chatService.markAsRead(user.userId, conversationId);
  }

  @Post(':conversationId/close')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Respectfully close conversation and immediately free active_chat_cap slot',
  })
  closeConversation(
    @CurrentUser() user: AuthenticatedUser,
    @Param('conversationId', ParseUUIDPipe) conversationId: string
  ) {
    return this.chatService.closeConversation(user.userId, conversationId);
  }

  @Post(':conversationId/seriousness/confirm')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Atomically confirm mutual seriousness (FOR UPDATE lock); unlocks Family Step when both confirm',
  })
  confirmSeriousness(
    @CurrentUser() user: AuthenticatedUser,
    @Param('conversationId', ParseUUIDPipe) conversationId: string
  ) {
    return this.chatService.confirmSeriousness(user.userId, conversationId);
  }

  @Post(':conversationId/wali-contact/share')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Female member explicitly grants final consent to reveal encrypted Wali contact in Family Step',
  })
  shareWaliContact(
    @CurrentUser() user: AuthenticatedUser,
    @Param('conversationId', ParseUUIDPipe) conversationId: string
  ) {
    return this.chatService.shareWaliContact(user.userId, conversationId);
  }

  @Get(':conversationId/family-step')
  @ApiOperation({
    summary: 'Get Family Step details (Zero-Leak: Wali contact strictly null for male until female shares)',
  })
  getFamilyStep(
    @CurrentUser() user: AuthenticatedUser,
    @Param('conversationId', ParseUUIDPipe) conversationId: string
  ) {
    return this.chatService.getFamilyStep(user.userId, conversationId);
  }

  @Post(':conversationId/behavior-rating')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Female-only confidential behavior rating (1..5 stars) adjusting male seriousnessScore',
  })
  submitBehaviorRating(
    @CurrentUser() user: AuthenticatedUser,
    @Param('conversationId', ParseUUIDPipe) conversationId: string,
    @Body() dto: BehaviorRatingDto
  ) {
    return this.chatService.submitBehaviorRating(user.userId, conversationId, dto);
  }

  @Post(':conversationId/screenshot-event')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Record screenshot attempt in FlaggedContentLog, deduct seriousnessScore, and alert partner live',
  })
  recordScreenshotEvent(
    @CurrentUser() user: AuthenticatedUser,
    @Param('conversationId', ParseUUIDPipe) conversationId: string
  ) {
    return this.chatService.recordScreenshotEvent(user.userId, conversationId);
  }
}
