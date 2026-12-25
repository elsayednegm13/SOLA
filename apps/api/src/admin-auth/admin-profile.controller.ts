import {
  Body,
  Controller,
  Delete,
  HttpCode,
  HttpStatus,
  Patch,
  Post,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { memoryStorage } from 'multer';
import { AdminAuthService } from './admin-auth.service';
import { CurrentAdmin } from './decorators/admin-auth.decorators';
import { ChangeAdminPasswordDto, UpdateAdminProfileDto } from './dto/admin-auth.dto';
import { AdminJwtGuard, AuthenticatedAdmin } from './guards/admin-jwt.guard';

@ApiTags('Admin — Self Profile & Security')
@ApiBearerAuth()
@UseGuards(AdminJwtGuard)
@Controller('admin/profile')
export class AdminProfileController {
  constructor(private readonly adminAuthService: AdminAuthService) {}

  private extractIp(req: Request): string {
    return (
      (req.headers['x-forwarded-for'] as string | undefined)?.split(',')[0]?.trim() ||
      req.ip ||
      '127.0.0.1'
    );
  }

  @Patch()
  @ApiOperation({ summary: 'Update authenticated admin display name and digest preferences' })
  updateProfile(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Body() dto: UpdateAdminProfileDto,
    @Req() req: Request
  ) {
    return this.adminAuthService.updateMyProfile(admin, dto, this.extractIp(req));
  }

  @Post('avatar')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: 6 * 1024 * 1024 },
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
  @ApiOperation({ summary: 'Upload and crop admin avatar (256x256 WebP, EXIF stripped)' })
  uploadAvatar(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @UploadedFile() file: Express.Multer.File,
    @Req() req: Request
  ) {
    return this.adminAuthService.uploadMyAvatar(admin, file, this.extractIp(req));
  }

  @Delete('avatar')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Delete authenticated admin avatar and clean storage' })
  deleteAvatar(@CurrentAdmin() admin: AuthenticatedAdmin, @Req() req: Request) {
    return this.adminAuthService.deleteMyAvatar(admin, this.extractIp(req));
  }

  @Patch('password')
  @ApiOperation({
    summary: 'Change authenticated admin password and immediately invalidate all prior sessions via tokenVersion',
  })
  changePassword(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Body() dto: ChangeAdminPasswordDto,
    @Req() req: Request
  ) {
    return this.adminAuthService.changeMyPassword(admin, dto, this.extractIp(req));
  }
}
