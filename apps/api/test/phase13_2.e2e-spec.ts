import 'dotenv/config';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import {
  AdminRole,
  CityCode,
  CountryCode,
  Gender,
  MarriageTimelineCode,
  PlanTier,
  PrayerLevelCode,
  SubscriptionStatus,
  VerificationRequestStatus,
  VerificationRequestType,
} from '@prisma/client';
import helmet from 'helmet';
import sharp from 'sharp';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { CryptoService } from '../src/common/crypto/crypto.service';
import { RedisService } from '../src/common/redis/redis.service';
import { PrismaService } from '../src/prisma/prisma.service';

describe('Sola Phase 13.2: Security Hardening, Encrypted Integrations, Admin Profile/Favicon, Password Reset, Grouped Notifications & Phase 13 Mobile APIs (E2E)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let cryptoService: CryptoService;
  let redisService: RedisService;

  const baseNum = Number(String(Date.now()).slice(-6));
  let seq = 0;
  const createdUserIds: string[] = [];
  const createdAdminIds: string[] = [];
  const createdUsersMeta: Array<{ countryCode: CountryCode; phone: string; deviceId: string }> = [];
  const adminPassword = process.env.SEED_ADMIN_PASSWORD || 'SolaAdminDev!2026';

  async function makePngBuffer(width = 160, height = 160, color = { r: 225, g: 29, b: 72 }) {
    return sharp({
      create: {
        width,
        height,
        channels: 3,
        background: color,
      },
    })
      .png()
      .toBuffer();
  }

  async function adminLogin(email: string, password = adminPassword) {
    const res = await request(app.getHttpServer())
      .post('/api/v1/admin/auth/login')
      .send({ email, password })
      .expect(200);
    return {
      token: res.body.adminAccessToken as string,
      refreshToken: res.body.adminRefreshToken as string,
      admin: res.body.admin as {
        id: string;
        email: string;
        fullName: string;
        role: string;
        gender: string;
        avatarUrl: string | null;
        effectivePermissions: string[];
      },
    };
  }

  async function registerRealUser(params: {
    firstName: string;
    gender: 'male' | 'female';
    country: CountryCode;
    governorateCode: string;
    cityCode: CityCode;
    markSelfieVerified?: boolean;
    markIdVerified?: boolean;
  }) {
    seq += 1;
    const phone =
      params.country === CountryCode.EG
        ? `11${String((baseNum + seq * 97) % 100000000).padStart(8, '0')}`
        : `5${String((baseNum + seq * 89) % 100000000).padStart(8, '0')}`;
    const deviceId = `dev-p132-${baseNum}-${seq}`;
    const ip = `10.132.${Math.floor(seq / 200)}.${(seq % 200) + 1}`;

    const otpRes = await request(app.getHttpServer())
      .post('/api/v1/auth/otp/request')
      .set('x-forwarded-for', ip)
      .send({ countryCode: params.country, phone, deviceId })
      .expect(200);

    const verifyRes = await request(app.getHttpServer())
      .post('/api/v1/auth/otp/verify')
      .send({
        countryCode: params.country,
        phone,
        otp: otpRes.body.devOtp,
        deviceId,
        platform: 'android',
      })
      .expect(200);

    const token = verifyRes.body.accessToken as string;
    const id = verifyRes.body.user.id as string;
    createdUserIds.push(id);
    createdUsersMeta.push({ countryCode: params.country, phone, deviceId });

    await request(app.getHttpServer())
      .post('/api/v1/onboarding/complete')
      .set('Authorization', `Bearer ${token}`)
      .send({
        gender: params.gender,
        marriageTimeline: MarriageTimelineCode.within_6_months,
        firstName: params.firstName,
        age: 28,
        countryCode: params.country,
        governorateCode: params.governorateCode,
        cityCode: params.cityCode,
        prayerLevel: PrayerLevelCode.five_daily,
        heightCm: params.gender === 'female' ? 163 : 179,
        weightKg: params.gender === 'female' ? 57 : 78,
      })
      .expect(200);

    if (params.markSelfieVerified || params.markIdVerified) {
      await prisma.user.update({
        where: { id },
        data: {
          ...(params.markSelfieVerified
            ? { selfieVerified: true, selfieVerifiedAt: new Date() }
            : {}),
          ...(params.markIdVerified ? { idVerified: true, idStatus: 'verified' } : {}),
        },
      });
    }

    return { id, token };
  }

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.use(helmet());
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      })
    );
    await app.init();

    prisma = app.get(PrismaService);
    cryptoService = app.get(CryptoService);
    redisService = app.get(RedisService);
  });

  afterAll(async () => {
    // Restore sandbox integration configs cleanly so other suites stay unaffected
    await prisma.integrationConfig
      .deleteMany({ where: { provider: { in: ['whatsapp_cloud', 'resend_email'] } } })
      .catch(() => {});

    await prisma.appRemoteConfig
      .deleteMany({ where: { key: 'admin_branding' } })
      .catch(() => {});

    if (createdAdminIds.length > 0) {
      await prisma.adminUser
        .deleteMany({ where: { id: { in: createdAdminIds } } })
        .catch(() => {});
    }
    await prisma.adminUser
      .deleteMany({
        where: {
          OR: [
            { email: { startsWith: 'temp.p132.' } },
            { email: { startsWith: 'reset.p132.' } },
          ],
        },
      })
      .catch(() => {});

    await prisma.adminNotificationRead
      .deleteMany({
        where: {
          adminUser: {
            email: { in: ['superadmin@sola.local', 'kyc@sola.local'] },
          },
        },
      })
      .catch(() => {});

    if (createdUserIds.length > 0) {
      await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } }).catch(() => {});
    }

    for (const meta of createdUsersMeta) {
      const pHash = cryptoService.hmacHash(`${meta.countryCode}:${meta.phone}`);
      const dHash = cryptoService.hmacHash(meta.deviceId);
      await prisma.cooldownRegistry
        .deleteMany({ where: { identifierHash: { in: [pHash, dHash] } } })
        .catch(() => {});
    }

    // Clear test-created Redis reset rate-limit keys cleanly
    const keys = await redisService.getClient().keys('rl:admin:reset:*').catch(() => []);
    if (keys.length > 0) {
      await redisService.del(...keys).catch(() => {});
    }

    await app.close();
  });

  it('1. Encrypted Integrations Hub: masks secrets, enforces super_admin only, validates live completeness & tests in sandbox', async () => {
    const superAdmin = await adminLogin('superadmin@sola.local');
    const financeAdmin = await adminLogin('finance@sola.local');

    // Non-super_admin strictly rejected with 403
    await request(app.getHttpServer())
      .get('/api/v1/admin/integrations')
      .set('Authorization', `Bearer ${financeAdmin.token}`)
      .expect(403);

    await request(app.getHttpServer())
      .patch('/api/v1/admin/integrations/whatsapp')
      .set('Authorization', `Bearer ${financeAdmin.token}`)
      .send({ mode: 'sandbox', enabled: true })
      .expect(403);

    // Reject enabling live mode without mandatory secret/config
    await request(app.getHttpServer())
      .patch('/api/v1/admin/integrations/resend')
      .set('Authorization', `Bearer ${superAdmin.token}`)
      .send({ mode: 'live', enabled: true })
      .expect(400);

    const waSecret = 'EAAG_META_SECRET_TEST_TOKEN_9a3f';
    const resendSecret = 're_RESEND_SECRET_TEST_KEY_7c1d';

    await request(app.getHttpServer())
      .patch('/api/v1/admin/integrations/whatsapp')
      .set('Authorization', `Bearer ${superAdmin.token}`)
      .send({
        mode: 'sandbox',
        enabled: true,
        accessToken: waSecret,
        phoneNumberId: '104920384756123',
        businessAccountId: '998877665544332',
        templateName: 'sola_otp_auth',
        templateLanguage: 'ar',
        apiVersion: 'v21.0',
        globalHourlyCap: 500,
      })
      .expect(200);

    await request(app.getHttpServer())
      .patch('/api/v1/admin/integrations/resend')
      .set('Authorization', `Bearer ${superAdmin.token}`)
      .send({
        mode: 'sandbox',
        enabled: true,
        apiKey: resendSecret,
        fromName: 'Sola Console',
        fromEmail: 'no-reply@sola.app',
      })
      .expect(200);

    // Verify encrypted at rest in DB (never plaintext!)
    const dbWa = await prisma.integrationConfig.findUnique({
      where: { provider: 'whatsapp_cloud' },
    });
    expect(dbWa?.encryptedSecrets).toBeTruthy();
    expect(dbWa?.encryptedSecrets).toMatch(/^v1:/);
    expect(dbWa?.encryptedSecrets).not.toContain(waSecret);

    // GET /admin/integrations returns secretHint only, NEVER plaintext secret
    const getRes = await request(app.getHttpServer())
      .get('/api/v1/admin/integrations')
      .set('Authorization', `Bearer ${superAdmin.token}`)
      .expect(200);

    const serialized = JSON.stringify(getRes.body);
    expect(serialized).not.toContain(waSecret);
    expect(serialized).not.toContain(resendSecret);
    expect(getRes.body.whatsapp.hasSecret).toBe(true);
    expect(getRes.body.whatsapp.secretHint).toBe('••••9a3f');
    expect(getRes.body.resend.hasSecret).toBe(true);
    expect(getRes.body.resend.secretHint).toBe('••••7c1d');

    // Sandbox test deliveries succeed & update counters + lastTestedAt
    const waTest = await request(app.getHttpServer())
      .post('/api/v1/admin/integrations/whatsapp/test')
      .set('Authorization', `Bearer ${superAdmin.token}`)
      .send({ phoneE164: '+97455123456', language: 'ar' })
      .expect(200);
    expect(waTest.body.ok).toBe(true);
    expect(waTest.body.mode).toBe('sandbox');
    expect(waTest.body.providerMessageId).toMatch(/^sandbox_wa_/);

    const resendTest = await request(app.getHttpServer())
      .post('/api/v1/admin/integrations/resend/test')
      .set('Authorization', `Bearer ${superAdmin.token}`)
      .send({ toEmail: 'superadmin@sola.local' })
      .expect(200);
    expect(resendTest.body.ok).toBe(true);
    expect(resendTest.body.mode).toBe('sandbox');
    expect(resendTest.body.providerMessageId).toMatch(/^sandbox_resend_/);

    // Confirm /config/bootstrap NEVER exposes integration secrets
    const bootstrapRes = await request(app.getHttpServer())
      .get('/api/v1/config/bootstrap')
      .expect(200);
    expect(JSON.stringify(bootstrapRes.body)).not.toContain(waSecret);
    expect(JSON.stringify(bootstrapRes.body)).not.toContain(resendSecret);
  });

  it('2. Admin Profile (name, avatar, password + immediate tokenVersion revocation) & Dashboard Favicon Branding', async () => {
    const superAdmin = await adminLogin('superadmin@sola.local');
    const tempEmail = `temp.p132.${baseNum}@sola.local`;
    const initialPass = 'TempPassInit!2026';
    const changedPass = 'TempPassChanged!2026';

    const createdStaff = await request(app.getHttpServer())
      .post('/api/v1/admin/staff')
      .set('Authorization', `Bearer ${superAdmin.token}`)
      .send({
        email: tempEmail,
        password: initialPass,
        fullName: 'مشرف اختبار 13.2',
        role: AdminRole.support_agent,
        gender: Gender.male,
      })
      .expect(201);
    createdAdminIds.push(createdStaff.body.id as string);

    const sessionV1 = await adminLogin(tempEmail, initialPass);

    // Update display name
    const patchName = await request(app.getHttpServer())
      .patch('/api/v1/admin/profile')
      .set('Authorization', `Bearer ${sessionV1.token}`)
      .send({ fullName: 'مشرف محدث 13.2' })
      .expect(200);
    expect(patchName.body.admin.fullName).toBe('مشرف محدث 13.2');

    // Upload & delete admin avatar
    const pngBuf = await makePngBuffer(300, 300);
    const uploadAvatar = await request(app.getHttpServer())
      .post('/api/v1/admin/profile/avatar')
      .set('Authorization', `Bearer ${sessionV1.token}`)
      .attach('file', pngBuf, 'avatar.png')
      .expect(201);
    expect(uploadAvatar.body.avatarUrl).toContain('admin/avatars/');

    const meWithAvatar = await request(app.getHttpServer())
      .get('/api/v1/admin/auth/me')
      .set('Authorization', `Bearer ${sessionV1.token}`)
      .expect(200);
    expect(meWithAvatar.body.admin.avatarUrl).toBe(uploadAvatar.body.avatarUrl);

    const delAvatar = await request(app.getHttpServer())
      .delete('/api/v1/admin/profile/avatar')
      .set('Authorization', `Bearer ${sessionV1.token}`)
      .expect(200);
    expect(delAvatar.body.avatarUrl).toBeNull();

    // Change password -> MUST immediately invalidate old access & refresh tokens via tokenVersion
    const pwRes = await request(app.getHttpServer())
      .patch('/api/v1/admin/profile/password')
      .set('Authorization', `Bearer ${sessionV1.token}`)
      .send({ currentPassword: initialPass, newPassword: changedPass })
      .expect(200);
    expect(pwRes.body.ok).toBe(true);
    const tokenV2 = pwRes.body.adminAccessToken as string;

    // Old tokenV1 MUST fail immediately with 401!
    await request(app.getHttpServer())
      .get('/api/v1/admin/auth/me')
      .set('Authorization', `Bearer ${sessionV1.token}`)
      .expect(401);

    // Old refreshTokenV1 MUST fail with 401!
    await request(app.getHttpServer())
      .post('/api/v1/admin/auth/refresh')
      .send({ refreshToken: sessionV1.refreshToken })
      .expect(401);

    // New tokenV2 works cleanly
    await request(app.getHttpServer())
      .get('/api/v1/admin/auth/me')
      .set('Authorization', `Bearer ${tokenV2}`)
      .expect(200);

    // Favicon: non-super_admin gets 403
    await request(app.getHttpServer())
      .post('/api/v1/admin/settings/favicon')
      .set('Authorization', `Bearer ${tokenV2}`)
      .attach('file', pngBuf, 'fav.png')
      .expect(403);

    // Favicon: SVG rejected with 400 (XSS prevention)
    await request(app.getHttpServer())
      .post('/api/v1/admin/settings/favicon')
      .set('Authorization', `Bearer ${superAdmin.token}`)
      .attach('file', Buffer.from('<svg><script>alert(1)</script></svg>'), 'evil.svg')
      .expect(400);

    // Favicon: valid PNG uploaded -> readable publicly via GET /public/admin-branding -> deleted cleanly
    const favUp = await request(app.getHttpServer())
      .post('/api/v1/admin/settings/favicon')
      .set('Authorization', `Bearer ${superAdmin.token}`)
      .attach('file', pngBuf, 'favicon.png')
      .expect(201);
    expect(favUp.body.faviconUrl).toContain('branding/favicon-');

    const brandingPub = await request(app.getHttpServer())
      .get('/api/v1/public/admin-branding')
      .expect(200);
    expect(brandingPub.body.faviconUrl).toBe(favUp.body.faviconUrl);

    await request(app.getHttpServer())
      .delete('/api/v1/admin/settings/favicon')
      .set('Authorization', `Bearer ${superAdmin.token}`)
      .expect(200);

    const brandingAfterDel = await request(app.getHttpServer())
      .get('/api/v1/public/admin-branding')
      .expect(200);
    expect(brandingAfterDel.body.faviconUrl).toBeNull();
  });

  it('3. Admin Forgot Password -> Reset Password: anti-enumeration, rejects wrong code, resets password & revokes old token', async () => {
    const superAdmin = await adminLogin('superadmin@sola.local');
    const resetEmail = `reset.p132.${baseNum}@sola.local`;
    const pass1 = 'ResetBefore!2026';
    const pass2 = 'ResetAfter!2026';

    const staffRes = await request(app.getHttpServer())
      .post('/api/v1/admin/staff')
      .set('Authorization', `Bearer ${superAdmin.token}`)
      .send({
        email: resetEmail,
        password: pass1,
        fullName: 'مشرف استعادة كلمة المرور',
        role: AdminRole.support_agent,
        gender: Gender.male,
      })
      .expect(201);
    createdAdminIds.push(staffRes.body.id as string);

    const priorSession = await adminLogin(resetEmail, pass1);

    // Non-existent email returns unified 200 OK without leaking existence or sandboxCode
    const missingRes = await request(app.getHttpServer())
      .post('/api/v1/admin/auth/forgot-password')
      .set('x-forwarded-for', '10.200.1.1')
      .send({ email: `nobody.${baseNum}@sola.local` })
      .expect(200);
    expect(missingRes.body.ok).toBe(true);
    expect(missingRes.body.sandboxCode).toBeUndefined();

    // Existing admin gets unified 200 OK + sandboxCode in non-production sandbox mode
    const forgotRes = await request(app.getHttpServer())
      .post('/api/v1/admin/auth/forgot-password')
      .set('x-forwarded-for', '10.200.1.2')
      .send({ email: resetEmail })
      .expect(200);
    expect(forgotRes.body.ok).toBe(true);
    expect(forgotRes.body.message).toEqual(missingRes.body.message);
    expect(forgotRes.body.sandboxCode).toMatch(/^\d{6}$/);

    // Wrong code rejected with 400 INVALID_OR_EXPIRED_RESET_CODE
    const wrongCode = forgotRes.body.sandboxCode === '000000' ? '111111' : '000000';
    const badReset = await request(app.getHttpServer())
      .post('/api/v1/admin/auth/reset-password')
      .send({ email: resetEmail, code: wrongCode, newPassword: pass2 })
      .expect(400);
    expect(badReset.body.error).toBe('INVALID_OR_EXPIRED_RESET_CODE');

    // Correct code resets password and immediately revokes prior session
    await request(app.getHttpServer())
      .post('/api/v1/admin/auth/reset-password')
      .send({ email: resetEmail, code: forgotRes.body.sandboxCode, newPassword: pass2 })
      .expect(200);

    await request(app.getHttpServer())
      .get('/api/v1/admin/auth/me')
      .set('Authorization', `Bearer ${priorSession.token}`)
      .expect(401);

    // Login with new password succeeds
    const newSession = await adminLogin(resetEmail, pass2);
    expect(newSession.admin.email).toBe(resetEmail);
  });

  it('4. Smart Grouped Admin Notifications: deduplicates ticket bursts, enforces KYC gender isolation & marks read', async () => {
    const maleSuper = await adminLogin('superadmin@sola.local');
    const femaleKyc = await adminLogin('kyc@sola.local');

    // Create 1 female user with pending KYC + 1 male user with pending KYC + 1 support ticket with 2 user messages
    const femaleApplicant = await registerRealUser({
      firstName: 'نورة',
      gender: 'female',
      country: CountryCode.QA,
      governorateCode: 'qa_doha',
      cityCode: CityCode.doha,
    });
    const maleApplicant = await registerRealUser({
      firstName: 'خالد',
      gender: 'male',
      country: CountryCode.QA,
      governorateCode: 'qa_doha',
      cityCode: CityCode.doha,
    });

    await prisma.verificationRequest.createMany({
      data: [
        {
          userId: femaleApplicant.id,
          type: VerificationRequestType.government_id,
          status: VerificationRequestStatus.pending,
        },
        {
          userId: maleApplicant.id,
          type: VerificationRequestType.government_id,
          status: VerificationRequestStatus.pending,
        },
      ],
    });

    // User opens a support ticket and sends an additional message (2 consecutive user messages)
    const ticketRes = await request(app.getHttpServer())
      .post('/api/v1/support/tickets')
      .set('Authorization', `Bearer ${maleApplicant.token}`)
      .send({
        category: 'technical_issue',
        subject: `اختبار إشعارات مجمعة ${baseNum}`,
        message: 'الرسالة الأولى في تذكرة الدعم',
      })
      .expect(201);
    const ticketId = ticketRes.body.id as string;

    await request(app.getHttpServer())
      .post(`/api/v1/support/tickets/${ticketId}/messages`)
      .set('Authorization', `Bearer ${maleApplicant.token}`)
      .send({ content: 'الرسالة الثانية المتتالية في نفس التذكرة' })
      .expect(201);

    // Male super_admin checks notifications
    const maleNotifs = await request(app.getHttpServer())
      .get('/api/v1/admin/notifications')
      .set('Authorization', `Bearer ${maleSuper.token}`)
      .expect(200);

    // Support ticket MUST be deduplicated into ONE single card with count >= 2
    const ticketCards = (maleNotifs.body.items as Array<{ groupKey: string; count: number; href: string }>).filter(
      (i) => i.groupKey === `support:ticket:${ticketId}`
    );
    expect(ticketCards).toHaveLength(1);
    expect(ticketCards[0].count).toBeGreaterThanOrEqual(2);
    expect(ticketCards[0].href).toBe(`/support?ticketId=${ticketId}`);

    // KYC Gender Isolation: female KYC officer sees strictly MORE pending KYC than male super_admin (female applicant hidden from male)
    const femaleKycNotifs = await request(app.getHttpServer())
      .get('/api/v1/admin/notifications?category=kyc')
      .set('Authorization', `Bearer ${femaleKyc.token}`)
      .expect(200);

    const maleKycCard = (maleNotifs.body.items as Array<{ groupKey: string; count: number }>).find(
      (i) => i.groupKey === 'kyc:pending'
    );
    const femaleKycCard = (femaleKycNotifs.body.items as Array<{ groupKey: string; count: number }>).find(
      (i) => i.groupKey === 'kyc:pending'
    );
    expect(maleKycCard).toBeDefined();
    expect(femaleKycCard).toBeDefined();
    expect(femaleKycCard!.count).toBeGreaterThan(maleKycCard!.count);

    // Mark kyc:pending read -> unread becomes false and category unread count drops to 0
    await request(app.getHttpServer())
      .post('/api/v1/admin/notifications/read')
      .set('Authorization', `Bearer ${femaleKyc.token}`)
      .send({ groupKey: 'kyc:pending' })
      .expect(200);

    const afterRead = await request(app.getHttpServer())
      .get('/api/v1/admin/notifications?category=kyc')
      .set('Authorization', `Bearer ${femaleKyc.token}`)
      .expect(200);
    expect(afterRead.body.countsByCategory.kyc).toBe(0);
    expect(afterRead.body.items[0].unread).toBe(false);
  });

  it('5. Phase 13 Mobile APIs: profileStrength, Photo Reorder, Top Picks, Super Like Note, Diamond Priority + Likes Filters & Chat Reactions', async () => {
    const salma = await registerRealUser({
      firstName: 'سلمى',
      gender: 'female',
      country: CountryCode.EG,
      governorateCode: 'eg_cairo',
      cityCode: CityCode.nasr_city,
      markSelfieVerified: true,
      markIdVerified: true,
    });

    const maleDiamond = await registerRealUser({
      firstName: 'عمر',
      gender: 'male',
      country: CountryCode.EG,
      governorateCode: 'eg_cairo',
      cityCode: CityCode.maadi,
      markSelfieVerified: true,
      markIdVerified: true,
    });

    const maleFree = await registerRealUser({
      firstName: 'يوسف',
      gender: 'male',
      country: CountryCode.EG,
      governorateCode: 'eg_alexandria',
      cityCode: CityCode.smouha,
      markSelfieVerified: true,
      markIdVerified: false,
    });

    // Grant Diamond subscription to maleDiamond
    await prisma.subscription.create({
      data: {
        userId: maleDiamond.id,
        tier: PlanTier.diamond,
        billingCycle: 'monthly',
        provider: 'grant',
        status: SubscriptionStatus.active,
        startsAt: new Date(),
        endsAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      },
    });

    // A. GET /me returns profileStrength before & after uploading photos
    const meBefore = await request(app.getHttpServer())
      .get('/api/v1/me')
      .set('Authorization', `Bearer ${salma.token}`)
      .expect(200);
    expect(meBefore.body.profileStrength).toBeDefined();
    expect(meBefore.body.profileStrength.totalCount).toBe(10);
    const scoreBefore = meBefore.body.profileStrength.score as number;
    expect(
      (meBefore.body.profileStrength.missingSteps as Array<{ key: string }>).some(
        (s) => s.key === 'photos'
      )
    ).toBe(true);

    // B. Upload 2 photos & reorder atomically via PATCH /me/photos/reorder
    const png1 = await makePngBuffer(200, 200, { r: 20, g: 120, b: 200 });
    const png2 = await makePngBuffer(200, 200, { r: 200, g: 80, b: 40 });

    const up1 = await request(app.getHttpServer())
      .post('/api/v1/me/photos')
      .set('Authorization', `Bearer ${salma.token}`)
      .attach('file', png1, 'p1.png')
      .expect(201);
    const up2 = await request(app.getHttpServer())
      .post('/api/v1/me/photos')
      .set('Authorization', `Bearer ${salma.token}`)
      .attach('file', png2, 'p2.png')
      .expect(201);

    const p1Id = up1.body.id as string;
    const p2Id = up2.body.id as string;

    // Cross-user photo reorder forbidden (403)
    await request(app.getHttpServer())
      .patch('/api/v1/me/photos/reorder')
      .set('Authorization', `Bearer ${maleFree.token}`)
      .send({ photoIds: [p2Id, p1Id] })
      .expect(403);

    // Reorder salma's photos: p2 becomes primary (sortOrder=0), p1 becomes sortOrder=1
    const reorderRes = await request(app.getHttpServer())
      .patch('/api/v1/me/photos/reorder')
      .set('Authorization', `Bearer ${salma.token}`)
      .send({ photoIds: [p2Id, p1Id] })
      .expect(200);

    expect(reorderRes.body.photos[0].id).toBe(p2Id);
    expect(reorderRes.body.photos[0].isPrimary).toBe(true);
    expect(reorderRes.body.photos[0].sortOrder).toBe(0);
    expect(reorderRes.body.photos[1].id).toBe(p1Id);
    expect(reorderRes.body.photos[1].isPrimary).toBe(false);
    expect(reorderRes.body.photos[1].sortOrder).toBe(1);

    const meAfter = await request(app.getHttpServer())
      .get('/api/v1/me')
      .set('Authorization', `Bearer ${salma.token}`)
      .expect(200);
    expect(meAfter.body.profileStrength.score).toBeGreaterThan(scoreBefore);

    // C. GET /discovery/top-picks returns <= 6 picks with resetsAt & compatibility breakdown
    const topPicksRes = await request(app.getHttpServer())
      .get('/api/v1/discovery/top-picks')
      .set('Authorization', `Bearer ${salma.token}`)
      .expect(200);

    expect(topPicksRes.body.count).toBeGreaterThanOrEqual(2);
    expect(topPicksRes.body.picks.length).toBeLessThanOrEqual(6);
    expect(typeof topPicksRes.body.resetsAt).toBe('string');
    const firstPick = topPicksRes.body.picks[0];
    expect(firstPick.compatibility).toBeDefined();
    expect(typeof firstPick.compatibility.score).toBe('number');
    expect(Array.isArray(firstPick.compatibility.factors)).toBe(true);
    expect(firstPick.compatibility.factors.length).toBeGreaterThanOrEqual(4);

    // D. Super Like Note validation & Arabic Content Filter
    await request(app.getHttpServer())
      .post('/api/v1/discovery/like')
      .set('Authorization', `Bearer ${maleFree.token}`)
      .send({
        targetUserId: salma.id,
        isSuperLike: false,
        superLikeNote: 'تعليق غير مسموح مع إعجاب عادي',
      })
      .expect(400);

    await request(app.getHttpServer())
      .post('/api/v1/discovery/like')
      .set('Authorization', `Bearer ${maleFree.token}`)
      .send({
        targetUserId: salma.id,
        isSuperLike: true,
        superLikeNote: 'تواصل معي على رقمي 01012345678',
      })
      .expect(422);

    const superLikeNoteText = 'أعجبني وضوحك والتزامك بالأسرة والقيم الهادئة.';
    const freeSuperRes = await request(app.getHttpServer())
      .post('/api/v1/discovery/like')
      .set('Authorization', `Bearer ${maleFree.token}`)
      .send({
        targetUserId: salma.id,
        isSuperLike: true,
        superLikeNote: superLikeNoteText,
      })
      .expect(201);
    expect(freeSuperRes.body.isSuperLike).toBe(true);
    expect(freeSuperRes.body.isPriority).toBe(false);
    expect(freeSuperRes.body.superLikeNote).toBe(superLikeNoteText);

    // E. Diamond Priority Like ranks #1 ahead of normal Super Like & Likes You filters work
    const diamondLikeRes = await request(app.getHttpServer())
      .post('/api/v1/discovery/like')
      .set('Authorization', `Bearer ${maleDiamond.token}`)
      .send({
        targetUserId: salma.id,
        isSuperLike: false,
      })
      .expect(201);
    expect(diamondLikeRes.body.isPriority).toBe(true);

    const inboxAll = await request(app.getHttpServer())
      .get('/api/v1/requests/incoming')
      .set('Authorization', `Bearer ${salma.token}`)
      .expect(200);

    expect(inboxAll.body.requests[0].sender.userId).toBe(maleDiamond.id);
    expect(inboxAll.body.requests[0].isPriority).toBe(true);
    const freeEntry = (inboxAll.body.requests as Array<{ sender: { userId: string }; superLikeNote: string | null }>).find(
      (r) => r.sender.userId === maleFree.id
    );
    expect(freeEntry?.superLikeNote).toBe(superLikeNoteText);

    const inboxVerified = await request(app.getHttpServer())
      .get('/api/v1/requests/incoming?filter=verified')
      .set('Authorization', `Bearer ${salma.token}`)
      .expect(200);
    expect(inboxVerified.body.requests).toHaveLength(1);
    expect(inboxVerified.body.requests[0].sender.userId).toBe(maleDiamond.id);

    const inboxSuper = await request(app.getHttpServer())
      .get('/api/v1/requests/incoming?filter=super_like')
      .set('Authorization', `Bearer ${salma.token}`)
      .expect(200);
    expect(inboxSuper.body.requests).toHaveLength(1);
    expect(inboxSuper.body.requests[0].sender.userId).toBe(maleFree.id);

    const inboxSameGov = await request(app.getHttpServer())
      .get('/api/v1/requests/incoming?filter=same_governorate')
      .set('Authorization', `Bearer ${salma.token}`)
      .expect(200);
    expect(inboxSameGov.body.requests).toHaveLength(1);
    expect(inboxSameGov.body.requests[0].sender.userId).toBe(maleDiamond.id);

    const admirersSuper = await request(app.getHttpServer())
      .get('/api/v1/discovery/admirers?filter=super_like')
      .set('Authorization', `Bearer ${salma.token}`)
      .expect(200);
    expect(admirersSuper.body.admirers).toHaveLength(1);
    expect(admirersSuper.body.admirers[0].userId).toBe(maleFree.id);
    expect(admirersSuper.body.admirers[0].superLikeNote).toBe(superLikeNoteText);

    // F. Chat Message Reactions (PUT /conversations/:conversationId/messages/:messageId/reaction)
    const qRes = await request(app.getHttpServer())
      .get('/api/v1/icebreaker/questions')
      .set('Authorization', `Bearer ${salma.token}`)
      .expect(200);
    const questionId = qRes.body.questions[0].id as string;

    const acceptRes = await request(app.getHttpServer())
      .post(`/api/v1/requests/${diamondLikeRes.body.requestId}/accept`)
      .set('Authorization', `Bearer ${salma.token}`)
      .send({ selectedQuestionId: questionId })
      .expect(200);
    const conversationId = acceptRes.body.conversationId as string;

    if (acceptRes.body.stage === 'icebreaker') {
      await request(app.getHttpServer())
        .post(`/api/v1/conversations/${conversationId}/icebreaker/answer`)
        .set('Authorization', `Bearer ${salma.token}`)
        .send({ answer: 'أبحث عن أسرة هادئة مبنية على المودة والاحترام المتبادل.' })
        .expect(200);
      await request(app.getHttpServer())
        .post(`/api/v1/conversations/${conversationId}/icebreaker/answer`)
        .set('Authorization', `Bearer ${maleDiamond.token}`)
        .send({ answer: 'أتفق معك تماماً، السكينة والتفاهم أساس البيت المستقر.' })
        .expect(200);
    }

    const msgRes = await request(app.getHttpServer())
      .post(`/api/v1/conversations/${conversationId}/messages`)
      .set('Authorization', `Bearer ${maleDiamond.token}`)
      .send({ text: 'السلام عليكم، يسعدني التواصل المحترم والتعارف الجاد.' })
      .expect(201);
    const messageId = msgRes.body.message.id as string;

    // Invalid emoji rejected (400)
    await request(app.getHttpServer())
      .put(`/api/v1/conversations/${conversationId}/messages/${messageId}/reaction`)
      .set('Authorization', `Bearer ${salma.token}`)
      .send({ emoji: '🔥' })
      .expect(400);

    // Set respectful reaction ❤️
    const reactSet = await request(app.getHttpServer())
      .put(`/api/v1/conversations/${conversationId}/messages/${messageId}/reaction`)
      .set('Authorization', `Bearer ${salma.token}`)
      .send({ emoji: '❤️' })
      .expect(200);
    expect(reactSet.body.emoji).toBe('❤️');
    expect(reactSet.body.reactions).toEqual([{ emoji: '❤️', count: 1, reactedByMe: true }]);

    // Verify GET messages includes persisted reaction
    const msgsRes = await request(app.getHttpServer())
      .get(`/api/v1/conversations/${conversationId}/messages`)
      .set('Authorization', `Bearer ${salma.token}`)
      .expect(200);
    const foundMsg = (
      msgsRes.body.messages as Array<{
        id: string;
        reactions: Array<{ emoji: string; count: number; reactedByMe: boolean }>;
      }>
    ).find((m) => m.id === messageId);
    expect(foundMsg?.reactions).toEqual([{ emoji: '❤️', count: 1, reactedByMe: true }]);

    // Remove reaction by passing null
    const reactClear = await request(app.getHttpServer())
      .put(`/api/v1/conversations/${conversationId}/messages/${messageId}/reaction`)
      .set('Authorization', `Bearer ${salma.token}`)
      .send({ emoji: null })
      .expect(200);
    expect(reactClear.body.reactions).toEqual([]);
  });
});
