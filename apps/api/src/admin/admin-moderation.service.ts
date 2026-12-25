import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AdminRole,
  CityCode as PrismaCityCode,
  CooldownIdentifierType,
  CooldownReason,
  CountryCode as PrismaCountryCode,
  Gender,
  IdVerificationStatus,
  MarriageTimelineCode,
  PhotoRevealStatus,
  PrayerLevelCode,
  Prisma,
  ProfileBoostSource,
  ReportStatus,
  SkinToneCode,
  SubscriptionStatus,
  UserStatus,
} from '@prisma/client';
import {
  BUSINESS_RULES,
  CITIES_BY_COUNTRY,
  CITY_LOOKUPS,
  findGovernorateByCityCode,
  isCityInGovernorate,
  isValidAdminPermission,
  resolveEffectivePermissions,
} from '@sola/shared';
import * as bcrypt from 'bcryptjs';
import * as crypto from 'node:crypto';
import { AdminAuditService } from '../admin-auth/admin-audit.service';
import { AuthenticatedAdmin } from '../admin-auth/guards/admin-jwt.guard';
import { CryptoService } from '../common/crypto/crypto.service';
import { EntitlementsService } from '../common/entitlements/entitlements.service';
import {
  computeActivityPresence,
  isProfileBoosted,
  parseProfilePrompts,
} from '../common/utils/presence.util';
import { calculateProfileCompletionPct } from '../common/utils/profile-completion.util';
import { PrismaService } from '../prisma/prisma.service';
import { RealtimeService } from '../realtime/realtime.service';
import { MediaProcessorService } from '../storage/media-processor.service';
import { StorageService } from '../storage/storage.service';
import {
  AdminCreateDemoUserDto,
  AdminGrantBoostDto,
  AdminReportActionDto,
  AdminReportsQueryDto,
  AdminSeedDemoBatchDto,
  AdminUpdateUserStatusDto,
  AdminUsersQueryDto,
  PromoteUserToStaffDto,
} from './dto/admin-moderation.dto';
import {
  DEMO_FEMALE_TEMPLATES,
  DEMO_MALE_TEMPLATES,
  generateDemoPortraitPng,
} from './utils/demo-avatar.util';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Injectable()
export class AdminModerationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly mediaProcessor: MediaProcessorService,
    private readonly cryptoService: CryptoService,
    private readonly entitlements: EntitlementsService,
    private readonly adminAudit: AdminAuditService,
    private readonly realtime: RealtimeService
  ) {}

  /**
   * STRICT SHARIA & PRIVACY ISOLATION INVARIANT:
   * Any report involving a female reporter OR a female reported user may ONLY
   * be accessed, viewed, or acted upon by an admin with gender === 'female'
   * (even male super_admin is strictly blocked).
   */
  private assertCanAccessReport(
    admin: AuthenticatedAdmin,
    reporterGender: Gender,
    reportedUserGender: Gender | null
  ): void {
    const involvesFemale =
      reporterGender === Gender.female || reportedUserGender === Gender.female;
    if (involvesFemale && admin.gender !== Gender.female) {
      throw new ForbiddenException({
        statusCode: 403,
        error: 'FEMALE_MODERATOR_REQUIRED',
        message: {
          ar: 'بلاغات الفتيات معزولة وحصرية للمشرفات النسائيات فقط.',
          en: 'Reports involving female members may only be handled by female moderators.',
        },
      });
    }
  }

  private async applyBanArtifacts(
    tx: Prisma.TransactionClient,
    userId: string,
    phoneHash: string,
    now: Date
  ): Promise<void> {
    // 1. Revoke all active refresh tokens
    await tx.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: now },
    });

    // 2. Revoke all photo reveal permissions in both directions
    await tx.photoRevealPermission.updateMany({
      where: {
        OR: [{ ownerUserId: userId }, { viewerUserId: userId }],
        status: { not: PhotoRevealStatus.revoked },
      },
      data: { status: PhotoRevealStatus.revoked, revokedAt: now },
    });

    // 3. Permanently block phoneHash & all registered deviceHashes in CooldownRegistry
    const devices = await tx.userDevice.findMany({
      where: { userId },
      select: { deviceHash: true },
    });

    await tx.cooldownRegistry.upsert({
      where: { identifierHash: phoneHash },
      update: {
        identifierType: CooldownIdentifierType.phone,
        reason: CooldownReason.permanent_ban,
        expiresAt: null,
      },
      create: {
        identifierType: CooldownIdentifierType.phone,
        identifierHash: phoneHash,
        reason: CooldownReason.permanent_ban,
        expiresAt: null,
      },
    });

    for (const dev of devices) {
      await tx.cooldownRegistry.upsert({
        where: { identifierHash: dev.deviceHash },
        update: {
          identifierType: CooldownIdentifierType.device,
          reason: CooldownReason.permanent_ban,
          expiresAt: null,
        },
        create: {
          identifierType: CooldownIdentifierType.device,
          identifierHash: dev.deviceHash,
          reason: CooldownReason.permanent_ban,
          expiresAt: null,
        },
      });
    }
  }

  // ===========================================================================
  // 2.2 GENDER-ISOLATED REPORTS QUEUE
  // ===========================================================================

  async listReports(admin: AuthenticatedAdmin, query: AdminReportsQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const where: Prisma.ReportWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.reasonCode ? { reasonCode: query.reasonCode } : {}),
      // Automatically hide all female-involved reports from male admins
      ...(admin.gender !== Gender.female
        ? {
            reporterGender: Gender.male,
            reportedUser: { gender: Gender.male },
          }
        : {}),
    };

    const [total, rows] = await Promise.all([
      this.prisma.report.count({ where }),
      this.prisma.report.findMany({
        where,
        orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true,
          reporterId: true,
          reportedUserId: true,
          reporterGender: true,
          conversationId: true,
          reasonCode: true,
          details: true,
          status: true,
          resolutionNote: true,
          createdAt: true,
          resolvedAt: true,
          reporter: {
            select: {
              id: true,
              gender: true,
              countryCode: true,
              profile: { select: { firstName: true, age: true, cityCode: true } },
            },
          },
          reportedUser: {
            select: {
              id: true,
              gender: true,
              countryCode: true,
              status: true,
              seriousnessScore: true,
              profile: { select: { firstName: true, age: true, cityCode: true } },
            },
          },
        },
      }),
    ]);

    return {
      page,
      limit,
      total,
      items: rows.map((r) => ({
        id: r.id,
        status: r.status,
        reasonCode: r.reasonCode,
        details: r.details,
        conversationId: r.conversationId,
        resolutionNote: r.resolutionNote,
        createdAt: r.createdAt,
        resolvedAt: r.resolvedAt,
        reporter: {
          userId: r.reporter.id,
          gender: r.reporter.gender,
          countryCode: r.reporter.countryCode,
          firstName: r.reporter.profile?.firstName ?? null,
          age: r.reporter.profile?.age ?? null,
          cityCode: r.reporter.profile?.cityCode ?? null,
        },
        reportedUser: {
          userId: r.reportedUser.id,
          gender: r.reportedUser.gender,
          countryCode: r.reportedUser.countryCode,
          status: r.reportedUser.status,
          seriousnessScore: r.reportedUser.seriousnessScore,
          firstName: r.reportedUser.profile?.firstName ?? null,
          age: r.reportedUser.profile?.age ?? null,
          cityCode: r.reportedUser.profile?.cityCode ?? null,
        },
      })),
    };
  }

  async getReportDetails(admin: AuthenticatedAdmin, reportId: string, ipAddress?: string) {
    const report = await this.prisma.report.findUnique({
      where: { id: reportId },
      include: {
        reporter: {
          select: {
            id: true,
            gender: true,
            countryCode: true,
            selfieVerified: true,
            idVerified: true,
            profile: { select: { firstName: true, age: true, cityCode: true } },
          },
        },
        reportedUser: {
          select: {
            id: true,
            gender: true,
            countryCode: true,
            status: true,
            selfieVerified: true,
            idVerified: true,
            seriousnessScore: true,
            profile: { select: { firstName: true, age: true, cityCode: true } },
          },
        },
      },
    });

    if (!report) {
      throw new NotFoundException('Report not found.');
    }

    this.assertCanAccessReport(admin, report.reporterGender, report.reportedUser.gender);

    let recentMessages: Array<{
      id: string;
      senderId: string | null;
      senderType: string;
      content: string | null;
      hasMedia: boolean;
      mediaBlurredUrl: string | null;
      mediaOriginalUrl: null;
      createdAt: Date;
    }> = [];

    if (report.conversationId) {
      const rawMsgs = await this.prisma.message.findMany({
        where: { conversationId: report.conversationId },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: 20,
        select: {
          id: true,
          senderId: true,
          senderType: true,
          content: true,
          mediaBlurredKey: true,
          mediaOriginalKey: true,
          createdAt: true,
        },
      });

      recentMessages = rawMsgs.reverse().map((m) => ({
        id: m.id,
        senderId: m.senderId,
        senderType: m.senderType,
        content: m.content,
        hasMedia: Boolean(m.mediaBlurredKey || m.mediaOriginalKey),
        mediaBlurredUrl: m.mediaBlurredKey
          ? this.storage.getPublicBlurredUrl(m.mediaBlurredKey)
          : null,
        // Privacy invariant: chat photos inside moderation review remain blurred-only
        mediaOriginalUrl: null,
        createdAt: m.createdAt,
      }));
    }

    await this.adminAudit.log({
      adminUserId: admin.adminId,
      action: 'REPORT_VIEWED',
      targetType: 'report',
      targetId: report.id,
      metadata: {
        reporterGender: report.reporterGender,
        reportedUserId: report.reportedUserId,
        conversationId: report.conversationId,
      },
      ipAddress: ipAddress ?? null,
    });

    return {
      id: report.id,
      status: report.status,
      reasonCode: report.reasonCode,
      details: report.details,
      conversationId: report.conversationId,
      resolutionNote: report.resolutionNote,
      createdAt: report.createdAt,
      resolvedAt: report.resolvedAt,
      reporter: {
        userId: report.reporter.id,
        gender: report.reporter.gender,
        countryCode: report.reporter.countryCode,
        selfieVerified: report.reporter.selfieVerified,
        idVerified: report.reporter.idVerified,
        firstName: report.reporter.profile?.firstName ?? null,
        age: report.reporter.profile?.age ?? null,
        cityCode: report.reporter.profile?.cityCode ?? null,
      },
      reportedUser: {
        userId: report.reportedUser.id,
        gender: report.reportedUser.gender,
        countryCode: report.reportedUser.countryCode,
        status: report.reportedUser.status,
        selfieVerified: report.reportedUser.selfieVerified,
        idVerified: report.reportedUser.idVerified,
        seriousnessScore: report.reportedUser.seriousnessScore,
        firstName: report.reportedUser.profile?.firstName ?? null,
        age: report.reportedUser.profile?.age ?? null,
        cityCode: report.reportedUser.profile?.cityCode ?? null,
      },
      recentMessages,
    };
  }

  async actOnReport(
    admin: AuthenticatedAdmin,
    reportId: string,
    dto: AdminReportActionDto,
    ipAddress?: string
  ) {
    const report = await this.prisma.report.findUnique({
      where: { id: reportId },
      include: {
        reportedUser: {
          select: {
            id: true,
            gender: true,
            phoneHash: true,
            status: true,
            seriousnessScore: true,
          },
        },
      },
    });

    if (!report) {
      throw new NotFoundException('Report not found.');
    }

    this.assertCanAccessReport(admin, report.reporterGender, report.reportedUser.gender);

    if (report.status === ReportStatus.resolved || report.status === ReportStatus.dismissed) {
      throw new ConflictException({
        statusCode: 409,
        error: 'REPORT_ALREADY_CLOSED',
        message: 'This report has already been resolved or dismissed.',
      });
    }

    const now = new Date();
    const nextReportStatus =
      dto.action === 'dismiss' ? ReportStatus.dismissed : ReportStatus.resolved;

    const outcome = await this.prisma.$transaction(async (tx) => {
      let nextUserStatus = report.reportedUser.status;
      let nextSeriousnessScore = report.reportedUser.seriousnessScore;

      if (dto.action === 'warn') {
        nextSeriousnessScore = Math.max(0, report.reportedUser.seriousnessScore - 10);
        await tx.user.update({
          where: { id: report.reportedUserId },
          data: { seriousnessScore: nextSeriousnessScore },
        });
      } else if (dto.action === 'suspend_user') {
        nextUserStatus = UserStatus.suspended;
        await tx.user.update({
          where: { id: report.reportedUserId },
          data: { status: UserStatus.suspended },
        });
        await tx.refreshToken.updateMany({
          where: { userId: report.reportedUserId, revokedAt: null },
          data: { revokedAt: now },
        });
      } else if (dto.action === 'ban_user') {
        nextUserStatus = UserStatus.banned;
        await tx.user.update({
          where: { id: report.reportedUserId },
          data: { status: UserStatus.banned },
        });
        await this.applyBanArtifacts(tx, report.reportedUserId, report.reportedUser.phoneHash, now);
      }

      const updatedReport = await tx.report.update({
        where: { id: report.id },
        data: {
          status: nextReportStatus,
          assignedAdminId: admin.adminId,
          resolutionNote: dto.resolutionNote,
          resolvedAt: now,
        },
      });

      return { updatedReport, nextUserStatus, nextSeriousnessScore };
    });

    await this.adminAudit.log({
      adminUserId: admin.adminId,
      action: 'REPORT_ACTION_TAKEN',
      targetType: 'report',
      targetId: report.id,
      metadata: {
        moderationAction: dto.action,
        reportedUserId: report.reportedUserId,
        nextUserStatus: outcome.nextUserStatus,
        nextSeriousnessScore: outcome.nextSeriousnessScore,
        resolutionNote: dto.resolutionNote,
      },
      ipAddress: ipAddress ?? null,
    });

    return {
      reportId: outcome.updatedReport.id,
      status: outcome.updatedReport.status,
      action: dto.action,
      resolutionNote: outcome.updatedReport.resolutionNote,
      resolvedAt: outcome.updatedReport.resolvedAt,
      reportedUser: {
        userId: report.reportedUserId,
        status: outcome.nextUserStatus,
        seriousnessScore: outcome.nextSeriousnessScore,
      },
    };
  }

  // ===========================================================================
  // 2.3 USER MANAGEMENT (ZERO PHONE/WALI PII LEAKAGE)
  // ===========================================================================

  async listUsers(query: AdminUsersQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const now = new Date();

    const where: Prisma.UserWhereInput = {
      deletedAt: null,
      ...(query.countryCode ? { countryCode: query.countryCode } : {}),
      ...(query.gender ? { gender: query.gender } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.selfieVerified !== undefined ? { selfieVerified: query.selfieVerified } : {}),
      ...(query.idStatus ? { idStatus: query.idStatus } : {}),
      ...(query.accountType === 'real'
        ? { isDemo: false }
        : query.accountType === 'demo'
          ? { isDemo: true }
          : {}),
    };

    if (query.search) {
      if (UUID_RE.test(query.search)) {
        where.id = query.search;
      } else {
        where.profile = {
          firstName: { contains: query.search, mode: 'insensitive' },
        };
      }
    }

    const [total, rows] = await Promise.all([
      this.prisma.user.count({ where }),
      this.prisma.user.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true,
          countryCode: true,
          gender: true,
          language: true,
          status: true,
          isDemo: true,
          onboardingCompleted: true,
          selfieVerified: true,
          idVerified: true,
          idStatus: true,
          seriousnessScore: true,
          lastActiveAt: true,
          createdAt: true,
          profile: {
            select: {
              firstName: true,
              age: true,
              governorateCode: true,
              cityCode: true,
              heightCm: true,
              weightKg: true,
              prayerLevel: true,
              completionPct: true,
              boostedUntil: true,
            },
          },
          subscriptions: {
            where: {
              status: { in: [SubscriptionStatus.active, SubscriptionStatus.grace_period] },
              endsAt: { gt: now },
            },
            orderBy: { endsAt: 'desc' },
            take: 1,
            select: {
              tier: true,
              status: true,
              endsAt: true,
            },
          },
          staffAccount: {
            select: {
              id: true,
              email: true,
              role: true,
              isActive: true,
            },
          },
        },
      }),
    ]);

    return {
      page,
      limit,
      total,
      items: rows.map((u) => {
        const presence = computeActivityPresence(u.lastActiveAt, now);
        const boostedUntil = u.profile?.boostedUntil ?? null;
        const entitlement = this.entitlements.resolveEffectiveTier(u, u.subscriptions[0] ?? null);
        const inferredGov =
          u.profile?.governorateCode ??
          (u.profile?.cityCode
            ? (findGovernorateByCityCode(u.profile.cityCode)?.code ?? null)
            : null);
        return {
          id: u.id,
          countryCode: u.countryCode,
          gender: u.gender,
          language: u.language,
          status: u.status,
          isDemo: u.isDemo,
          linkedStaff: u.staffAccount ?? null,
          onboardingCompleted: u.onboardingCompleted,
          selfieVerified: u.selfieVerified,
          idVerified: u.idVerified,
          idStatus: u.idStatus,
          seriousnessScore: u.seriousnessScore,
          lastActiveAt: u.lastActiveAt,
          isOnlineNow: presence.isOnlineNow,
          recentlyActive: presence.recentlyActive,
          isBoosted: isProfileBoosted(boostedUntil, now),
          boostedUntil,
          effectiveTier: entitlement.effectiveTier,
          createdAt: u.createdAt,
          profile: u.profile
            ? {
                firstName: u.profile.firstName,
                age: u.profile.age,
                governorateCode: inferredGov,
                cityCode: u.profile.cityCode,
                heightCm: u.profile.heightCm,
                weightKg: u.profile.weightKg,
                prayerLevel: u.profile.prayerLevel,
                completionPct: u.profile.completionPct,
              }
            : null,
        };
      }),
    };
  }

  async getUserDetails(userId: string) {
    const now = new Date();
    const [user, activeSub, reportsReceivedCount, reportsFiledCount, flaggedCount] =
      await Promise.all([
        this.prisma.user.findUnique({
          where: { id: userId },
          select: {
            id: true,
            countryCode: true,
            gender: true,
            language: true,
            status: true,
            isDemo: true,
            onboardingCompleted: true,
            selfieVerified: true,
            selfieVerifiedAt: true,
            idVerified: true,
            idStatus: true,
            seriousnessScore: true,
            inviteCount: true,
            lastActiveAt: true,
            createdAt: true,
            deletedAt: true,
            profile: {
              select: {
                firstName: true,
                age: true,
                governorateCode: true,
                cityCode: true,
                neighborhood: true,
                heightCm: true,
                weightKg: true,
                education: true,
                occupation: true,
                marriageTimeline: true,
                prayerLevel: true,
                completionPct: true,
                quizCompleted: true,
                interests: true,
                promptsJson: true,
                boostedUntil: true,
              },
            },
            photos: {
              orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }],
              select: {
                id: true,
                blurredObjectKey: true,
                isPrimary: true,
                createdAt: true,
              },
            },
            staffAccount: {
              select: {
                id: true,
                email: true,
                fullName: true,
                role: true,
                gender: true,
                isActive: true,
              },
            },
          },
        }),
        this.prisma.subscription.findFirst({
          where: {
            userId,
            status: { in: [SubscriptionStatus.active, SubscriptionStatus.grace_period] },
            endsAt: { gt: now },
          },
          orderBy: { endsAt: 'desc' },
          select: {
            id: true,
            tier: true,
            billingCycle: true,
            provider: true,
            status: true,
            startsAt: true,
            endsAt: true,
          },
        }),
        this.prisma.report.count({ where: { reportedUserId: userId } }),
        this.prisma.report.count({ where: { reporterId: userId } }),
        this.prisma.flaggedContentLog.count({ where: { userId } }),
      ]);

    if (!user) {
      throw new NotFoundException('User not found.');
    }

    const entitlement = this.entitlements.resolveEffectiveTier(user, activeSub);
    const presence = computeActivityPresence(user.lastActiveAt, now);
    const boostedUntil = user.profile?.boostedUntil ?? null;
    const isBoosted = isProfileBoosted(boostedUntil, now);
    const interests = user.profile?.interests ?? [];
    const prompts = parseProfilePrompts(user.profile?.promptsJson);

    return {
      id: user.id,
      countryCode: user.countryCode,
      gender: user.gender,
      language: user.language,
      status: user.status,
      isDemo: user.isDemo,
      linkedStaff: user.staffAccount ?? null,
      onboardingCompleted: user.onboardingCompleted,
      selfieVerified: user.selfieVerified,
      selfieVerifiedAt: user.selfieVerifiedAt,
      idVerified: user.idVerified,
      idStatus: user.idStatus,
      seriousnessScore: user.seriousnessScore,
      inviteCount: user.inviteCount,
      lastActiveAt: user.lastActiveAt,
      isOnlineNow: presence.isOnlineNow,
      recentlyActive: presence.recentlyActive,
      isBoosted,
      boostedUntil,
      interests,
      prompts,
      createdAt: user.createdAt,
      deletedAt: user.deletedAt,
      profile: user.profile
        ? {
            firstName: user.profile.firstName,
            age: user.profile.age,
            governorateCode:
              user.profile.governorateCode ??
              (user.profile.cityCode
                ? (findGovernorateByCityCode(user.profile.cityCode)?.code ?? null)
                : null),
            cityCode: user.profile.cityCode,
            neighborhood: user.profile.neighborhood,
            heightCm: user.profile.heightCm,
            weightKg: user.profile.weightKg,
            education: user.profile.education,
            occupation: user.profile.occupation,
            marriageTimeline: user.profile.marriageTimeline,
            prayerLevel: user.profile.prayerLevel,
            completionPct: user.profile.completionPct,
            quizCompleted: user.profile.quizCompleted,
            interests,
            prompts,
            boostedUntil,
          }
        : null,
      entitlement: {
        effectiveTier: entitlement.effectiveTier,
        isFreeFemalePrivilege: entitlement.isFreeFemalePrivilege,
        activeSubscription: activeSub,
      },
      moderationSummary: {
        reportsReceivedCount,
        reportsFiledCount,
        flaggedContentCount: flaggedCount,
      },
      // Privacy invariant: admin user overview exposes blurred thumbnails only (no original URLs)
      photos: user.photos.map((p) => ({
        id: p.id,
        isPrimary: p.isPrimary,
        blurredUrl: this.storage.getPublicBlurredUrl(p.blurredObjectKey),
        createdAt: p.createdAt,
      })),
    };
  }

  async grantUserBoost(
    admin: AuthenticatedAdmin,
    userId: string,
    dto: AdminGrantBoostDto,
    ipAddress?: string
  ) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, status: true, deletedAt: true },
    });

    if (!user || user.deletedAt) {
      throw new NotFoundException('User not found.');
    }

    const durationMinutes = dto.durationMinutes ?? 30;
    const now = new Date();
    const expiresAt = new Date(now.getTime() + durationMinutes * 60 * 1000);

    const boostLog = await this.prisma.$transaction(async (tx) => {
      await tx.profile.upsert({
        where: { userId },
        update: { boostedUntil: expiresAt },
        create: { userId, boostedUntil: expiresAt },
      });

      return tx.profileBoostLog.create({
        data: {
          userId,
          startedAt: now,
          expiresAt,
          source: ProfileBoostSource.admin_grant,
        },
        select: {
          id: true,
          startedAt: true,
          expiresAt: true,
          source: true,
        },
      });
    });

    await this.adminAudit.log({
      adminUserId: admin.adminId,
      action: 'ADMIN_BOOST_GRANTED',
      targetType: 'user',
      targetId: userId,
      metadata: {
        boostLogId: boostLog.id,
        durationMinutes,
        startedAt: boostLog.startedAt.toISOString(),
        expiresAt: boostLog.expiresAt.toISOString(),
        source: boostLog.source,
        reason: dto.reason,
      },
      ipAddress: ipAddress ?? null,
    });

    this.realtime.emitToUser(userId, 'subscription:updated', {
      status: 'boost_granted',
      source: 'admin_grant',
      isBoosted: true,
      boostedUntil: expiresAt.toISOString(),
      durationMinutes,
      reason: dto.reason,
    });

    return {
      granted: true,
      userId,
      boostLogId: boostLog.id,
      durationMinutes,
      startedAt: boostLog.startedAt,
      boostedUntil: boostLog.expiresAt,
      isBoosted: true,
      source: boostLog.source,
      reason: dto.reason,
    };
  }

  async updateUserStatus(
    admin: AuthenticatedAdmin,
    userId: string,
    dto: AdminUpdateUserStatusDto,
    ipAddress?: string
  ) {
    const target = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, gender: true, phoneHash: true, status: true },
    });

    if (!target) {
      throw new NotFoundException('User not found.');
    }

    if (admin.role !== AdminRole.super_admin && target.gender !== admin.gender) {
      throw new ForbiddenException({
        statusCode: 403,
        error: 'GENDER_SCOPE_FORBIDDEN',
        message: 'Moderators may only modify account status for users matching their gender scope.',
      });
    }

    const now = new Date();
    const nextStatus = dto.status as UserStatus;

    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: { status: nextStatus },
      });

      if (nextStatus === UserStatus.suspended) {
        await tx.refreshToken.updateMany({
          where: { userId, revokedAt: null },
          data: { revokedAt: now },
        });
      } else if (nextStatus === UserStatus.banned) {
        await this.applyBanArtifacts(tx, userId, target.phoneHash, now);
      } else if (nextStatus === UserStatus.active) {
        // Lift permanent ban cooldown entries if admin explicitly reactivates user
        const devices = await tx.userDevice.findMany({
          where: { userId },
          select: { deviceHash: true },
        });
        const hashes = [target.phoneHash, ...devices.map((d) => d.deviceHash)];
        await tx.cooldownRegistry.deleteMany({
          where: {
            identifierHash: { in: hashes },
            reason: CooldownReason.permanent_ban,
          },
        });
      }
    });

    await this.adminAudit.log({
      adminUserId: admin.adminId,
      action: 'USER_STATUS_UPDATED',
      targetType: 'user',
      targetId: userId,
      metadata: {
        previousStatus: target.status,
        newStatus: nextStatus,
        reason: dto.reason,
      },
      ipAddress: ipAddress ?? null,
    });

    return {
      userId,
      previousStatus: target.status,
      status: nextStatus,
      reason: dto.reason,
    };
  }

  // ===========================================================================
  // 2.4 DISCOVER DEMO USERS STUDIO (SUPER_ADMIN ONLY)
  // ===========================================================================

  private async persistDemoUserRecord(params: {
    firstName: string;
    gender: 'male' | 'female';
    age: number;
    countryCode: PrismaCountryCode;
    governorateCode: string;
    cityCode: PrismaCityCode;
    heightCm: number;
    weightKg: number;
    prayerLevel: PrayerLevelCode;
    marriageTimeline: MarriageTimelineCode;
    skinTone: SkinToneCode;
    education?: string;
    occupation?: string;
    maritalStatus?: string;
    neighborhood?: string;
    bio?: string;
    interests: string[];
    prompts: Array<{ promptCode: string; answer: string }>;
    selfieVerified: boolean;
    idVerified: boolean;
    blurMyPhotos: boolean;
    photoBuffer: Buffer;
  }) {
    const processed = await this.mediaProcessor.processProfilePhoto(params.photoBuffer);
    const userId = crypto.randomUUID();
    const photoId = crypto.randomUUID();
    const originalObjectKey = `photos/${userId}/orig_${photoId}.${processed.ext}`;
    const blurredObjectKey = `photos/${userId}/blur_${photoId}.${processed.ext}`;

    await Promise.all([
      this.storage.putObject({
        bucket: this.storage.bucketPrivateMedia,
        key: originalObjectKey,
        body: processed.originalBuffer,
        contentType: processed.contentType,
        cacheControl: 'private, max-age=3600',
      }),
      this.storage.putObject({
        bucket: this.storage.bucketPublicBlurred,
        key: blurredObjectKey,
        body: processed.blurredBuffer,
        contentType: processed.contentType,
        cacheControl: 'public, max-age=31536000, immutable',
      }),
    ]);

    const now = new Date();
    const syntheticPhone = `+999${crypto.randomInt(100_000_000, 999_999_999)}${crypto.randomInt(10, 99)}`;
    const phoneEncrypted = this.cryptoService.encrypt(syntheticPhone);
    const phoneHash = this.cryptoService.hmacHash(`DEMO:${syntheticPhone}:${userId}`);
    const referralCode = `DEMO${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

    const profileDraft = {
      firstName: params.firstName.trim(),
      age: params.age,
      countryCode: params.countryCode,
      governorateCode: params.governorateCode,
      cityCode: params.cityCode,
      neighborhood: params.neighborhood?.trim() || null,
      heightCm: params.heightCm,
      weightKg: params.weightKg,
      skinTone: params.skinTone,
      prayerLevel: params.prayerLevel,
      education: params.education?.trim() || null,
      occupation: params.occupation?.trim() || null,
      maritalStatus: params.maritalStatus?.trim() || (params.gender === 'female' ? 'عزباء' : 'أعزب'),
      marriageTimeline: params.marriageTimeline,
      bio: params.bio?.trim() || null,
      voiceBioKey: null,
    };

    const completionPct = calculateProfileCompletionPct(
      { selfieVerified: params.selfieVerified, idVerified: params.idVerified },
      profileDraft
    );

    const created = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          id: userId,
          phoneEncrypted,
          phoneHash,
          countryCode: params.countryCode,
          gender: params.gender as Gender,
          language: 'ar',
          status: UserStatus.active,
          isDemo: true,
          onboardingCompleted: true,
          selfieVerified: params.selfieVerified,
          selfieVerifiedAt: params.selfieVerified ? now : null,
          idVerified: params.idVerified,
          idStatus: params.idVerified ? IdVerificationStatus.verified : IdVerificationStatus.none,
          seriousnessScore: params.idVerified ? 85 : params.selfieVerified ? 70 : 55,
          referralCode,
          lastActiveAt: now,
        },
      });

      const profile = await tx.profile.create({
        data: {
          userId: user.id,
          firstName: profileDraft.firstName,
          age: profileDraft.age,
          countryCode: profileDraft.countryCode,
          governorateCode: profileDraft.governorateCode,
          cityCode: profileDraft.cityCode,
          neighborhood: profileDraft.neighborhood,
          heightCm: profileDraft.heightCm,
          weightKg: profileDraft.weightKg,
          skinTone: profileDraft.skinTone,
          prayerLevel: profileDraft.prayerLevel,
          education: profileDraft.education,
          occupation: profileDraft.occupation,
          maritalStatus: profileDraft.maritalStatus,
          marriageTimeline: profileDraft.marriageTimeline,
          bio: profileDraft.bio,
          values: ['الاحترام المتبادل', 'تقدير الأسرة'],
          interests: params.interests,
          promptsJson: params.prompts as unknown as Prisma.InputJsonValue,
          completionPct,
        },
      });

      await tx.privacySettings.create({
        data: {
          userId: user.id,
          blurMyPhotos: params.blurMyPhotos,
          incognitoMode: false,
          waliMode: false,
          dailyRequestCap: BUSINESS_RULES.DEFAULT_DAILY_REQUEST_CAP,
          pauseMatchmaking: false,
        },
      });

      const photo = await tx.userPhoto.create({
        data: {
          id: photoId,
          userId: user.id,
          originalObjectKey,
          blurredObjectKey,
          isPrimary: true,
          sortOrder: 0,
          exifStripped: true,
        },
      });

      return { user, profile, photo };
    });

    return {
      id: created.user.id,
      isDemo: created.user.isDemo,
      countryCode: created.user.countryCode,
      gender: created.user.gender,
      status: created.user.status,
      selfieVerified: created.user.selfieVerified,
      idVerified: created.user.idVerified,
      profile: {
        firstName: created.profile.firstName,
        age: created.profile.age,
        governorateCode: created.profile.governorateCode,
        cityCode: created.profile.cityCode,
        heightCm: created.profile.heightCm,
        weightKg: created.profile.weightKg,
        prayerLevel: created.profile.prayerLevel,
        marriageTimeline: created.profile.marriageTimeline,
        bio: created.profile.bio,
        interests: created.profile.interests,
        prompts: parseProfilePrompts(created.profile.promptsJson),
        completionPct: created.profile.completionPct,
      },
      photo: {
        id: created.photo.id,
        blurredUrl: this.storage.getPublicBlurredUrl(created.photo.blurredObjectKey),
      },
      createdAt: created.user.createdAt,
    };
  }

  async createDemoUser(
    admin: AuthenticatedAdmin,
    dto: AdminCreateDemoUserDto,
    photoFile: Express.Multer.File | undefined,
    ipAddress?: string
  ) {
    const cityMeta = CITY_LOOKUPS[dto.cityCode];
    if (!cityMeta || cityMeta.countryCode !== dto.countryCode) {
      throw new BadRequestException({
        statusCode: 400,
        error: 'INVALID_CITY_FOR_COUNTRY',
        message: {
          ar: 'المدينة المختارة لا تتبع للدولة المحددة.',
          en: 'Selected city does not belong to the specified country.',
        },
      });
    }

    if (dto.governorateCode && !isCityInGovernorate(dto.cityCode, dto.governorateCode)) {
      throw new BadRequestException({
        statusCode: 400,
        error: 'INVALID_CITY_FOR_GOVERNORATE',
        message: {
          ar: 'المدينة المختارة لا تتبع للمحافظة المحددة.',
          en: 'Selected city does not belong to the specified governorate.',
        },
      });
    }

    const resolvedGovernorateCode = dto.governorateCode ?? cityMeta.governorateCode;
    const selfieVerified =
      dto.selfieVerificationStatus !== undefined
        ? dto.selfieVerificationStatus === 'verified'
        : (dto.selfieVerified ?? true);
    const idVerified = dto.idVerified ?? false;
    const blurMyPhotos = dto.blurMyPhotos ?? dto.gender === 'female';

    const photoBuffer = photoFile?.buffer
      ? photoFile.buffer
      : await generateDemoPortraitPng({
          gender: dto.gender,
          seedIndex: crypto.randomInt(0, 100),
        });

    const created = await this.persistDemoUserRecord({
      firstName: dto.firstName,
      gender: dto.gender,
      age: dto.age,
      countryCode: dto.countryCode as PrismaCountryCode,
      governorateCode: resolvedGovernorateCode,
      cityCode: dto.cityCode as PrismaCityCode,
      heightCm: dto.heightCm,
      weightKg: dto.weightKg,
      prayerLevel: dto.prayerLevel as PrayerLevelCode,
      marriageTimeline: (dto.marriageTimeline ?? 'six_to_twelve_months') as MarriageTimelineCode,
      skinTone: (dto.skinTone ?? 'wheatish') as SkinToneCode,
      education: dto.education,
      occupation: dto.occupation,
      maritalStatus: dto.maritalStatus,
      neighborhood: dto.neighborhood,
      bio: dto.bio,
      interests: dto.interests ?? ['coffee', 'reading', 'family_time'],
      prompts: dto.prompts ?? [],
      selfieVerified,
      idVerified,
      blurMyPhotos,
      photoBuffer,
    });

    await this.adminAudit.log({
      adminUserId: admin.adminId,
      action: 'ADMIN_DEMO_USER_CREATED',
      targetType: 'user',
      targetId: created.id,
      metadata: {
        gender: created.gender,
        countryCode: created.countryCode,
        governorateCode: created.profile.governorateCode,
        cityCode: created.profile.cityCode,
        hasUploadedPhoto: Boolean(photoFile),
      },
      ipAddress: ipAddress ?? null,
    });

    return created;
  }

  async seedDemoBatch(
    admin: AuthenticatedAdmin,
    dto: AdminSeedDemoBatchDto,
    ipAddress?: string
  ) {
    const countryCode = (dto.countryCode ?? 'EG') as PrismaCountryCode;
    const countPerGender = dto.countPerGender ?? 5;
    const countryCities = CITIES_BY_COUNTRY[countryCode];

    if (!countryCities || countryCities.length === 0) {
      throw new BadRequestException('No cities configured for the selected country.');
    }

    // Spread across distinct governorates first so Discover reflects rich regional diversity
    const representativeCities = (() => {
      const seenGov = new Set<string>();
      const primary = [];
      const rest = [];
      for (const c of countryCities) {
        if (!seenGov.has(c.governorateCode)) {
          seenGov.add(c.governorateCode);
          primary.push(c);
        } else {
          rest.push(c);
        }
      }
      return [...primary, ...rest];
    })();

    const createdUsers = [];

    for (let i = 0; i < countPerGender; i++) {
      const maleTpl = DEMO_MALE_TEMPLATES[i % DEMO_MALE_TEMPLATES.length];
      const maleCity = representativeCities[(i * 2) % representativeCities.length];
      const malePhoto = await generateDemoPortraitPng({ gender: 'male', seedIndex: i });

      createdUsers.push(
        await this.persistDemoUserRecord({
          firstName: maleTpl.firstName,
          gender: 'male',
          age: maleTpl.age,
          countryCode,
          governorateCode: maleCity.governorateCode,
          cityCode: maleCity.code as PrismaCityCode,
          heightCm: maleTpl.heightCm,
          weightKg: maleTpl.weightKg,
          prayerLevel: maleTpl.prayerLevel as PrayerLevelCode,
          marriageTimeline: maleTpl.marriageTimeline as MarriageTimelineCode,
          skinTone: maleTpl.skinTone as SkinToneCode,
          education: maleTpl.education,
          occupation: maleTpl.occupation,
          maritalStatus: maleTpl.maritalStatus,
          bio: maleTpl.bio,
          interests: maleTpl.interests,
          prompts: maleTpl.prompts,
          selfieVerified: true,
          idVerified: i % 2 === 0,
          blurMyPhotos: false,
          photoBuffer: malePhoto,
        })
      );

      const femaleTpl = DEMO_FEMALE_TEMPLATES[i % DEMO_FEMALE_TEMPLATES.length];
      const femaleCity = representativeCities[(i * 2 + 1) % representativeCities.length];
      const femalePhoto = await generateDemoPortraitPng({ gender: 'female', seedIndex: i });

      createdUsers.push(
        await this.persistDemoUserRecord({
          firstName: femaleTpl.firstName,
          gender: 'female',
          age: femaleTpl.age,
          countryCode,
          governorateCode: femaleCity.governorateCode,
          cityCode: femaleCity.code as PrismaCityCode,
          heightCm: femaleTpl.heightCm,
          weightKg: femaleTpl.weightKg,
          prayerLevel: femaleTpl.prayerLevel as PrayerLevelCode,
          marriageTimeline: femaleTpl.marriageTimeline as MarriageTimelineCode,
          skinTone: femaleTpl.skinTone as SkinToneCode,
          education: femaleTpl.education,
          occupation: femaleTpl.occupation,
          maritalStatus: femaleTpl.maritalStatus,
          bio: femaleTpl.bio,
          interests: femaleTpl.interests,
          prompts: femaleTpl.prompts,
          selfieVerified: true,
          idVerified: i % 2 === 0,
          blurMyPhotos: true,
          photoBuffer: femalePhoto,
        })
      );
    }

    await this.adminAudit.log({
      adminUserId: admin.adminId,
      action: 'ADMIN_DEMO_BATCH_SEEDED',
      targetType: 'user',
      targetId: null,
      metadata: {
        countryCode,
        countPerGender,
        createdCount: createdUsers.length,
      },
      ipAddress: ipAddress ?? null,
    });

    return {
      createdCount: createdUsers.length,
      countryCode,
      countPerGender,
      users: createdUsers,
    };
  }

  async purgeDemoUsers(admin: AuthenticatedAdmin, ipAddress?: string) {
    // STRICT SAFETY INVARIANT: Query and delete ONLY users with isDemo === true.
    const demoUsers = await this.prisma.user.findMany({
      where: { isDemo: true },
      select: {
        id: true,
        profile: { select: { voiceBioKey: true } },
        photos: { select: { originalObjectKey: true, blurredObjectKey: true } },
        verificationRequests: {
          select: { frontObjectKey: true, backObjectKey: true, selfieObjectKey: true },
        },
        sentMessages: {
          select: { mediaOriginalKey: true, mediaBlurredKey: true },
        },
      },
    });

    const demoIds = demoUsers.map((u) => u.id);
    if (demoIds.length === 0) {
      await this.adminAudit.log({
        adminUserId: admin.adminId,
        action: 'ADMIN_DEMO_USERS_PURGED',
        targetType: 'user',
        targetId: null,
        metadata: { deletedCount: 0 },
        ipAddress: ipAddress ?? null,
      });
      return { deletedCount: 0 };
    }

    // Best-effort cleanup of demo objects from S3/MinIO buckets
    const deleteTasks: Array<Promise<void>> = [];
    for (const u of demoUsers) {
      for (const p of u.photos) {
        deleteTasks.push(
          this.storage
            .deleteObject(this.storage.bucketPrivateMedia, p.originalObjectKey)
            .catch(() => {}),
          this.storage
            .deleteObject(this.storage.bucketPublicBlurred, p.blurredObjectKey)
            .catch(() => {})
        );
      }
      if (u.profile?.voiceBioKey) {
        deleteTasks.push(
          this.storage
            .deleteObject(this.storage.bucketPrivateMedia, u.profile.voiceBioKey)
            .catch(() => {})
        );
      }
      for (const v of u.verificationRequests) {
        for (const k of [v.frontObjectKey, v.backObjectKey, v.selfieObjectKey]) {
          if (k) {
            deleteTasks.push(
              this.storage.deleteObject(this.storage.bucketKycEncrypted, k).catch(() => {})
            );
          }
        }
      }
      for (const m of u.sentMessages) {
        if (m.mediaOriginalKey) {
          deleteTasks.push(
            this.storage
              .deleteObject(this.storage.bucketPrivateMedia, m.mediaOriginalKey)
              .catch(() => {})
          );
        }
        if (m.mediaBlurredKey) {
          deleteTasks.push(
            this.storage
              .deleteObject(this.storage.bucketPublicBlurred, m.mediaBlurredKey)
              .catch(() => {})
          );
        }
      }
    }
    await Promise.all(deleteTasks);

    const deleted = await this.prisma.user.deleteMany({
      where: {
        id: { in: demoIds },
        isDemo: true,
      },
    });

    await this.adminAudit.log({
      adminUserId: admin.adminId,
      action: 'ADMIN_DEMO_USERS_PURGED',
      targetType: 'user',
      targetId: null,
      metadata: {
        deletedCount: deleted.count,
      },
      ipAddress: ipAddress ?? null,
    });

    return {
      deletedCount: deleted.count,
    };
  }

  // ===========================================================================
  // PHASE 11: PROMOTE USER TO DASHBOARD STAFF & PERMANENT USER DELETION
  // ===========================================================================

  async promoteUserToStaff(
    admin: AuthenticatedAdmin,
    userId: string,
    dto: PromoteUserToStaffDto,
    ipAddress?: string
  ) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        gender: true,
        deletedAt: true,
        profile: { select: { firstName: true } },
        staffAccount: { select: { id: true, email: true } },
      },
    });

    if (!user || user.deletedAt) {
      throw new NotFoundException('User not found.');
    }

    if (user.staffAccount) {
      throw new ConflictException({
        statusCode: 409,
        error: 'USER_ALREADY_STAFF',
        message: 'This user is already linked to a dashboard staff account.',
      });
    }

    const existingEmail = await this.prisma.adminUser.findUnique({
      where: { email: dto.email },
      select: { id: true },
    });
    if (existingEmail) {
      throw new ConflictException({
        statusCode: 409,
        error: 'EMAIL_ALREADY_EXISTS',
        message: `Admin account with email "${dto.email}" already exists.`,
      });
    }

    const resolvedGender = dto.gender ?? dto.genderScope ?? user.gender ?? Gender.male;
    const resolvedFullName = dto.fullName?.trim() || user.profile?.firstName?.trim() || 'مشرف سولا';
    const directPermissions =
      dto.role === AdminRole.super_admin
        ? []
        : (dto.directPermissions ?? []).filter(isValidAdminPermission);

    const passwordHash = await bcrypt.hash(dto.password, 12);

    const created = await this.prisma.adminUser.create({
      data: {
        email: dto.email,
        passwordHash,
        fullName: resolvedFullName,
        role: dto.role,
        gender: resolvedGender,
        isActive: true,
        directPermissions,
        revokedPermissions: [],
        linkedUserId: user.id,
      },
      select: {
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
      },
    });

    const validDirect = created.directPermissions.filter(isValidAdminPermission);
    const effectivePermissions = resolveEffectivePermissions(created.role, validDirect, []);

    await this.adminAudit.log({
      adminUserId: admin.adminId,
      action: 'ADMIN_USER_PROMOTED_TO_STAFF',
      targetType: 'user',
      targetId: user.id,
      metadata: {
        staffId: created.id,
        email: created.email,
        role: created.role,
        gender: created.gender,
        directPermissions: validDirect,
        effectivePermissions,
        reason: dto.reason,
      },
      ipAddress: ipAddress ?? null,
    });

    return {
      promoted: true,
      userId: user.id,
      staff: {
        id: created.id,
        email: created.email,
        fullName: created.fullName,
        role: created.role,
        gender: created.gender,
        isActive: created.isActive,
        directPermissions: validDirect,
        revokedPermissions: [],
        effectivePermissions,
        linkedUserId: created.linkedUserId,
        lastLoginAt: created.lastLoginAt,
        createdAt: created.createdAt,
      },
    };
  }

  async deleteUserPermanently(
    admin: AuthenticatedAdmin,
    userId: string,
    rawReason?: string,
    ipAddress?: string
  ) {
    const reason = rawReason?.trim() ?? '';
    if (reason.length < 3) {
      throw new BadRequestException({
        statusCode: 400,
        error: 'REASON_REQUIRED',
        message: 'A permanent deletion reason of at least 3 characters is required.',
      });
    }

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        isDemo: true,
        countryCode: true,
        gender: true,
        profile: { select: { voiceBioKey: true } },
        photos: { select: { originalObjectKey: true, blurredObjectKey: true } },
        verificationRequests: {
          select: { frontObjectKey: true, backObjectKey: true, selfieObjectKey: true },
        },
        sentMessages: {
          select: { mediaOriginalKey: true, mediaBlurredKey: true },
        },
        manualPaymentRequests: {
          select: { receiptObjectKey: true },
        },
        supportMessagesSent: {
          select: { attachmentObjectKey: true },
        },
      },
    });

    if (!user) {
      throw new NotFoundException('User not found.');
    }

    // Collect storage object keys prior to atomic DB deletion
    const storageTargets: Array<{ bucket: string; key: string }> = [];
    for (const p of user.photos) {
      storageTargets.push(
        { bucket: this.storage.bucketPrivateMedia, key: p.originalObjectKey },
        { bucket: this.storage.bucketPublicBlurred, key: p.blurredObjectKey }
      );
    }
    if (user.profile?.voiceBioKey) {
      storageTargets.push({
        bucket: this.storage.bucketPrivateMedia,
        key: user.profile.voiceBioKey,
      });
    }
    for (const v of user.verificationRequests) {
      for (const k of [v.frontObjectKey, v.backObjectKey, v.selfieObjectKey]) {
        if (k) storageTargets.push({ bucket: this.storage.bucketKycEncrypted, key: k });
      }
    }
    for (const m of user.sentMessages) {
      if (m.mediaOriginalKey) {
        storageTargets.push({ bucket: this.storage.bucketPrivateMedia, key: m.mediaOriginalKey });
      }
      if (m.mediaBlurredKey) {
        storageTargets.push({ bucket: this.storage.bucketPublicBlurred, key: m.mediaBlurredKey });
      }
    }
    for (const req of user.manualPaymentRequests) {
      if (req.receiptObjectKey) {
        storageTargets.push({ bucket: this.storage.bucketPrivateMedia, key: req.receiptObjectKey });
      }
    }
    for (const sm of user.supportMessagesSent) {
      if (sm.attachmentObjectKey) {
        storageTargets.push({
          bucket: this.storage.bucketPrivateMedia,
          key: sm.attachmentObjectKey,
        });
      }
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.user.delete({
        where: { id: userId },
      });

      await tx.adminAuditLog.create({
        data: {
          adminUserId: admin.adminId,
          action: 'ADMIN_USER_PERMANENTLY_DELETED',
          targetType: 'user',
          targetId: userId,
          metadataJson: {
            targetUserId: userId,
            isDemo: user.isDemo,
            countryCode: user.countryCode,
            gender: user.gender,
            storageObjectsCount: storageTargets.length,
            reason,
          },
          ipAddress: ipAddress ?? null,
        },
      });
    });

    // Best-effort cleanup of S3/R2/MinIO media AFTER DB transaction commits
    if (storageTargets.length > 0) {
      await Promise.all(
        storageTargets.map(({ bucket, key }) =>
          this.storage.deleteObject(bucket, key).catch(() => {})
        )
      );
    }

    return {
      deleted: true,
      userId,
      cleanedStorageObjects: storageTargets.length,
      reason,
    };
  }
}
