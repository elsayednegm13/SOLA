import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { MEDIA_CONSTRAINTS } from '@sola/shared';

@Injectable()
export class StorageService implements OnModuleDestroy {
  private readonly logger = new Logger(StorageService.name);
  private readonly client: S3Client;
  private readonly presignClient: S3Client;
  private readonly publicBlurredBaseUrl: string;
  private readonly publicUrlIncludeBucket: boolean;
  private readonly forcePathStyle: boolean;

  readonly bucketPublicBlurred: string;
  readonly bucketPrivateMedia: string;
  readonly bucketKycEncrypted: string;
  readonly defaultSignedUrlTtlSeconds: number;
  readonly kycSignedUrlTtlSeconds: number;

  constructor() {
    const endpoint = (process.env.S3_ENDPOINT || 'http://localhost:9000').replace(/\/+$/, '');
    const presignEndpoint = (process.env.S3_PUBLIC_ENDPOINT || endpoint).replace(/\/+$/, '');
    this.publicBlurredBaseUrl = (
      process.env.S3_PUBLIC_URL ||
      process.env.S3_PUBLIC_MEDIA_URL ||
      presignEndpoint
    ).replace(/\/+$/, '');

    // Default true keeps MinIO local/Hostinger URLs (${base}/${bucket}/${key});
    // set S3_PUBLIC_URL_INCLUDE_BUCKET=false for single-bucket Cloudflare R2 pub-*.r2.dev domains.
    this.publicUrlIncludeBucket =
      (process.env.S3_PUBLIC_URL_INCLUDE_BUCKET ?? 'true').trim().toLowerCase() !== 'false';

    const rawForcePathStyle = (process.env.S3_FORCE_PATH_STYLE ?? 'true').trim().toLowerCase();
    if (rawForcePathStyle === 'auto') {
      this.forcePathStyle = !endpoint.toLowerCase().includes('amazonaws.com');
    } else {
      this.forcePathStyle = rawForcePathStyle === 'true';
    }

    const region = process.env.S3_REGION || 'me-central-1';
    const accessKeyId = process.env.S3_ACCESS_KEY || 'sola_minio_admin';
    const secretAccessKey = process.env.S3_SECRET_KEY || 'sola_minio_dev_pw_123';

    this.bucketPublicBlurred =
      process.env.S3_BUCKET_PUBLIC_BLURRED || MEDIA_CONSTRAINTS.BUCKETS.PUBLIC_BLURRED;
    this.bucketPrivateMedia =
      process.env.S3_BUCKET_PRIVATE_MEDIA || MEDIA_CONSTRAINTS.BUCKETS.PRIVATE_MEDIA;
    this.bucketKycEncrypted =
      process.env.S3_BUCKET_KYC_ENCRYPTED || MEDIA_CONSTRAINTS.BUCKETS.KYC_ENCRYPTED;

    this.defaultSignedUrlTtlSeconds = Number(process.env.S3_SIGNED_URL_TTL_SECONDS ?? 180);
    this.kycSignedUrlTtlSeconds = Number(process.env.S3_KYC_SIGNED_URL_TTL_SECONDS ?? 60);

    // WHEN_REQUIRED avoids AWS SDK v3.729+ CRC32 checksum incompatibilities with Cloudflare R2
    const commonConfig = {
      region,
      credentials: { accessKeyId, secretAccessKey },
      forcePathStyle: this.forcePathStyle,
      requestChecksumCalculation: 'WHEN_REQUIRED' as const,
      responseChecksumValidation: 'WHEN_REQUIRED' as const,
    };

    this.client = new S3Client({
      ...commonConfig,
      endpoint,
    });

    // Separate presign client using S3_PUBLIC_ENDPOINT so signatures match client-facing Host header
    this.presignClient =
      presignEndpoint === endpoint
        ? this.client
        : new S3Client({
            ...commonConfig,
            endpoint: presignEndpoint,
          });
  }

  async putObject(params: {
    bucket: string;
    key: string;
    body: Buffer;
    contentType: string;
    cacheControl?: string;
    metadata?: Record<string, string>;
  }): Promise<void> {
    await this.client.send(
      new PutObjectCommand({
        Bucket: params.bucket,
        Key: params.key,
        Body: params.body,
        ContentType: params.contentType,
        CacheControl: params.cacheControl,
        Metadata: params.metadata,
      })
    );
  }

  async deleteObject(bucket: string, key: string): Promise<void> {
    try {
      await this.client.send(
        new DeleteObjectCommand({
          Bucket: bucket,
          Key: key,
        })
      );
    } catch (error) {
      this.logger.warn(
        `Failed to delete object ${bucket}/${key}: ${error instanceof Error ? error.message : String(error)}`
      );
    }
  }

  async objectExists(bucket: string, key: string): Promise<boolean> {
    try {
      await this.client.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
      return true;
    } catch {
      return false;
    }
  }

  getPublicBlurredUrl(key: string): string {
    const cleanKey = key.replace(/^\/+/, '');
    if (this.publicUrlIncludeBucket) {
      return `${this.publicBlurredBaseUrl}/${this.bucketPublicBlurred}/${cleanKey}`;
    }
    return `${this.publicBlurredBaseUrl}/${cleanKey}`;
  }

  async getSignedReadUrl(
    bucket: string,
    key: string,
    expiresInSeconds?: number
  ): Promise<string> {
    const ttl = expiresInSeconds ?? this.defaultSignedUrlTtlSeconds;
    const command = new GetObjectCommand({
      Bucket: bucket,
      Key: key,
    });
    return getSignedUrl(this.presignClient, command, { expiresIn: ttl });
  }

  async headBucketHealth(): Promise<'up' | 'down'> {
    const requiredBuckets = [
      this.bucketPublicBlurred,
      this.bucketPrivateMedia,
      this.bucketKycEncrypted,
    ];
    try {
      await Promise.all(
        requiredBuckets.map((Bucket) => this.client.send(new HeadBucketCommand({ Bucket })))
      );
      return 'up';
    } catch {
      return 'down';
    }
  }

  onModuleDestroy(): void {
    this.client.destroy();
    if (this.presignClient !== this.client) {
      this.presignClient.destroy();
    }
  }
}
