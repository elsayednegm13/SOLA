import { Body, Controller, Delete, HttpCode, HttpStatus, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { AuthService } from './auth.service';
import { CurrentUser } from './decorators/current-user.decorator';
import {
  CompleteOnboardingDto,
  DeleteAccountDto,
  LogoutDto,
  RefreshTokenDto,
  RequestOtpDto,
  VerifyOtpDto,
} from './dto/auth.dto';
import { AuthenticatedUser, UserJwtGuard } from './guards/user-jwt.guard';

@ApiTags('Auth & Onboarding')
@Controller()
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('auth/otp/request')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Request a 6-digit OTP code via SMS (rate-limited + cooldown protected)' })
  @ApiOkResponse({ description: 'OTP sent (returns devOtp only in non-production dev mode)' })
  requestOtp(@Body() dto: RequestOtpDto, @Req() req: Request) {
    const clientIp =
      (req.headers['x-forwarded-for'] as string | undefined)?.split(',')[0]?.trim() ||
      req.ip ||
      '127.0.0.1';
    return this.authService.requestOtp(dto, clientIp);
  }

  @Post('auth/otp/verify')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Verify 6-digit OTP, register/login user, and issue JWT + Refresh token pair' })
  verifyOtp(@Body() dto: VerifyOtpDto, @Req() req: Request) {
    return this.authService.verifyOtp(dto, req.headers['user-agent']);
  }

  @Post('auth/refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Rotate refresh token and issue a fresh token pair (with reuse detection)' })
  refresh(@Body() dto: RefreshTokenDto, @Req() req: Request) {
    return this.authService.refreshTokens(dto, req.headers['user-agent']);
  }

  @Post('auth/logout')
  @UseGuards(UserJwtGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Revoke active refresh token and clear device push token' })
  logout(@CurrentUser() user: AuthenticatedUser, @Body() dto: LogoutDto) {
    return this.authService.logout(user.userId, dto);
  }

  @Post('onboarding/complete')
  @UseGuards(UserJwtGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Complete initial onboarding questions and compute progressive completionPct' })
  completeOnboarding(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CompleteOnboardingDto
  ) {
    return this.authService.completeOnboarding(user.userId, dto);
  }

  @Delete('account')
  @UseGuards(UserJwtGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Permanently delete & anonymize account with 7-day anti-abuse cooldown' })
  deleteAccount(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto?: DeleteAccountDto
  ) {
    return this.authService.deleteAccount(user.userId, dto);
  }
}
