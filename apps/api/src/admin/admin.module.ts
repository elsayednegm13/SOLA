import { Module } from '@nestjs/common';
import { AdminContentController } from './admin-content.controller';
import { AdminContentService } from './admin-content.service';
import { AdminDashboardController } from './admin-dashboard.controller';
import { AdminDashboardService } from './admin-dashboard.service';
import { AdminFinanceController } from './admin-finance.controller';
import { AdminFinanceService } from './admin-finance.service';
import { AdminModerationController } from './admin-moderation.controller';
import { AdminModerationService } from './admin-moderation.service';
import { AdminNotificationsController } from './admin-notifications.controller';
import { AdminNotificationsService } from './admin-notifications.service';
import { AdminSystemController } from './admin-system.controller';
import { AdminSystemService } from './admin-system.service';

@Module({
  controllers: [
    AdminDashboardController,
    AdminModerationController,
    AdminContentController,
    AdminFinanceController,
    AdminNotificationsController,
    AdminSystemController,
  ],
  providers: [
    AdminDashboardService,
    AdminModerationService,
    AdminContentService,
    AdminFinanceService,
    AdminNotificationsService,
    AdminSystemService,
  ],
})
export class AdminModule {}
