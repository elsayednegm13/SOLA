import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { isValidAdminPermission, resolveEffectivePermissions } from '@sola/shared';
import * as bcrypt from 'bcryptjs';
import * as crypto from 'node:crypto';
import { CryptoService } from '../common/crypto/crypto.service';
import { RedisService } from '../common/redis/redis.service';
import { IntegrationsService } from '../integrations/integrations.service';
import { ResendEmailService } from '../integrations/resend-email.service';
import { PrismaService } from '../prisma/prisma.service';
import { MediaProcessorService } from '../storage/media-processor.service';
import { StorageService } from '../storage/storage.service';
import { AdminAuditService } from './admin-audit.service';
import {
  AdminForgotPasswordDto,
  AdminLoginDto,
  AdminRefreshDto,
  AdminResetPasswordDto,
  ChangeAdminPasswordDto,
  UpdateAdminProfileDto,
} from './dto/admin-auth.dto';
import { AdminJwtPayload, AuthenticatedAdmin } from './guards/admin-jwt.guard';

interface AdminRefreshPayload {
  sub: string;
  jti: string;
  type: 'admin_refresh';
  tv?: number;
}

const ADMIN_ACCESS_TTL_SECONDS = 15 * 60; // 15 minutes
const ADMIN_REFRESH_TTL_DAYS = 7;

const LOGIN_MAX_FAILURES = 10;
const LOGIN_WINDOW_SECONDS = 15 * 60;

const RESET_CODE_TTL_MINUTES = 15;
const RESET_MAX_ATTEMPTS = 5;
const RESET_COOLDOWN_SECONDS = 60;
const RESET_MAX_PER_HOUR = 3;

