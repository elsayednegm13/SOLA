import { Module } from '@nestjs/common';
import { BootstrapConfigController } from './bootstrap-config.controller';
import { PublicBrandingController } from './public-branding.controller';

@Module({
  controllers: [BootstrapConfigController, PublicBrandingController],
})
export class BootstrapConfigModule {}
