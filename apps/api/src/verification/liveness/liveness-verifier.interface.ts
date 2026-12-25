export const LIVENESS_VERIFIER_PROVIDER = Symbol('LIVENESS_VERIFIER_PROVIDER');

export type SelfieChallenge = 'look_straight' | 'turn_slightly_left' | 'smile_naturally';

export interface LivenessVerificationResult {
  passed: boolean;
  confidence: number;
  reason?: string;
}

export interface LivenessVerifierProvider {
  verify(input: {
    userId: string;
    challenge: SelfieChallenge;
    imageBuffer: Buffer;
  }): Promise<LivenessVerificationResult>;
}
