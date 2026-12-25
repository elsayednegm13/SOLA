import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Gender, UserStatus } from '@prisma/client';
import { Request } from 'express';
import { RedisService } from '../../common/redis/redis.service';
import { PrismaService } from '../../prisma/prisma.service';

const ACTIVITY_TOUCH_TTL_SECONDS = 180; // Throttle lastActiveAt DB writes to at most once every 3 minutes per user

export interface AuthenticatedUser {
  userId: string;
  gender: Gender | null;
  role: 'user';
}

export interface UserJwtPayload {
  sub: string;
  type: 'user_access';
  role: 'user';
}

@Injectable()
export class UserJwtGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    private readonly prisma: PrismaService,
    private readonly redis: RedisService
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<Request & { user?: AuthenticatedUser }>();
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedException('Missing or invalid Authorization header.');
    }

    const token = authHeader.slice(7).trim();
    const secret = process.env.JWT_ACCESS_SECRET;
    if (!secret) {
      throw new UnauthorizedException('JWT configuration missing.');
    }

    let payload: UserJwtPayload;
    try {
      payload = await this.jwtService.verifyAsync<UserJwtPayload>(token, { secret });
    } catch {
      throw new UnauthorizedException('Invalid or expired user access token.');
    }

    // Strict isolation: reject admin tokens or refresh tokens
    if (payload.type !== 'user_access' || payload.role !== 'user' || !payload.sub) {
      throw new UnauthorizedException('Invalid token type for user endpoint.');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      select: { id: true, gender: true, status: true, deletedAt: true },
    });

    if (!user || user.status !== UserStatus.active || user.deletedAt) {
      throw new UnauthorizedException('User account is not active.');
    }

    // Redis-throttled activity touch (max 1 DB write per 3 minutes per active user)
    try {
      const acquired = await this.redis
        .getClient()
        .set(`activity:touch:${user.id}`, '1', 'EX', ACTIVITY_TOUCH_TTL_SECONDS, 'NX');
      if (acquired === 'OK') {
        await this.prisma.user.update({
          where: { id: user.id },
          data: { lastActiveAt: new Date() },
        });
      }
    } catch {
      // Activity telemetry failure must never block authenticated API calls
    }

    req.user = {
      userId: user.id,
      gender: user.gender,
      role: 'user',
    };

    return true;
  }
}
