import { Global, Module } from '@nestjs/common';
import { ChatGateway } from './chat.gateway';
import { RealtimeService } from './realtime.service';

@Global()
@Module({
  providers: [RealtimeService, ChatGateway],
  exports: [RealtimeService],
})
export class RealtimeModule {}
