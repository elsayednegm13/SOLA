import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { CountryCode, Prisma } from '@prisma/client';
import { AdminAuditService } from '../admin-auth/admin-audit.service';
import { AuthenticatedAdmin } from '../admin-auth/guards/admin-jwt.guard';
import { PrismaService } from '../prisma/prisma.service';
import {
  AdminTransactionsQueryDto,
  CreatePromoCodeDto,
  UpdateCountryPricingDto,
  UpdatePromoCodeDto,
} from './dto/admin-operations.dto';

@Injectable()
export class AdminFinanceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly adminAudit: AdminAuditService
  ) {}

  async listPricing() {
    const rows = await this.prisma.countryPricing.findMany({
      orderBy: { countryCode: 'asc' },
    });

    return {
      pricing: rows.map((cp) => ({
        countryCode: cp.countryCode,
        currencyCode: cp.currencyCode,
        currencySymbolAr: cp.currencySymbolAr,
        currencySymbolEn: cp.currencySymbolEn,
        goldMonthlyPrice: Number(cp.goldMonthlyPrice),
        goldSixMonthsPrice: Number(cp.goldSixMonthsPrice),
        diamondMonthlyPrice: Number(cp.diamondMonthlyPrice),
        appleGoldMonthlyProductId: cp.appleGoldMonthlyProductId,
        appleGoldSixMonthsProductId: cp.appleGoldSixMonthsProductId,
        appleDiamondMonthlyProductId: cp.appleDiamondMonthlyProductId,
        googleGoldMonthlyProductId: cp.googleGoldMonthlyProductId,
        googleGoldSixMonthsProductId: cp.googleGoldSixMonthsProductId,
        googleDiamondMonthlyProductId: cp.googleDiamondMonthlyProductId,
        enabledWebGateways: cp.enabledWebGateways,
        isActive: cp.isActive,
      })),
    };
  }

  async updatePricing(
    admin: AuthenticatedAdmin,
    countryCode: CountryCode,
    dto: UpdateCountryPricingDto,
    ipAddress?: string
  ) {
    const existing = await this.prisma.countryPricing.findUnique({ where: { countryCode } });
    if (!existing) throw new NotFoundException(`Pricing for ${countryCode} not found.`);

    const updated = await this.prisma.countryPricing.update({
      where: { countryCode },
      data: {
        ...(dto.goldMonthlyPrice !== undefined ? { goldMonthlyPrice: dto.goldMonthlyPrice } : {}),
        ...(dto.goldSixMonthsPrice !== undefined
          ? { goldSixMonthsPrice: dto.goldSixMonthsPrice }
          : {}),
        ...(dto.diamondMonthlyPrice !== undefined
          ? { diamondMonthlyPrice: dto.diamondMonthlyPrice }
          : {}),
        ...(dto.appleGoldMonthlyProductId !== undefined
          ? { appleGoldMonthlyProductId: dto.appleGoldMonthlyProductId }
          : {}),
        ...(dto.appleGoldSixMonthsProductId !== undefined
          ? { appleGoldSixMonthsProductId: dto.appleGoldSixMonthsProductId }
          : {}),
        ...(dto.appleDiamondMonthlyProductId !== undefined
          ? { appleDiamondMonthlyProductId: dto.appleDiamondMonthlyProductId }
          : {}),
        ...(dto.googleGoldMonthlyProductId !== undefined
          ? { googleGoldMonthlyProductId: dto.googleGoldMonthlyProductId }
          : {}),
        ...(dto.googleGoldSixMonthsProductId !== undefined
          ? { googleGoldSixMonthsProductId: dto.googleGoldSixMonthsProductId }
          : {}),
        ...(dto.googleDiamondMonthlyProductId !== undefined
          ? { googleDiamondMonthlyProductId: dto.googleDiamondMonthlyProductId }
          : {}),
        ...(dto.enabledWebGateways !== undefined
          ? { enabledWebGateways: dto.enabledWebGateways as Prisma.InputJsonValue }
          : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      },
    });

    await this.adminAudit.log({
      adminUserId: admin.adminId,
      action: 'PRICING_UPDATED',
      targetType: 'country_pricing',
      targetId: countryCode,
      metadata: {
        goldMonthlyPrice: Number(updated.goldMonthlyPrice),
        goldSixMonthsPrice: Number(updated.goldSixMonthsPrice),
        diamondMonthlyPrice: Number(updated.diamondMonthlyPrice),
        isActive: updated.isActive,
      },
      ipAddress: ipAddress ?? null,
    });

    return {
      countryCode: updated.countryCode,
      currencyCode: updated.currencyCode,
      goldMonthlyPrice: Number(updated.goldMonthlyPrice),
      goldSixMonthsPrice: Number(updated.goldSixMonthsPrice),
      diamondMonthlyPrice: Number(updated.diamondMonthlyPrice),
      enabledWebGateways: updated.enabledWebGateways,
      isActive: updated.isActive,
    };
  }

  async listPromoCodes() {
    const promoCodes = await this.prisma.promoCode.findMany({
      orderBy: [{ isActive: 'desc' }, { code: 'asc' }],
    });
    return { promoCodes };
  }

  async createPromoCode(
    admin: AuthenticatedAdmin,
    dto: CreatePromoCodeDto,
    ipAddress?: string
  ) {
    try {
      const created = await this.prisma.promoCode.create({
        data: {
          code: dto.code,
          discountPercent: dto.discountPercent,
          maxUses: dto.maxUses ?? null,
          expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : null,
          isActive: dto.isActive ?? true,
        },
      });

      await this.adminAudit.log({
        adminUserId: admin.adminId,
        action: 'PROMO_CODE_CREATED',
        targetType: 'promo_code',
        targetId: created.id,
        metadata: { code: created.code, discountPercent: created.discountPercent },
        ipAddress: ipAddress ?? null,
      });

      return created;
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException(`Promo code "${dto.code}" already exists.`);
      }
      throw error;
    }
  }

  async updatePromoCode(
    admin: AuthenticatedAdmin,
    id: string,
    dto: UpdatePromoCodeDto,
    ipAddress?: string
  ) {
    const existing = await this.prisma.promoCode.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Promo code not found.');

    const updated = await this.prisma.promoCode.update({
      where: { id },
      data: {
        ...(dto.discountPercent !== undefined ? { discountPercent: dto.discountPercent } : {}),
        ...(dto.maxUses !== undefined ? { maxUses: dto.maxUses } : {}),
        ...(dto.expiresAt !== undefined
          ? { expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : null }
          : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      },
    });

    await this.adminAudit.log({
      adminUserId: admin.adminId,
      action: 'PROMO_CODE_UPDATED',
      targetType: 'promo_code',
      targetId: updated.id,
      metadata: {
        code: updated.code,
        discountPercent: updated.discountPercent,
        isActive: updated.isActive,
      },
      ipAddress: ipAddress ?? null,
    });

    return updated;
  }

  async listTransactions(query: AdminTransactionsQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const where: Prisma.PaymentTransactionWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.countryCode ? { countryCode: query.countryCode } : {}),
      ...(query.provider ? { provider: query.provider } : {}),
    };

    const [total, rows] = await Promise.all([
      this.prisma.paymentTransaction.count({ where }),
      this.prisma.paymentTransaction.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          user: {
            select: {
              id: true,
              gender: true,
              countryCode: true,
              profile: { select: { firstName: true } },
            },
          },
        },
      }),
    ]);

    return {
      page,
      limit,
      total,
      items: rows.map((t) => ({
        id: t.id,
        userId: t.userId,
        subscriptionId: t.subscriptionId,
        provider: t.provider,
        countryCode: t.countryCode,
        currencyCode: t.currencyCode,
        amount: Number(t.amount),
        discountAmount: Number(t.discountAmount),
        promoCode: t.promoCode,
        status: t.status,
        externalRef: t.externalRef,
        createdAt: t.createdAt,
        user: {
          id: t.user.id,
          gender: t.user.gender,
          countryCode: t.user.countryCode,
          firstName: t.user.profile?.firstName ?? null,
        },
      })),
    };
  }
}
