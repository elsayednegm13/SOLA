import { BadRequestException, Injectable } from '@nestjs/common';
import { IntegrationConfig, Prisma } from '@prisma/client';
import type { IntegrationMode, IntegrationProviderCode } from '@sola/shared';
import { AdminAuditService } from '../admin-auth/admin-audit.service';
import { AuthenticatedAdmin } from '../admin-auth/guards/admin-jwt.guard';
import { CryptoService } from '../common/crypto/crypto.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  UpdateResendIntegrationDto,
  UpdateWhatsappIntegrationDto,
} from './dto/integrations.dto';

export interface WhatsappPublicConfig {
  phoneNumberId: string;
  businessAccountId: string;
  templateName: string;
  templateLanguage: string;
  apiVersion: string;
  resendCooldownSec: number;
  maxPerPhonePerHour: number;
  maxPerPhonePerDay: number;
  maxPerDevicePerDay: number;
  globalHourlyCap: number;
}

export interface ResendPublicConfig {
  fromName: string;
  fromEmail: string;
  replyToEmail: string;
}

export interface WhatsappRuntimeConfig {
  mode: IntegrationMode;
  enabled: boolean;
  accessToken: string | null;
  publicConfig: WhatsappPublicConfig;
}

export interface ResendRuntimeConfig {
  mode: IntegrationMode;
  enabled: boolean;
  apiKey: string | null;
  publicConfig: ResendPublicConfig;
}

const DEFAULT_WHATSAPP_PUBLIC_CONFIG: WhatsappPublicConfig = {
  phoneNumberId: '',
  businessAccountId: '',
  templateName: 'sola_otp_auth',
  templateLanguage: 'ar',
  apiVersion: 'v21.0',
  resendCooldownSec: 60,
  maxPerPhonePerHour: 4,
  maxPerPhonePerDay: 6,
  maxPerDevicePerDay: 12,
  globalHourlyCap: 500,
};

const DEFAULT_RESEND_PUBLIC_CONFIG: ResendPublicConfig = {
  fromName: 'Sola Console',
  fromEmail: '',
  replyToEmail: '',
};

function buildSecretHint(secret: string): string {
  const trimmed = secret.trim();
  if (trimmed.length <= 4) return '••••';
  return `••••${trimmed.slice(-4)}`;
}

function asRecord(val: unknown): Record<string, unknown> {
  if (val && typeof val === 'object' && !Array.isArray(val)) {
    return val as Record<string, unknown>;
  }
  return {};
}

function parseWhatsappPublicConfig(raw: unknown): WhatsappPublicConfig {
  const obj = asRecord(raw);
  return {
    phoneNumberId:
      typeof obj.phoneNumberId === 'string'
        ? obj.phoneNumberId
        : DEFAULT_WHATSAPP_PUBLIC_CONFIG.phoneNumberId,
    businessAccountId:
      typeof obj.businessAccountId === 'string'
        ? obj.businessAccountId
        : DEFAULT_WHATSAPP_PUBLIC_CONFIG.businessAccountId,
    templateName:
      typeof obj.templateName === 'string' && obj.templateName.trim().length > 0
        ? obj.templateName
        : DEFAULT_WHATSAPP_PUBLIC_CONFIG.templateName,
    templateLanguage:
      typeof obj.templateLanguage === 'string' && obj.templateLanguage.trim().length > 0
        ? obj.templateLanguage
        : DEFAULT_WHATSAPP_PUBLIC_CONFIG.templateLanguage,
    apiVersion:
      typeof obj.apiVersion === 'string' && /^v\d+\.\d+$/.test(obj.apiVersion)
        ? obj.apiVersion
        : DEFAULT_WHATSAPP_PUBLIC_CONFIG.apiVersion,
    resendCooldownSec:
      typeof obj.resendCooldownSec === 'number' && Number.isFinite(obj.resendCooldownSec)
        ? obj.resendCooldownSec
        : DEFAULT_WHATSAPP_PUBLIC_CONFIG.resendCooldownSec,
    maxPerPhonePerHour:
      typeof obj.maxPerPhonePerHour === 'number' && obj.maxPerPhonePerHour > 0
        ? obj.maxPerPhonePerHour
        : DEFAULT_WHATSAPP_PUBLIC_CONFIG.maxPerPhonePerHour,
    maxPerPhonePerDay:
      typeof obj.maxPerPhonePerDay === 'number' && obj.maxPerPhonePerDay > 0
        ? obj.maxPerPhonePerDay
        : DEFAULT_WHATSAPP_PUBLIC_CONFIG.maxPerPhonePerDay,
    maxPerDevicePerDay:
      typeof obj.maxPerDevicePerDay === 'number' && obj.maxPerDevicePerDay > 0
        ? obj.maxPerDevicePerDay
        : DEFAULT_WHATSAPP_PUBLIC_CONFIG.maxPerDevicePerDay,
    globalHourlyCap:
      typeof obj.globalHourlyCap === 'number' && obj.globalHourlyCap > 0
        ? obj.globalHourlyCap
        : DEFAULT_WHATSAPP_PUBLIC_CONFIG.globalHourlyCap,
  };
}

