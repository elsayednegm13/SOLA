import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import {
  CooldownIdentifierType,
  CooldownReason,
  CountryCode as PrismaCountryCode,
  DevicePlatform,
  FlaggedContentSource,
  UserStatus,
} from '@prisma/client';
import {
  BUSINESS_RULES,
  findGovernorateByCityCode,
  isCityInGovernorate,
} from '@sola/shared';
import * as crypto from 'node:crypto';
import { ArabicContentFilterService } from '../common/content-filter/arabic-content-filter.service';
import { CryptoService } from '../common/crypto/crypto.service';
import { EntitlementsService } from '../common/entitlements/entitlements.service';
import { RedisService } from '../common/redis/redis.service';
import { calculateProfileCompletionPct } from '../common/utils/profile-completion.util';
import { IntegrationsService } from '../integrations/integrations.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  CompleteOnboardingDto,
  DeleteAccountDto,
  LogoutDto,
  RefreshTokenDto,
  RequestOtpDto,
  VerifyOtpDto,
} from './dto/auth.dto';
import { SMS_PROVIDER, SmsProvider } from './sms/sms-provider.interface';
import { normalizePhoneToE164 } from './utils/phone-normalizer.util';

interface StoredOtpRecord {
  hash: string;
  attempts: number;
}

interface RefreshJwtPayload {
  sub: string;
  jti: string;
  familyId: string;
  type: 'user_refresh';
}

