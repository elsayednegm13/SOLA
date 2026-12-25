import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AdminRole, Prisma } from '@prisma/client';
import {
  isValidAdminPermission,
  resolveEffectivePermissions,
  type AdminPermissionCode,
} from '@sola/shared';
import * as bcrypt from 'bcryptjs';
import * as crypto from 'node:crypto';
import { AdminAuditService } from '../admin-auth/admin-audit.service';
import { AuthenticatedAdmin } from '../admin-auth/guards/admin-jwt.guard';
import { PrismaService } from '../prisma/prisma.service';
import { MediaProcessorService } from '../storage/media-processor.service';
import { StorageService } from '../storage/storage.service';
import {
  AdminAuditLogsQueryDto,
  CreateAdminStaffDto,
  UpdateAdminStaffDto,
  UpdateAdminStaffPermissionsDto,
  UpdateRemoteConfigDto,
} from './dto/admin-operations.dto';

const STAFF_SELECT = {
  id: true,
  email: true,
  fullName: true,
  role: true,
  gender: true,
  isActive: true,
  directPermissions: true,
  revokedPermissions: true,
  linkedUserId: true,
  lastLoginAt: true,
  createdAt: true,
} as const;

type StaffRow = Prisma.AdminUserGetPayload<{ select: typeof STAFF_SELECT }>;

function serializeStaff(row: StaffRow) {
  const directPermissions = row.directPermissions.filter(isValidAdminPermission);
  const revokedPermissions = row.revokedPermissions.filter(isValidAdminPermission);
  return {
    id: row.id,
    email: row.email,
    fullName: row.fullName,
    role: row.role,
    gender: row.gender,
    isActive: row.isActive,
    directPermissions,
    revokedPermissions,
    effectivePermissions: resolveEffectivePermissions(
      row.role,
      directPermissions,
      revokedPermissions
    ),
    linkedUserId: row.linkedUserId,
    lastLoginAt: row.lastLoginAt,
    createdAt: row.createdAt,
  };
}

