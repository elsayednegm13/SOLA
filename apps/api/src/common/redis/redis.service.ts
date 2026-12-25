import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import Redis, { type RedisOptions } from 'ioredis';
import * as net from 'node:net';

@Injectable()
export class RedisService implements OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  private readonly client: Redis;

  constructor() {
    const redisUrl = (process.env.REDIS_URL || 'redis://localhost:6379/0').trim();
    const isTls = /^rediss:\/\//i.test(redisUrl);
    const rejectUnauthorized =
      (process.env.REDIS_TLS_REJECT_UNAUTHORIZED ?? 'true').trim().toLowerCase() !== 'false';

    let servername: string | undefined;
    let parsedUrl: URL | undefined;
    try {
      parsedUrl = new URL(redisUrl);
      if (isTls && parsedUrl.hostname && net.isIP(parsedUrl.hostname) === 0) {
        servername = parsedUrl.hostname;
      }
    } catch {
      // Let ioredis handle URL validation if malformed
    }

    const options: RedisOptions = {
      // Explicit fields instead of relying on ioredis URL parsing, so a
      // rediss:// URL can never silently downgrade to a plain connection
      // (Upstash answers plain connections to its TLS port with ECONNRESET).
      ...(parsedUrl?.hostname
        ? {
            host: parsedUrl.hostname,
            port: parsedUrl.port ? Number(parsedUrl.port) : 6379,
            family: 4,
            ...(parsedUrl.username
              ? { username: decodeURIComponent(parsedUrl.username) }
              : {}),
            ...(parsedUrl.password
              ? { password: decodeURIComponent(parsedUrl.password) }
              : {}),
            ...(parsedUrl.pathname && parsedUrl.pathname !== '/'
              ? { db: Number(parsedUrl.pathname.slice(1)) || 0 }
              : {}),
          }
        : {}),
      // ioredis v6 defaults to RESP3 and opens with HELLO 3; Upstash does
      // not support that handshake and resets/hangs the connection.
      protocol: 2,
      maxRetriesPerRequest: 3,
      connectTimeout: 15_000,
      keepAlive: 10_000,
      // Upstash does not support the INFO command ioredis uses for its ready
      // check; with it enabled the client never becomes ready over TLS and
      // every command (including health PING) queues until it fails.
      enableReadyCheck: !isTls,
      lazyConnect: false,
      ...(isTls
        ? {
            tls: {
              rejectUnauthorized,
              ...(servername ? { servername } : {}),
            },
          }
        : {}),
      retryStrategy: (times) => {
        if (process.env.NODE_ENV === 'test' && times > 5) return null;
        return Math.min(times * 250, 3000);
      },
    };

    this.client = parsedUrl?.hostname ? new Redis(options) : new Redis(redisUrl, options);

    this.client.on('ready', () => {
      this.logger.log(`Redis ready (tls=${isTls})`);
    });
    this.client.on('error', (err) => {
      this.logger.warn(`Redis client error: ${err.message}`);
    });
  }

  getClient(): Redis {
    return this.client;
  }

  async ping(): Promise<'up' | 'down'> {
    try {
      const pong = await Promise.race([
        this.client.ping(),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('Redis ping timeout')), 3_000)
        ),
      ]);
      return pong === 'PONG' ? 'up' : 'down';
    } catch {
      return 'down';
    }
  }

  async get(key: string): Promise<string | null> {
    return this.client.get(key);
  }

  async set(key: string, value: string, ttlSeconds?: number): Promise<void> {
    if (ttlSeconds && ttlSeconds > 0) {
      await this.client.set(key, value, 'EX', ttlSeconds);
    } else {
      await this.client.set(key, value);
    }
  }

  async del(...keys: string[]): Promise<number> {
    if (keys.length === 0) return 0;
    return this.client.del(...keys);
  }

  async incrWithTtl(key: string, ttlSeconds: number): Promise<number> {
    const count = await this.client.incr(key);
    if (count === 1) {
      await this.client.expire(key, ttlSeconds);
    }
    return count;
  }

  async ttl(key: string): Promise<number> {
    return this.client.ttl(key);
  }

  async onModuleDestroy(): Promise<void> {
    try {
      await this.client.quit();
    } catch {
      this.client.disconnect();
    }
  }
}
