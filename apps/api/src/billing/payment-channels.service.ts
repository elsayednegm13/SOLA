import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AdminAuditService } from '../admin-auth/admin-audit.service';
import { AuthenticatedAdmin } from '../admin-auth/guards/admin-jwt.guard';
import { PrismaService } from '../prisma/prisma.service';
import {
  AdminPaymentChannelsQueryDto,
  CreatePaymentChannelDto,
  UpdatePaymentChannelDto,
} from './dto/billing.dto';

@Injectable()
export class PaymentChannelsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly adminAudit: AdminAuditService
  ) {}

  async listAdminChannels(query: AdminPaymentChannelsQueryDto) {
    const channels = await this.prisma.paymentChannel.findMany({
      where: {
        ...(query.countryCode ? { countryCode: query.countryCode } : {}),
        ...(query.type ? { type: query.type } : {}),
        ...(!query.includeInactive ? { isActive: true } : {}),
      },
      orderBy: [{ countryCode: 'asc' }, { sortOrder: 'asc' }, { createdAt: 'asc' }],
    });

    return { channels };
  }

  async createChannel(
    admin: AuthenticatedAdmin,
    dto: CreatePaymentChannelDto,
    ipAddress?: string
  ) {
    try {
      const created = await this.prisma.paymentChannel.create({
        data: {
          countryCode: dto.countryCode,
          code: dto.code,
          nameAr: dto.nameAr,
          nameEn: dto.nameEn,
          subtitleAr: dto.subtitleAr ?? null,
          subtitleEn: dto.subtitleEn ?? null,
          type: dto.type,
          provider: dto.provider,
          accountTitle: dto.accountTitle ?? null,
          accountIdentifier: dto.accountIdentifier ?? null,
          instructionsAr: dto.instructionsAr ?? null,
          instructionsEn: dto.instructionsEn ?? null,
          requiresReceipt: dto.requiresReceipt ?? true,
          requiresReference: dto.requiresReference ?? true,
          showOnWeb: dto.showOnWeb ?? true,
          showOnAndroid: dto.showOnAndroid ?? false,
          showOnIos: dto.showOnIos ?? false,
          sortOrder: dto.sortOrder ?? 50,
          isActive: dto.isActive ?? true,
        },
      });

      await this.adminAudit.log({
        adminUserId: admin.adminId,
        action: 'PAYMENT_CHANNEL_CREATED',
        targetType: 'payment_channel',
        targetId: created.id,
        metadata: {
          code: created.code,
          countryCode: created.countryCode,
          type: created.type,
          provider: created.provider,
          showOnWeb: created.showOnWeb,
          showOnAndroid: created.showOnAndroid,
          showOnIos: created.showOnIos,
        },
        ipAddress: ipAddress ?? null,
      });

      return created;
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException(`Payment channel with code "${dto.code}" already exists.`);
      }
      throw error;
    }
  }

  async updateChannel(
    admin: AuthenticatedAdmin,
    channelId: string,
    dto: UpdatePaymentChannelDto,
    ipAddress?: string
  ) {
    const existing = await this.prisma.paymentChannel.findUnique({ where: { id: channelId } });
    if (!existing) {
      throw new NotFoundException('Payment channel not found.');
    }

    const updated = await this.prisma.paymentChannel.update({
      where: { id: channelId },
      data: {
        ...(dto.nameAr !== undefined ? { nameAr: dto.nameAr } : {}),
        ...(dto.nameEn !== undefined ? { nameEn: dto.nameEn } : {}),
        ...(dto.subtitleAr !== undefined ? { subtitleAr: dto.subtitleAr } : {}),
        ...(dto.subtitleEn !== undefined ? { subtitleEn: dto.subtitleEn } : {}),
        ...(dto.accountTitle !== undefined ? { accountTitle: dto.accountTitle } : {}),
        ...(dto.accountIdentifier !== undefined ? { accountIdentifier: dto.accountIdentifier } : {}),
        ...(dto.instructionsAr !== undefined ? { instructionsAr: dto.instructionsAr } : {}),
        ...(dto.instructionsEn !== undefined ? { instructionsEn: dto.instructionsEn } : {}),
        ...(dto.requiresReceipt !== undefined ? { requiresReceipt: dto.requiresReceipt } : {}),
        ...(dto.requiresReference !== undefined ? { requiresReference: dto.requiresReference } : {}),
        ...(dto.showOnWeb !== undefined ? { showOnWeb: dto.showOnWeb } : {}),
        ...(dto.showOnAndroid !== undefined ? { showOnAndroid: dto.showOnAndroid } : {}),
        ...(dto.showOnIos !== undefined ? { showOnIos: dto.showOnIos } : {}),
        ...(dto.sortOrder !== undefined ? { sortOrder: dto.sortOrder } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      },
    });

    await this.adminAudit.log({
      adminUserId: admin.adminId,
      action: 'PAYMENT_CHANNEL_UPDATED',
      targetType: 'payment_channel',
      targetId: updated.id,
      metadata: {
        code: updated.code,
        isActive: updated.isActive,
        showOnWeb: updated.showOnWeb,
        showOnAndroid: updated.showOnAndroid,
        showOnIos: updated.showOnIos,
        sortOrder: updated.sortOrder,
      },
      ipAddress: ipAddress ?? null,
    });

    return updated;
  }

  async deleteChannel(admin: AuthenticatedAdmin, channelId: string, ipAddress?: string) {
    const existing = await this.prisma.paymentChannel.findUnique({ where: { id: channelId } });
    if (!existing) {
      throw new NotFoundException('Payment channel not found.');
    }

    const linkedCount = await this.prisma.manualPaymentRequest.count({
      where: { channelId },
    });

    if (linkedCount > 0) {
      const deactivated = await this.prisma.paymentChannel.update({
        where: { id: channelId },
        data: { isActive: false },
      });

      await this.adminAudit.log({
        adminUserId: admin.adminId,
        action: 'PAYMENT_CHANNEL_DEACTIVATED',
        targetType: 'payment_channel',
        targetId: channelId,
        metadata: { code: existing.code, linkedManualRequests: linkedCount },
        ipAddress: ipAddress ?? null,
      });

      return { deleted: false, softDeactivated: true, channel: deactivated };
    }

    await this.prisma.paymentChannel.delete({ where: { id: channelId } });

    await this.adminAudit.log({
      adminUserId: admin.adminId,
      action: 'PAYMENT_CHANNEL_DELETED',
      targetType: 'payment_channel',
      targetId: channelId,
      metadata: { code: existing.code, countryCode: existing.countryCode },
      ipAddress: ipAddress ?? null,
    });

    return { deleted: true, softDeactivated: false, channelId };
  }
}
