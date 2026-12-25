import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  CityCode as PrismaCityCode,
  FlaggedContentSource,
  Gender,
  PhotoRevealStatus,
  PlanTier,
  ReportReasonCode as PrismaReportReasonCode,
} from '@prisma/client';
import { normalizePhoneToE164 } from '../auth/utils/phone-normalizer.util';
import { ArabicContentFilterService } from '../common/content-filter/arabic-content-filter.service';
import { CryptoService } from '../common/crypto/crypto.service';
import { EntitlementsService } from '../common/entitlements/entitlements.service';
import { PrismaService } from '../prisma/prisma.service';
import { BlockUserDto, UpdatePrivacyDto } from './dto/privacy.dto';

@Injectable()
export class PrivacyService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cryptoService: CryptoService,
    private readonly contentFilter: ArabicContentFilterService,
    private readonly entitlements: EntitlementsService
  ) {}

  async getMyPrivacy(userId: string) {
    const [settings, blockedCities] = await Promise.all([
      this.prisma.privacySettings.findUnique({ where: { userId } }),
      this.prisma.blockedCity.findMany({
        where: { userId },
        select: { cityCode: true },
        orderBy: { cityCode: 'asc' },
      }),
    ]);

    return {
      blurMyPhotos: settings?.blurMyPhotos ?? true,
      incognitoMode: settings?.incognitoMode ?? false,
      waliMode: settings?.waliMode ?? false,
      waliName: settings?.waliNameEncrypted
        ? this.cryptoService.decrypt(settings.waliNameEncrypted)
        : null,
      waliPhone: settings?.waliPhoneEncrypted
        ? this.cryptoService.decrypt(settings.waliPhoneEncrypted)
        : null,
      travelCityCode: settings?.travelCityCode ?? null,
      dailyRequestCap: settings?.dailyRequestCap ?? 10,
      pauseMatchmaking: settings?.pauseMatchmaking ?? false,
      blockedCities: blockedCities.map((c) => c.cityCode),
    };
  }

  async updateMyPrivacy(userId: string, dto: UpdatePrivacyDto) {
    const [user, existingSettings, activeSubscription] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: userId },
        select: { id: true, gender: true, countryCode: true, selfieVerified: true, idVerified: true },
      }),
      this.prisma.privacySettings.findUnique({ where: { userId } }),
      this.prisma.subscription.findFirst({
        where: { userId, status: { in: ['active', 'grace_period'] }, endsAt: { gt: new Date() } },
        orderBy: { endsAt: 'desc' },
      }),
    ]);

    if (!user) throw new NotFoundException('User not found.');

    const entitlement = this.entitlements.resolveEffectiveTier(user, activeSubscription);
    const wantsPremiumFeature =
      dto.incognitoMode === true ||
      (dto.travelCityCode !== undefined && dto.travelCityCode !== null);

    if (wantsPremiumFeature && entitlement.effectiveTier === PlanTier.free) {
      throw new ForbiddenException({
        statusCode: 403,
        error: 'UPGRADE_REQUIRED',
        message: {
          ar: 'التصفح الخفي ووضع السفر متاحان في الباقة الذهبية أو الماسية (ومجاناً للفتيات الموثّقات).',
          en: 'Incognito mode and Travel Mode require Gold/Diamond tier (free for verified women).',
        },
      });
    }

    const nextWaliMode = dto.waliMode ?? existingSettings?.waliMode ?? false;
    let nextWaliNameEncrypted = existingSettings?.waliNameEncrypted ?? null;
    let nextWaliPhoneEncrypted = existingSettings?.waliPhoneEncrypted ?? null;

    if (dto.waliName !== undefined) {
      await this.contentFilter.assertClean(userId, FlaggedContentSource.bio, dto.waliName);
      nextWaliNameEncrypted = this.cryptoService.encrypt(dto.waliName.trim());
    }

    if (dto.waliPhone !== undefined) {
      const normalizedWaliPhone = normalizePhoneToE164(user.countryCode, dto.waliPhone);
      nextWaliPhoneEncrypted = this.cryptoService.encrypt(normalizedWaliPhone);
    }

    if (nextWaliMode && (!nextWaliNameEncrypted || !nextWaliPhoneEncrypted)) {
      throw new BadRequestException({
        statusCode: 400,
        error: 'WALI_DETAILS_REQUIRED',
        message: {
          ar: 'يرجى إدخال اسم ورقم جوال ولي الأمر لتفعيل وضع ولي الأمر.',
          en: 'Guardian name and phone number are required to enable Wali mode.',
        },
      });
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.privacySettings.upsert({
        where: { userId },
        update: {
          ...(dto.blurMyPhotos !== undefined ? { blurMyPhotos: dto.blurMyPhotos } : {}),
          ...(dto.incognitoMode !== undefined ? { incognitoMode: dto.incognitoMode } : {}),
          ...(dto.waliMode !== undefined ? { waliMode: dto.waliMode } : {}),
          waliNameEncrypted: nextWaliNameEncrypted,
          waliPhoneEncrypted: nextWaliPhoneEncrypted,
          ...(dto.travelCityCode !== undefined
            ? { travelCityCode: dto.travelCityCode as PrismaCityCode | null }
            : {}),
          ...(dto.dailyRequestCap !== undefined ? { dailyRequestCap: dto.dailyRequestCap } : {}),
          ...(dto.pauseMatchmaking !== undefined ? { pauseMatchmaking: dto.pauseMatchmaking } : {}),
        },
        create: {
          userId,
          blurMyPhotos: dto.blurMyPhotos ?? true,
          incognitoMode: dto.incognitoMode ?? false,
          waliMode: nextWaliMode,
          waliNameEncrypted: nextWaliNameEncrypted,
          waliPhoneEncrypted: nextWaliPhoneEncrypted,
          travelCityCode: (dto.travelCityCode ?? null) as PrismaCityCode | null,
          dailyRequestCap: dto.dailyRequestCap ?? 10,
          pauseMatchmaking: dto.pauseMatchmaking ?? false,
        },
      });

      if (dto.blockedCities !== undefined) {
        const uniqueCities = Array.from(new Set(dto.blockedCities));
        await tx.blockedCity.deleteMany({ where: { userId } });
        if (uniqueCities.length > 0) {
          await tx.blockedCity.createMany({
            data: uniqueCities.map((cityCode) => ({
              userId,
              cityCode: cityCode as PrismaCityCode,
            })),
            skipDuplicates: true,
          });
        }
      }
    });

    return this.getMyPrivacy(userId);
  }

  async listBlockedUsers(userId: string) {
    const blocks = await this.prisma.blockedUser.findMany({
      where: { blockerId: userId },
      orderBy: { createdAt: 'desc' },
      select: {
        blockedId: true,
        createdAt: true,
        blocked: {
          select: {
            profile: { select: { firstName: true } },
          },
        },
      },
    });

    return {
      blockedUsers: blocks.map((b) => ({
        id: b.blockedId,
        firstName: b.blocked.profile?.firstName ?? null,
        blockedAt: b.createdAt,
      })),
    };
  }

  async blockUser(userId: string, dto: BlockUserDto) {
    if (userId === dto.targetUserId) {
      throw new BadRequestException({
        statusCode: 400,
        error: 'CANNOT_BLOCK_SELF',
        message: 'You cannot block your own account.',
      });
    }

    const [actor, target] = await Promise.all([
      this.prisma.user.findUnique({ where: { id: userId }, select: { id: true, gender: true } }),
      this.prisma.user.findUnique({ where: { id: dto.targetUserId }, select: { id: true } }),
    ]);

    if (!actor || !target) {
      throw new NotFoundException('Target user not found.');
    }

    const now = new Date();

    const result = await this.prisma.$transaction(async (tx) => {
      // 1. Create/update block entry
      const block = await tx.blockedUser.upsert({
        where: { blockerId_blockedId: { blockerId: userId, blockedId: dto.targetUserId } },
        update: { reason: dto.reasonCode ?? dto.details ?? null },
        create: {
          blockerId: userId,
          blockedId: dto.targetUserId,
          reason: dto.reasonCode ?? dto.details ?? null,
        },
      });

      // 2. Immediately revoke all PhotoRevealPermission records in BOTH directions
      const revoked = await tx.photoRevealPermission.updateMany({
        where: {
          OR: [
            { ownerUserId: userId, viewerUserId: dto.targetUserId },
            { ownerUserId: dto.targetUserId, viewerUserId: userId },
          ],
          status: { not: PhotoRevealStatus.revoked },
        },
        data: {
          status: PhotoRevealStatus.revoked,
          revokedAt: now,
        },
      });

      // 3. Optionally create Report tagged with reporterGender for isolated moderation queues
      let reportId: string | null = null;
      if (dto.reasonCode) {
        const report = await tx.report.create({
          data: {
            reporterId: userId,
            reportedUserId: dto.targetUserId,
            reporterGender: actor.gender ?? Gender.male,
            conversationId: dto.conversationId ?? null,
            reasonCode: dto.reasonCode as PrismaReportReasonCode,
            details: dto.details?.trim() ?? null,
          },
        });
        reportId = report.id;
      }

      return { block, revokedCount: revoked.count, reportId };
    });

    return {
      blocked: true,
      targetUserId: dto.targetUserId,
      revokedPhotoPermissions: result.revokedCount,
      reportId: result.reportId,
    };
  }

  async unblockUser(userId: string, targetUserId: string) {
    // Does NOT restore previously revoked PhotoRevealPermission records
    await this.prisma.blockedUser.deleteMany({
      where: { blockerId: userId, blockedId: targetUserId },
    });

    return {
      unblocked: true,
      targetUserId,
    };
  }
}
