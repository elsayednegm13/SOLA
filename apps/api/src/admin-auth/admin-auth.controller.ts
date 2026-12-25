import { Body, Controller, Get, HttpCode, HttpStatus, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { AdminAuthService } from './admin-auth.service';
import { CurrentAdmin } from './decorators/admin-auth.decorators';
import {
  AdminForgotPasswordDto,
  AdminLoginDto,
  AdminRefreshDto,
  AdminResetPasswordDto,
} from './dto/admin-auth.dto';
import { AdminJwtGuard, AuthenticatedAdmin } from './guards/admin-jwt.guard';

@ApiTags('Admin Auth (Isolated)')
@Controller('admin/auth')
export class AdminAuthController {
  constructor(private readonly adminAuthService: AdminAuthService) {}

  private extractIp(req: Request): string {
    return (
      (req.headers['x-forwarded-for'] as string | undefined)?.split(',')[0]?.trim() ||
      req.ip ||
      '127.0.0.1'
    );
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Admin login with isolated ADMIN_JWT_SECRET and audit log entry' })
  login(@Body() dto: AdminLoginDto, @Req() req: Request) {
    return this.adminAuthService.login(dto, this.extractIp(req));
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Rotate isolated admin refresh token' })
  refresh(@Body() dto: AdminRefreshDto) {
    return this.adminAuthService.refresh(dto);
  }

  @Get('me')
  @UseGuards(AdminJwtGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Return authenticated admin profile, role, avatar, and gender isolation context' })
  @ApiOkResponse({ description: 'Authenticated admin context' })
  me(@CurrentAdmin() admin: AuthenticatedAdmin) {
    return this.adminAuthService.getMe(admin);
  }

  @Post('forgot-password')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Request a 6-digit password reset code via Resend (anti-enumeration + Redis rate limited)',
  })
  forgotPassword(@Body() dto: AdminForgotPasswordDto, @Req() req: Request) {
    return this.adminAuthService.forgotPassword(dto, this.extractIp(req));
  }

  @Post('reset-password')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Confirm password reset code, update password, and immediately revoke all prior sessions',
  })
  resetPassword(@Body() dto: AdminResetPasswordDto, @Req() req: Request) {
    return this.adminAuthService.resetPassword(dto, this.extractIp(req));
  }
}
