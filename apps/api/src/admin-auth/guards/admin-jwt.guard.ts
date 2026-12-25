import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { AdminRole, Gender } from '@prisma/client';
import {
  isValidAdminPermission,
  resolveEffectivePermissions,
  type AdminPermissionCode,
} from '@sola/shared';
import { Request } from 'express';
import { PrismaService } from '../../prisma/prisma.service';
import { StorageService } from '../../storage/storage.service';

export interface AuthenticatedAdmin {
  adminId: string;
  email: string;
  fullName: string;
  role: AdminRole;
  gender: Gender;
  avatarUrl: string | null;
  tokenVersion: number;
  kycDigestEnabled: boolean;
  directPermissions: AdminPermissionCode[];
  revokedPermissions: AdminPermissionCode[];
  effectivePermissions: AdminPermissionCode[];
  linkedUserId: string | null;
}

export interface AdminJwtPayload {
  sub: string;
  type: 'admin_access';
  role: AdminRole;
  gender: Gender;
  tv?: number;
}

@Injectable()
export class AdminJwtGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    private readonly prisma: PrismaService,
    private readonly storage: StorageService
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<Request & { admin?: AuthenticatedAdmin }>();
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedException('Missing or invalid admin Authorization header.');
    }

    const token = authHeader.slice(7).trim();
    const secret = process.env.ADMIN_JWT_SECRET;
    if (!secret) {
      throw new UnauthorizedException('Admin JWT configuration missing.');
    }

    let payload: AdminJwtPayload;
    try {
      payload = await this.jwtService.verifyAsync<AdminJwtPayload>(token, { secret });
    } catch {
      throw new UnauthorizedException('Invalid or expired admin access token.');
    }

    // Strict isolation: rejects User JWTs even if secrets were misconfigured
    if (payload.type !== 'admin_access' || !payload.sub) {
      throw new UnauthorizedException('Invalid token type for admin endpoint.');
    }

    const admin = await this.prisma.adminUser.findUnique({
      where: { id: payload.sub },
      select: {
        id: true,
        email: true,
        fullName: true,
        role: true,
        gender: true,
        isActive: true,
        avatarObjectKey: true,
        tokenVersion: true,
        kycDigestEnabled: true,
        directPermissions: true,
        revokedPermissions: true,
        linkedUserId: true,
      },
    });

    if (!admin || !admin.isActive) {
      throw new UnauthorizedException('Admin account is inactive.');
    }

    // Immediate session revocation via tokenVersion (supports seamless upgrade for v1 legacy tokens)
    const tokenVersionMatches =
      payload.tv !== undefined ? payload.tv === admin.tokenVersion : admin.tokenVersion === 1;
    if (!tokenVersionMatches) {
      throw new UnauthorizedException({
        statusCode: 401,
        error: 'ADMIN_SESSION_REVOKED',
        message: {
          ar: 'انتهت صلاحية الجلسة بسبب تحديث بيانات الأمان. يرجى تسجيل الدخول مجدداً.',
          en: 'Admin session has been invalidated. Please sign in again.',
        },
      });
    }

    const directPermissions = admin.directPermissions.filter(isValidAdminPermission);
    const revokedPermissions = admin.revokedPermissions.filter(isValidAdminPermission);
    const effectivePermissions = resolveEffectivePermissions(
      admin.role,
      directPermissions,
      revokedPermissions
    );

    req.admin = {
      adminId: admin.id,
      email: admin.email,
      fullName: admin.fullName,
      role: admin.role,
      gender: admin.gender,
      avatarUrl: admin.avatarObjectKey
        ? this.storage.getPublicBlurredUrl(admin.avatarObjectKey)
        : null,
      tokenVersion: admin.tokenVersion,
      kycDigestEnabled: admin.kycDigestEnabled,
      directPermissions,
      revokedPermissions,
      effectivePermissions,
      linkedUserId: admin.linkedUserId ?? null,
    };

    return true;
  }
}
