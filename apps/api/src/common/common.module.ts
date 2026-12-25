import { Global, Module } from '@nestjs/common';
import { ArabicContentFilterService } from './content-filter/arabic-content-filter.service';
import { CryptoService } from './crypto/crypto.service';
import { EntitlementsService } from './entitlements/entitlements.service';
import { RedisModule } from './redis/redis.module';

@Global()
@Module({
  imports: [RedisModule],
  providers: [CryptoService, ArabicContentFilterService, EntitlementsService],
  exports: [RedisModule, CryptoService, ArabicContentFilterService, EntitlementsService],
})
export class CommonModule {}
