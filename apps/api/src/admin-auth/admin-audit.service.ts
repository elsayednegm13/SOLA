import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

export interface AdminAuditEntry {
  adminUserId?: string | null;
  action: string;
  targetType: string;
  targetId?: string | null;
  metadata?: Prisma.InputJsonValue;
  ipAddress?: string | null;
}

@Injectable()
export class AdminAuditService {
  constructor(private readonly prisma: PrismaService) {}

  /** Append-only audit log entry for every sensitive admin action */
  async log(entry: AdminAuditEntry): Promise<void> {
    await this.prisma.adminAuditLog.create({
      data: {
        adminUserId: entry.adminUserId ?? null,
        action: entry.action,
        targetType: entry.targetType,
        targetId: entry.targetId ?? null,
        metadataJson: entry.metadata ?? undefined,
        ipAddress: entry.ipAddress ?? null,
      },
    });
  }
}
