import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';

export interface KycPurgeResult {
  purgedRequests: number;
  deletedObjects: number;
}

@Injectable()
export class KycPurgeService {
  private readonly logger = new Logger(KycPurgeService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService
  ) {}

  /**
   * Automatically purges KYC document images & encrypted full names 72h after review decision,
   * while preserving the user's verified flags (`selfieVerified`, `idVerified`) and audit trail.
   */
  @Cron(CronExpression.EVERY_HOUR)
  async purgeExpiredKycDocuments(): Promise<KycPurgeResult> {
    const now = new Date();
    const expired = await this.prisma.verificationRequest.findMany({
      where: {
        purgeScheduledAt: { lte: now },
        purgedAt: null,
      },
      select: {
        id: true,
        frontObjectKey: true,
        backObjectKey: true,
        selfieObjectKey: true,
      },
    });

    let deletedObjects = 0;

    for (const req of expired) {
      const keys = [req.frontObjectKey, req.backObjectKey, req.selfieObjectKey].filter(
        (k): k is string => Boolean(k)
      );

      for (const key of keys) {
        // Avoid deleting a shared selfie object if another non-purged KYC request still references it
        const sharedCount = await this.prisma.verificationRequest.count({
          where: {
            id: { not: req.id },
            purgedAt: null,
            OR: [
              { frontObjectKey: key },
              { backObjectKey: key },
              { selfieObjectKey: key },
            ],
          },
        });
        if (sharedCount === 0) {
          await this.storage.deleteObject(this.storage.bucketKycEncrypted, key);
          deletedObjects += 1;
        }
      }

      await this.prisma.verificationRequest.update({
        where: { id: req.id },
        data: {
          frontObjectKey: null,
          backObjectKey: null,
          selfieObjectKey: null,
          fullNameEncrypted: null,
          purgedAt: now,
        },
      });
    }

    if (expired.length > 0) {
      this.logger.log(
        `Purged ${expired.length} expired KYC request(s) (${deletedObjects} encrypted object(s) deleted).`
      );
    }

    return {
      purgedRequests: expired.length,
      deletedObjects,
    };
  }
}