@Injectable()
export class AdminSystemService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly adminAudit: AdminAuditService,
    private readonly storage: StorageService,
    private readonly mediaProcessor: MediaProcessorService
  ) {}

  async uploadAdminFavicon(
    admin: AuthenticatedAdmin,
    file: Express.Multer.File | undefined,
    ipAddress?: string
  ) {
    if (!file) {
      throw new BadRequestException('Favicon file (field "file") is required.');
    }

    const processed = await this.mediaProcessor.processAdminFavicon(file.buffer);
    const existing = await this.prisma.appRemoteConfig.findUnique({
      where: { key: 'admin_branding' },
    });

    const existingObj =
      existing?.valueJson &&
      typeof existing.valueJson === 'object' &&
      !Array.isArray(existing.valueJson)
        ? (existing.valueJson as Record<string, unknown>)
        : {};
    const previousKey =
      typeof existingObj.faviconObjectKey === 'string' && existingObj.faviconObjectKey.trim()
        ? existingObj.faviconObjectKey.trim()
        : null;

    const newKey = `branding/favicon-${crypto.randomUUID()}.${processed.ext}`;
    await this.storage.putObject({
      bucket: this.storage.bucketPublicBlurred,
      key: newKey,
      body: processed.buffer,
      contentType: processed.contentType,
      cacheControl: 'public, max-age=86400',
    });

    const nextValue = {
      ...existingObj,
      faviconObjectKey: newKey,
    };

    const updated = await this.prisma.appRemoteConfig.upsert({
      where: { key: 'admin_branding' },
      update: {
        valueJson: nextValue as Prisma.InputJsonValue,
        updatedByAdminId: admin.adminId,
      },
      create: {
        key: 'admin_branding',
        valueJson: nextValue as Prisma.InputJsonValue,
        description: 'Admin console branding metadata (public favicon & console title)',
        updatedByAdminId: admin.adminId,
      },
    });

    if (previousKey) {
      await this.storage.deleteObject(this.storage.bucketPublicBlurred, previousKey);
    }

    await this.adminAudit.log({
      adminUserId: admin.adminId,
      action: 'ADMIN_FAVICON_UPDATED',
      targetType: 'app_remote_config',
      targetId: 'admin_branding',
      metadata: {
        faviconObjectKey: newKey,
        contentType: processed.contentType,
      },
      ipAddress: ipAddress ?? null,
    });

    return {
      faviconUrl: this.storage.getPublicBlurredUrl(newKey),
      updatedAt: updated.updatedAt.toISOString(),
    };
  }

  async deleteAdminFavicon(admin: AuthenticatedAdmin, ipAddress?: string) {
    const existing = await this.prisma.appRemoteConfig.findUnique({
      where: { key: 'admin_branding' },
    });

    const existingObj =
      existing?.valueJson &&
      typeof existing.valueJson === 'object' &&
      !Array.isArray(existing.valueJson)
        ? (existing.valueJson as Record<string, unknown>)
        : {};
    const previousKey =
      typeof existingObj.faviconObjectKey === 'string' && existingObj.faviconObjectKey.trim()
        ? existingObj.faviconObjectKey.trim()
        : null;

    if (previousKey) {
      await this.storage.deleteObject(this.storage.bucketPublicBlurred, previousKey);
    }

    const nextValue = {
      ...existingObj,
      faviconObjectKey: null,
    };

    await this.prisma.appRemoteConfig.upsert({
      where: { key: 'admin_branding' },
      update: {
        valueJson: nextValue as Prisma.InputJsonValue,
        updatedByAdminId: admin.adminId,
      },
      create: {
        key: 'admin_branding',
        valueJson: nextValue as Prisma.InputJsonValue,
        description: 'Admin console branding metadata (public favicon & console title)',
        updatedByAdminId: admin.adminId,
      },
    });

    await this.adminAudit.log({
      adminUserId: admin.adminId,
      action: 'ADMIN_FAVICON_UPDATED',
      targetType: 'app_remote_config',
      targetId: 'admin_branding',
      metadata: { deleted: true },
      ipAddress: ipAddress ?? null,
    });

    return {
      deleted: true,
      faviconUrl: null,
    };
  }

  // ===========================================================================
  // REMOTE CONFIG (INSTANT LIVE EFFECT ON /config/bootstrap)
  // ===========================================================================

  async listRemoteConfig() {
    const items = await this.prisma.appRemoteConfig.findMany({
      orderBy: { key: 'asc' },
      include: {
        updatedByAdmin: {
          select: { id: true, email: true, fullName: true },
        },
      },
    });
    return { configs: items };
  }

  async updateRemoteConfig(
    admin: AuthenticatedAdmin,
    key: string,
    dto: UpdateRemoteConfigDto,
    ipAddress?: string
  ) {
    const cleanKey = key.trim();
    if (!/^[a-z0-9_.-]{2,64}$/i.test(cleanKey)) {
      throw new BadRequestException('Invalid remote config key format.');
    }

    const updated = await this.prisma.appRemoteConfig.upsert({
      where: { key: cleanKey },
      update: {
        valueJson: dto.valueJson as Prisma.InputJsonValue,
        ...(dto.description !== undefined ? { description: dto.description } : {}),
        updatedByAdminId: admin.adminId,
      },
      create: {
        key: cleanKey,
        valueJson: dto.valueJson as Prisma.InputJsonValue,
        description: dto.description ?? null,
        updatedByAdminId: admin.adminId,
      },
    });

    await this.adminAudit.log({
      adminUserId: admin.adminId,
      action: 'REMOTE_CONFIG_UPDATED',
      targetType: 'app_remote_config',
      targetId: cleanKey,
      metadata: {
        key: cleanKey,
        valueJson: dto.valueJson as Prisma.InputJsonValue,
      },
      ipAddress: ipAddress ?? null,
    });

    return updated;
  }

  // ===========================================================================
  // ADMIN STAFF MANAGEMENT (NEVER EXPOSES passwordHash)
  // ===========================================================================

  async listStaff() {
    const staff = await this.prisma.adminUser.findMany({
      orderBy: [{ isActive: 'desc' }, { createdAt: 'asc' }],
      select: STAFF_SELECT,
    });
    return { staff: staff.map(serializeStaff) };
  }

  async createStaff(
    admin: AuthenticatedAdmin,
    dto: CreateAdminStaffDto,
    ipAddress?: string
  ) {
    const passwordHash = await bcrypt.hash(dto.password, 12);

    try {
      const created = await this.prisma.adminUser.create({
        data: {
          email: dto.email,
          passwordHash,
          fullName: dto.fullName,
          role: dto.role,
          gender: dto.gender,
          isActive: true,
        },
        select: STAFF_SELECT,
      });

      await this.adminAudit.log({
        adminUserId: admin.adminId,
        action: 'ADMIN_STAFF_CREATED',
        targetType: 'admin_user',
        targetId: created.id,
        metadata: {
          email: created.email,
          role: created.role,
          gender: created.gender,
        },
        ipAddress: ipAddress ?? null,
      });

      return serializeStaff(created);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException(`Admin account with email "${dto.email}" already exists.`);
      }
      throw error;
    }
  }

  async updateStaff(
    admin: AuthenticatedAdmin,
    targetAdminId: string,
    dto: UpdateAdminStaffDto,
    ipAddress?: string
  ) {
    const target = await this.prisma.adminUser.findUnique({
      where: { id: targetAdminId },
      select: STAFF_SELECT,
    });

    if (!target) {
      throw new NotFoundException('Admin staff account not found.');
    }

    // Prevent self-lockout
    if (target.id === admin.adminId && dto.isActive === false) {
      throw new BadRequestException({
        statusCode: 400,
        error: 'CANNOT_DEACTIVATE_SELF',
        message: 'You cannot deactivate your own active super_admin account.',
      });
    }

    // Prevent disabling or demoting the last active super_admin
    const removesSuperAdmin =
      target.role === AdminRole.super_admin &&
      target.isActive &&
      (dto.isActive === false || (dto.role !== undefined && dto.role !== AdminRole.super_admin));

    if (removesSuperAdmin) {
      const activeSuperAdmins = await this.prisma.adminUser.count({
        where: { role: AdminRole.super_admin, isActive: true },
      });
      if (activeSuperAdmins <= 1) {
        throw new ConflictException({
          statusCode: 409,
          error: 'CANNOT_REMOVE_LAST_SUPER_ADMIN',
          message: 'Cannot deactivate or demote the last active super_admin account.',
        });
      }
    }

    const now = new Date();
    const updated = await this.prisma.$transaction(async (tx) => {
      const saved = await tx.adminUser.update({
        where: { id: targetAdminId },
        data: {
          ...(dto.fullName !== undefined ? { fullName: dto.fullName } : {}),
          ...(dto.role !== undefined ? { role: dto.role } : {}),
          ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
        },
        select: STAFF_SELECT,
      });

      if (dto.isActive === false) {
        await tx.adminRefreshToken.updateMany({
          where: { adminUserId: targetAdminId, revokedAt: null },
          data: { revokedAt: now },
        });
      }

      return saved;
    });

    await this.adminAudit.log({
      adminUserId: admin.adminId,
      action: 'ADMIN_STAFF_UPDATED',
      targetType: 'admin_user',
      targetId: updated.id,
      metadata: {
        previousRole: target.role,
        newRole: updated.role,
        previousActive: target.isActive,
        newActive: updated.isActive,
      },
      ipAddress: ipAddress ?? null,
    });

    return serializeStaff(updated);
  }

  async updateStaffPermissions(
    admin: AuthenticatedAdmin,
    staffId: string,
    dto: UpdateAdminStaffPermissionsDto,
    ipAddress?: string
  ) {
    const target = await this.prisma.adminUser.findUnique({
      where: { id: staffId },
      select: STAFF_SELECT,
    });

    if (!target) {
      throw new NotFoundException('Admin staff account not found.');
    }

    const nextRole = dto.role ?? target.role;
    const nextGender = dto.gender ?? dto.genderScope ?? target.gender;
    const nextDirect: AdminPermissionCode[] = dto.directPermissions.filter(isValidAdminPermission);
    const nextRevoked: AdminPermissionCode[] = (dto.revokedPermissions ?? []).filter(
      isValidAdminPermission
    );

    // Prevent super_admin from stripping own super_admin privileges or demoting self
    if (
      target.id === admin.adminId &&
      target.role === AdminRole.super_admin &&
      (nextRole !== AdminRole.super_admin || nextRevoked.length > 0)
    ) {
      throw new BadRequestException({
        statusCode: 400,
        error: 'CANNOT_REVOKE_OWN_SUPER_ADMIN',
        message: 'You cannot revoke super_admin permissions or demote your own account.',
      });
    }

    // Prevent demoting the last active super_admin
    if (
      target.role === AdminRole.super_admin &&
      target.isActive &&
      nextRole !== AdminRole.super_admin
    ) {
      const activeSuperAdmins = await this.prisma.adminUser.count({
        where: { role: AdminRole.super_admin, isActive: true },
      });
      if (activeSuperAdmins <= 1) {
        throw new ConflictException({
          statusCode: 409,
          error: 'CANNOT_REMOVE_LAST_SUPER_ADMIN',
          message: 'Cannot demote the last active super_admin account.',
        });
      }
    }

    // Ensure no overlap: if a permission is explicitly in directPermissions, exclude it from revokedPermissions
    const directSet = new Set<AdminPermissionCode>(nextDirect);
    const cleanedRevoked =
      nextRole === AdminRole.super_admin
        ? []
        : nextRevoked.filter((code) => !directSet.has(code));
    const cleanedDirect = nextRole === AdminRole.super_admin ? [] : nextDirect;

    const updated = await this.prisma.adminUser.update({
      where: { id: staffId },
      data: {
        role: nextRole,
        gender: nextGender,
        directPermissions: cleanedDirect,
        revokedPermissions: cleanedRevoked,
      },
      select: STAFF_SELECT,
    });

    const serialized = serializeStaff(updated);

    await this.adminAudit.log({
      adminUserId: admin.adminId,
      action: 'ADMIN_STAFF_PERMISSIONS_UPDATED',
      targetType: 'admin_user',
      targetId: updated.id,
      metadata: {
        previousRole: target.role,
        newRole: updated.role,
        previousGender: target.gender,
        newGender: updated.gender,
        directPermissions: serialized.directPermissions,
        revokedPermissions: serialized.revokedPermissions,
        effectivePermissions: serialized.effectivePermissions,
        reason: dto.reason,
      },
      ipAddress: ipAddress ?? null,
    });

    return serialized;
  }

  async deleteStaff(
    admin: AuthenticatedAdmin,
    staffId: string,
    rawReason?: string,
    ipAddress?: string
  ) {
    const reason = rawReason?.trim() ?? '';
    if (reason.length < 3) {
      throw new BadRequestException({
        statusCode: 400,
        error: 'REASON_REQUIRED',
        message: 'A deletion reason of at least 3 characters is required.',
      });
    }

    if (staffId === admin.adminId) {
      throw new BadRequestException({
        statusCode: 400,
        error: 'CANNOT_DELETE_SELF',
        message: 'You cannot permanently delete your own admin account.',
      });
    }

    const target = await this.prisma.adminUser.findUnique({
      where: { id: staffId },
      select: STAFF_SELECT,
    });

    if (!target) {
      throw new NotFoundException('Admin staff account not found.');
    }

    if (target.role === AdminRole.super_admin && target.isActive) {
      const activeSuperAdmins = await this.prisma.adminUser.count({
        where: { role: AdminRole.super_admin, isActive: true },
      });
      if (activeSuperAdmins <= 1) {
        throw new BadRequestException({
          statusCode: 400,
          error: 'CANNOT_DELETE_LAST_SUPER_ADMIN',
          message: 'Cannot delete the last active super_admin account.',
        });
      }
    }

    await this.prisma.$transaction(async (tx) => {
      // Log the permanent deletion FIRST so audit history records exact target metadata
      await tx.adminAuditLog.create({
        data: {
          adminUserId: admin.adminId,
          action: 'ADMIN_STAFF_DELETED',
          targetType: 'admin_user',
          targetId: target.id,
          metadataJson: {
            deletedStaffId: target.id,
            deletedEmail: target.email,
            deletedFullName: target.fullName,
            deletedRole: target.role,
            deletedGender: target.gender,
            linkedUserId: target.linkedUserId,
            reason,
          },
          ipAddress: ipAddress ?? null,
        },
      });

      await tx.adminRefreshToken.deleteMany({
        where: { adminUserId: staffId },
      });

      // Historical audit logs & reviews authored by target stay intact via onDelete: SetNull
      await tx.adminUser.delete({
        where: { id: staffId },
      });
    });

    return {
      deleted: true,
      staffId: target.id,
      email: target.email,
      reason,
    };
  }

  // ===========================================================================
  // IMMUTABLE AUDIT LOGS (READ-ONLY)
  // ===========================================================================

  async listAuditLogs(query: AdminAuditLogsQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const where: Prisma.AdminAuditLogWhereInput = {
      ...(query.adminUserId ? { adminUserId: query.adminUserId } : {}),
      ...(query.action ? { action: query.action } : {}),
      ...(query.targetType ? { targetType: query.targetType } : {}),
    };

    const [total, rows] = await Promise.all([
      this.prisma.adminAuditLog.count({ where }),
      this.prisma.adminAuditLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          adminUser: {
            select: { id: true, email: true, fullName: true, role: true, gender: true },
          },
        },
      }),
    ]);

    return {
      page,
      limit,
      total,
      items: rows.map((row) => ({
        id: row.id,
        action: row.action,
        targetType: row.targetType,
        targetId: row.targetId,
        metadataJson: row.metadataJson,
        ipAddress: row.ipAddress,
        createdAt: row.createdAt,
        admin: row.adminUser ?? {
          id: 'deleted',
          email: 'deleted@sola.local',
          fullName: 'مشرف محذوف',
          role: AdminRole.support_agent,
          gender: 'male' as const,
        },
      })),
    };
  }
}
