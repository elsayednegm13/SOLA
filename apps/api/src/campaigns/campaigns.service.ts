import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import {
  CampaignCtaAction,
  CampaignFrequency,
  CampaignInteractionAction,
  CampaignStatus,
  CampaignThemeCode,
  CampaignType,
  InAppCampaign,
  Prisma,
  SubscriptionStatus,
} from '@prisma/client';
import { randomUUID } from 'crypto';
import { AdminAuditService } from '../admin-auth/admin-audit.service';
import { AuthenticatedAdmin } from '../admin-auth/guards/admin-jwt.guard';
import { EntitlementsService } from '../common/entitlements/entitlements.service';
import { PrismaService } from '../prisma/prisma.service';
import { MediaProcessorService } from '../storage/media-processor.service';
import { StorageService } from '../storage/storage.service';
import {
  AdminCampaignsQueryDto,
  AdminCreateCampaignDto,
  AdminUpdateCampaignDto,
} from './dto/campaigns.dto';

export interface CampaignStats {
  viewsCount: number;
  uniqueUsersCount: number;
  clicksCount: number;
  dismissalsCount: number;
  ctrPct: number;
}

const MAX_ACTIVE_CAMPAIGNS_PER_USER = 3;
const VIEW_DEDUPE_WINDOW_MS = 10_000;
const DAY_MS = 24 * 60 * 60 * 1000;

