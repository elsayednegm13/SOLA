import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { MatchRequestStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class RequestExpiryService {
  private readonly logger = new Logger(RequestExpiryService.name);

  constructor(private readonly prisma: PrismaService) {}

  /** Automatically expires pending match requests older than 7 days */
  @Cron(CronExpression.EVERY_HOUR)
  async expireStaleRequests(): Promise<{ expiredCount: number }> {
    const now = new Date();
    const res = await this.prisma.matchRequest.updateMany({
      where: {
        status: MatchRequestStatus.pending,
        expiresAt: { lte: now },
      },
      data: {
        status: MatchRequestStatus.expired,
        respondedAt: now,
      },
    });

    if (res.count > 0) {
      this.logger.log(`Expired ${res.count} stale match request(s).`);
    }

    return { expiredCount: res.count };
  }
}