function parseResendPublicConfig(raw: unknown): ResendPublicConfig {
  const obj = asRecord(raw);
  return {
    fromName:
      typeof obj.fromName === 'string' && obj.fromName.trim().length > 0
        ? obj.fromName
        : DEFAULT_RESEND_PUBLIC_CONFIG.fromName,
    fromEmail:
      typeof obj.fromEmail === 'string'
        ? obj.fromEmail
        : DEFAULT_RESEND_PUBLIC_CONFIG.fromEmail,
    replyToEmail:
      typeof obj.replyToEmail === 'string'
        ? obj.replyToEmail
        : DEFAULT_RESEND_PUBLIC_CONFIG.replyToEmail,
  };
}

@Injectable()
export class IntegrationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cryptoService: CryptoService,
    private readonly adminAudit: AdminAuditService
  ) {}

  private decryptSecretsJson(encryptedSecrets: string | null | undefined): Record<string, string> {
    if (!encryptedSecrets) return {};
    try {
      const plain = this.cryptoService.decrypt(encryptedSecrets);
      const parsed = JSON.parse(plain) as Record<string, unknown>;
      const out: Record<string, string> = {};
      for (const [k, v] of Object.entries(parsed)) {
        if (typeof v === 'string') out[k] = v;
      }
      return out;
    } catch {
      return {};
    }
  }

  private serializeIntegration(
    provider: IntegrationProviderCode,
    row: IntegrationConfig | null
  ) {
    const publicConfig =
      provider === 'whatsapp_cloud'
        ? parseWhatsappPublicConfig(row?.publicConfigJson)
        : parseResendPublicConfig(row?.publicConfigJson);

    return {
      provider,
      mode: (row?.mode === 'live' ? 'live' : 'sandbox') as IntegrationMode,
      enabled: Boolean(row?.enabled),
      hasSecret: Boolean(row?.encryptedSecrets),
      secretHint: row?.secretHint ?? null,
      publicConfig,
      sentSuccessCount: row?.sentSuccessCount ?? 0,
      sentFailureCount: row?.sentFailureCount ?? 0,
      lastTestedAt: row?.lastTestedAt ?? null,
      lastErrorMessage: row?.lastErrorMessage ?? null,
      updatedByAdminId: row?.updatedByAdminId ?? null,
      updatedAt: row?.updatedAt ?? null,
    };
  }

  async getWhatsappRuntimeConfig(): Promise<WhatsappRuntimeConfig> {
    const row = await this.prisma.integrationConfig.findUnique({
      where: { provider: 'whatsapp_cloud' },
    });
    const secrets = this.decryptSecretsJson(row?.encryptedSecrets);
    return {
      mode: row?.mode === 'live' ? 'live' : 'sandbox',
      enabled: Boolean(row?.enabled),
      accessToken: secrets.accessToken ?? null,
      publicConfig: parseWhatsappPublicConfig(row?.publicConfigJson),
    };
  }

  async getResendRuntimeConfig(): Promise<ResendRuntimeConfig> {
    const row = await this.prisma.integrationConfig.findUnique({
      where: { provider: 'resend_email' },
    });
    const secrets = this.decryptSecretsJson(row?.encryptedSecrets);
    return {
      mode: row?.mode === 'live' ? 'live' : 'sandbox',
      enabled: Boolean(row?.enabled),
      apiKey: secrets.apiKey ?? null,
      publicConfig: parseResendPublicConfig(row?.publicConfigJson),
    };
  }

  async getAdminIntegrations() {
    const rows = await this.prisma.integrationConfig.findMany({
      where: { provider: { in: ['whatsapp_cloud', 'resend_email'] } },
    });
    const byProvider = new Map(rows.map((r) => [r.provider, r]));

    return {
      whatsapp: this.serializeIntegration(
        'whatsapp_cloud',
        byProvider.get('whatsapp_cloud') ?? null
      ),
      resend: this.serializeIntegration(
        'resend_email',
        byProvider.get('resend_email') ?? null
      ),
    };
  }

  async updateWhatsappIntegration(
    admin: AuthenticatedAdmin,
    dto: UpdateWhatsappIntegrationDto,
    ipAddress?: string
  ) {
    const existing = await this.prisma.integrationConfig.findUnique({
      where: { provider: 'whatsapp_cloud' },
    });

    const currentPublic = parseWhatsappPublicConfig(existing?.publicConfigJson);
    const nextPublic: WhatsappPublicConfig = {
      phoneNumberId:
        dto.phoneNumberId !== undefined ? dto.phoneNumberId.trim() : currentPublic.phoneNumberId,
      businessAccountId:
        dto.businessAccountId !== undefined
          ? dto.businessAccountId.trim()
          : currentPublic.businessAccountId,
      templateName:
        dto.templateName !== undefined ? dto.templateName.trim() : currentPublic.templateName,
      templateLanguage:
        dto.templateLanguage !== undefined
          ? dto.templateLanguage.trim()
          : currentPublic.templateLanguage,
      apiVersion: dto.apiVersion !== undefined ? dto.apiVersion.trim() : currentPublic.apiVersion,
      resendCooldownSec:
        dto.resendCooldownSec !== undefined
          ? dto.resendCooldownSec
          : currentPublic.resendCooldownSec,
      maxPerPhonePerHour:
        dto.maxPerPhonePerHour !== undefined
          ? dto.maxPerPhonePerHour
          : currentPublic.maxPerPhonePerHour,
      maxPerPhonePerDay:
        dto.maxPerPhonePerDay !== undefined
          ? dto.maxPerPhonePerDay
          : currentPublic.maxPerPhonePerDay,
      maxPerDevicePerDay:
        dto.maxPerDevicePerDay !== undefined
          ? dto.maxPerDevicePerDay
          : currentPublic.maxPerDevicePerDay,
      globalHourlyCap:
        dto.globalHourlyCap !== undefined ? dto.globalHourlyCap : currentPublic.globalHourlyCap,
    };

    const nextMode: IntegrationMode =
      dto.mode ?? (existing?.mode === 'live' ? 'live' : 'sandbox');
    const nextEnabled = dto.enabled ?? existing?.enabled ?? false;

    const incomingSecret = dto.accessToken?.trim();
    const encryptedSecrets = incomingSecret
      ? this.cryptoService.encrypt(JSON.stringify({ accessToken: incomingSecret }))
      : (existing?.encryptedSecrets ?? null);
    const secretHint = incomingSecret
      ? buildSecretHint(incomingSecret)
      : (existing?.secretHint ?? null);

    if (nextMode === 'live' && nextEnabled) {
      if (!encryptedSecrets || !nextPublic.phoneNumberId || !nextPublic.templateName) {
        throw new BadRequestException({
          statusCode: 400,
          error: 'INTEGRATION_INCOMPLETE_FOR_LIVE',
          message: {
            ar: 'لتفعيل واتساب في وضع الإنتاج الفعلي يجب إدخال Access Token ومعرّف رقم الهاتف (Phone Number ID) واسم القالب.',
            en: 'Live WhatsApp mode requires an access token, phoneNumberId, and templateName.',
          },
        });
      }
    }

    const updated = await this.prisma.integrationConfig.upsert({
      where: { provider: 'whatsapp_cloud' },
      update: {
        mode: nextMode,
        enabled: nextEnabled,
        encryptedSecrets,
        secretHint,
        publicConfigJson: nextPublic as unknown as Prisma.InputJsonValue,
        updatedByAdminId: admin.adminId,
      },
      create: {
        provider: 'whatsapp_cloud',
        mode: nextMode,
        enabled: nextEnabled,
        encryptedSecrets,
        secretHint,
        publicConfigJson: nextPublic as unknown as Prisma.InputJsonValue,
        updatedByAdminId: admin.adminId,
      },
    });

    await this.adminAudit.log({
      adminUserId: admin.adminId,
      action: 'ADMIN_INTEGRATION_UPDATED',
      targetType: 'integration_config',
      targetId: 'whatsapp_cloud',
      metadata: {
        provider: 'whatsapp_cloud',
        mode: nextMode,
        enabled: nextEnabled,
        secretRotated: Boolean(incomingSecret),
        phoneNumberId: nextPublic.phoneNumberId,
        templateName: nextPublic.templateName,
        globalHourlyCap: nextPublic.globalHourlyCap,
      },
      ipAddress: ipAddress ?? null,
    });

    return {
      integration: this.serializeIntegration('whatsapp_cloud', updated),
    };
  }

  async updateResendIntegration(
    admin: AuthenticatedAdmin,
    dto: UpdateResendIntegrationDto,
    ipAddress?: string
  ) {
    const existing = await this.prisma.integrationConfig.findUnique({
      where: { provider: 'resend_email' },
    });

    const currentPublic = parseResendPublicConfig(existing?.publicConfigJson);
    const nextPublic: ResendPublicConfig = {
      fromName: dto.fromName !== undefined ? dto.fromName.trim() : currentPublic.fromName,
      fromEmail: dto.fromEmail !== undefined ? dto.fromEmail.trim() : currentPublic.fromEmail,
      replyToEmail:
        dto.replyToEmail !== undefined ? dto.replyToEmail.trim() : currentPublic.replyToEmail,
    };

    const nextMode: IntegrationMode =
      dto.mode ?? (existing?.mode === 'live' ? 'live' : 'sandbox');
    const nextEnabled = dto.enabled ?? existing?.enabled ?? false;

    const incomingSecret = dto.apiKey?.trim();
    const encryptedSecrets = incomingSecret
      ? this.cryptoService.encrypt(JSON.stringify({ apiKey: incomingSecret }))
      : (existing?.encryptedSecrets ?? null);
    const secretHint = incomingSecret
      ? buildSecretHint(incomingSecret)
      : (existing?.secretHint ?? null);

    if (nextMode === 'live' && nextEnabled) {
      if (!encryptedSecrets || !nextPublic.fromEmail) {
        throw new BadRequestException({
          statusCode: 400,
          error: 'INTEGRATION_INCOMPLETE_FOR_LIVE',
          message: {
            ar: 'لتفعيل Resend في وضع الإنتاج الفعلي يجب إدخال مفتاح API وبريد المرسل (From Email).',
            en: 'Live Resend mode requires an API key and a valid fromEmail.',
          },
        });
      }
    }

    const updated = await this.prisma.integrationConfig.upsert({
      where: { provider: 'resend_email' },
      update: {
        mode: nextMode,
        enabled: nextEnabled,
        encryptedSecrets,
        secretHint,
        publicConfigJson: nextPublic as unknown as Prisma.InputJsonValue,
        updatedByAdminId: admin.adminId,
      },
      create: {
        provider: 'resend_email',
        mode: nextMode,
        enabled: nextEnabled,
        encryptedSecrets,
        secretHint,
        publicConfigJson: nextPublic as unknown as Prisma.InputJsonValue,
        updatedByAdminId: admin.adminId,
      },
    });

    await this.adminAudit.log({
      adminUserId: admin.adminId,
      action: 'ADMIN_INTEGRATION_UPDATED',
      targetType: 'integration_config',
      targetId: 'resend_email',
      metadata: {
        provider: 'resend_email',
        mode: nextMode,
        enabled: nextEnabled,
        secretRotated: Boolean(incomingSecret),
        fromEmail: nextPublic.fromEmail,
        fromName: nextPublic.fromName,
      },
      ipAddress: ipAddress ?? null,
    });

    return {
      integration: this.serializeIntegration('resend_email', updated),
    };
  }

  async recordDeliveryResult(
    provider: IntegrationProviderCode,
    success: boolean,
    errorMessage?: string | null,
    isTest = false
  ): Promise<void> {
    const now = new Date();
    const safeErr = success
      ? null
      : (errorMessage || 'Provider delivery failed.').slice(0, 500);

    await this.prisma.integrationConfig.upsert({
      where: { provider },
      update: {
        ...(success
          ? { sentSuccessCount: { increment: 1 }, lastErrorMessage: null }
          : { sentFailureCount: { increment: 1 }, lastErrorMessage: safeErr }),
        ...(isTest ? { lastTestedAt: now } : {}),
      },
      create: {
        provider,
        mode: 'sandbox',
        enabled: false,
        publicConfigJson: (provider === 'whatsapp_cloud'
          ? DEFAULT_WHATSAPP_PUBLIC_CONFIG
          : DEFAULT_RESEND_PUBLIC_CONFIG) as unknown as Prisma.InputJsonValue,
        sentSuccessCount: success ? 1 : 0,
        sentFailureCount: success ? 0 : 1,
        lastErrorMessage: safeErr,
        lastTestedAt: isTest ? now : null,
      },
    });
  }
}