const OTP_RATE_LIMIT_WINDOW_SECONDS = 600; // 10 minutes
const OTP_MAX_REQUESTS_PER_PHONE = 3;
const OTP_MAX_REQUESTS_PER_IP = 10;
const ACCESS_TOKEN_TTL_SECONDS = 15 * 60; // 15 minutes
const REFRESH_TOKEN_TTL_DAYS = 30;

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly cryptoService: CryptoService,
    private readonly contentFilter: ArabicContentFilterService,
    private readonly entitlements: EntitlementsService,
    private readonly jwtService: JwtService,
    private readonly integrationsService: IntegrationsService,
    @Inject(SMS_PROVIDER) private readonly smsProvider: SmsProvider
  ) {}

  private get accessSecret(): string {
    const secret = process.env.JWT_ACCESS_SECRET;
    if (!secret) throw new Error('JWT_ACCESS_SECRET is not configured.');
    return secret;
  }

  private get refreshSecret(): string {
    const secret = process.env.JWT_REFRESH_SECRET;
    if (!secret) throw new Error('JWT_REFRESH_SECRET is not configured.');
    return secret;
  }

  private async assertNotInCooldown(phoneHash: string, deviceHash?: string): Promise<void> {
    const hashes = deviceHash ? [phoneHash, deviceHash] : [phoneHash];
    const now = new Date();
    const entries = await this.prisma.cooldownRegistry.findMany({
      where: { identifierHash: { in: hashes } },
    });

    for (const entry of entries) {
      if (entry.reason === CooldownReason.permanent_ban || entry.expiresAt === null) {
        throw new ForbiddenException({
          statusCode: 403,
          error: 'ACCOUNT_PERMANENTLY_BANNED',
          message: {
            ar: 'تعذّر التسجيل بهذا الرقم أو الجهاز لوجود حظر دائم.',
            en: 'Registration is blocked for this phone number or device.',
          },
        });
      }
      if (entry.expiresAt > now) {
        throw new ForbiddenException({
          statusCode: 403,
          error: 'COOLDOWN_ACTIVE',
          retryAfter: entry.expiresAt.toISOString(),
          message: {
            ar: 'لا يمكن إعادة التسجيل فوراً بعد حذف الحساب. يرجى المحاولة بعد انتهاء فترة التهدئة (7 أيام).',
            en: 'Re-registration is temporarily restricted following account deletion (7-day cooldown).',
          },
        });
      }
    }
  }

  private generateReferralCode(): string {
    const randomPart = crypto.randomBytes(4).toString('hex').toUpperCase().slice(0, 6);
    return `SOLA${randomPart}`;
  }

  async requestOtp(dto: RequestOtpDto, clientIp: string) {
    const phoneE164 = normalizePhoneToE164(dto.countryCode, dto.phone);
    const phoneHash = this.cryptoService.hmacHash(phoneE164);
    const deviceHash = dto.deviceId ? this.cryptoService.hmacHash(dto.deviceId) : undefined;

    await this.assertNotInCooldown(phoneHash, deviceHash);

    const waConfig = await this.integrationsService.getWhatsappRuntimeConfig();
    const isLiveWhatsapp = waConfig.enabled && waConfig.mode === 'live';

    // Resend cooldown in live WhatsApp mode to prevent accidental rapid taps
    if (isLiveWhatsapp && waConfig.publicConfig.resendCooldownSec > 0) {
      const cooldownKey = `rl:otp:cooldown:${phoneHash}`;
      const activeCooldown = await this.redis.get(cooldownKey);
      if (activeCooldown) {
        throw new HttpException(
          {
            statusCode: HttpStatus.TOO_MANY_REQUESTS,
            error: 'OTP_RATE_LIMITED',
            message: {
              ar: 'يرجى الانتظار قليلاً قبل إعادة طلب رمز التحقق.',
              en: 'Please wait briefly before requesting another verification code.',
            },
          },
          HttpStatus.TOO_MANY_REQUESTS
        );
      }
    }

    // Rate limit per phoneHash: max 3 requests / 10 min
    const phoneRlKey = `rl:otp:phone:${phoneHash}`;
    const phoneAttempts = await this.redis.incrWithTtl(phoneRlKey, OTP_RATE_LIMIT_WINDOW_SECONDS);
    if (phoneAttempts > OTP_MAX_REQUESTS_PER_PHONE) {
      throw new HttpException(
        {
          statusCode: HttpStatus.TOO_MANY_REQUESTS,
          error: 'OTP_PHONE_RATE_LIMITED',
          message: {
            ar: 'تجاوزت الحد المسموح لطلب رمز التحقق. يرجى الانتظار 10 دقائق ثم المحاولة مجدداً.',
            en: 'Too many OTP requests for this phone number. Please try again in 10 minutes.',
          },
        },
        HttpStatus.TOO_MANY_REQUESTS
      );
    }

    // Rate limit per IP: max 10 requests / 10 min
    const ipHash = this.cryptoService.hmacHash(clientIp || 'unknown');
    const ipRlKey = `rl:otp:ip:${ipHash}`;
    const ipAttempts = await this.redis.incrWithTtl(ipRlKey, OTP_RATE_LIMIT_WINDOW_SECONDS);
    if (ipAttempts > OTP_MAX_REQUESTS_PER_IP) {
      throw new HttpException(
        {
          statusCode: HttpStatus.TOO_MANY_REQUESTS,
          error: 'OTP_IP_RATE_LIMITED',
          message: {
            ar: 'عدد محاولات كبير من نفس الشبكة. يرجى المحاولة لاحقاً.',
            en: 'Too many OTP requests from this network. Please try again later.',
          },
        },
        HttpStatus.TOO_MANY_REQUESTS
      );
    }

    // Anti OTP-pumping: daily cap per phone (default 6/24h)
    const maxPerPhonePerDay = waConfig.publicConfig.maxPerPhonePerDay || 6;
    const phoneDayKey = `rl:otp:phone_day:${phoneHash}`;
    const phoneDayAttempts = await this.redis.incrWithTtl(phoneDayKey, 24 * 60 * 60);
    if (phoneDayAttempts > maxPerPhonePerDay) {
      throw new HttpException(
        {
          statusCode: HttpStatus.TOO_MANY_REQUESTS,
          error: 'OTP_RATE_LIMITED',
          message: {
            ar: 'تم بلوغ الحد اليومي لرموز التحقق لهذا الرقم. يرجى المحاولة غداً.',
            en: 'Daily OTP limit reached for this phone number. Please try again tomorrow.',
          },
        },
        HttpStatus.TOO_MANY_REQUESTS
      );
    }

    // Anti OTP-pumping: daily cap per deviceHash (when deviceId is supplied)
    if (deviceHash) {
      const maxPerDevicePerDay = waConfig.publicConfig.maxPerDevicePerDay || 12;
      const deviceDayKey = `rl:otp:device_day:${deviceHash}`;
      const deviceDayAttempts = await this.redis.incrWithTtl(deviceDayKey, 24 * 60 * 60);
      if (deviceDayAttempts > maxPerDevicePerDay) {
        throw new HttpException(
          {
            statusCode: HttpStatus.TOO_MANY_REQUESTS,
            error: 'OTP_RATE_LIMITED',
            message: {
              ar: 'تم بلوغ الحد اليومي لطلبات التحقق من هذا الجهاز.',
              en: 'Daily OTP request limit reached for this device.',
            },
          },
          HttpStatus.TOO_MANY_REQUESTS
        );
      }
    }

    // Global hourly circuit breaker to prevent WhatsApp billing drain
    const globalHourlyCap = waConfig.publicConfig.globalHourlyCap || 500;
    const nowUtcHour = new Date().toISOString().slice(0, 13); // YYYY-MM-DDTHH
    const globalHourKey = `rl:otp:global_hour:${nowUtcHour}`;
    const globalHourAttempts = await this.redis.incrWithTtl(globalHourKey, 60 * 60);
    if (globalHourAttempts > globalHourlyCap) {
      throw new HttpException(
        {
          statusCode: HttpStatus.TOO_MANY_REQUESTS,
          error: 'OTP_RATE_LIMITED',
          message: {
            ar: 'النظام يشهد ضغطاً عالياً لطلبات التحقق حالياً. يرجى المحاولة بعد قليل.',
            en: 'OTP service is temporarily rate-limited due to high volume. Please retry shortly.',
          },
        },
        HttpStatus.TOO_MANY_REQUESTS
      );
    }

    const ttlSeconds = Number(process.env.OTP_TTL_SECONDS ?? BUSINESS_RULES.OTP_TTL_SECONDS);
    const otpCode = String(crypto.randomInt(100000, 1000000));
    const otpRecord: StoredOtpRecord = {
      hash: this.cryptoService.hmacHash(otpCode),
      attempts: 0,
    };

    await this.redis.set(`otp:${phoneHash}`, JSON.stringify(otpRecord), ttlSeconds);
    const delivery = await this.smsProvider.sendOtp(
      phoneE164,
      otpCode,
      ttlSeconds,
      dto.language ?? 'ar'
    );

    if (isLiveWhatsapp && waConfig.publicConfig.resendCooldownSec > 0) {
      await this.redis.set(
        `rl:otp:cooldown:${phoneHash}`,
        '1',
        waConfig.publicConfig.resendCooldownSec
      );
    }

    // Explicit staging-trial opt-in; NEVER return devOtp when real WhatsApp delivery occurred.
    const allowDevOtp =
      delivery.channel === 'dev' && process.env.ENABLE_DEV_OTP_RESPONSE === 'true';

    return {
      sent: true,
      channel: delivery.channel,
      expiresInSeconds: ttlSeconds,
      ...(allowDevOtp ? { devOtp: otpCode } : {}),
    };
  }

  private async issueTokenPair(
    userId: string,
    deviceHash: string,
    userAgent: string | undefined,
    existingFamilyId?: string
  ): Promise<{ accessToken: string; refreshToken: string; expiresInSeconds: number; tokenId: string; familyId: string }> {
    const familyId = existingFamilyId ?? crypto.randomUUID();
    const tokenId = crypto.randomUUID();
    const expiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000);

    const accessToken = await this.jwtService.signAsync(
      { sub: userId, type: 'user_access', role: 'user' },
      { secret: this.accessSecret, expiresIn: ACCESS_TOKEN_TTL_SECONDS }
    );

    const refreshToken = await this.jwtService.signAsync(
      { sub: userId, jti: tokenId, familyId, type: 'user_refresh' } satisfies RefreshJwtPayload,
      { secret: this.refreshSecret, expiresIn: `${REFRESH_TOKEN_TTL_DAYS}d` }
    );

    await this.prisma.refreshToken.create({
      data: {
        id: tokenId,
        userId,
        tokenHash: this.cryptoService.hmacHash(refreshToken),
        familyId,
        deviceHash,
        userAgent: userAgent?.slice(0, 255),
        expiresAt,
      },
    });

    return {
      accessToken,
      refreshToken,
      expiresInSeconds: ACCESS_TOKEN_TTL_SECONDS,
      tokenId,
      familyId,
    };
  }

  async verifyOtp(dto: VerifyOtpDto, userAgent?: string) {
    const phoneE164 = normalizePhoneToE164(dto.countryCode, dto.phone);
    const phoneHash = this.cryptoService.hmacHash(phoneE164);
    const deviceHash = this.cryptoService.hmacHash(dto.deviceId);

    await this.assertNotInCooldown(phoneHash, deviceHash);

    const otpKey = `otp:${phoneHash}`;
    const raw = await this.redis.get(otpKey);
    if (!raw) {
      throw new UnauthorizedException({
        statusCode: 401,
        error: 'OTP_EXPIRED_OR_INVALID',
        message: {
          ar: 'رمز التحقق منتهي الصلاحية أو غير صالح.',
          en: 'Verification code is expired or invalid.',
        },
      });
    }

    const stored = JSON.parse(raw) as StoredOtpRecord;
    const providedHash = this.cryptoService.hmacHash(dto.otp);

    if (!this.cryptoService.timingSafeEqualHex(providedHash, stored.hash)) {
      const nextAttempts = stored.attempts + 1;
      if (nextAttempts >= BUSINESS_RULES.OTP_MAX_ATTEMPTS) {
        await this.redis.del(otpKey);
        throw new HttpException(
          {
            statusCode: HttpStatus.TOO_MANY_REQUESTS,
            error: 'OTP_MAX_ATTEMPTS_EXCEEDED',
            message: {
              ar: 'تم تجاوز الحد الأقصى للمحاولات الخاطئة (5 محاولات). يرجى طلب رمز جديد.',
              en: 'Maximum verification attempts exceeded (5). Please request a new code.',
            },
          },
          HttpStatus.TOO_MANY_REQUESTS
        );
      }

      const remainingTtl = await this.redis.ttl(otpKey);
      await this.redis.set(
        otpKey,
        JSON.stringify({ hash: stored.hash, attempts: nextAttempts } satisfies StoredOtpRecord),
        remainingTtl > 0 ? remainingTtl : BUSINESS_RULES.OTP_TTL_SECONDS
      );

      throw new UnauthorizedException({
        statusCode: 401,
        error: 'OTP_INVALID',
        remainingAttempts: BUSINESS_RULES.OTP_MAX_ATTEMPTS - nextAttempts,
        message: {
          ar: 'رمز التحقق غير صحيح.',
          en: 'Incorrect verification code.',
        },
      });
    }

    // OTP valid -> delete immediately (single-use)
    await this.redis.del(otpKey);

    let user = await this.prisma.user.findUnique({ where: { phoneHash } });
    let isNewUser = false;

    if (user) {
      if (user.status !== UserStatus.active || user.deletedAt) {
        throw new ForbiddenException('Account is suspended or inactive.');
      }
      user = await this.prisma.user.update({
        where: { id: user.id },
        data: { lastActiveAt: new Date() },
      });
    } else {
      isNewUser = true;
      let referredByUserId: string | undefined;
      if (dto.referralCode) {
        const referrer = await this.prisma.user.findUnique({
          where: { referralCode: dto.referralCode.trim().toUpperCase() },
          select: { id: true, status: true },
        });
        if (referrer && referrer.status === UserStatus.active) {
          referredByUserId = referrer.id;
        }
      }

      user = await this.prisma.$transaction(async (tx) => {
        const created = await tx.user.create({
          data: {
            phoneEncrypted: this.cryptoService.encrypt(phoneE164),
            phoneHash,
            countryCode: dto.countryCode as PrismaCountryCode,
            referralCode: this.generateReferralCode(),
            referredByUserId,
            lastActiveAt: new Date(),
            selfieVerified: false,
            idVerified: false,
            onboardingCompleted: false,
          },
        });

        await tx.profile.create({
          data: {
            userId: created.id,
            completionPct: 0,
          },
        });

        await tx.privacySettings.create({
          data: {
            userId: created.id,
            blurMyPhotos: true,
            dailyRequestCap: BUSINESS_RULES.DEFAULT_DAILY_REQUEST_CAP,
          },
        });

        if (referredByUserId) {
          await tx.user.update({
            where: { id: referredByUserId },
            data: { inviteCount: { increment: 1 } },
          });
        }

        return created;
      });
    }

    await this.prisma.userDevice.upsert({
      where: { userId_deviceHash: { userId: user.id, deviceHash } },
      update: {
        platform: (dto.platform ?? 'ios') as DevicePlatform,
        pushToken: dto.pushToken ?? undefined,
        appVersion: dto.appVersion ?? undefined,
        lastSeenAt: new Date(),
      },
      create: {
        userId: user.id,
        deviceHash,
        platform: (dto.platform ?? 'ios') as DevicePlatform,
        pushToken: dto.pushToken ?? null,
        appVersion: dto.appVersion ?? null,
        lastSeenAt: new Date(),
      },
    });

    const tokens = await this.issueTokenPair(user.id, deviceHash, userAgent);

    return {
      isNewUser,
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      expiresInSeconds: tokens.expiresInSeconds,
      user: {
        id: user.id,
        countryCode: user.countryCode,
        gender: user.gender,
        language: user.language,
        onboardingCompleted: user.onboardingCompleted,
        selfieVerified: user.selfieVerified,
        idVerified: user.idVerified,
        idStatus: user.idStatus,
      },
    };
  }

  async refreshTokens(dto: RefreshTokenDto, userAgent?: string) {
    let payload: RefreshJwtPayload;
    try {
      payload = await this.jwtService.verifyAsync<RefreshJwtPayload>(dto.refreshToken, {
        secret: this.refreshSecret,
      });
    } catch {
      throw new UnauthorizedException('Invalid or expired refresh token.');
    }

    if (payload.type !== 'user_refresh' || !payload.sub || !payload.familyId) {
      throw new UnauthorizedException('Invalid refresh token payload.');
    }

    const tokenHash = this.cryptoService.hmacHash(dto.refreshToken);
    const existing = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: { user: { select: { id: true, status: true, deletedAt: true } } },
    });

    if (!existing) {
      throw new UnauthorizedException('Refresh token not recognized.');
    }

    // Reuse detection: if an already-revoked or already-rotated token is presented again,
    // revoke the entire token family immediately to neutralize token theft.
    if (existing.revokedAt !== null || existing.replacedByTokenId !== null) {
      await this.prisma.refreshToken.updateMany({
        where: { familyId: existing.familyId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      throw new UnauthorizedException({
        statusCode: 401,
        error: 'REFRESH_TOKEN_REUSE_DETECTED',
        message: {
          ar: 'تم رصد محاولة إعادة استخدام جلسة منتهية وتم إبطال جميع الجلسات لحمايتك.',
          en: 'Refresh token reuse detected. All sessions in this family have been revoked.',
        },
      });
    }

    if (existing.expiresAt <= new Date()) {
      throw new UnauthorizedException('Refresh token expired.');
    }

    if (existing.user.status !== UserStatus.active || existing.user.deletedAt) {
      throw new UnauthorizedException('User account is not active.');
    }

    const deviceHash = dto.deviceId
      ? this.cryptoService.hmacHash(dto.deviceId)
      : existing.deviceHash;

    const newTokenId = crypto.randomUUID();
    const newExpiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000);

    const accessToken = await this.jwtService.signAsync(
      { sub: existing.userId, type: 'user_access', role: 'user' },
      { secret: this.accessSecret, expiresIn: ACCESS_TOKEN_TTL_SECONDS }
    );

    const refreshToken = await this.jwtService.signAsync(
      {
        sub: existing.userId,
        jti: newTokenId,
        familyId: existing.familyId,
        type: 'user_refresh',
      } satisfies RefreshJwtPayload,
      { secret: this.refreshSecret, expiresIn: `${REFRESH_TOKEN_TTL_DAYS}d` }
    );

    const newTokenHash = this.cryptoService.hmacHash(refreshToken);

    await this.prisma.$transaction(async (tx) => {
      await tx.refreshToken.create({
        data: {
          id: newTokenId,
          userId: existing.userId,
          tokenHash: newTokenHash,
          familyId: existing.familyId,
          deviceHash,
          userAgent: userAgent?.slice(0, 255),
          expiresAt: newExpiresAt,
        },
      });

      await tx.refreshToken.update({
        where: { id: existing.id },
        data: {
          revokedAt: new Date(),
          replacedByTokenId: newTokenId,
        },
      });
    });

    return {
      accessToken,
      refreshToken,
      expiresInSeconds: ACCESS_TOKEN_TTL_SECONDS,
    };
  }

  async logout(userId: string, dto: LogoutDto) {
    const now = new Date();
    if (dto.refreshToken) {
      const tokenHash = this.cryptoService.hmacHash(dto.refreshToken);
      await this.prisma.refreshToken.updateMany({
        where: { userId, tokenHash, revokedAt: null },
        data: { revokedAt: now },
      });
    } else if (dto.deviceId) {
      const deviceHash = this.cryptoService.hmacHash(dto.deviceId);
      await this.prisma.refreshToken.updateMany({
        where: { userId, deviceHash, revokedAt: null },
        data: { revokedAt: now },
      });
    }

    if (dto.deviceId) {
      const deviceHash = this.cryptoService.hmacHash(dto.deviceId);
      await this.prisma.userDevice.updateMany({
        where: { userId, deviceHash },
        data: { pushToken: null },
      });
    }

    return { loggedOut: true };
  }

  async completeOnboarding(userId: string, dto: CompleteOnboardingDto) {
    // Run Arabic content & phone-number filter on text inputs
    await this.contentFilter.assertClean(userId, FlaggedContentSource.bio, dto.firstName);
    if (dto.neighborhood) {
      await this.contentFilter.assertClean(userId, FlaggedContentSource.bio, dto.neighborhood);
    }

    // Validate or auto-infer governorateCode from cityCode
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
    const resolvedGovernorateCode =
      dto.governorateCode ?? findGovernorateByCityCode(dto.cityCode)?.code ?? null;

    const result = await this.prisma.$transaction(async (tx) => {
      // SECURITY INVARIANT: NEVER auto-set selfieVerified = true for female or male!
      const updatedUser = await tx.user.update({
        where: { id: userId },
        data: {
          gender: dto.gender,
          countryCode: dto.countryCode as PrismaCountryCode,
          language: dto.language ?? undefined,
          onboardingCompleted: true,
          lastActiveAt: new Date(),
        },
      });

      const existingProfile = await tx.profile.findUnique({ where: { userId } });

      const mergedProfile = {
        ...existingProfile,
        firstName: dto.firstName.trim(),
        age: dto.age,
        countryCode: dto.countryCode as PrismaCountryCode,
        governorateCode: resolvedGovernorateCode,
        cityCode: dto.cityCode,
        marriageTimeline: dto.marriageTimeline,
        heightCm: dto.heightCm ?? existingProfile?.heightCm ?? null,
        weightKg: dto.weightKg ?? existingProfile?.weightKg ?? null,
        skinTone: dto.skinTone ?? existingProfile?.skinTone ?? null,
        prayerLevel: dto.prayerLevel ?? existingProfile?.prayerLevel ?? null,
        neighborhood: dto.neighborhood?.trim() ?? existingProfile?.neighborhood ?? null,
      };

      const completionPct = calculateProfileCompletionPct(updatedUser, mergedProfile);

      const savedProfile = await tx.profile.upsert({
        where: { userId },
        update: {
          firstName: mergedProfile.firstName,
          age: mergedProfile.age,
          countryCode: mergedProfile.countryCode,
          governorateCode: mergedProfile.governorateCode,
          cityCode: mergedProfile.cityCode,
          marriageTimeline: mergedProfile.marriageTimeline,
          heightCm: mergedProfile.heightCm,
          weightKg: mergedProfile.weightKg,
          skinTone: mergedProfile.skinTone,
          prayerLevel: mergedProfile.prayerLevel,
          neighborhood: mergedProfile.neighborhood,
          completionPct,
        },
        create: {
          userId,
          firstName: mergedProfile.firstName,
          age: mergedProfile.age,
          countryCode: mergedProfile.countryCode,
          governorateCode: mergedProfile.governorateCode,
          cityCode: mergedProfile.cityCode,
          marriageTimeline: mergedProfile.marriageTimeline,
          heightCm: mergedProfile.heightCm,
          weightKg: mergedProfile.weightKg,
          skinTone: mergedProfile.skinTone,
          prayerLevel: mergedProfile.prayerLevel,
          neighborhood: mergedProfile.neighborhood,
          completionPct,
        },
      });

      const activeSubscription = await tx.subscription.findFirst({
        where: { userId, status: 'active', endsAt: { gt: new Date() } },
        orderBy: { endsAt: 'desc' },
      });

      const entitlement = this.entitlements.resolveEffectiveTier(updatedUser, activeSubscription);

      return { updatedUser, savedProfile, entitlement };
    });

    return {
      user: {
        id: result.updatedUser.id,
        gender: result.updatedUser.gender,
        countryCode: result.updatedUser.countryCode,
        language: result.updatedUser.language,
        onboardingCompleted: result.updatedUser.onboardingCompleted,
        selfieVerified: result.updatedUser.selfieVerified,
        idVerified: result.updatedUser.idVerified,
        idStatus: result.updatedUser.idStatus,
        effectiveTier: result.entitlement.effectiveTier,
        isFreeFemalePrivilege: result.entitlement.isFreeFemalePrivilege,
      },
      profile: result.savedProfile,
    };
  }

  async deleteAccount(userId: string, dto?: DeleteAccountDto) {
    const cooldownDays = Number(process.env.ACCOUNT_DELETE_COOLDOWN_DAYS ?? 7);
    const expiresAt = new Date(Date.now() + cooldownDays * 24 * 60 * 60 * 1000);
    const now = new Date();

    await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.findUnique({
        where: { id: userId },
        include: { devices: true },
      });
      if (!user) return;

      // Record phoneHash in CooldownRegistry for 7 days
      await tx.cooldownRegistry.upsert({
        where: { identifierHash: user.phoneHash },
        update: {
          identifierType: CooldownIdentifierType.phone,
          reason: CooldownReason.deleted_account,
          expiresAt,
        },
        create: {
          identifierType: CooldownIdentifierType.phone,
          identifierHash: user.phoneHash,
          reason: CooldownReason.deleted_account,
          expiresAt,
        },
      });

      // Record all associated deviceHashes in CooldownRegistry
      const deviceHashes = new Set<string>(user.devices.map((d) => d.deviceHash));
      if (dto?.deviceId) {
        deviceHashes.add(this.cryptoService.hmacHash(dto.deviceId));
      }

      for (const dHash of deviceHashes) {
        await tx.cooldownRegistry.upsert({
          where: { identifierHash: dHash },
          update: {
            identifierType: CooldownIdentifierType.device,
            reason: CooldownReason.deleted_account,
            expiresAt,
          },
          create: {
            identifierType: CooldownIdentifierType.device,
            identifierHash: dHash,
            reason: CooldownReason.deleted_account,
            expiresAt,
          },
        });
      }

      // Revoke all refresh tokens
      await tx.refreshToken.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: now },
      });

      // Remove device push tokens / records
      await tx.userDevice.deleteMany({ where: { userId } });

      // Scrub Profile & PrivacySettings PII
      await tx.profile.updateMany({
        where: { userId },
        data: {
          firstName: null,
          age: null,
          cityCode: null,
          neighborhood: null,
          heightCm: null,
          weightKg: null,
          skinTone: null,
          prayerLevel: null,
          religiousPractice: null,
          education: null,
          occupation: null,
          maritalStatus: null,
          childrenStatus: null,
          marriageTimeline: null,
          bio: null,
          values: [],
          voiceBioKey: null,
          voiceBioSeconds: null,
          completionPct: 0,
        },
      });

      await tx.privacySettings.updateMany({
        where: { userId },
        data: {
          waliMode: false,
          waliNameEncrypted: null,
          waliPhoneEncrypted: null,
          travelCityCode: null,
          pauseMatchmaking: true,
        },
      });

      // Anonymize User record & release unique phoneHash so post-cooldown re-signup is clean
      await tx.user.update({
        where: { id: userId },
        data: {
          phoneEncrypted: 'DELETED',
          phoneHash: `deleted:${userId}`,
          status: UserStatus.deleted,
          onboardingCompleted: false,
          selfieVerified: false,
          idVerified: false,
          deletedAt: now,
        },
      });
    });

    return {
      deleted: true,
      cooldownUntil: expiresAt.toISOString(),
    };
  }
}
