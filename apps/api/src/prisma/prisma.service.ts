import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);
  private connected = false;

  async onModuleInit(): Promise<void> {
    if (!process.env.DATABASE_URL) {
      this.logger.warn('DATABASE_URL is not set; skipping initial PostgreSQL connection.');
      return;
    }
    try {
      await this.$connect();
      this.connected = true;
      this.logger.log('Connected to PostgreSQL via Prisma.');
    } catch (error) {
      this.connected = false;
      this.logger.warn(
        `PostgreSQL connection unavailable at startup: ${error instanceof Error ? error.message : String(error)}`
      );
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.connected) {
      await this.$disconnect();
    }
  }

  async ping(): Promise<'up' | 'down'> {
    if (!process.env.DATABASE_URL) return 'down';
    try {
      await this.$queryRaw`SELECT 1`;
      this.connected = true;
      return 'up';
    } catch {
      this.connected = false;
      return 'down';
    }
  }
}
