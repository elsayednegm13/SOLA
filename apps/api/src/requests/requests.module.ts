import { Module } from '@nestjs/common';
import { DiscoveryModule } from '../discovery/discovery.module';
import { RequestExpiryService } from './request-expiry.service';
import { RequestsController } from './requests.controller';
import { RequestsService } from './requests.service';

@Module({
  imports: [DiscoveryModule],
  controllers: [RequestsController],
  providers: [RequestsService, RequestExpiryService],
  exports: [RequestsService, RequestExpiryService],
})
export class RequestsModule {}
