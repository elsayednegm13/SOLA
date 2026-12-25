import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { memoryStorage } from 'multer';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { AuthenticatedUser, UserJwtGuard } from '../auth/guards/user-jwt.guard';
import { ReorderPhotosDto, RequestPhotoRevealDto, UploadVoiceBioDto } from './dto/media.dto';
import { MediaService } from './media.service';
import { PhotoAccessService } from './photo-access.service';

@ApiTags('Media, Photos & Reveal Permissions')
@ApiBearerAuth()
@UseGuards(UserJwtGuard)
@Controller()
export class MediaController {
  constructor(
    private readonly mediaService: MediaService,
    private readonly photoAccess: PhotoAccessService
  ) {}

  @Post('me/photos')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: 8 * 1024 * 1024 }, // Let MediaProcessor enforce strict 5MB bilingual error
    })
  )
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: { file: { type: 'string', format: 'binary' } },
      required: ['file'],
    },
  })
  @ApiOperation({ summary: 'Upload profile photo (strips EXIF, generates server-blurred + private original)' })
  uploadMyPhoto(
    @CurrentUser() user: AuthenticatedUser,
    @UploadedFile() file: Express.Multer.File
  ) {
    return this.mediaService.uploadMyPhoto(user.userId, file);
  }

  @Get('me/photos')
  @ApiOperation({ summary: 'List authenticated user photos with blurred URL and short-lived signed original URL' })
  getMyPhotos(@CurrentUser() user: AuthenticatedUser) {
    return this.mediaService.getMyPhotos(user.userId);
  }

  @Patch('me/photos/reorder')
  @ApiOperation({
    summary: 'Atomically reorder user profile photos (sortOrder = index; index 0 becomes primary)',
  })
  reorderMyPhotos(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: ReorderPhotosDto
  ) {
    return this.mediaService.reorderMyPhotos(user.userId, dto.photoIds);
  }

  @Patch('me/photos/:photoId/primary')
  @ApiOperation({ summary: 'Set one of your photos as primary' })
  setPrimaryPhoto(
    @CurrentUser() user: AuthenticatedUser,
    @Param('photoId', ParseUUIDPipe) photoId: string
  ) {
    return this.mediaService.setPrimaryPhoto(user.userId, photoId);
  }

  @Delete('me/photos/:photoId')
  @ApiOperation({ summary: 'Delete profile photo from both storage buckets and DB' })
  deleteMyPhoto(
    @CurrentUser() user: AuthenticatedUser,
    @Param('photoId', ParseUUIDPipe) photoId: string
  ) {
    return this.mediaService.deleteMyPhoto(user.userId, photoId);
  }

  @Post('me/voice-bio')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: 5 * 1024 * 1024 },
    })
  )
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        file: { type: 'string', format: 'binary' },
        durationSeconds: { type: 'integer', minimum: 1, maximum: 30 },
      },
      required: ['file', 'durationSeconds'],
    },
  })
  @ApiOperation({ summary: 'Upload private voice bio (max 3MB, 1–30s) and update completionPct' })
  uploadVoiceBio(
    @CurrentUser() user: AuthenticatedUser,
    @UploadedFile() file: Express.Multer.File,
    @Body() dto: UploadVoiceBioDto
  ) {
    return this.mediaService.uploadVoiceBio(user.userId, file, dto.durationSeconds);
  }

  @Delete('me/voice-bio')
  @ApiOperation({ summary: 'Delete voice bio from private storage and recompute completionPct' })
  deleteVoiceBio(@CurrentUser() user: AuthenticatedUser) {
    return this.mediaService.deleteVoiceBio(user.userId);
  }

  @Get('profiles/:userId/photos')
  @ApiOperation({
    summary: 'Resolve another user’s photos via PhotoAccessService (blurred-only unless approved)',
  })
  getProfilePhotos(
    @CurrentUser() user: AuthenticatedUser,
    @Param('userId', ParseUUIDPipe) ownerUserId: string
  ) {
    return this.photoAccess.resolveUserPhotosForViewer(user.userId, ownerUserId);
  }

  @Get('photos/reveal-permissions')
  @ApiOperation({ summary: 'List incoming photo reveal requests, approved viewers, and outgoing requests' })
  listRevealPermissions(@CurrentUser() user: AuthenticatedUser) {
    return this.mediaService.listRevealPermissions(user.userId);
  }

  @Post('photos/reveal-request')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Request photo reveal permission from another user' })
  requestPhotoReveal(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: RequestPhotoRevealDto
  ) {
    return this.mediaService.requestPhotoReveal(user.userId, dto.targetUserId);
  }

  @Post('photos/reveal-permissions/:viewerUserId/approve')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Approve a viewer to see your clear photos via short-lived signed URLs' })
  approvePhotoReveal(
    @CurrentUser() user: AuthenticatedUser,
    @Param('viewerUserId', ParseUUIDPipe) viewerUserId: string
  ) {
    return this.mediaService.approvePhotoReveal(user.userId, viewerUserId);
  }

  @Delete('photos/reveal-permissions/:viewerUserId')
  @ApiOperation({ summary: 'Immediately revoke a viewer’s clear-photo permission' })
  revokePhotoReveal(
    @CurrentUser() user: AuthenticatedUser,
    @Param('viewerUserId', ParseUUIDPipe) viewerUserId: string
  ) {
    return this.mediaService.revokePhotoReveal(user.userId, viewerUserId);
  }
}
