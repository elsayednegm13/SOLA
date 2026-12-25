import { Global, Module } from '@nestjs/common';
import { AdminAuditService } from './admin-audit.service';
import { AdminAuthController } from './admin-auth.controller';
import { AdminAuthService } from './admin-auth.service';
import { AdminProfileController } from './admin-profile.controller';
import { AdminJwtGuard } from './guards/admin-jwt.guard';
import { AdminRolesGuard } from './guards/admin-roles.guard';
import { FemaleModeratorGuard } from './guards/female-moderator.guard';

@Global()
@Module({
  controllers: [AdminAuthController, AdminProfileController],
  providers: [
    AdminAuthService,
    AdminAuditService,
    AdminJwtGuard,
    AdminRolesGuard,
    FemaleModeratorGuard,
  ],
  exports: [
    AdminAuditService,
    AdminJwtGuard,
    AdminRolesGuard,
    FemaleModeratorGuard,
  ],
})
export class AdminAuthModule {}