@Injectable()
export class CampaignsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly entitlements: EntitlementsService,
    private readonly storage: StorageService,
    private readonly mediaProcessor: MediaProcessorService,
    private readonly audit: AdminAuditService
  ) {}

  private toNullableText(value: string | null | undefined): string | null {
    if (value === undefined || value === null) return null;
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
  }

  private validateScheduleAndCta(params: {
    startsAt: Date;
    endsAt: Date;
    ctaAction: CampaignCtaAction;
    ctaExternalUrl: string | null;
  }): { ctaExternalUrl: string | null } {
    if (Number.isNaN(params.startsAt.getTime()) || Number.isNaN(params.endsAt.getTime())) {
      throw new BadRequestException({
        statusCode: 400,
        error: 'INVALID_SCHEDULE',
        message: {
          ar: 'تاريخ البداية أو النهاية غير صالح.',
          en: 'Campaign start or end timestamp is invalid.',
        },
      });
    }

    if (params.endsAt <= params.startsAt) {
      throw new BadRequestException({
        statusCode: 400,
        error: 'INVALID_SCHEDULE',
        message: {
          ar: 'يجب أن يكون تاريخ انتهاء الحملة بعد تاريخ البداية.',
          en: 'Campaign endsAt must be strictly after startsAt.',
        },
      });
    }

    if (params.ctaAction === CampaignCtaAction.external_url) {
      const url = params.ctaExternalUrl?.trim() ?? '';
      if (!url || !url.toLowerCase().startsWith('https://')) {
        throw new BadRequestException({
          statusCode: 400,
          error: 'INVALID_CTA_URL',
          message: {
            ar: 'يجب أن يبدأ الرابط الخارجي بـ https:// حصراً.',
            en: 'External CTA URL must start with https://.',
          },
        });
      }
      try {
        const parsed = new URL(url);
        if (parsed.protocol !== 'https:' || !parsed.hostname) {
          throw new Error('Invalid HTTPS URL');
        }
      } catch {
        throw new BadRequestException({
          statusCode: 400,
          error: 'INVALID_CTA_URL',
          message: {
            ar: 'صيغة الرابط الخارجي (HTTPS) غير صالحة.',
            en: 'External CTA URL is not a valid HTTPS URL.',
          },
        });
      }
      return { ctaExternalUrl: url };
    }

    return { ctaExternalUrl: null };
  }

  private computeScheduleState(campaign: { startsAt: Date; endsAt: Date }, now = new Date()): 'live' | 'scheduled' | 'ended' {
    if (now < campaign.startsAt) return 'scheduled';
    if (now > campaign.endsAt) return 'ended';
    return 'live';
  }

  private serializePublicCampaign(campaign: InAppCampaign) {
    return {
      id: campaign.id,
      type: campaign.type,
      themeCode: campaign.themeCode,
      titleAr: campaign.titleAr,
      titleEn: campaign.titleEn,
      bodyAr: campaign.bodyAr,
      bodyEn: campaign.bodyEn,
      badgeAr: campaign.badgeAr,
      badgeEn: campaign.badgeEn,
      imageUrl: campaign.imageObjectKey
        ? this.storage.getPublicBlurredUrl(campaign.imageObjectKey)
        : null,
      ctaLabelAr: campaign.ctaLabelAr,
      ctaLabelEn: campaign.ctaLabelEn,
      ctaAction: campaign.ctaAction,
      ctaExternalUrl: campaign.ctaExternalUrl,
      dismissLabelAr: campaign.dismissLabelAr,
      dismissLabelEn: campaign.dismissLabelEn,
      priority: campaign.priority,
      frequency: campaign.frequency,
      startsAt: campaign.startsAt.toISOString(),
      endsAt: campaign.endsAt.toISOString(),
    };
  }

  private serializeAdminCampaign(
    campaign: InAppCampaign & {
      createdByAdmin?: { id: string; fullName: string; email: string } | null;
    },
    stats: CampaignStats,
    now = new Date()
  ) {
    return {
      id: campaign.id,
      type: campaign.type,
      themeCode: campaign.themeCode,
      status: campaign.status,
      scheduleState: this.computeScheduleState(campaign, now),
      titleAr: campaign.titleAr,
      titleEn: campaign.titleEn,
      bodyAr: campaign.bodyAr,
      bodyEn: campaign.bodyEn,
      badgeAr: campaign.badgeAr,
      badgeEn: campaign.badgeEn,
      imageObjectKey: campaign.imageObjectKey,
      imageUrl: campaign.imageObjectKey
        ? this.storage.getPublicBlurredUrl(campaign.imageObjectKey)
        : null,
      ctaLabelAr: campaign.ctaLabelAr,
      ctaLabelEn: campaign.ctaLabelEn,
      ctaAction: campaign.ctaAction,
      ctaExternalUrl: campaign.ctaExternalUrl,
      dismissLabelAr: campaign.dismissLabelAr,
      dismissLabelEn: campaign.dismissLabelEn,
      priority: campaign.priority,
      frequency: campaign.frequency,
      startsAt: campaign.startsAt.toISOString(),
      endsAt: campaign.endsAt.toISOString(),
      targetCountries: campaign.targetCountries,
      targetGenders: campaign.targetGenders,
      targetTiers: campaign.targetTiers,
      createdByAdmin: campaign.createdByAdmin ?? null,
      createdAt: campaign.createdAt.toISOString(),
      updatedAt: campaign.updatedAt.toISOString(),
      stats,
    };
  }

  private async computeStatsByCampaignIds(
    campaignIds: string[]
  ): Promise<Map<string, CampaignStats>> {
    const map = new Map<string, CampaignStats>();
    for (const id of campaignIds) {
      map.set(id, {
        viewsCount: 0,
        uniqueUsersCount: 0,
        clicksCount: 0,
        dismissalsCount: 0,
        ctrPct: 0,
      });
    }

    if (campaignIds.length === 0) return map;

    const [actionGroups, uniqueUserPairs] = await Promise.all([
      this.prisma.inAppCampaignInteraction.groupBy({
        by: ['campaignId', 'action'],
        where: { campaignId: { in: campaignIds } },
        _count: { _all: true },
      }),
      this.prisma.inAppCampaignInteraction.groupBy({
        by: ['campaignId', 'userId'],
        where: { campaignId: { in: campaignIds } },
      }),
    ]);

    for (const row of actionGroups) {
      const entry = map.get(row.campaignId);
      if (!entry) continue;
      if (row.action === CampaignInteractionAction.viewed) {
        entry.viewsCount = row._count._all;
      } else if (row.action === CampaignInteractionAction.clicked) {
        entry.clicksCount = row._count._all;
      } else if (row.action === CampaignInteractionAction.dismissed) {
        entry.dismissalsCount = row._count._all;
      }
    }

    for (const pair of uniqueUserPairs) {
      const entry = map.get(pair.campaignId);
      if (entry) {
        entry.uniqueUsersCount += 1;
      }
    }

    for (const entry of map.values()) {
      entry.ctrPct =
        entry.viewsCount > 0
          ? Number(((entry.clicksCount / entry.viewsCount) * 100).toFixed(1))
          : 0;
    }

    return map;
  }

  // ===========================================================================
  // USER-FACING ENDPOINTS
  // ===========================================================================

  async getActiveForUser(userId: string) {
    const now = new Date();
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        countryCode: true,
        gender: true,
        selfieVerified: true,
        idVerified: true,
        subscriptions: {
          where: {
            status: { in: [SubscriptionStatus.active, SubscriptionStatus.grace_period] },
            endsAt: { gt: now },
          },
          orderBy: { endsAt: 'desc' },
          take: 1,
          select: { tier: true, status: true, endsAt: true },
        },
      },
    });

    if (!user) {
      return { campaigns: [] };
    }

    const { effectiveTier } = this.entitlements.resolveEffectiveTier(
      user,
      user.subscriptions[0] ?? null
    );

    const activeCampaigns = await this.prisma.inAppCampaign.findMany({
      where: {
        status: CampaignStatus.active,
        startsAt: { lte: now },
        endsAt: { gte: now },
      },
      orderBy: [{ priority: 'desc' }, { createdAt: 'desc' }],
    });

    const targetMatched = activeCampaigns.filter((c) => {
      if (c.targetCountries.length > 0 && !c.targetCountries.includes(user.countryCode)) {
        return false;
      }
      if (c.targetGenders.length > 0) {
        if (!user.gender || !c.targetGenders.includes(user.gender)) {
          return false;
        }
      }
      if (c.targetTiers.length > 0 && !c.targetTiers.includes(effectiveTier)) {
        return false;
      }
      return true;
    });

    if (targetMatched.length === 0) {
      return { campaigns: [] };
    }

    const candidateIds = targetMatched.map((c) => c.id);
    const userInteractions = await this.prisma.inAppCampaignInteraction.findMany({
      where: {
        userId,
        campaignId: { in: candidateIds },
      },
      orderBy: { createdAt: 'desc' },
      select: {
        campaignId: true,
        action: true,
        createdAt: true,
      },
    });

    const latestInteractionByCampaign = new Map<string, Date>();
    for (const inter of userInteractions) {
      if (!latestInteractionByCampaign.has(inter.campaignId)) {
        latestInteractionByCampaign.set(inter.campaignId, inter.createdAt);
      }
    }

    const dayCutoff = new Date(now.getTime() - DAY_MS);

    const eligible = targetMatched.filter((c) => {
      if (c.frequency === CampaignFrequency.every_session) {
        return true;
      }
      const lastInteractionAt = latestInteractionByCampaign.get(c.id);
      if (!lastInteractionAt) {
        return true;
      }
      if (c.frequency === CampaignFrequency.once_per_user) {
        return false;
      }
      if (c.frequency === CampaignFrequency.once_per_day) {
        return lastInteractionAt < dayCutoff;
      }
      return true;
    });

    return {
      campaigns: eligible
        .slice(0, MAX_ACTIVE_CAMPAIGNS_PER_USER)
        .map((c) => this.serializePublicCampaign(c)),
    };
  }

  async recordInteraction(
    userId: string,
    campaignId: string,
    action: CampaignInteractionAction
  ) {
    const campaign = await this.prisma.inAppCampaign.findUnique({
      where: { id: campaignId },
      select: { id: true },
    });

    if (!campaign) {
      throw new NotFoundException({
        statusCode: 404,
        error: 'CAMPAIGN_NOT_FOUND',
        message: {
          ar: 'الحملة غير موجودة.',
          en: 'Campaign not found.',
        },
      });
    }

    // Light deduplication guard for double-emitted `viewed` events within 10s
    if (action === CampaignInteractionAction.viewed) {
      const recentView = await this.prisma.inAppCampaignInteraction.findFirst({
        where: {
          campaignId,
          userId,
          action: CampaignInteractionAction.viewed,
          createdAt: { gte: new Date(Date.now() - VIEW_DEDUPE_WINDOW_MS) },
        },
        select: { id: true },
      });
      if (recentView) {
        return { ok: true, deduplicated: true };
      }
    }

    await this.prisma.inAppCampaignInteraction.create({
      data: {
        campaignId,
        userId,
        action,
      },
    });

    return { ok: true };
  }

  // ===========================================================================
  // ADMIN STUDIO ENDPOINTS
  // ===========================================================================

  async listAdminCampaigns(query: AdminCampaignsQueryDto) {
    const now = new Date();
    const where: Prisma.InAppCampaignWhereInput = {};

    if (query.status) {
      where.status = query.status as CampaignStatus;
    }
    if (query.type) {
      where.type = query.type as CampaignType;
    }
    if (query.q?.trim()) {
      const term = query.q.trim();
      where.OR = [
        { titleAr: { contains: term, mode: 'insensitive' } },
        { titleEn: { contains: term, mode: 'insensitive' } },
        { bodyAr: { contains: term, mode: 'insensitive' } },
        { bodyEn: { contains: term, mode: 'insensitive' } },
        { badgeAr: { contains: term, mode: 'insensitive' } },
        { badgeEn: { contains: term, mode: 'insensitive' } },
      ];
    }

    const [campaigns, activeLiveCount, totalViews, totalClicks] = await Promise.all([
      this.prisma.inAppCampaign.findMany({
        where,
        orderBy: [{ priority: 'desc' }, { createdAt: 'desc' }],
        include: {
          createdByAdmin: {
            select: { id: true, fullName: true, email: true },
          },
        },
      }),
      this.prisma.inAppCampaign.count({
        where: {
          status: CampaignStatus.active,
          startsAt: { lte: now },
          endsAt: { gte: now },
        },
      }),
      this.prisma.inAppCampaignInteraction.count({
        where: { action: CampaignInteractionAction.viewed },
      }),
      this.prisma.inAppCampaignInteraction.count({
        where: { action: CampaignInteractionAction.clicked },
      }),
    ]);

    const statsMap = await this.computeStatsByCampaignIds(campaigns.map((c) => c.id));
    const avgCtrPct =
      totalViews > 0 ? Number(((totalClicks / totalViews) * 100).toFixed(1)) : 0;

    return {
      summary: {
        activeCount: activeLiveCount,
        totalViews,
        totalClicks,
        avgCtrPct,
      },
      campaigns: campaigns.map((c) =>
        this.serializeAdminCampaign(
          c,
          statsMap.get(c.id) ?? {
            viewsCount: 0,
            uniqueUsersCount: 0,
            clicksCount: 0,
            dismissalsCount: 0,
            ctrPct: 0,
          },
          now
        )
      ),
    };
  }

  async createCampaign(
    admin: AuthenticatedAdmin,
    dto: AdminCreateCampaignDto,
    file?: Express.Multer.File,
    ipAddress?: string
  ) {
    const startsAt = new Date(dto.startsAt);
    const endsAt = new Date(dto.endsAt);
    const ctaAction = (dto.ctaAction ?? CampaignCtaAction.none) as CampaignCtaAction;
    const { ctaExternalUrl } = this.validateScheduleAndCta({
      startsAt,
      endsAt,
      ctaAction,
      ctaExternalUrl: this.toNullableText(dto.ctaExternalUrl),
    });

    let imageObjectKey: string | null = null;
    if (file) {
      const processed = await this.mediaProcessor.processCampaignBanner(file.buffer);
      imageObjectKey = `campaigns/${randomUUID()}.${processed.ext}`;
      await this.storage.putObject({
        bucket: this.storage.bucketPublicBlurred,
        key: imageObjectKey,
        body: processed.buffer,
        contentType: processed.contentType,
        cacheControl: 'public, max-age=86400',
      });
    }

    const created = await this.prisma.inAppCampaign.create({
      data: {
        type: dto.type as CampaignType,
        themeCode: dto.themeCode as CampaignThemeCode,
        status: (dto.status ?? CampaignStatus.draft) as CampaignStatus,
        titleAr: dto.titleAr.trim(),
        titleEn: dto.titleEn.trim(),
        bodyAr: dto.bodyAr.trim(),
        bodyEn: dto.bodyEn.trim(),
        badgeAr: this.toNullableText(dto.badgeAr),
        badgeEn: this.toNullableText(dto.badgeEn),
        imageObjectKey,
        ctaLabelAr: this.toNullableText(dto.ctaLabelAr),
        ctaLabelEn: this.toNullableText(dto.ctaLabelEn),
        ctaAction,
        ctaExternalUrl,
        dismissLabelAr: this.toNullableText(dto.dismissLabelAr),
        dismissLabelEn: this.toNullableText(dto.dismissLabelEn),
        priority: dto.priority ?? 10,
        frequency: (dto.frequency ?? CampaignFrequency.once_per_user) as CampaignFrequency,
        startsAt,
        endsAt,
        targetCountries: dto.targetCountries ?? [],
        targetGenders: dto.targetGenders ?? [],
        targetTiers: dto.targetTiers ?? [],
        createdByAdminId: admin.adminId,
      },
      include: {
        createdByAdmin: {
          select: { id: true, fullName: true, email: true },
        },
      },
    });

    await this.audit.log({
      adminUserId: admin.adminId,
      action: 'ADMIN_CAMPAIGN_CREATED',
      targetType: 'in_app_campaign',
      targetId: created.id,
      metadata: {
        type: created.type,
        themeCode: created.themeCode,
        status: created.status,
        hasImage: Boolean(imageObjectKey),
      },
      ipAddress,
    });

    return this.serializeAdminCampaign(created, {
      viewsCount: 0,
      uniqueUsersCount: 0,
      clicksCount: 0,
      dismissalsCount: 0,
      ctrPct: 0,
    });
  }

  async updateCampaign(
    admin: AuthenticatedAdmin,
    campaignId: string,
    dto: AdminUpdateCampaignDto,
    file?: Express.Multer.File,
    ipAddress?: string
  ) {
    const existing = await this.prisma.inAppCampaign.findUnique({
      where: { id: campaignId },
    });

    if (!existing) {
      throw new NotFoundException({
        statusCode: 404,
        error: 'CAMPAIGN_NOT_FOUND',
        message: {
          ar: 'الحملة غير موجودة.',
          en: 'Campaign not found.',
        },
      });
    }

    const nextStartsAt = dto.startsAt ? new Date(dto.startsAt) : existing.startsAt;
    const nextEndsAt = dto.endsAt ? new Date(dto.endsAt) : existing.endsAt;
    const nextCtaAction = (dto.ctaAction ?? existing.ctaAction) as CampaignCtaAction;
    const rawExternalUrl =
      dto.ctaExternalUrl !== undefined
        ? this.toNullableText(dto.ctaExternalUrl)
        : existing.ctaExternalUrl;

    const { ctaExternalUrl } = this.validateScheduleAndCta({
      startsAt: nextStartsAt,
      endsAt: nextEndsAt,
      ctaAction: nextCtaAction,
      ctaExternalUrl: rawExternalUrl,
    });

    let nextImageObjectKey = existing.imageObjectKey;
    let oldKeyToDelete: string | null = null;

    if (file) {
      const processed = await this.mediaProcessor.processCampaignBanner(file.buffer);
      nextImageObjectKey = `campaigns/${randomUUID()}.${processed.ext}`;
      await this.storage.putObject({
        bucket: this.storage.bucketPublicBlurred,
        key: nextImageObjectKey,
        body: processed.buffer,
        contentType: processed.contentType,
        cacheControl: 'public, max-age=86400',
      });
      if (existing.imageObjectKey) {
        oldKeyToDelete = existing.imageObjectKey;
      }
    } else if (dto.removeImage === true && existing.imageObjectKey) {
      oldKeyToDelete = existing.imageObjectKey;
      nextImageObjectKey = null;
    }

    const updated = await this.prisma.inAppCampaign.update({
      where: { id: campaignId },
      data: {
        ...(dto.type !== undefined ? { type: dto.type as CampaignType } : {}),
        ...(dto.themeCode !== undefined ? { themeCode: dto.themeCode as CampaignThemeCode } : {}),
        ...(dto.status !== undefined ? { status: dto.status as CampaignStatus } : {}),
        ...(dto.titleAr !== undefined ? { titleAr: dto.titleAr.trim() } : {}),
        ...(dto.titleEn !== undefined ? { titleEn: dto.titleEn.trim() } : {}),
        ...(dto.bodyAr !== undefined ? { bodyAr: dto.bodyAr.trim() } : {}),
        ...(dto.bodyEn !== undefined ? { bodyEn: dto.bodyEn.trim() } : {}),
        ...(dto.badgeAr !== undefined ? { badgeAr: this.toNullableText(dto.badgeAr) } : {}),
        ...(dto.badgeEn !== undefined ? { badgeEn: this.toNullableText(dto.badgeEn) } : {}),
        ...(dto.ctaLabelAr !== undefined
          ? { ctaLabelAr: this.toNullableText(dto.ctaLabelAr) }
          : {}),
        ...(dto.ctaLabelEn !== undefined
          ? { ctaLabelEn: this.toNullableText(dto.ctaLabelEn) }
          : {}),
        ctaAction: nextCtaAction,
        ctaExternalUrl,
        ...(dto.dismissLabelAr !== undefined
          ? { dismissLabelAr: this.toNullableText(dto.dismissLabelAr) }
          : {}),
        ...(dto.dismissLabelEn !== undefined
          ? { dismissLabelEn: this.toNullableText(dto.dismissLabelEn) }
          : {}),
        ...(dto.priority !== undefined ? { priority: dto.priority } : {}),
        ...(dto.frequency !== undefined ? { frequency: dto.frequency as CampaignFrequency } : {}),
        startsAt: nextStartsAt,
        endsAt: nextEndsAt,
        ...(dto.targetCountries !== undefined ? { targetCountries: dto.targetCountries } : {}),
        ...(dto.targetGenders !== undefined ? { targetGenders: dto.targetGenders } : {}),
        ...(dto.targetTiers !== undefined ? { targetTiers: dto.targetTiers } : {}),
        imageObjectKey: nextImageObjectKey,
      },
      include: {
        createdByAdmin: {
          select: { id: true, fullName: true, email: true },
        },
      },
    });

    if (oldKeyToDelete) {
      await this.storage.deleteObject(this.storage.bucketPublicBlurred, oldKeyToDelete);
    }

    await this.audit.log({
      adminUserId: admin.adminId,
      action: 'ADMIN_CAMPAIGN_UPDATED',
      targetType: 'in_app_campaign',
      targetId: updated.id,
      metadata: {
        status: updated.status,
        type: updated.type,
        themeCode: updated.themeCode,
        imageUpdated: Boolean(file),
        imageRemoved: Boolean(dto.removeImage),
      },
      ipAddress,
    });

    const statsMap = await this.computeStatsByCampaignIds([updated.id]);
    return this.serializeAdminCampaign(
      updated,
      statsMap.get(updated.id) ?? {
        viewsCount: 0,
        uniqueUsersCount: 0,
        clicksCount: 0,
        dismissalsCount: 0,
        ctrPct: 0,
      }
    );
  }

  async deleteCampaign(admin: AuthenticatedAdmin, campaignId: string, ipAddress?: string) {
    const existing = await this.prisma.inAppCampaign.findUnique({
      where: { id: campaignId },
    });

    if (!existing) {
      throw new NotFoundException({
        statusCode: 404,
        error: 'CAMPAIGN_NOT_FOUND',
        message: {
          ar: 'الحملة غير موجودة.',
          en: 'Campaign not found.',
        },
      });
    }

    await this.prisma.inAppCampaign.delete({
      where: { id: campaignId },
    });

    if (existing.imageObjectKey) {
      await this.storage.deleteObject(this.storage.bucketPublicBlurred, existing.imageObjectKey);
    }

    await this.audit.log({
      adminUserId: admin.adminId,
      action: 'ADMIN_CAMPAIGN_DELETED',
      targetType: 'in_app_campaign',
      targetId: campaignId,
      metadata: {
        type: existing.type,
        titleAr: existing.titleAr,
      },
      ipAddress,
    });

    return { deleted: true, id: campaignId };
  }
}
