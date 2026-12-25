import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { memoryStorage } from 'multer';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { AuthenticatedUser, UserJwtGuard } from '../auth/guards/user-jwt.guard';
import { CreateSupportMessageDto, CreateSupportTicketDto } from './dto/support.dto';
import { SupportService } from './support.service';

@ApiTags('Customer Support Tickets')
@ApiBearerAuth()
@UseGuards(UserJwtGuard)
@Controller('support/tickets')
export class SupportController {
  constructor(private readonly supportService: SupportService) {}

  @Post()
  @ApiConsumes('multipart/form-data', 'application/json')
  @UseInterceptors(
    FileInterceptor('attachment', {
      storage: memoryStorage(),
      limits: { fileSize: 8 * 1024 * 1024 },
    })
  )
  @ApiOperation({
    summary: 'Open a new support ticket with optional EXIF-stripped attachment stored in private media bucket',
  })
  createTicket(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateSupportTicketDto,
    @UploadedFile() file?: Express.Multer.File
  ) {
    return this.supportService.createTicket(user.userId, dto, file);
  }

  @Get()
  @ApiOperation({ summary: 'List authenticated user support tickets ordered by latest activity' })
  listMyTickets(@CurrentUser() user: AuthenticatedUser) {
    return this.supportService.listMyTickets(user.userId);
  }

  @Get(':ticketId')
  @ApiOperation({ summary: 'Get owned support ticket details, messages & short-lived attachment Signed URLs' })
  getMyTicketDetails(
    @CurrentUser() user: AuthenticatedUser,
    @Param('ticketId', ParseUUIDPipe) ticketId: string
  ) {
    return this.supportService.getMyTicketDetails(user.userId, ticketId);
  }

  @Post(':ticketId/messages')
  @ApiConsumes('multipart/form-data', 'application/json')
  @UseInterceptors(
    FileInterceptor('attachment', {
      storage: memoryStorage(),
      limits: { fileSize: 8 * 1024 * 1024 },
    })
  )
  @ApiOperation({ summary: 'Reply to an owned non-closed support ticket with optional attachment' })
  replyAsUser(
    @CurrentUser() user: AuthenticatedUser,
    @Param('ticketId', ParseUUIDPipe) ticketId: string,
    @Body() dto: CreateSupportMessageDto,
    @UploadedFile() file?: Express.Multer.File
  ) {
    return this.supportService.replyAsUser(user.userId, ticketId, dto, file);
  }
}
