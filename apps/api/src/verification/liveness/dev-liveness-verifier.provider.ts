import { Injectable } from '@nestjs/common';
import {
  LivenessVerificationResult,
  LivenessVerifierProvider,
  SelfieChallenge,
} from './liveness-verifier.interface';

@Injectable()
export class DevLivenessVerifierProvider implements LivenessVerifierProvider {
  async verify(input: {
    userId: string;
    challenge: SelfieChallenge;
    imageBuffer: Buffer;
  }): Promise<LivenessVerificationResult> {
    if (!input.imageBuffer || input.imageBuffer.length < 100) {
      return { passed: false, confidence: 0, reason: 'Invalid image payload.' };
    }
    return {
      passed: true,
      confidence: 0.99,
    };
  }
}
