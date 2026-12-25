import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import {
  Gender,
  IdDocType as PrismaIdDocType,
  IdVerificationStatus,
  VerificationRequestStatus,
  VerificationRequestType,
} from '@prisma/client';
import { BUSINESS_RULES } from '@sola/shared';
import * as crypto from 'node:crypto';
import { AdminAuditService } from '../admin-auth/admin-audit.service';
import { AuthenticatedAdmin } from '../admin-auth/guards/admin-jwt.guard';
import { CryptoService } from '../common/crypto/crypto.service';
import { EntitlementsService } from '../common/entitlements/entitlements.service';
import { RedisService } from '../common/redis/redis.service';
import { calculateProfileCompletionPct } from '../common/utils/profile-completion.util';
import { PrismaService } from '../prisma/prisma.service';
import { RealtimeService } from '../realtime/realtime.service';
import { MediaProcessorService } from '../storage/media-processor.service';
import { StorageService } from '../storage/storage.service';
import {
  AdminKycDecisionDto,
  AdminKycQueueQueryDto,
  SubmitIdVerificationDto,
} from './dto/verification.dto';
import {
  LIVENESS_VERIFIER_PROVIDER,
  LivenessVerifierProvider,
  SelfieChallenge,
} from './liveness/liveness-verifier.interface';

const SELFIE_SESSION_TTL_SECONDS = 300;
const CHALLENGES: readonly SelfieChallenge[] = [
  'look_straight',
  'turn_slightly_left',
  'smile_naturally',
];

interface StoredSelfieSession {
  userId: string;
  challenge: SelfieChallenge;
}