@Injectable()
export class AdminAuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly jwtService: JwtService,
    private readonly cryptoService: CryptoService,
    private readonly auditService: AdminAuditService,
    private readonly storage: StorageService,
    private readonly mediaProcessor: MediaProcessorService,
    private readonly integrationsService: IntegrationsService,
    private readonly resendEmailService: ResendEmailService
  ) {}

  private get adminAccessSecret(): string {
    const secret = process.env.ADMIN_JWT_SECRET;
    if (!secret) throw new Error('ADMIN_JWT_SECRET is not configured.');
    return secret;
  }

  private get adminRefreshSecret(): string {
    const secret = process.env.ADMIN_REFRESH_SECRET;
    if (!secret) throw new Error('ADMIN_REFRESH_SECRET is not configured.');
    return secret;
  }

  private resolveAvatarUrl(avatarObjectKey: string | null | undefined): string | null {
    return avatarObjectKey ? this.storage.getPublicBlurredUrl(avatarObjectKey) : null;
  }

  private async issueAdminTokens(admin: {
    id: string;
    role: AuthenticatedAdmin['role'];
    gender: AuthenticatedAdmin['gender'];
    tokenVersion: number;
  }) {
    const tokenId = crypto.randomUUID();
    const expiresAt = new Date(Date.now() + ADMIN_REFRESH_TTL_DAYS * 24 * 60 * 60 * 1000);

    const adminAccessToken = await this.jwtService.signAsync(
      {
        sub: admin.id,
        type: 'admin_access',
        role: admin.role,
        gender: admin.gender,
        tv: admin.tokenVersion,
      } satisfies AdminJwtPayload,
      { secret: this.adminAccessSecret, expiresIn: ADMIN_ACCESS_TTL_SECONDS }
    );

    const adminRefreshToken = await this.jwtService.signAsync(
      {
        sub: admin.id,
        jti: tokenId,
        type: 'admin_refresh',
        tv: admin.tokenVersion,
      } satisfies AdminRefreshPayload,
      { secret: this.adminRefreshSecret, expiresIn: `${ADMIN_REFRESH_TTL_DAYS}d` }
    );

    await this.prisma.adminRefreshToken.create({
      data: {
        id: tokenId,
        adminUserId: admin.id,
        tokenHash: this.cryptoService.hmacHash(adminRefreshToken),
        expiresAt,
      },
    });

    return {
      adminAccessToken,
      adminRefreshToken,
      expiresInSeconds: ADMIN_ACCESS_TTL_SECONDS,
    };
  }

  async login(dto: AdminLoginDto, ipAddress?: string) {
    const email = dto.email.trim().toLowerCase();
    const limiterKey = `rl:admin:login:${this.cryptoService.hmacHash(`${email}|${ipAddress ?? 'unknown'}`)}`;

    const currentFailures = Number((await this.redis.get(limiterKey)) ?? '0');
    if (currentFailures >= LOGIN_MAX_FAILURES) {
      throw new HttpException(
        'Too many failed login attempts. Try again in 15 minutes.',
        HttpStatus.TOO_MANY_REQUESTS
      );
    }

    const admin = await this.prisma.adminUser.findUnique({ where: { email } });
    const valid =
      admin && admin.isActive
        ? await bcrypt.compare(dto.password, admin.passwordHash)
        : false;

    if (!admin || !admin.isActive || !valid) {
      await this.redis.incrWithTtl(limiterKey, LOGIN_WINDOW_SECONDS);
      throw new UnauthorizedException('Invalid admin credentials.');
    }

    await this.redis.del(limiterKey);

    await this.prisma.adminUser.update({
      where: { id: admin.id },
      data: { lastLoginAt: new Date() },
    });

    const tokens = await this.issueAdminTokens(admin);

    await this.auditService.log({
      adminUserId: admin.id,
      action: 'ADMIN_LOGIN',
      targetType: 'admin_user',
      targetId: admin.id,
      metadata: { role: admin.role, gender: admin.gender },
      ipAddress: ipAddress ?? null,
    });

    const directPermissions = admin.directPermissions.filter(isValidAdminPermission);
    const revokedPermissions = admin.revokedPermissions.filter(isValidAdminPermission);
    const effectivePermissions = resolveEffectivePermissions(
      admin.role,
      directPermissions,
      revokedPermissions
    );

    return {
      ...tokens,
      admin: {
        id: admin.id,
        email: admin.email,
        fullName: admin.fullName,
        role: admin.role,
        gender: admin.gender,
        avatarUrl: this.resolveAvatarUrl(admin.avatarObjectKey),
        kycDigestEnabled: admin.kycDigestEnabled,
        directPermissions,
        revokedPermissions,
        effectivePermissions,
        linkedUserId: admin.linkedUserId ?? null,
      },
    };
  }

  async refresh(dto: AdminRefreshDto) {
    let payload: AdminRefreshPayload;
    try {
      payload = await this.jwtService.verifyAsync<AdminRefreshPayload>(dto.refreshToken, {
        secret: this.adminRefreshSecret,
      });
    } catch {
      throw new UnauthorizedException('Invalid or expired admin refresh token.');
    }

    if (payload.type !== 'admin_refresh' || !payload.sub) {
      throw new UnauthorizedException('Invalid admin refresh token payload.');
    }

    const tokenHash = this.cryptoService.hmacHash(dto.refreshToken);
    const existing = await this.prisma.adminRefreshToken.findUnique({
      where: { tokenHash },
      include: { adminUser: true },
    });

    const tokenVersionMatches =
      existing &&
      (payload.tv !== undefined
        ? payload.tv === existing.adminUser.tokenVersion
        : existing.adminUser.tokenVersion === 1);

    if (
      !existing ||
      existing.revokedAt !== null ||
      existing.expiresAt <= new Date() ||
      !existing.adminUser.isActive ||
      !tokenVersionMatches
    ) {
      throw new UnauthorizedException('Admin refresh token revoked or expired.');
    }

    await this.prisma.adminRefreshToken.update({
      where: { id: existing.id },
      data: { revokedAt: new Date() },
    });

    return this.issueAdminTokens(existing.adminUser);
  }

  getMe(admin: AuthenticatedAdmin) {
    return {
      admin: {
        id: admin.adminId,
        adminId: admin.adminId,
        email: admin.email,
        fullName: admin.fullName,
        role: admin.role,
        gender: admin.gender,
        avatarUrl: admin.avatarUrl,
        kycDigestEnabled: admin.kycDigestEnabled,
        directPermissions: admin.directPermissions,
        revokedPermissions: admin.revokedPermissions,
        effectivePermissions: admin.effectivePermissions,
        linkedUserId: admin.linkedUserId,
      },
    };
  }

  // ===========================================================================
  // ADMIN SELF-PROFILE MANAGEMENT (NAME, AVATAR, PASSWORD + IMMEDIATE REVOKE)
  // ===========================================================================

  async updateMyProfile(
    admin: AuthenticatedAdmin,
    dto: UpdateAdminProfileDto,
    ipAddress?: string
  ) {
    const nextFullName = dto.fullName !== undefined ? dto.fullName.trim() : undefined;
    if (nextFullName !== undefined && nextFullName.length < 2) {
      throw new BadRequestException('Full name must be at least 2 characters.');
    }

    const updated = await this.prisma.adminUser.update({
      where: { id: admin.adminId },
      data: {
        ...(nextFullName !== undefined ? { fullName: nextFullName } : {}),
        ...(dto.kycDigestEnabled !== undefined
          ? { kycDigestEnabled: dto.kycDigestEnabled }
          : {}),
      },
    });

    await this.auditService.log({
      adminUserId: admin.adminId,
      action: 'ADMIN_PROFILE_UPDATED',
      targetType: 'admin_user',
      targetId: admin.adminId,
      metadata: {
        fullNameUpdated: nextFullName !== undefined,
        kycDigestEnabled: updated.kycDigestEnabled,
      },
      ipAddress: ipAddress ?? null,
    });

    return {
      admin: {
        id: updated.id,
        adminId: updated.id,
        email: updated.email,
        fullName: updated.fullName,
        role: updated.role,
        gender: updated.gender,
        avatarUrl: this.resolveAvatarUrl(updated.avatarObjectKey),
        kycDigestEnabled: updated.kycDigestEnabled,
        directPermissions: admin.directPermissions,
        revokedPermissions: admin.revokedPermissions,
        effectivePermissions: admin.effectivePermissions,
        linkedUserId: updated.linkedUserId ?? null,
      },
    };
  }

  async uploadMyAvatar(
    admin: AuthenticatedAdmin,
    file: Express.Multer.File | undefined,
    ipAddress?: string
  ) {
    if (!file) {
      throw new BadRequestException('Avatar image file (field "file") is required.');
    }

    const processed = await this.mediaProcessor.processAdminAvatar(file.buffer);
    const existing = await this.prisma.adminUser.findUnique({
      where: { id: admin.adminId },
      select: { avatarObjectKey: true },
    });

    const newKey = `admin/avatars/${admin.adminId}/${crypto.randomUUID()}.${processed.ext}`;
    await this.storage.putObject({
      bucket: this.storage.bucketPublicBlurred,
      key: newKey,
      body: processed.buffer,
      contentType: processed.contentType,
      cacheControl: 'public, max-age=86400',
    });

    await this.prisma.adminUser.update({
      where: { id: admin.adminId },
      data: { avatarObjectKey: newKey },
    });

    if (existing?.avatarObjectKey) {
      await this.storage.deleteObject(
        this.storage.bucketPublicBlurred,
        existing.avatarObjectKey
      );
    }

    await this.auditService.log({
      adminUserId: admin.adminId,
      action: 'ADMIN_PROFILE_UPDATED',
      targetType: 'admin_user',
      targetId: admin.adminId,
      metadata: { avatarUpdated: true },
      ipAddress: ipAddress ?? null,
    });

    return {
      avatarUrl: this.storage.getPublicBlurredUrl(newKey),
    };
  }

  async deleteMyAvatar(admin: AuthenticatedAdmin, ipAddress?: string) {
    const existing = await this.prisma.adminUser.findUnique({
      where: { id: admin.adminId },
      select: { avatarObjectKey: true },
    });

    if (existing?.avatarObjectKey) {
      await this.storage.deleteObject(
        this.storage.bucketPublicBlurred,
        existing.avatarObjectKey
      );
    }

    await this.prisma.adminUser.update({
      where: { id: admin.adminId },
      data: { avatarObjectKey: null },
    });

    await this.auditService.log({
      adminUserId: admin.adminId,
      action: 'ADMIN_PROFILE_UPDATED',
      targetType: 'admin_user',
      targetId: admin.adminId,
      metadata: { avatarDeleted: true },
      ipAddress: ipAddress ?? null,
    });

    return {
      deleted: true,
      avatarUrl: null,
    };
  }

  async changeMyPassword(
    admin: AuthenticatedAdmin,
    dto: ChangeAdminPasswordDto,
    ipAddress?: string
  ) {
    if (dto.newPassword.length < 8) {
      throw new BadRequestException('New password must be at least 8 characters long.');
    }

    const row = await this.prisma.adminUser.findUnique({
      where: { id: admin.adminId },
    });
    if (!row || !row.isActive) {
      throw new UnauthorizedException('Admin account is inactive.');
    }

    const currentMatches = await bcrypt.compare(dto.currentPassword, row.passwordHash);
    if (!currentMatches) {
      throw new BadRequestException({
        statusCode: 400,
        error: 'INVALID_CURRENT_PASSWORD',
        message: {
          ar: 'كلمة المرور الحالية غير صحيحة.',
          en: 'Current password is incorrect.',
        },
      });
    }

    const nextHash = await bcrypt.hash(dto.newPassword, 12);
    const now = new Date();

    const updated = await this.prisma.$transaction(async (tx) => {
      const nextAdmin = await tx.adminUser.update({
        where: { id: admin.adminId },
        data: {
          passwordHash: nextHash,
          passwordChangedAt: now,
          tokenVersion: { increment: 1 },
        },
      });

      await tx.adminRefreshToken.updateMany({
        where: { adminUserId: admin.adminId, revokedAt: null },
        data: { revokedAt: now },
      });

      return nextAdmin;
    });

    await this.auditService.log({
      adminUserId: admin.adminId,
      action: 'ADMIN_PASSWORD_CHANGED',
      targetType: 'admin_user',
      targetId: admin.adminId,
      metadata: { tokenVersion: updated.tokenVersion },
      ipAddress: ipAddress ?? null,
    });

    const freshTokens = await this.issueAdminTokens(updated);

    return {
      ok: true,
      reauthRequired: false,
      passwordChangedAt: updated.passwordChangedAt,
      ...freshTokens,
    };
  }

  // ===========================================================================
  // PUBLIC ADMIN PASSWORD RESET VIA RESEND (ANTI-ENUMERATION + RATE LIMITED)
  // ===========================================================================

  async forgotPassword(dto: AdminForgotPasswordDto, ipAddress?: string) {
    const email = dto.email.trim().toLowerCase();
    const emailHash = this.cryptoService.hmacHash(email);
    const ipHash = this.cryptoService.hmacHash(ipAddress || 'unknown');

    // Enforce 60s cooldown per email + max 3 requests/hour per email & IP
    const cooldownKey = `rl:admin:reset:cd:${emailHash}`;
    if (await this.redis.get(cooldownKey)) {
      throw new HttpException(
        {
          statusCode: HttpStatus.TOO_MANY_REQUESTS,
          error: 'RESET_RATE_LIMITED',
          message: {
            ar: 'يرجى الانتظار 60 ثانية قبل طلب رمز استعادة جديد.',
            en: 'Please wait 60 seconds before requesting another reset code.',
          },
        },
        HttpStatus.TOO_MANY_REQUESTS
      );
    }

    const emailHourAttempts = await this.redis.incrWithTtl(
      `rl:admin:reset:email_hr:${emailHash}`,
      60 * 60
    );
    const ipHourAttempts = await this.redis.incrWithTtl(
      `rl:admin:reset:ip_hr:${ipHash}`,
      60 * 60
    );
    if (emailHourAttempts > RESET_MAX_PER_HOUR || ipHourAttempts > RESET_MAX_PER_HOUR) {
      throw new HttpException(
        {
          statusCode: HttpStatus.TOO_MANY_REQUESTS,
          error: 'RESET_RATE_LIMITED',
          message: {
            ar: 'تجاوزت الحد المسموح لطلبات استعادة كلمة المرور (3 مرات في الساعة).',
            en: 'Password reset request limit exceeded (3 per hour).',
          },
        },
        HttpStatus.TOO_MANY_REQUESTS
      );
    }

    await this.redis.set(cooldownKey, '1', RESET_COOLDOWN_SECONDS);

    const unifiedResponse = {
      ok: true,
      message: {
        ar: 'إذا كان البريد الإلكتروني مسجلاً في بوابة الإدارة، فقد تم إرسال رمز الاستعادة إليه.',
        en: 'If this email is registered in the admin portal, a reset code has been sent.',
      },
    };

    const admin = await this.prisma.adminUser.findUnique({ where: { email } });
    if (!admin || !admin.isActive) {
      return unifiedResponse;
    }

    const code = String(crypto.randomInt(100000, 1000000));
    const expiresAt = new Date(Date.now() + RESET_CODE_TTL_MINUTES * 60 * 1000);

    await this.prisma.adminPasswordResetToken.create({
      data: {
        adminUserId: admin.id,
        codeHash: this.cryptoService.hmacHash(code),
        expiresAt,
        requestedIpHash: ipHash,
      },
    });

    const resendCfg = await this.integrationsService.getResendRuntimeConfig();
    await this.resendEmailService.sendAdminPasswordResetEmail({
      toEmail: admin.email,
      fullName: admin.fullName,
      code,
      expiresMinutes: RESET_CODE_TTL_MINUTES,
    });

    await this.auditService.log({
      adminUserId: admin.id,
      action: 'ADMIN_PASSWORD_RESET_REQUESTED',
      targetType: 'admin_user',
      targetId: admin.id,
      metadata: { mode: resendCfg.mode },
      ipAddress: ipAddress ?? null,
    });

    // Expose sandboxCode ONLY in non-production sandbox mode for automated QA
    const allowSandboxCode =
      process.env.NODE_ENV !== 'production' && (!resendCfg.enabled || resendCfg.mode !== 'live');

    return {
      ...unifiedResponse,
      ...(allowSandboxCode ? { sandboxCode: code } : {}),
    };
  }

  async resetPassword(dto: AdminResetPasswordDto, ipAddress?: string) {
    const email = dto.email.trim().toLowerCase();
    const now = new Date();

    const invalidCodeError = () =>
      new BadRequestException({
        statusCode: 400,
        error: 'INVALID_OR_EXPIRED_RESET_CODE',
        message: {
          ar: 'رمز الاستعادة غير صحيح أو منتهي الصلاحية.',
          en: 'Reset code is invalid or expired.',
        },
      });

    const admin = await this.prisma.adminUser.findUnique({ where: { email } });
    if (!admin || !admin.isActive) {
      throw invalidCodeError();
    }

    const token = await this.prisma.adminPasswordResetToken.findFirst({
      where: {
        adminUserId: admin.id,
        usedAt: null,
        expiresAt: { gt: now },
      },
      orderBy: { createdAt: 'desc' },
    });

    if (!token || token.attempts >= RESET_MAX_ATTEMPTS) {
      throw invalidCodeError();
    }

    const providedHash = this.cryptoService.hmacHash(dto.code.trim());
    if (!this.cryptoService.timingSafeEqualHex(providedHash, token.codeHash)) {
      await this.prisma.adminPasswordResetToken.update({
        where: { id: token.id },
        data: { attempts: { increment: 1 } },
      });
      throw invalidCodeError();
    }

    const nextHash = await bcrypt.hash(dto.newPassword, 12);

    const updated = await this.prisma.$transaction(async (tx) => {
      const nextAdmin = await tx.adminUser.update({
        where: { id: admin.id },
        data: {
          passwordHash: nextHash,
          passwordChangedAt: now,
          tokenVersion: { increment: 1 },
        },
      });

      await tx.adminPasswordResetToken.updateMany({
        where: { adminUserId: admin.id, usedAt: null },
        data: { usedAt: now },
      });

      await tx.adminRefreshToken.updateMany({
        where: { adminUserId: admin.id, revokedAt: null },
        data: { revokedAt: now },
      });

      return nextAdmin;
    });

    await this.auditService.log({
      adminUserId: admin.id,
      action: 'ADMIN_PASSWORD_RESET_COMPLETED',
      targetType: 'admin_user',
      targetId: admin.id,
      metadata: { tokenVersion: updated.tokenVersion },
      ipAddress: ipAddress ?? null,
    });

    return {
      ok: true,
      passwordReset: true,
    };
  }
}
