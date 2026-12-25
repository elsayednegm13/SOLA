import { Global, Module } from '@nestjs/common';
import { MediaController } from './media.controller';
import { MediaService } from './media.service';
import { PhotoAccessService } from './photo-access.service';

@Global()
@Module({
  controllers: [MediaController],
  providers: [MediaService, PhotoAccessService],
  exports: [MediaService, PhotoAccessService],
})
export class MediaModule {}