@Injectable()
export class VerificationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly storage: StorageService,
    private readonly mediaProcessor: MediaProcessorService,
    private readonly cryptoService: CryptoService,
    private readonly entitlements: EntitlementsService,
    private readonly adminAudit: AdminAuditService,
    private readonly realtime: RealtimeService,
    @Inject(LIVENESS_VERIFIER_PROVIDER)
    private readonly livenessVerifier: LivenessVerifierProvider
  ) {}

  private get kycPurgeDelayMs(): number {
    const hours = Number(
      process.env.KYC_DOCUMENT_RETENTION_HOURS ?? BUSINESS_RULES.KYC_DOCUMENT_RETENTION_HOURS
    );
    return hours * 60 * 60 * 1000;
  }

  async createSelfieSession(userId: string) {
    const sessionToken = crypto.randomBytes(24).toString('hex');
    const challenge = CHALLENGES[crypto.randomInt(0, CHALLENGES.length)];
    const payload: StoredSelfieSession = { userId, challenge };

    await this.redis.set(
      `kyc:selfie:session:${sessionToken}`,
      JSON.stringify(payload),
      SELFIE_SESSION_TTL_SECONDS
    );

    return {
      sessionToken,
      challenge,
      expiresInSeconds: SELFIE_SESSION_TTL_SECONDS,
    };
  }

  async submitSelfie(
    userId: string,
    sessionToken: string,
    file: Express.Multer.File | undefined
  ) {
    if (!file) {
      throw new BadRequestException('Selfie image file (field "selfieImage") is required.');
    }

    const sessionKey = `kyc:selfie:session:${sessionToken}`;
    const rawSession = await this.redis.get(sessionKey);
    if (!rawSession) {
      throw new BadRequestException({
        statusCode: 400,
        error: 'INVALID_OR_EXPIRED_SELFIE_SESSION',
        message: {
          ar: 'جلسة التقاط الصورة الحيّة منتهية أو غير صالحة. يرجى بدء جلسة جديدة.',
          en: 'Live selfie session token is invalid or expired. Please start a new session.',
        },
      });
    }

    const session = JSON.parse(rawSession) as StoredSelfieSession;
    if (session.userId !== userId) {
      throw new ForbiddenException('Selfie session token does not belong to this user.');
    }

    // Single-use token: delete immediately to prevent replay attacks
    await this.redis.del(sessionKey);

    const processed = await this.mediaProcessor.processKycImage(file.buffer);
    const requestId = crypto.randomUUID();
    const selfieObjectKey = `kyc/${userId}/selfie/${requestId}.${processed.ext}`;

    await this.storage.putObject({
      bucket: this.storage.bucketKycEncrypted,
      key: selfieObjectKey,
      body: processed.buffer,
      contentType: processed.contentType,
      cacheControl: 'private, no-store',
    });

    const liveness = await this.livenessVerifier.verify({
      userId,
      challenge: session.challenge,
      imageBuffer: processed.buffer,
    });

    if (!liveness.passed) {
      await this.storage.deleteObject(this.storage.bucketKycEncrypted, selfieObjectKey);
      throw new UnprocessableEntityException({
        statusCode: 422,
        error: 'LIVENESS_CHECK_FAILED',
        message: {
          ar: 'لم نتمكن من التحقق من الصورة الحيّة. يرجى المحاولة بإضاءة أوضح.',
          en: 'Live selfie verification failed. Please retry in clear lighting.',
        },
      });
    }

    const now = new Date();
    const purgeScheduledAt = new Date(now.getTime() + this.kycPurgeDelayMs);

    const outcome = await this.prisma.$transaction(async (tx) => {
      const existingUser = await tx.user.findUnique({
        where: { id: userId },
        include: { profile: true },
      });
      if (!existingUser) throw new NotFoundException('User not found.');

      const nextSeriousness = existingUser.selfieVerified
        ? existingUser.seriousnessScore
        : Math.min(100, existingUser.seriousnessScore + 15);

      await tx.verificationRequest.create({
        data: {
          id: requestId,
          userId,
          type: VerificationRequestType.live_selfie,
          selfieObjectKey,
          status: VerificationRequestStatus.verified,
          reviewedAt: now,
          purgeScheduledAt,
        },
      });

      const updatedUser = await tx.user.update({
        where: { id: userId },
        data: {
          selfieVerified: true,
          selfieVerifiedAt: now,
          seriousnessScore: nextSeriousness,
        },
      });

      const completionPct = calculateProfileCompletionPct(updatedUser, existingUser.profile);
      await tx.profile.updateMany({
        where: { userId },
        data: { completionPct },
      });

      const activeSubscription = await tx.subscription.findFirst({
        where: { userId, status: { in: ['active', 'grace_period'] }, endsAt: { gt: now } },
        orderBy: { endsAt: 'desc' },
      });

      const entitlement = this.entitlements.resolveEffectiveTier(updatedUser, activeSubscription);
      return { updatedUser, completionPct, entitlement };
    });

    this.realtime.emitToUser(userId, 'verification:updated', {
      type: 'live_selfie',
      selfieVerified: outcome.updatedUser.selfieVerified,
      effectiveTier: outcome.entitlement.effectiveTier,
      isFreeFemalePrivilege: outcome.entitlement.isFreeFemalePrivilege,
    });

    return {
      selfieVerified: outcome.updatedUser.selfieVerified,
      selfieVerifiedAt: outcome.updatedUser.selfieVerifiedAt,
      seriousnessScore: outcome.updatedUser.seriousnessScore,
      completionPct: outcome.completionPct,
      effectiveTier: outcome.entitlement.effectiveTier,
      isFreeFemalePrivilege: outcome.entitlement.isFreeFemalePrivilege,
    };
  }

  async submitIdVerification(
    userId: string,
    dto: SubmitIdVerificationDto,
    files: { frontImage?: Express.Multer.File[]; backImage?: Express.Multer.File[] }
  ) {
    const frontFile = files.frontImage?.[0];
    const backFile = files.backImage?.[0];

    if (!frontFile) {
      throw new BadRequestException('Front ID image (field "frontImage") is required.');
    }

    const needsBack = dto.docType !== 'passport';
    if (needsBack && !backFile) {
      throw new BadRequestException(
        'Back ID image (field "backImage") is required for national_id and driver_license.'
      );
    }

    const pendingExisting = await this.prisma.verificationRequest.findFirst({
      where: {
        userId,
        type: VerificationRequestType.government_id,
        status: VerificationRequestStatus.pending,
      },
      select: { id: true },
    });

    if (pendingExisting) {
      throw new ConflictException({
        statusCode: 409,
        error: 'KYC_ALREADY_PENDING',
        message: {
          ar: 'لديك طلب توثيق هوية قيد المراجعة بالفعل.',
          en: 'You already have a pending ID verification request.',
        },
      });
    }

    const requestId = crypto.randomUUID();
    const processedFront = await this.mediaProcessor.processKycImage(frontFile.buffer);
    const frontObjectKey = `kyc/${userId}/id/${requestId}_front.${processedFront.ext}`;

    let backObjectKey: string | null = null;
    if (backFile) {
      const processedBack = await this.mediaProcessor.processKycImage(backFile.buffer);
      backObjectKey = `kyc/${userId}/id/${requestId}_back.${processedBack.ext}`;
      await this.storage.putObject({
        bucket: this.storage.bucketKycEncrypted,
        key: backObjectKey,
        body: processedBack.buffer,
        contentType: processedBack.contentType,
        cacheControl: 'private, no-store',
      });
    }

    await this.storage.putObject({
      bucket: this.storage.bucketKycEncrypted,
      key: frontObjectKey,
      body: processedFront.buffer,
      contentType: processedFront.contentType,
      cacheControl: 'private, no-store',
    });

    const fullNameEncrypted = this.cryptoService.encrypt(dto.fullName.trim());

    const created = await this.prisma.$transaction(async (tx) => {
      // Preserve the applicant's latest non-purged live selfie key for side-by-side KYC review
      const latestSelfie = await tx.verificationRequest.findFirst({
        where: {
          userId,
          type: VerificationRequestType.live_selfie,
          selfieObjectKey: { not: null },
          purgedAt: null,
        },
        orderBy: { createdAt: 'desc' },
        select: { id: true, selfieObjectKey: true },
      });

      // Defer live_selfie purge until 72h after the ID verification decision is made
      if (latestSelfie) {
        await tx.verificationRequest.update({
          where: { id: latestSelfie.id },
          data: { purgeScheduledAt: null },
        });
      }

      const req = await tx.verificationRequest.create({
        data: {
          id: requestId,
          userId,
          type: VerificationRequestType.government_id,
          docType: dto.docType as PrismaIdDocType,
          fullNameEncrypted,
          docLast4: dto.last4 ?? null,
          frontObjectKey,
          backObjectKey,
          selfieObjectKey: latestSelfie?.selfieObjectKey ?? null,
          status: VerificationRequestStatus.pending,
        },
      });

      await tx.user.update({
        where: { id: userId },
        data: { idStatus: IdVerificationStatus.pending },
      });

      return req;
    });

    return {
      requestId: created.id,
      docType: created.docType,
      status: created.status,
      submittedAt: created.createdAt,
    };
  }

  async getVerificationStatus(userId: string) {
    const [user, latestIdReq] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: userId },
        select: {
          selfieVerified: true,
          selfieVerifiedAt: true,
          idVerified: true,
          idStatus: true,
        },
      }),
      this.prisma.verificationRequest.findFirst({
        where: { userId, type: VerificationRequestType.government_id },
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          docType: true,
          status: true,
          rejectReason: true,
          createdAt: true,
          reviewedAt: true,
        },
      }),
    ]);

    if (!user) throw new NotFoundException('User not found.');

    return {
      selfieVerified: user.selfieVerified,
      selfieVerifiedAt: user.selfieVerifiedAt,
      idVerified: user.idVerified,
      idStatus: user.idStatus,
      latestIdRequest: latestIdReq ?? null,
    };
  }

  /**
   * Enforces strict Sharia & privacy gender isolation:
   * Male admins (even super_admin) are strictly forbidden from viewing or deciding female KYC requests.
   */
  private assertAdminCanReviewApplicant(admin: AuthenticatedAdmin, applicantGender: Gender | null): void {
    if (applicantGender === Gender.female && admin.gender !== Gender.female) {
      throw new ForbiddenException({
        statusCode: 403,
        error: 'FEMALE_REVIEWER_REQUIRED',
        message: {
          ar: 'طلبات توثيق الفتيات معزولة وحصرية للمسؤولات النسائيات فقط.',
          en: 'Female applicant KYC requests may only be reviewed by female reviewers.',
        },
      });
    }
  }

  async adminListKycQueue(admin: AuthenticatedAdmin, query: AdminKycQueueQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const status = (query.status ?? 'pending') as VerificationRequestStatus;

    const whereClause = {
      type: VerificationRequestType.government_id,
      status,
      // Auto-scope queue: male reviewers NEVER see female applicants in list view
      ...(admin.gender !== Gender.female ? { user: { gender: Gender.male } } : {}),
    };

    const [total, rows] = await Promise.all([
      this.prisma.verificationRequest.count({ where: whereClause }),
      this.prisma.verificationRequest.findMany({
        where: whereClause,
        orderBy: { createdAt: 'asc' },
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true,
          userId: true,
          docType: true,
          docLast4: true,
          status: true,
          createdAt: true,
          reviewedAt: true,
          user: {
            select: {
              gender: true,
              countryCode: true,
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
        requestId: r.id,
        userId: r.userId,
        docType: r.docType,
        docLast4: r.docLast4,
        status: r.status,
        submittedAt: r.createdAt,
        reviewedAt: r.reviewedAt,
        applicant: {
          gender: r.user.gender,
          countryCode: r.user.countryCode,
          firstName: r.user.profile?.firstName ?? null,
          age: r.user.profile?.age ?? null,
          cityCode: r.user.profile?.cityCode ?? null,
        },
      })),
    };
  }

  async adminGetKycDetails(admin: AuthenticatedAdmin, requestId: string, ipAddress?: string) {
    const req = await this.prisma.verificationRequest.findUnique({
      where: { id: requestId },
      include: {
        user: {
          select: {
            id: true,
            gender: true,
            countryCode: true,
            selfieVerified: true,
            idStatus: true,
            profile: { select: { firstName: true, age: true, cityCode: true } },
          },
        },
      },
    });

    if (!req) throw new NotFoundException('Verification request not found.');

    this.assertAdminCanReviewApplicant(admin, req.user.gender);

    // Resolve live selfie object key: prefer request's own key, fallback to latest non-purged selfie
    let resolvedSelfieKey = req.selfieObjectKey;
    if (!resolvedSelfieKey && !req.purgedAt) {
      const latestSelfie = await this.prisma.verificationRequest.findFirst({
        where: {
          userId: req.userId,
          selfieObjectKey: { not: null },
          purgedAt: null,
        },
        orderBy: { createdAt: 'desc' },
        select: { selfieObjectKey: true },
      });
      resolvedSelfieKey = latestSelfie?.selfieObjectKey ?? null;
    }

    const kycTtl = this.storage.kycSignedUrlTtlSeconds; // 60s
    const [frontSignedUrl, backSignedUrl, selfieSignedUrl] = await Promise.all([
      req.frontObjectKey
        ? this.storage.getSignedReadUrl(this.storage.bucketKycEncrypted, req.frontObjectKey, kycTtl)
        : null,
      req.backObjectKey
        ? this.storage.getSignedReadUrl(this.storage.bucketKycEncrypted, req.backObjectKey, kycTtl)
        : null,
      resolvedSelfieKey
        ? this.storage.getSignedReadUrl(this.storage.bucketKycEncrypted, resolvedSelfieKey, kycTtl)
        : null,
    ]);

    const fullName = req.fullNameEncrypted
      ? this.cryptoService.decrypt(req.fullNameEncrypted)
      : null;

    await this.adminAudit.log({
      adminUserId: admin.adminId,
      action: 'KYC_VIEWED',
      targetType: 'verification_request',
      targetId: req.id,
      metadata: {
        applicantUserId: req.userId,
        applicantGender: req.user.gender,
        docType: req.docType,
        hasSelfiePreview: Boolean(selfieSignedUrl),
      },
      ipAddress: ipAddress ?? null,
    });

    return {
      requestId: req.id,
      type: req.type,
      docType: req.docType,
      docLast4: req.docLast4,
      fullName,
      status: req.status,
      rejectReason: req.rejectReason,
      submittedAt: req.createdAt,
      reviewedAt: req.reviewedAt,
      purgeScheduledAt: req.purgeScheduledAt,
      purgedAt: req.purgedAt,
      signedUrlExpiresInSeconds: kycTtl,
      frontImageUrl: frontSignedUrl,
      backImageUrl: backSignedUrl,
      selfieImageUrl: selfieSignedUrl,
      documents: {
        frontUrl: frontSignedUrl,
        backUrl: backSignedUrl,
        selfieUrl: selfieSignedUrl,
        frontImageUrl: frontSignedUrl,
        backImageUrl: backSignedUrl,
        selfieImageUrl: selfieSignedUrl,
      },
      applicant: {
        userId: req.user.id,
        gender: req.user.gender,
        countryCode: req.user.countryCode,
        selfieVerified: req.user.selfieVerified,
        firstName: req.user.profile?.firstName ?? null,
        age: req.user.profile?.age ?? null,
        cityCode: req.user.profile?.cityCode ?? null,
      },
    };
  }

  async adminDecideKyc(
    admin: AuthenticatedAdmin,
    requestId: string,
    dto: AdminKycDecisionDto,
    ipAddress?: string
  ) {
    const req = await this.prisma.verificationRequest.findUnique({
      where: { id: requestId },
      include: {
        user: {
          include: { profile: true },
        },
      },
    });

    if (!req) throw new NotFoundException('Verification request not found.');

    this.assertAdminCanReviewApplicant(admin, req.user.gender);

    if (req.status !== VerificationRequestStatus.pending) {
      throw new ConflictException({
        statusCode: 409,
        error: 'KYC_ALREADY_DECIDED',
        message: 'Verification request has already been reviewed.',
      });
    }

    if (dto.decision === 'rejected' && (!dto.rejectReason || dto.rejectReason.trim().length < 5)) {
      throw new BadRequestException({
        statusCode: 400,
        error: 'REJECT_REASON_REQUIRED',
        message: 'rejectReason (min 5 chars) is required when rejecting a KYC request.',
      });
    }

    const now = new Date();
    const purgeScheduledAt = new Date(now.getTime() + this.kycPurgeDelayMs);
    const isApproved = dto.decision === 'verified';

    const updated = await this.prisma.$transaction(async (tx) => {
      const updatedReq = await tx.verificationRequest.update({
        where: { id: req.id },
        data: {
          status: isApproved
            ? VerificationRequestStatus.verified
            : VerificationRequestStatus.rejected,
          rejectReason: isApproved ? null : dto.rejectReason?.trim(),
          reviewedByAdminId: admin.adminId,
          reviewedAt: now,
          purgeScheduledAt,
        },
      });

      // Ensure any deferred live_selfie records for this user also purge 72h after the ID decision
      await tx.verificationRequest.updateMany({
        where: {
          userId: req.userId,
          type: VerificationRequestType.live_selfie,
          purgedAt: null,
          purgeScheduledAt: null,
        },
        data: { purgeScheduledAt },
      });

      const nextSeriousness =
        isApproved && !req.user.idVerified
          ? Math.min(100, req.user.seriousnessScore + 20)
          : req.user.seriousnessScore;

      const updatedUser = await tx.user.update({
        where: { id: req.userId },
        data: {
          idVerified: isApproved ? true : req.user.idVerified,
          idStatus: isApproved ? IdVerificationStatus.verified : IdVerificationStatus.rejected,
          seriousnessScore: nextSeriousness,
        },
      });

      const completionPct = calculateProfileCompletionPct(updatedUser, req.user.profile);
      await tx.profile.updateMany({
        where: { userId: req.userId },
        data: { completionPct },
      });

      return { updatedReq, updatedUser, completionPct };
    });

    await this.adminAudit.log({
      adminUserId: admin.adminId,
      action: isApproved ? 'KYC_APPROVED' : 'KYC_REJECTED',
      targetType: 'verification_request',
      targetId: req.id,
      metadata: {
        applicantUserId: req.userId,
        applicantGender: req.user.gender,
        decision: dto.decision,
        rejectReason: isApproved ? null : dto.rejectReason?.trim(),
        purgeScheduledAt: purgeScheduledAt.toISOString(),
      },
      ipAddress: ipAddress ?? null,
    });

    this.realtime.emitToUser(req.userId, 'verification:updated', {
      type: 'government_id',
      requestId: updated.updatedReq.id,
      status: updated.updatedReq.status,
      idVerified: updated.updatedUser.idVerified,
      idStatus: updated.updatedUser.idStatus,
      rejectReason: updated.updatedReq.rejectReason,
    });

    return {
      requestId: updated.updatedReq.id,
      status: updated.updatedReq.status,
      rejectReason: updated.updatedReq.rejectReason,
      reviewedAt: updated.updatedReq.reviewedAt,
      purgeScheduledAt: updated.updatedReq.purgeScheduledAt,
      user: {
        id: updated.updatedUser.id,
        idVerified: updated.updatedUser.idVerified,
        idStatus: updated.updatedUser.idStatus,
        seriousnessScore: updated.updatedUser.seriousnessScore,
        completionPct: updated.completionPct,
      },
    };
  }
}
