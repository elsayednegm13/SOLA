import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AdminRole } from '@prisma/client';
import type { AdminPermissionCode } from '@sola/shared';
import { ADMIN_PERMISSIONS_KEY, ADMIN_ROLES_KEY } from '../decorators/admin-auth.decorators';
import { AuthenticatedAdmin } from './admin-jwt.guard';

@Injectable()
export class AdminRolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredPermissions = this.reflector.getAllAndOverride<
      AdminPermissionCode[] | undefined
    >(ADMIN_PERMISSIONS_KEY, [context.getHandler(), context.getClass()]);

    const requiredRoles = this.reflector.getAllAndOverride<AdminRole[] | undefined>(
      ADMIN_ROLES_KEY,
      [context.getHandler(), context.getClass()]
    );

    const hasPermReq = Boolean(requiredPermissions && requiredPermissions.length > 0);
    const hasRoleReq = Boolean(requiredRoles && requiredRoles.length > 0);

    if (!hasPermReq && !hasRoleReq) {
      return true;
    }

    const req = context.switchToHttp().getRequest<{ admin?: AuthenticatedAdmin }>();
    const admin = req.admin;
    if (!admin) {
      throw new ForbiddenException('Insufficient admin permissions.');
    }

    // super_admin retains full permissions at all times
    if (admin.role === AdminRole.super_admin) {
      return true;
    }

    // Direct permissions take precedence when route declares @AdminPermissions(...)
    if (hasPermReq && requiredPermissions) {
      const allowed = requiredPermissions.some((perm) =>
        admin.effectivePermissions.includes(perm)
      );
      if (!allowed) {
        throw new ForbiddenException('Insufficient admin permissions.');
      }
      return true;
    }

    if (hasRoleReq && requiredRoles && !requiredRoles.includes(admin.role)) {
      throw new ForbiddenException('Insufficient admin role permissions.');
    }

    return true;
  }
}
