import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { COUNTRY_CODES, MEDIA_CONSTRAINTS } from '@sola/shared';
import { RedisService } from '../common/redis/redis.service';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';

interface HealthResponse {
  status: 'ok' | 'degraded';
  service: string;
  version: string;
  environment: string;
  timestamp: string;
  dependencies: {
    database: 'up' | 'down';
    redis: 'up' | 'down';
    storage: 'up' | 'down';
  };
  contracts: {
    supportedCountries: readonly string[];
    storageBuckets: readonly string[];
  };
}

@ApiTags('Health')
@Controller('health')
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly storage: StorageService
  ) {}

  @Get()
  @ApiOperation({ summary: 'Service, PostgreSQL, Redis, and MinIO/S3 Storage health check' })
  @ApiOkResponse({
    description: 'Returns API liveness, Postgres, Redis & Storage bucket health, and shared contracts',
  })
  async getHealth(): Promise<HealthResponse> {
    const [dbStatus, redisStatus, storageStatus] = await Promise.all([
      this.prisma.ping(),
      this.redis.ping(),
      this.storage.headBucketHealth(),
    ]);

    const allUp = dbStatus === 'up' && redisStatus === 'up' && storageStatus === 'up';

    return {
      status: allUp ? 'ok' : 'degraded',
      service: 'sola-api',
      version: '1.0.0',
      environment: process.env.NODE_ENV ?? 'development',
      timestamp: new Date().toISOString(),
      dependencies: {
        database: dbStatus,
        redis: redisStatus,
        storage: storageStatus,
      },
      contracts: {
        supportedCountries: COUNTRY_CODES,
        storageBuckets: Object.values(MEDIA_CONSTRAINTS.BUCKETS),
      },
    };
  }
}
