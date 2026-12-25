import 'dotenv/config';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { CryptoService } from '../src/common/crypto/crypto.service';
import { RedisService } from '../src/common/redis/redis.service';
import { PrismaService } from '../src/prisma/prisma.service';

describe('Sola Phase 1 Core API (E2E)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let redis: RedisService;
  let cryptoService: CryptoService;

  const uniqueSuffix = String(Date.now()).slice(-6);
  const testPhoneRateLimit = `50${uniqueSuffix}`;
  const testPhoneFemale = `51${uniqueSuffix}`;
  const testPhoneRotation = `52${uniqueSuffix}`;
  const testDeviceFemale = `e2e-device-female-${uniqueSuffix}`;
  const testDeviceRotation = `e2e-device-rot-${uniqueSuffix}`;
  const createdUserIds: string[] = [];
  const createdCooldownHashes: string[] = [];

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
    cryptoService = app.get(CryptoService);
  });

  afterAll(async () => {
    // Clean up test data cleanly without touching seeded records
    if (createdUserIds.length > 0) {
      await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
    }
    if (createdCooldownHashes.length > 0) {
      await prisma.cooldownRegistry.deleteMany({
        where: { identifierHash: { in: createdCooldownHashes } },
      });
    }

    // Clear test rate-limit / OTP keys in Redis
    const testPhones = [testPhoneRateLimit, testPhoneFemale, testPhoneRotation];
    for (const p of testPhones) {
      const h = cryptoService.hmacHash(`+974${p}`);
      await redis.del(`otp:${h}`, `rl:otp:phone:${h}`);
    }
    const ipHash = cryptoService.hmacHash('::ffff:127.0.0.1');
    const ipHash2 = cryptoService.hmacHash('127.0.0.1');
    await redis.del(`rl:otp:ip:${ipHash}`, `rl:otp:ip:${ipHash2}`);

    await app.close();
  });

  it('1. GET /api/v1/health reports database: up and redis: up, and Swagger documents all Phase 1 routes', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/health').expect(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.dependencies.database).toBe('up');
    expect(res.body.dependencies.redis).toBe('up');
    expect(res.body.contracts.supportedCountries).toContain('QA');

    const swaggerRes = await request(app.getHttpServer()).get('/api/docs-json').expect(200);
    const paths = Object.keys(swaggerRes.body.paths || {});
    expect(paths).toContain('/api/v1/health');
    expect(paths).toContain('/api/v1/auth/otp/request');
    expect(paths).toContain('/api/v1/auth/otp/verify');
    expect(paths).toContain('/api/v1/auth/refresh');
    expect(paths).toContain('/api/v1/onboarding/complete');
    expect(paths).toContain('/api/v1/me');
    expect(paths).toContain('/api/v1/me/profile');
    expect(paths).toContain('/api/v1/config/bootstrap');
    expect(paths).toContain('/api/v1/admin/auth/login');
    expect(paths).toContain('/api/v1/admin/auth/me');
  });

  it('2. GET /api/v1/config/bootstrap returns seeded countries, lookups, and remote config', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/config/bootstrap').expect(200);
    expect(res.body.countries).toHaveLength(6);
    expect(res.body.remoteConfig.maintenance_mode).toBe(false);
    expect(res.body.remoteConfig.free_daily_likes_limit).toBe(5);
    expect(res.body.lookups.cities.length).toBeGreaterThanOrEqual(9);
  });

  it('3. OTP full lifecycle: 5 wrong attempts -> 429 & OTP deleted; 4th request in 10m -> 429 rate limit', async () => {
    // Request #1
    const r1 = await request(app.getHttpServer())
      .post('/api/v1/auth/otp/request')
      .set('x-forwarded-for', `10.1.0.1`)
      .send({ countryCode: 'QA', phone: testPhoneRateLimit })
      .expect(200);
    expect(r1.body.sent).toBe(true);
    expect(r1.body.devOtp).toMatch(/^\d{6}$/);

    const wrongOtp = r1.body.devOtp === '000000' ? '999999' : '000000';

    // 4 wrong attempts -> 401
    for (let i = 1; i <= 4; i++) {
      const fail = await request(app.getHttpServer())
        .post('/api/v1/auth/otp/verify')
        .send({
          countryCode: 'QA',
          phone: testPhoneRateLimit,
          otp: wrongOtp,
          deviceId: 'e2e-otp-device',
        })
        .expect(401);
      expect(fail.body.error).toBe('OTP_INVALID');
      expect(fail.body.remainingAttempts).toBe(5 - i);
    }

    // 5th wrong attempt -> 429 and OTP deleted immediately
    const fifth = await request(app.getHttpServer())
      .post('/api/v1/auth/otp/verify')
      .send({
        countryCode: 'QA',
        phone: testPhoneRateLimit,
        otp: wrongOtp,
        deviceId: 'e2e-otp-device',
      })
      .expect(429);
    expect(fifth.body.error).toBe('OTP_MAX_ATTEMPTS_EXCEEDED');

    // Even the real OTP is now invalidated
    await request(app.getHttpServer())
      .post('/api/v1/auth/otp/verify')
      .send({
        countryCode: 'QA',
        phone: testPhoneRateLimit,
        otp: r1.body.devOtp,
        deviceId: 'e2e-otp-device',
      })
      .expect(401);

    // Requests #2 and #3 succeed; #4 triggers per-phone 429 rate limit
    await request(app.getHttpServer())
      .post('/api/v1/auth/otp/request')
      .set('x-forwarded-for', `10.1.0.2`)
      .send({ countryCode: 'QA', phone: testPhoneRateLimit })
      .expect(200);

    await request(app.getHttpServer())
      .post('/api/v1/auth/otp/request')
      .set('x-forwarded-for', `10.1.0.3`)
      .send({ countryCode: 'QA', phone: testPhoneRateLimit })
      .expect(200);

    const r4 = await request(app.getHttpServer())
      .post('/api/v1/auth/otp/request')
      .set('x-forwarded-for', `10.1.0.4`)
      .send({ countryCode: 'QA', phone: testPhoneRateLimit })
      .expect(429);
    expect(r4.body.error).toBe('OTP_PHONE_RATE_LIMITED');
  });

  it('4. Refresh Token Rotation + Reuse Detection revokes the entire token family', async () => {
    const reqOtp = await request(app.getHttpServer())
      .post('/api/v1/auth/otp/request')
      .set('x-forwarded-for', `10.2.0.1`)
      .send({ countryCode: 'QA', phone: testPhoneRotation })
      .expect(200);

    const verified = await request(app.getHttpServer())
      .post('/api/v1/auth/otp/verify')
      .send({
        countryCode: 'QA',
        phone: testPhoneRotation,
        otp: reqOtp.body.devOtp,
        deviceId: testDeviceRotation,
        platform: 'ios',
      })
      .expect(200);

    createdUserIds.push(verified.body.user.id);
    const rt1: string = verified.body.refreshToken;
    expect(verified.body.accessToken).toBeTruthy();
    expect(rt1).toBeTruthy();

    // Rotate rt1 -> rt2
    const rotated = await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: rt1, deviceId: testDeviceRotation })
      .expect(200);

    const rt2: string = rotated.body.refreshToken;
    expect(rt2).toBeTruthy();
    expect(rt2).not.toBe(rt1);

    // Replay old rt1 -> Reuse Detection triggers 401 and revokes entire family (including rt2)
    const reuseRes = await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: rt1, deviceId: testDeviceRotation })
      .expect(401);
    expect(reuseRes.body.error).toBe('REFRESH_TOKEN_REUSE_DETECTED');

    // rt2 is now revoked too!
    await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: rt2, deviceId: testDeviceRotation })
      .expect(401);
  });

  it('5. Female onboarding keeps selfieVerified=false & effectiveTier=free; profile edit updates completionPct & blocks Arabic phones/apps; delete enforces 7-day cooldown', async () => {
    const reqOtp = await request(app.getHttpServer())
      .post('/api/v1/auth/otp/request')
      .set('x-forwarded-for', `10.3.0.1`)
      .send({ countryCode: 'QA', phone: testPhoneFemale, deviceId: testDeviceFemale })
      .expect(200);

    const verified = await request(app.getHttpServer())
      .post('/api/v1/auth/otp/verify')
      .send({
        countryCode: 'QA',
        phone: testPhoneFemale,
        otp: reqOtp.body.devOtp,
        deviceId: testDeviceFemale,
        platform: 'android',
      })
      .expect(200);

    const femaleUserId: string = verified.body.user.id;
    const femaleAccessToken: string = verified.body.accessToken;
    createdUserIds.push(femaleUserId);
    createdCooldownHashes.push(
      cryptoService.hmacHash(`+974${testPhoneFemale}`),
      cryptoService.hmacHash(testDeviceFemale)
    );

    // Complete onboarding as female
    const onboardRes = await request(app.getHttpServer())
      .post('/api/v1/onboarding/complete')
      .set('Authorization', `Bearer ${femaleAccessToken}`)
      .send({
        gender: 'female',
        marriageTimeline: 'six_to_twelve_months',
        firstName: 'نورة',
        age: 25,
        countryCode: 'QA',
        cityCode: 'doha',
        heightCm: 164,
        weightKg: 58,
        skinTone: 'wheatish',
        prayerLevel: 'five_daily',
        neighborhood: 'لوسيل',
      })
      .expect(200);

    // Security invariant: female is NEVER auto-verified upon onboarding
    expect(onboardRes.body.user.selfieVerified).toBe(false);
    expect(onboardRes.body.user.effectiveTier).toBe('free');
    expect(onboardRes.body.user.isFreeFemalePrivilege).toBe(false);
    expect(onboardRes.body.user.onboardingCompleted).toBe(true);
    const initialCompletion = onboardRes.body.profile.completionPct;
    expect(initialCompletion).toBeGreaterThan(0);

    // Verify GET /api/v1/me never leaks raw encrypted phone/wali fields
    const meRes = await request(app.getHttpServer())
      .get('/api/v1/me')
      .set('Authorization', `Bearer ${femaleAccessToken}`)
      .expect(200);
    expect(meRes.body.verification.selfieVerified).toBe(false);
    expect(meRes.body.entitlements.effectiveTier).toBe('free');
    expect(meRes.body.user.phoneEncrypted).toBeUndefined();
    expect(meRes.body.user.phoneHash).toBeUndefined();
    expect(meRes.body.privacySummary.waliPhoneEncrypted).toBeUndefined();

    // Update profile with clean respectful text -> completionPct increases
    const patchClean = await request(app.getHttpServer())
      .patch('/api/v1/me/profile')
      .set('Authorization', `Bearer ${femaleAccessToken}`)
      .send({
        education: 'ماجستير هندسة معمارية',
        occupation: 'مهندسة تصميم حضري',
        religiousPractice: 'محافظة وملتزمة بالصلاة',
        maritalStatus: 'عزباء',
        childrenStatus: 'ترغب بالأطفال بإذن الله',
        bio: 'أبحث عن زواج جاد وهادئ يقوم على المودة والرحمة والاحترام المتبادل.',
      })
      .expect(200);
    expect(patchClean.body.profile.completionPct).toBeGreaterThan(initialCompletion);

    // Content Filter checks: Arabic-Indic phone, spaced digits, tatweel WhatsApp -> 422
    const arabicDigitsBlock = await request(app.getHttpServer())
      .patch('/api/v1/me/profile')
      .set('Authorization', `Bearer ${femaleAccessToken}`)
      .send({ bio: 'تواصل معي على رقمي ٠٥٥١٢٣٤٥٦٧ لمزيد من التفاصيل' })
      .expect(422);
    expect(arabicDigitsBlock.body.error).toBe('CONTENT_POLICY_VIOLATION');

    await request(app.getHttpServer())
      .patch('/api/v1/me/profile')
      .set('Authorization', `Bearer ${femaleAccessToken}`)
      .send({ bio: 'رقمي هو 5 5 1 2 3 4 5 6 للجادين فقط' })
      .expect(422);

    await request(app.getHttpServer())
      .patch('/api/v1/me/profile')
      .set('Authorization', `Bearer ${femaleAccessToken}`)
      .send({ bio: 'ممكن نكمل الكلام على واتـساب بعد إذنك' })
      .expect(422);

    // Verify FlaggedContentLog entries were recorded in DB
    const flaggedCount = await prisma.flaggedContentLog.count({
      where: { userId: femaleUserId },
    });
    expect(flaggedCount).toBeGreaterThanOrEqual(3);

    // Devices & Invites endpoints
    await request(app.getHttpServer())
      .post('/api/v1/me/devices')
      .set('Authorization', `Bearer ${femaleAccessToken}`)
      .send({
        deviceId: testDeviceFemale,
        platform: 'android',
        pushToken: 'ExponentPushToken[test123]',
        appVersion: '1.0.0',
      })
      .expect(200);

    const invRes = await request(app.getHttpServer())
      .get('/api/v1/me/invites')
      .set('Authorization', `Bearer ${femaleAccessToken}`)
      .expect(200);
    expect(invRes.body.referralCode).toMatch(/^SOLA/);
    expect(invRes.body.inviteCount).toBe(0);

    // Delete account -> enforces 7-day CooldownRegistry on phone & device
    const delRes = await request(app.getHttpServer())
      .delete('/api/v1/account')
      .set('Authorization', `Bearer ${femaleAccessToken}`)
      .send({ deviceId: testDeviceFemale })
      .expect(200);
    expect(delRes.body.deleted).toBe(true);
    expect(delRes.body.cooldownUntil).toBeTruthy();

    // Old user token is rejected immediately
    await request(app.getHttpServer())
      .get('/api/v1/me')
      .set('Authorization', `Bearer ${femaleAccessToken}`)
      .expect(401);

    // Immediate re-registration attempt blocked by CooldownRegistry (403)
    const retryRes = await request(app.getHttpServer())
      .post('/api/v1/auth/otp/request')
      .set('x-forwarded-for', `10.3.0.2`)
      .send({ countryCode: 'QA', phone: testPhoneFemale, deviceId: testDeviceFemale })
      .expect(403);
    expect(retryRes.body.error).toBe('COOLDOWN_ACTIVE');
  });

  it('6. Admin Auth isolation: female moderator login + audit log + cross-token rejection (401)', async () => {
    const adminPassword = process.env.SEED_ADMIN_PASSWORD || 'SolaAdminDev!2026';

    const loginRes = await request(app.getHttpServer())
      .post('/api/v1/admin/auth/login')
      .send({
        email: 'mod.female@sola.local',
        password: adminPassword,
      })
      .expect(200);

    const adminAccessToken: string = loginRes.body.adminAccessToken;
    const adminRefreshToken: string = loginRes.body.adminRefreshToken;
    expect(adminAccessToken).toBeTruthy();
    expect(loginRes.body.admin.role).toBe('female_moderator');
    expect(loginRes.body.admin.gender).toBe('female');

    // Admin token works on /api/v1/admin/auth/me
    const adminMe = await request(app.getHttpServer())
      .get('/api/v1/admin/auth/me')
      .set('Authorization', `Bearer ${adminAccessToken}`)
      .expect(200);
    expect(adminMe.body.admin.email).toBe('mod.female@sola.local');

    // STRICT ISOLATION: Admin token MUST be rejected on User endpoint (/api/v1/me)
    await request(app.getHttpServer())
      .get('/api/v1/me')
      .set('Authorization', `Bearer ${adminAccessToken}`)
      .expect(401);

    // STRICT ISOLATION: User token MUST be rejected on Admin endpoint (/api/v1/admin/auth/me)
    const userPhone = `53${uniqueSuffix}`;
    const otpReq = await request(app.getHttpServer())
      .post('/api/v1/auth/otp/request')
      .set('x-forwarded-for', `10.4.0.1`)
      .send({ countryCode: 'QA', phone: userPhone })
      .expect(200);
    const otpVer = await request(app.getHttpServer())
      .post('/api/v1/auth/otp/verify')
      .send({
        countryCode: 'QA',
        phone: userPhone,
        otp: otpReq.body.devOtp,
        deviceId: `e2e-iso-${uniqueSuffix}`,
      })
      .expect(200);
    createdUserIds.push(otpVer.body.user.id);
    await redis.del(
      `otp:${cryptoService.hmacHash(`+974${userPhone}`)}`,
      `rl:otp:phone:${cryptoService.hmacHash(`+974${userPhone}`)}`
    );

    await request(app.getHttpServer())
      .get('/api/v1/admin/auth/me')
      .set('Authorization', `Bearer ${otpVer.body.accessToken}`)
      .expect(401);

    // Admin refresh rotates cleanly
    const adminRefreshed = await request(app.getHttpServer())
      .post('/api/v1/admin/auth/refresh')
      .send({ refreshToken: adminRefreshToken })
      .expect(200);
    expect(adminRefreshed.body.adminAccessToken).toBeTruthy();

    // Verify ADMIN_LOGIN audit log entry was persisted
    const auditEntry = await prisma.adminAuditLog.findFirst({
      where: {
        adminUserId: loginRes.body.admin.id,
        action: 'ADMIN_LOGIN',
      },
      orderBy: { createdAt: 'desc' },
    });
    expect(auditEntry).not.toBeNull();
    expect(auditEntry?.targetType).toBe('admin_user');
  });

  it('7. CryptoService AES-256-GCM roundtrip & User logout revokes refresh token and clears pushToken', async () => {
    const sample = '+97455123456';
    const cipher = cryptoService.encrypt(sample);
    expect(cipher).toMatch(/^v1:/);
    expect(cipher).not.toContain(sample);
    expect(cryptoService.decrypt(cipher)).toBe(sample);

    const logoutPhone = `54${uniqueSuffix}`;
    const logoutDevice = `e2e-logout-${uniqueSuffix}`;
    const otpReq = await request(app.getHttpServer())
      .post('/api/v1/auth/otp/request')
      .set('x-forwarded-for', `10.5.0.1`)
      .send({ countryCode: 'QA', phone: logoutPhone })
      .expect(200);
    const otpVer = await request(app.getHttpServer())
      .post('/api/v1/auth/otp/verify')
      .send({
        countryCode: 'QA',
        phone: logoutPhone,
        otp: otpReq.body.devOtp,
        deviceId: logoutDevice,
        platform: 'ios',
        pushToken: 'ExponentPushToken[logout-test]',
      })
      .expect(200);

    createdUserIds.push(otpVer.body.user.id);
    await redis.del(
      `otp:${cryptoService.hmacHash(`+974${logoutPhone}`)}`,
      `rl:otp:phone:${cryptoService.hmacHash(`+974${logoutPhone}`)}`
    );

    await request(app.getHttpServer())
      .post('/api/v1/auth/logout')
      .set('Authorization', `Bearer ${otpVer.body.accessToken}`)
      .send({ refreshToken: otpVer.body.refreshToken, deviceId: logoutDevice })
      .expect(200);

    // Refresh token revoked
    await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: otpVer.body.refreshToken })
      .expect(401);

    // Device pushToken cleared
    const dev = await prisma.userDevice.findUnique({
      where: {
        userId_deviceHash: {
          userId: otpVer.body.user.id,
          deviceHash: cryptoService.hmacHash(logoutDevice),
        },
      },
    });
    expect(dev?.pushToken).toBeNull();
  });
});
