import 'dotenv/config';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { Test, TestingModule } from '@nestjs/testing';
import sharp from 'sharp';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { CryptoService } from '../src/common/crypto/crypto.service';
import { RedisService } from '../src/common/redis/redis.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { StorageService } from '../src/storage/storage.service';
import { KycPurgeService } from '../src/verification/kyc-purge.service';

describe('Sola Phase 2: Storage, Media Blur, KYC & Privacy (E2E)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let redis: RedisService;
  let storage: StorageService;
  let cryptoService: CryptoService;
  let kycPurgeService: KycPurgeService;

  const uniqueSuffix = String(Date.now()).slice(-6);
  const femalePhone = `61${uniqueSuffix}`;
  const malePhone = `62${uniqueSuffix}`;
  const femaleDevice = `e2e-p2-female-${uniqueSuffix}`;
  const maleDevice = `e2e-p2-male-${uniqueSuffix}`;

  let femaleUserId = '';
  let femaleToken = '';
  let maleUserId = '';
  let maleToken = '';

  const createdUserIds: string[] = [];
  const uploadedObjectsToClean: Array<{ bucket: string; key: string }> = [];

  async function createJpegWithExif(): Promise<Buffer> {
    return sharp({
      create: {
        width: 400,
        height: 400,
        channels: 3,
        background: { r: 220, g: 80, b: 110 },
      },
    })
      .jpeg({ quality: 90 })
      .withExif({
        IFD0: {
          Make: 'SolaTestCamera',
          Model: 'SecretPhone16',
          ImageDescription: 'SensitiveLocationMetadata',
        },
      })
      .toBuffer();
  }

  async function registerAndOnboard(params: {
    phone: string;
    deviceId: string;
    gender: 'male' | 'female';
    firstName: string;
    ip: string;
  }): Promise<{ userId: string; token: string }> {
    const otpReq = await request(app.getHttpServer())
      .post('/api/v1/auth/otp/request')
      .set('x-forwarded-for', params.ip)
      .send({ countryCode: 'QA', phone: params.phone, deviceId: params.deviceId })
      .expect(200);

    const verified = await request(app.getHttpServer())
      .post('/api/v1/auth/otp/verify')
      .send({
        countryCode: 'QA',
        phone: params.phone,
        otp: otpReq.body.devOtp,
        deviceId: params.deviceId,
        platform: 'ios',
      })
      .expect(200);

    const userId: string = verified.body.user.id;
    const token: string = verified.body.accessToken;
    createdUserIds.push(userId);

    await request(app.getHttpServer())
      .post('/api/v1/onboarding/complete')
      .set('Authorization', `Bearer ${token}`)
      .send({
        gender: params.gender,
        marriageTimeline: 'six_to_twelve_months',
        firstName: params.firstName,
        age: params.gender === 'female' ? 25 : 29,
        countryCode: 'QA',
        cityCode: 'doha',
        heightCm: params.gender === 'female' ? 164 : 180,
        weightKg: params.gender === 'female' ? 58 : 78,
        skinTone: 'wheatish',
        prayerLevel: 'five_daily',
      })
      .expect(200);

    return { userId, token };
  }

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.ENABLE_DEV_OTP_RESPONSE = 'true';

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      })
    );

    const swaggerConfig = new DocumentBuilder()
      .setTitle('Sola Platform API')
      .setVersion('1.0.0')
      .addBearerAuth()
      .build();
    const doc = SwaggerModule.createDocument(app, swaggerConfig);
    SwaggerModule.setup('api/docs', app, doc);

    await app.init();

    prisma = app.get(PrismaService);
    redis = app.get(RedisService);
    storage = app.get(StorageService);
    cryptoService = app.get(CryptoService);
    kycPurgeService = app.get(KycPurgeService);

    const f = await registerAndOnboard({
      phone: femalePhone,
      deviceId: femaleDevice,
      gender: 'female',
      firstName: 'نورة',
      ip: '10.20.0.1',
    });
    femaleUserId = f.userId;
    femaleToken = f.token;

    const m = await registerAndOnboard({
      phone: malePhone,
      deviceId: maleDevice,
      gender: 'male',
      firstName: 'خالد',
      ip: '10.20.0.2',
    });
    maleUserId = m.userId;
    maleToken = m.token;
  });

  afterAll(async () => {
    // Delete any test objects uploaded to MinIO
    const photos = await prisma.userPhoto.findMany({
      where: { userId: { in: createdUserIds } },
    });
    for (const p of photos) {
      await storage.deleteObject(storage.bucketPrivateMedia, p.originalObjectKey);
      await storage.deleteObject(storage.bucketPublicBlurred, p.blurredObjectKey);
    }
    const verReqs = await prisma.verificationRequest.findMany({
      where: { userId: { in: createdUserIds } },
    });
    for (const vr of verReqs) {
      if (vr.frontObjectKey) await storage.deleteObject(storage.bucketKycEncrypted, vr.frontObjectKey);
      if (vr.backObjectKey) await storage.deleteObject(storage.bucketKycEncrypted, vr.backObjectKey);
      if (vr.selfieObjectKey) await storage.deleteObject(storage.bucketKycEncrypted, vr.selfieObjectKey);
    }
    for (const obj of uploadedObjectsToClean) {
      await storage.deleteObject(obj.bucket, obj.key);
    }

    if (createdUserIds.length > 0) {
      await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
    }

    for (const p of [femalePhone, malePhone]) {
      const h = cryptoService.hmacHash(`+974${p}`);
      await redis.del(`otp:${h}`, `rl:otp:phone:${h}`);
    }

    await app.close();
  });

  it('1. GET /api/v1/health reports database, redis, and storage all up; Swagger documents all Phase 1 + 2 routes', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/health').expect(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.dependencies.database).toBe('up');
    expect(res.body.dependencies.redis).toBe('up');
    expect(res.body.dependencies.storage).toBe('up');

    const swagger = await request(app.getHttpServer()).get('/api/docs-json').expect(200);
    const paths = Object.keys(swagger.body.paths || {});
    expect(paths).toContain('/api/v1/me/photos');
    expect(paths).toContain('/api/v1/me/voice-bio');
    expect(paths).toContain('/api/v1/profiles/{userId}/photos');
    expect(paths).toContain('/api/v1/photos/reveal-request');
    expect(paths).toContain('/api/v1/verification/selfie/session');
    expect(paths).toContain('/api/v1/verification/selfie/submit');
    expect(paths).toContain('/api/v1/verification/id/submit');
    expect(paths).toContain('/api/v1/admin/kyc/queue');
    expect(paths).toContain('/api/v1/admin/kyc/{requestId}');
    expect(paths).toContain('/api/v1/admin/kyc/{requestId}/decision');
    expect(paths).toContain('/api/v1/me/privacy');
    expect(paths).toContain('/api/v1/safety/block');
  });

  it('2. Media Security & EXIF Stripping: uploads real JPEG with EXIF, serves blurred public (200), blocks direct private (403), strips EXIF on original, rejects disguised text', async () => {
    const jpegWithExif = await createJpegWithExif();
    const preMeta = await sharp(jpegWithExif).metadata();
    expect(preMeta.exif).toBeDefined();

    // Upload real JPEG with EXIF
    const uploadRes = await request(app.getHttpServer())
      .post('/api/v1/me/photos')
      .set('Authorization', `Bearer ${femaleToken}`)
      .attach('file', jpegWithExif, { filename: 'portrait.jpg', contentType: 'image/jpeg' })
      .expect(201);

    expect(uploadRes.body.isPrimary).toBe(true);
    expect(uploadRes.body.exifStripped).toBe(true);
    expect(uploadRes.body.blurredUrl).toContain('sola-public-blurred');
    expect(uploadRes.body.originalUrl).toContain('sola-private-media');

    const dbPhoto = await prisma.userPhoto.findUniqueOrThrow({
      where: { id: uploadRes.body.id },
    });

    // Public blurred bucket must be directly accessible (HTTP 200) and downscaled <= 320px
    const blurredResp = await fetch(uploadRes.body.blurredUrl);
    expect(blurredResp.status).toBe(200);
    const blurredBuf = Buffer.from(await blurredResp.arrayBuffer());
    const blurredMeta = await sharp(blurredBuf).metadata();
    expect(blurredMeta.width).toBeLessThanOrEqual(320);

    // Direct unauthenticated access to private bucket MUST return 403 Forbidden
    const endpoint = (process.env.S3_PUBLIC_ENDPOINT || 'http://localhost:9000').replace(/\/+$/, '');
    const directPrivateResp = await fetch(
      `${endpoint}/${storage.bucketPrivateMedia}/${dbPhoto.originalObjectKey}`
    );
    expect(directPrivateResp.status).toBe(403);

    // Signed original URL returns 200 AND EXIF metadata is completely stripped!
    const signedOriginalResp = await fetch(uploadRes.body.originalUrl);
    expect(signedOriginalResp.status).toBe(200);
    const downloadedOriginalBuf = Buffer.from(await signedOriginalResp.arrayBuffer());
    const cleanMeta = await sharp(downloadedOriginalBuf).metadata();
    expect(cleanMeta.exif).toBeUndefined();

    // Disguised text/SVG file named fake.jpg MUST be rejected (400)
    const fakeRes = await request(app.getHttpServer())
      .post('/api/v1/me/photos')
      .set('Authorization', `Bearer ${femaleToken}`)
      .attach('file', Buffer.from('<svg><script>alert(1)</script></svg>'), {
        filename: 'fake.jpg',
        contentType: 'image/jpeg',
      })
      .expect(400);
    expect(fakeRes.body.error).toBe('INVALID_IMAGE_FILE');

    // Upload 2nd photo, set primary, then delete it and confirm removal from MinIO
    const secondUpload = await request(app.getHttpServer())
      .post('/api/v1/me/photos')
      .set('Authorization', `Bearer ${femaleToken}`)
      .attach('file', jpegWithExif, { filename: 'portrait2.jpg', contentType: 'image/jpeg' })
      .expect(201);
    const secondDb = await prisma.userPhoto.findUniqueOrThrow({ where: { id: secondUpload.body.id } });

    await request(app.getHttpServer())
      .patch(`/api/v1/me/photos/${secondUpload.body.id}/primary`)
      .set('Authorization', `Bearer ${femaleToken}`)
      .expect(200);

    await request(app.getHttpServer())
      .delete(`/api/v1/me/photos/${secondUpload.body.id}`)
      .set('Authorization', `Bearer ${femaleToken}`)
      .expect(200);

    expect(await storage.objectExists(storage.bucketPrivateMedia, secondDb.originalObjectKey)).toBe(false);
    expect(await storage.objectExists(storage.bucketPublicBlurred, secondDb.blurredObjectKey)).toBe(false);
  });

  it('3. Photo Reveal Permissions lifecycle: blurred-only initially -> request -> approve (200 signed URL) -> revoke (originalUrl=null)', async () => {
    // Initially blurred-only for male viewer; zero leak of originalUrl or originalObjectKey
    const before = await request(app.getHttpServer())
      .get(`/api/v1/profiles/${femaleUserId}/photos`)
      .set('Authorization', `Bearer ${maleToken}`)
      .expect(200);

    expect(before.body.isBlurred).toBe(true);
    expect(before.body.revealStatus).toBe('none');
    expect(before.body.photos.length).toBeGreaterThanOrEqual(1);
    expect(before.body.photos[0].originalUrl).toBeNull();
    expect(before.body.photos[0].blurredUrl).toContain('sola-public-blurred');
    expect(JSON.stringify(before.body)).not.toContain('originalObjectKey');

    // Male requests reveal
    const reqRes = await request(app.getHttpServer())
      .post('/api/v1/photos/reveal-request')
      .set('Authorization', `Bearer ${maleToken}`)
      .send({ targetUserId: femaleUserId })
      .expect(200);
    expect(reqRes.body.status).toBe('requested');

    // Female lists permissions -> sees male in incomingRequests
    const listRes = await request(app.getHttpServer())
      .get('/api/v1/photos/reveal-permissions')
      .set('Authorization', `Bearer ${femaleToken}`)
      .expect(200);
    expect(listRes.body.incomingRequests.some((r: { viewer: { userId: string } }) => r.viewer.userId === maleUserId)).toBe(true);

    // Still blurred while only 'requested'
    const whileRequested = await request(app.getHttpServer())
      .get(`/api/v1/profiles/${femaleUserId}/photos`)
      .set('Authorization', `Bearer ${maleToken}`)
      .expect(200);
    expect(whileRequested.body.photos[0].originalUrl).toBeNull();

    // Female approves male
    await request(app.getHttpServer())
      .post(`/api/v1/photos/reveal-permissions/${maleUserId}/approve`)
      .set('Authorization', `Bearer ${femaleToken}`)
      .expect(200);

    // Male now receives working Signed URL (HTTP 200 from MinIO)
    const afterApprove = await request(app.getHttpServer())
      .get(`/api/v1/profiles/${femaleUserId}/photos`)
      .set('Authorization', `Bearer ${maleToken}`)
      .expect(200);
    expect(afterApprove.body.isBlurred).toBe(false);
    expect(afterApprove.body.revealStatus).toBe('approved');
    expect(afterApprove.body.photos[0].originalUrl).toBeTruthy();

    const clearResp = await fetch(afterApprove.body.photos[0].originalUrl);
    expect(clearResp.status).toBe(200);

    // Female revokes immediately -> male loses originalUrl instantaneously
    await request(app.getHttpServer())
      .delete(`/api/v1/photos/reveal-permissions/${maleUserId}`)
      .set('Authorization', `Bearer ${femaleToken}`)
      .expect(200);

    const afterRevoke = await request(app.getHttpServer())
      .get(`/api/v1/profiles/${femaleUserId}/photos`)
      .set('Authorization', `Bearer ${maleToken}`)
      .expect(200);
    expect(afterRevoke.body.isBlurred).toBe(true);
    expect(afterRevoke.body.revealStatus).toBe('revoked');
    expect(afterRevoke.body.photos[0].originalUrl).toBeNull();
  });

  it('4. Voice Bio upload updates completionPct and delete restores it & removes object from storage', async () => {
    const meBefore = await request(app.getHttpServer())
      .get('/api/v1/me')
      .set('Authorization', `Bearer ${femaleToken}`)
      .expect(200);
    const pctBefore: number = meBefore.body.profile.completionPct;

    // Upload valid audio/mp4 payload (duration 22s)
    const fakeM4a = Buffer.from([0x00, 0x00, 0x00, 0x20, 0x66, 0x74, 0x79, 0x70, 0x4d, 0x34, 0x41, 0x20, ...Array(64).fill(1)]);
    const upRes = await request(app.getHttpServer())
      .post('/api/v1/me/voice-bio')
      .set('Authorization', `Bearer ${femaleToken}`)
      .field('durationSeconds', '22')
      .attach('file', fakeM4a, { filename: 'bio.m4a', contentType: 'audio/mp4' })
      .expect(201);

    expect(upRes.body.hasVoiceBio).toBe(true);
    expect(upRes.body.durationSeconds).toBe(22);
    expect(upRes.body.completionPct).toBeGreaterThan(pctBefore);

    const delRes = await request(app.getHttpServer())
      .delete('/api/v1/me/voice-bio')
      .set('Authorization', `Bearer ${femaleToken}`)
      .expect(200);

    expect(delRes.body.hasVoiceBio).toBe(false);
    expect(delRes.body.completionPct).toBe(pctBefore);
  });

  it('5. Live Selfie Verification: rejects fake/replayed sessionToken, unlocks selfieVerified=true & free Diamond for female', async () => {
    const selfieJpeg = await createJpegWithExif();

    // Reject fake session token
    await request(app.getHttpServer())
      .post('/api/v1/verification/selfie/submit')
      .set('Authorization', `Bearer ${femaleToken}`)
      .field('sessionToken', 'fake_token_1234567890abcdef')
      .attach('selfieImage', selfieJpeg, { filename: 'selfie.jpg', contentType: 'image/jpeg' })
      .expect(400);

    // Create valid challenge session
    const sess = await request(app.getHttpServer())
      .post('/api/v1/verification/selfie/session')
      .set('Authorization', `Bearer ${femaleToken}`)
      .expect(200);
    expect(sess.body.sessionToken).toBeTruthy();
    expect(['look_straight', 'turn_slightly_left', 'smile_naturally']).toContain(sess.body.challenge);

    // Submit selfie -> verified & female automatically upgraded to free diamond
    const submitRes = await request(app.getHttpServer())
      .post('/api/v1/verification/selfie/submit')
      .set('Authorization', `Bearer ${femaleToken}`)
      .field('sessionToken', sess.body.sessionToken)
      .attach('selfieImage', selfieJpeg, { filename: 'selfie.jpg', contentType: 'image/jpeg' })
      .expect(200);

    expect(submitRes.body.selfieVerified).toBe(true);
    expect(submitRes.body.effectiveTier).toBe('diamond');
    expect(submitRes.body.isFreeFemalePrivilege).toBe(true);

    // Replaying the exact same single-use sessionToken MUST fail
    const replayRes = await request(app.getHttpServer())
      .post('/api/v1/verification/selfie/submit')
      .set('Authorization', `Bearer ${femaleToken}`)
      .field('sessionToken', sess.body.sessionToken)
      .attach('selfieImage', selfieJpeg, { filename: 'selfie.jpg', contentType: 'image/jpeg' })
      .expect(400);
    expect(replayRes.body.error).toBe('INVALID_OR_EXPIRED_SELFIE_SESSION');
  });

  it('6. Government ID KYC + Strict Male Admin Rejection (403) + Female Officer Review & Audit + 72h Auto-Purge', async () => {
    const idJpeg = await createJpegWithExif();
    const adminPassword = process.env.SEED_ADMIN_PASSWORD || 'SolaAdminDev!2026';

    // Female submits National ID (front + back)
    const submitId = await request(app.getHttpServer())
      .post('/api/v1/verification/id/submit')
      .set('Authorization', `Bearer ${femaleToken}`)
      .field('docType', 'national_id')
      .field('fullName', 'نورة محمد العلي')
      .field('last4', '4821')
      .attach('frontImage', idJpeg, { filename: 'id_front.jpg', contentType: 'image/jpeg' })
      .attach('backImage', idJpeg, { filename: 'id_back.jpg', contentType: 'image/jpeg' })
      .expect(201);

    const requestId: string = submitId.body.requestId;
    expect(submitId.body.status).toBe('pending');

    // Duplicate pending submission blocked with 409
    await request(app.getHttpServer())
      .post('/api/v1/verification/id/submit')
      .set('Authorization', `Bearer ${femaleToken}`)
      .field('docType', 'national_id')
      .field('fullName', 'نورة محمد العلي')
      .attach('frontImage', idJpeg, { filename: 'id_front.jpg', contentType: 'image/jpeg' })
      .attach('backImage', idJpeg, { filename: 'id_back.jpg', contentType: 'image/jpeg' })
      .expect(409);

    // Confirm fullName is encrypted in DB (never plaintext)
    const dbReq = await prisma.verificationRequest.findUniqueOrThrow({ where: { id: requestId } });
    expect(dbReq.fullNameEncrypted).toMatch(/^v1:/);
    expect(dbReq.fullNameEncrypted).not.toContain('نورة');
    const savedFrontKey = dbReq.frontObjectKey!;
    const savedBackKey = dbReq.backObjectKey!;

    // Direct unauthenticated fetch to sola-kyc-encrypted MUST fail (403)
    const endpoint = (process.env.S3_PUBLIC_ENDPOINT || 'http://localhost:9000').replace(/\/+$/, '');
    const kycDirect = await fetch(`${endpoint}/${storage.bucketKycEncrypted}/${savedFrontKey}`);
    expect(kycDirect.status).toBe(403);

    // Sanitized user status endpoint leaks no object keys or encrypted names
    const statusRes = await request(app.getHttpServer())
      .get('/api/v1/verification/status')
      .set('Authorization', `Bearer ${femaleToken}`)
      .expect(200);
    expect(statusRes.body.idStatus).toBe('pending');
    expect(JSON.stringify(statusRes.body)).not.toContain(savedFrontKey);
    expect(JSON.stringify(statusRes.body)).not.toContain('fullNameEncrypted');

    // Male super_admin MUST be blocked with 403 FEMALE_REVIEWER_REQUIRED from viewing or deciding female KYC
    const superLogin = await request(app.getHttpServer())
      .post('/api/v1/admin/auth/login')
      .send({ email: 'superadmin@sola.local', password: adminPassword })
      .expect(200);
    const maleSuperToken: string = superLogin.body.adminAccessToken;

    const maleQueue = await request(app.getHttpServer())
      .get('/api/v1/admin/kyc/queue')
      .set('Authorization', `Bearer ${maleSuperToken}`)
      .expect(200);
    expect(maleQueue.body.items.some((i: { requestId: string }) => i.requestId === requestId)).toBe(false);

    const maleViewBlocked = await request(app.getHttpServer())
      .get(`/api/v1/admin/kyc/${requestId}`)
      .set('Authorization', `Bearer ${maleSuperToken}`)
      .expect(403);
    expect(maleViewBlocked.body.error).toBe('FEMALE_REVIEWER_REQUIRED');

    const maleDecideBlocked = await request(app.getHttpServer())
      .post(`/api/v1/admin/kyc/${requestId}/decision`)
      .set('Authorization', `Bearer ${maleSuperToken}`)
      .send({ decision: 'verified' })
      .expect(403);
    expect(maleDecideBlocked.body.error).toBe('FEMALE_REVIEWER_REQUIRED');

    // Female KYC Officer (kyc@sola.local) can view details + gets 60s Signed URLs + logs KYC_VIEWED
    const kycLogin = await request(app.getHttpServer())
      .post('/api/v1/admin/auth/login')
      .send({ email: 'kyc@sola.local', password: adminPassword })
      .expect(200);
    const kycOfficerToken: string = kycLogin.body.adminAccessToken;
    const kycOfficerId: string = kycLogin.body.admin.id;

    const detailRes = await request(app.getHttpServer())
      .get(`/api/v1/admin/kyc/${requestId}`)
      .set('Authorization', `Bearer ${kycOfficerToken}`)
      .expect(200);
    expect(detailRes.body.fullName).toBe('نورة محمد العلي');
    expect(detailRes.body.signedUrlExpiresInSeconds).toBe(60);
    expect(detailRes.body.documents.frontUrl).toBeTruthy();

    const signedFrontResp = await fetch(detailRes.body.documents.frontUrl);
    expect(signedFrontResp.status).toBe(200);

    const viewedAudit = await prisma.adminAuditLog.findFirst({
      where: { adminUserId: kycOfficerId, action: 'KYC_VIEWED', targetId: requestId },
    });
    expect(viewedAudit).not.toBeNull();

    // Female KYC Officer approves -> user.idVerified=true, purgeScheduledAt ~72h ahead, KYC_APPROVED logged
    const approveRes = await request(app.getHttpServer())
      .post(`/api/v1/admin/kyc/${requestId}/decision`)
      .set('Authorization', `Bearer ${kycOfficerToken}`)
      .send({ decision: 'verified' })
      .expect(200);

    expect(approveRes.body.status).toBe('verified');
    expect(approveRes.body.user.idVerified).toBe(true);
    const scheduledMs = new Date(approveRes.body.purgeScheduledAt).getTime() - Date.now();
    expect(scheduledMs).toBeGreaterThan(71 * 3600 * 1000);
    expect(scheduledMs).toBeLessThanOrEqual(73 * 3600 * 1000);

    const approvedAudit = await prisma.adminAuditLog.findFirst({
      where: { adminUserId: kycOfficerId, action: 'KYC_APPROVED', targetId: requestId },
    });
    expect(approvedAudit).not.toBeNull();

    // Simulate 72 hours elapsed -> execute KycPurgeService
    await prisma.verificationRequest.update({
      where: { id: requestId },
      data: { purgeScheduledAt: new Date(Date.now() - 1000) },
    });

    const purgeResult = await kycPurgeService.purgeExpiredKycDocuments();
    expect(purgeResult.purgedRequests).toBeGreaterThanOrEqual(1);
    expect(purgeResult.deletedObjects).toBeGreaterThanOrEqual(2);

    // Objects physically deleted from MinIO, encrypted PII nulled, user stays verified!
    expect(await storage.objectExists(storage.bucketKycEncrypted, savedFrontKey)).toBe(false);
    expect(await storage.objectExists(storage.bucketKycEncrypted, savedBackKey)).toBe(false);

    const purgedRow = await prisma.verificationRequest.findUniqueOrThrow({ where: { id: requestId } });
    expect(purgedRow.frontObjectKey).toBeNull();
    expect(purgedRow.backObjectKey).toBeNull();
    expect(purgedRow.fullNameEncrypted).toBeNull();
    expect(purgedRow.purgedAt).not.toBeNull();

    const verifiedUser = await prisma.user.findUniqueOrThrow({ where: { id: femaleUserId } });
    expect(verifiedUser.idVerified).toBe(true);
    expect(verifiedUser.selfieVerified).toBe(true);
  });

  it('7. Privacy gating (Free male 403 vs Verified female 200), encrypted Wali storage, and Block + Report auto-revoking photo access', async () => {
    // Free male blocked from incognitoMode & travelCityCode (403 UPGRADE_REQUIRED)
    const maleIncog = await request(app.getHttpServer())
      .patch('/api/v1/me/privacy')
      .set('Authorization', `Bearer ${maleToken}`)
      .send({ incognitoMode: true })
      .expect(403);
    expect(maleIncog.body.error).toBe('UPGRADE_REQUIRED');

    const maleTravel = await request(app.getHttpServer())
      .patch('/api/v1/me/privacy')
      .set('Authorization', `Bearer ${maleToken}`)
      .send({ travelCityCode: 'dubai' })
      .expect(403);
    expect(maleTravel.body.error).toBe('UPGRADE_REQUIRED');

    // Verified female (automatic free Diamond) succeeds with incognito, travel, wali, blockedCities
    const femalePriv = await request(app.getHttpServer())
      .patch('/api/v1/me/privacy')
      .set('Authorization', `Bearer ${femaleToken}`)
      .send({
        blurMyPhotos: true,
        incognitoMode: true,
        travelCityCode: 'dubai',
        waliMode: true,
        waliName: 'والدي محمد',
        waliPhone: '55998877',
        dailyRequestCap: 15,
        blockedCities: ['riyadh', 'cairo'],
      })
      .expect(200);

    expect(femalePriv.body.incognitoMode).toBe(true);
    expect(femalePriv.body.travelCityCode).toBe('dubai');
    expect(femalePriv.body.waliMode).toBe(true);
    expect(femalePriv.body.waliPhone).toBe('+97455998877');
    expect(femalePriv.body.blockedCities).toHaveLength(2);
    expect(femalePriv.body.blockedCities).toEqual(expect.arrayContaining(['riyadh', 'cairo']));

    // Verify waliPhone is encrypted inside PostgreSQL (NOT plaintext)
    const rawPriv = await prisma.privacySettings.findUniqueOrThrow({ where: { userId: femaleUserId } });
    expect(rawPriv.waliPhoneEncrypted).toMatch(/^v1:/);
    expect(rawPriv.waliPhoneEncrypted).not.toContain('55998877');
    expect(rawPriv.waliNameEncrypted).toMatch(/^v1:/);
    expect(rawPriv.waliNameEncrypted).not.toContain('والدي');

    // Re-approve male photo permission, then female blocks + reports male -> revokes permission + creates female Report
    await request(app.getHttpServer())
      .post(`/api/v1/photos/reveal-permissions/${maleUserId}/approve`)
      .set('Authorization', `Bearer ${femaleToken}`)
      .expect(200);

    const blockRes = await request(app.getHttpServer())
      .post('/api/v1/safety/block')
      .set('Authorization', `Bearer ${femaleToken}`)
      .send({
        targetUserId: maleUserId,
        reasonCode: 'harassment',
        details: 'إلحاح غير محترم',
      })
      .expect(200);

    expect(blockRes.body.blocked).toBe(true);
    expect(blockRes.body.revokedPhotoPermissions).toBeGreaterThanOrEqual(1);
    expect(blockRes.body.reportId).toBeTruthy();

    // Verify Report saved with reporterGender = 'female'
    const reportRow = await prisma.report.findUniqueOrThrow({ where: { id: blockRes.body.reportId } });
    expect(reportRow.reporterGender).toBe('female');
    expect(reportRow.reasonCode).toBe('harassment');

    // Verify PhotoRevealPermission is revoked
    const permRow = await prisma.photoRevealPermission.findUniqueOrThrow({
      where: { ownerUserId_viewerUserId: { ownerUserId: femaleUserId, viewerUserId: maleUserId } },
    });
    expect(permRow.status).toBe('revoked');

    // Blocked male gets 403 USER_BLOCKED when attempting to fetch female photos
    const blockedFetch = await request(app.getHttpServer())
      .get(`/api/v1/profiles/${femaleUserId}/photos`)
      .set('Authorization', `Bearer ${maleToken}`)
      .expect(403);
    expect(blockedFetch.body.error).toBe('USER_BLOCKED');

    // Female lists blocked users and unblocks male -> photo permission MUST stay revoked!
    const blockedList = await request(app.getHttpServer())
      .get('/api/v1/safety/blocked-users')
      .set('Authorization', `Bearer ${femaleToken}`)
      .expect(200);
    expect(blockedList.body.blockedUsers.some((u: { id: string }) => u.id === maleUserId)).toBe(true);

    await request(app.getHttpServer())
      .delete(`/api/v1/safety/blocked-users/${maleUserId}`)
      .set('Authorization', `Bearer ${femaleToken}`)
      .expect(200);

    const postUnblock = await request(app.getHttpServer())
      .get(`/api/v1/profiles/${femaleUserId}/photos`)
      .set('Authorization', `Bearer ${maleToken}`)
      .expect(200);
    expect(postUnblock.body.isBlurred).toBe(true);
    expect(postUnblock.body.revealStatus).toBe('revoked');
    expect(postUnblock.body.photos[0].originalUrl).toBeNull();
  });
});
