import { Injectable } from '@nestjs/common';
import * as crypto from 'node:crypto';

const CIPHER_VERSION = 'v1';
const IV_LENGTH_BYTES = 12;
const AUTH_TAG_LENGTH_BYTES = 16;

@Injectable()
export class CryptoService {
  private readonly encryptionKey: Buffer;
  private readonly hashPepper: string;

  constructor() {
    const rawKey = process.env.ENCRYPTION_KEY;
    const rawPepper = process.env.HASH_PEPPER;

    if (process.env.NODE_ENV === 'production' && (!rawKey || !rawPepper)) {
      throw new Error('ENCRYPTION_KEY and HASH_PEPPER must be configured in production.');
    }

    const effectiveKey =
      rawKey || '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
    this.hashPepper = rawPepper || 'sola_dev_fallback_pepper_change_me';

    if (/^[0-9a-fA-F]{64}$/.test(effectiveKey)) {
      this.encryptionKey = Buffer.from(effectiveKey, 'hex');
    } else {
      // Deterministic 32-byte key derivation if non-hex string is supplied
      this.encryptionKey = crypto.createHash('sha256').update(effectiveKey, 'utf8').digest();
    }
  }

  /** Encrypts sensitive PII (phone, wali phone, KYC full name) using AES-256-GCM */
  encrypt(plainText: string): string {
    const iv = crypto.randomBytes(IV_LENGTH_BYTES);
    const cipher = crypto.createCipheriv('aes-256-gcm', this.encryptionKey, iv, {
      authTagLength: AUTH_TAG_LENGTH_BYTES,
    });
    const encrypted = Buffer.concat([cipher.update(plainText, 'utf8'), cipher.final()]);
    const authTag = cipher.getAuthTag();
    return `${CIPHER_VERSION}:${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`;
  }

  /** Decrypts an AES-256-GCM payload produced by encrypt() */
  decrypt(cipherText: string): string {
    const parts = cipherText.split(':');
    if (parts.length !== 4 || parts[0] !== CIPHER_VERSION) {
      throw new Error('Invalid encrypted payload format.');
    }
    const [, ivHex, authTagHex, encryptedHex] = parts;
    const iv = Buffer.from(ivHex, 'hex');
    const authTag = Buffer.from(authTagHex, 'hex');
    const encrypted = Buffer.from(encryptedHex, 'hex');

    const decipher = crypto.createDecipheriv('aes-256-gcm', this.encryptionKey, iv, {
      authTagLength: AUTH_TAG_LENGTH_BYTES,
    });
    decipher.setAuthTag(authTag);
    const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
    return decrypted.toString('utf8');
  }

  /** Deterministic keyed HMAC-SHA256 hash for lookups (phoneHash, deviceHash, tokenHash) */
  hmacHash(value: string): string {
    return crypto.createHmac('sha256', this.hashPepper).update(value, 'utf8').digest('hex');
  }

  /** Constant-time equality check for hex digests */
  timingSafeEqualHex(a: string, b: string): boolean {
    if (a.length !== b.length) return false;
    const bufA = Buffer.from(a, 'hex');
    const bufB = Buffer.from(b, 'hex');
    if (bufA.length !== bufB.length) return false;
    return crypto.timingSafeEqual(bufA, bufB);
  }
}
