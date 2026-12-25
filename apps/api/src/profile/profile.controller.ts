import { Body, Controller, Get, HttpCode, HttpStatus, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { AuthenticatedUser, UserJwtGuard } from '../auth/guards/user-jwt.guard';
import { RegisterDeviceDto, UpdateProfileDto } from './dto/profile.dto';
import { ProfileService } from './profile.service';

@ApiTags('Profile & Account')
@ApiBearerAuth()
@UseGuards(UserJwtGuard)
@Controller('me')
export class ProfileController {
  constructor(private readonly profileService: ProfileService) {}

  @Get()
  @ApiOperation({ summary: 'Get authenticated user profile, effective tier, verification, and privacy summary' })
  @ApiOkResponse({ description: 'Sanitized user & profile data (no raw encrypted PII)' })
  getMe(@CurrentUser() user: AuthenticatedUser) {
    return this.profileService.getMe(user.userId);
  }

  @Patch('profile')
  @ApiOperation({ summary: 'Update marriage profile fields (Arabic content filtered + recomputes completionPct)' })
  updateProfile(@CurrentUser() user: AuthenticatedUser, @Body() dto: UpdateProfileDto) {
    return this.profileService.updateProfile(user.userId, dto);
  }

  @Post('devices')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Register or update device push notification token and app version' })
  registerDevice(@CurrentUser() user: AuthenticatedUser, @Body() dto: RegisterDeviceDto) {
    return this.profileService.registerDevice(user.userId, dto);
  }

  @Get('invites')
  @ApiOperation({ summary: 'Get referral code and recorded invite count' })
  getInvites(@CurrentUser() user: AuthenticatedUser) {
    return this.profileService.getInvites(user.userId);
  }
}
