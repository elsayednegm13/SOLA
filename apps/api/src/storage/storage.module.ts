import { Global, Module } from '@nestjs/common';
import { MediaProcessorService } from './media-processor.service';
import { StorageService } from './storage.service';

@Global()
@Module({
  providers: [StorageService, MediaProcessorService],
  exports: [StorageService, MediaProcessorService],
})
export class StorageModule {}
