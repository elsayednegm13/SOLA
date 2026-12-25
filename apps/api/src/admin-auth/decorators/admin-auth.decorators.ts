import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import { AdminRole } from '@prisma/client';
import type { AdminPermissionCode } from '@sola/shared';
import { AuthenticatedAdmin } from '../guards/admin-jwt.guard';

export const ADMIN_ROLES_KEY = 'sola_admin_roles';
export const ADMIN_PERMISSIONS_KEY = 'sola_admin_permissions';

export const RequireAdminRoles = (...roles: AdminRole[]) => SetMetadata(ADMIN_ROLES_KEY, roles);

export const AdminPermissions = (...permissions: AdminPermissionCode[]) =>
  SetMetadata(ADMIN_PERMISSIONS_KEY, permissions);

export const CurrentAdmin = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthenticatedAdmin => {
    const req = ctx.switchToHttp().getRequest<{ admin: AuthenticatedAdmin }>();
    return req.admin;
  }
);
