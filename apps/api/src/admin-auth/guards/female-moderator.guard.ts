import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Gender } from '@prisma/client';
import { AuthenticatedAdmin } from './admin-jwt.guard';

/**
 * Enforces mandatory Sola privacy isolation:
 * Female user reports, female photos, and female KYC queues may ONLY be accessed
 * by verified female admins (admin.gender === 'female').
 */
@Injectable()
export class FemaleModeratorGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<{ admin?: AuthenticatedAdmin }>();
    if (!req.admin || req.admin.gender !== Gender.female) {
      throw new ForbiddenException({
        statusCode: 403,
        error: 'FEMALE_MODERATOR_REQUIRED',
        message: {
          ar: 'هذا القسم معزول وحصري للمشرفات النسائيات فقط حفاظاً على خصوصية الفتيات.',
          en: 'This queue is strictly restricted to female moderators to protect women’s privacy.',
        },
      });
    }
    return true;
  }
}
