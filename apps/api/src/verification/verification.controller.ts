import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  UploadedFile,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileFieldsInterceptor, FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { memoryStorage } from 'multer';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { AuthenticatedUser, UserJwtGuard } from '../auth/guards/user-jwt.guard';
import { SubmitIdVerificationDto, SubmitSelfieDto } from './dto/verification.dto';
import { VerificationService } from './verification.service';

@ApiTags('Verification (KYC & Live Selfie)')
@ApiBearerAuth()
@UseGuards(UserJwtGuard)
@Controller('verification')
export class VerificationController {
  constructor(private readonly verificationService: VerificationService) {}

  @Post('selfie/session')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Create a single-use 5-minute live selfie liveness challenge session' })
  createSelfieSession(@CurrentUser() user: AuthenticatedUser) {
    return this.verificationService.createSelfieSession(user.userId);
  }

  @Post('selfie/submit')
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(
    FileInterceptor('selfieImage', {
      storage: memoryStorage(),
      limits: { fileSize: 8 * 1024 * 1024 },
    })
  )
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        selfieImage: { type: 'string', format: 'binary' },
        sessionToken: { type: 'string' },
      },
      required: ['selfieImage', 'sessionToken'],
    },
  })
  @ApiOperation({ summary: 'Submit live selfie with single-use sessionToken (unlocks messaging + female free Diamond)' })
  submitSelfie(
    @CurrentUser() user: AuthenticatedUser,
    @UploadedFile() file: Express.Multer.File,
    @Body() dto: SubmitSelfieDto
  ) {
    return this.verificationService.submitSelfie(user.userId, dto.sessionToken, file);
  }

  @Post('id/submit')
  @HttpCode(HttpStatus.CREATED)
  @UseInterceptors(
    FileFieldsInterceptor(
      [
        { name: 'frontImage', maxCount: 1 },
        { name: 'backImage', maxCount: 1 },
      ],
      {
        storage: memoryStorage(),
        limits: { fileSize: 8 * 1024 * 1024 },
      }
    )
  )
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        frontImage: { type: 'string', format: 'binary' },
        backImage: { type: 'string', format: 'binary' },
        docType: { type: 'string', enum: ['national_id', 'passport', 'driver_license'] },
        fullName: { type: 'string' },
        last4: { type: 'string' },
      },
      required: ['frontImage', 'docType', 'fullName'],
    },
  })
  @ApiOperation({ summary: 'Submit government ID images & encrypted full name for KYC review' })
  submitIdVerification(
    @CurrentUser() user: AuthenticatedUser,
    @UploadedFiles()
    files: { frontImage?: Express.Multer.File[]; backImage?: Express.Multer.File[] },
    @Body() dto: SubmitIdVerificationDto
  ) {
    return this.verificationService.submitIdVerification(user.userId, dto, files ?? {});
  }

  @Get('status')
  @ApiOperation({ summary: 'Get sanitized selfie and ID verification status (no S3 keys or encrypted PII)' })
  getStatus(@CurrentUser() user: AuthenticatedUser) {
    return this.verificationService.getVerificationStatus(user.userId);
  }
}
