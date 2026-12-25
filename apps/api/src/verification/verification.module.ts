import { Module } from '@nestjs/common';
import { AdminKycController } from './admin-kyc.controller';
import { KycPurgeService } from './kyc-purge.service';
import { DevLivenessVerifierProvider } from './liveness/dev-liveness-verifier.provider';
import { LIVENESS_VERIFIER_PROVIDER } from './liveness/liveness-verifier.interface';
import { VerificationController } from './verification.controller';
import { VerificationService } from './verification.service';

@Module({
  controllers: [VerificationController, AdminKycController],
  providers: [
    VerificationService,
    KycPurgeService,
    {
      provide: LIVENESS_VERIFIER_PROVIDER,
      useClass: DevLivenessVerifierProvider,
    },
  ],
  exports: [VerificationService, KycPurgeService],
})
export class VerificationModule {}
