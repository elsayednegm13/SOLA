import { Module } from '@nestjs/common';
import { CompatibilityScoringService } from './compatibility-scoring.service';
import { DiscoveryController } from './discovery.controller';
import { DiscoveryService } from './discovery.service';

@Module({
  controllers: [DiscoveryController],
  providers: [CompatibilityScoringService, DiscoveryService],
  exports: [CompatibilityScoringService, DiscoveryService],
})
export class DiscoveryModule {}
