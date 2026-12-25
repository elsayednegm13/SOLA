import 'dotenv/config';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { CityCode, PrayerLevelCode } from '@prisma/client';
import * as crypto from 'node:crypto';
import sharp from 'sharp';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { CryptoService } from '../src/common/crypto/crypto.service';
import { RedisService } from '../src/common/redis/redis.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { StorageService } from '../src/storage/storage.service';

interface TestUserHandle {
  id: string;
  token: string;
  refreshToken: string;
  phone: string;
  deviceId: string;
}

describe('Sola Phase 5A: Billing, IAP, Signed Webhooks & Admin Control APIs (E2E)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let redis: RedisService;
  let storage: StorageService;
  let cryptoService: CryptoService;

  const baseNum = Number(String(Date.now()).slice(-6));
  const runTag = `${baseNum}`;
  let seq = 0;
  const createdUserIds: string[] = [];
  const createdPhones: string[] = [];
  const createdDeviceIds: string[] = [];
  const createdPromoIds: string[] = [];
  const createdRuleIds: string[] = [];
  const createdQuestionIds: string[] = [];
  const adminPassword = process.env.SEED_ADMIN_PASSWORD || 'SolaAdminDev!2026';
  const webhookSecret = () => process.env.BILLING_WEBHOOK_SECRET as string;

  async function selfieJpeg(): Promise<Buffer> {
    return sharp({
      create: { width: 300, height: 300, channels: 3, background: { r: 90, g: 120, b: 200 } },
    })
      .jpeg({ quality: 85 })
      .toBuffer();
  }

  async function createUser(opts: {
    gender: 'male' | 'female';
    firstName: string;
    selfieVerified?: boolean;
  }): Promise<TestUserHandle> {
    seq += 1;
    const phone = `9${String((baseNum + seq * 31) % 10000000).padStart(7, '0')}`;
    const deviceId = `e2e-p5a-dev-${baseNum}-${seq}`;
    const ip = `10.50.${Math.floor(seq / 200)}.${(seq % 200) + 1}`;

    const otpReq = await request(app.getHttpServer())
      .post('/api/v1/auth/otp/request')
      .set('x-forwarded-for', ip)
      .send({ countryCode: 'QA', phone, deviceId })
      .expect(200);

    const verified = await request(app.getHttpServer())
      .post('/api/v1/auth/otp/verify')
      .send({ countryCode: 'QA', phone, otp: otpReq.body.devOtp, deviceId, platform: 'ios' })
      .expect(200);

    const id: string = verified.body.user.id;
    const token: string = verified.body.accessToken;
    createdUserIds.push(id);
    createdPhones.push(phone);
    createdDeviceIds.push(deviceId);

    await request(app.getHttpServer())
      .post('/api/v1/onboarding/complete')
      .set('Authorization', `Bearer ${token}`)
      .send({
        gender: opts.gender,
        marriageTimeline: 'six_to_twelve_months',
        firstName: opts.firstName,
        age: opts.gender === 'female' ? 25 : 29,
        countryCode: 'QA',
        cityCode: CityCode.doha,
        prayerLevel: PrayerLevelCode.five_daily,
      })
      .expect(200);

    if (opts.selfieVerified) {
      const sessionRes = await request(app.getHttpServer())
        .post('/api/v1/verification/selfie/session')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
      await request(app.getHttpServer())
        .post('/api/v1/verification/selfie/submit')
        .set('Authorization', `Bearer ${token}`)
        .field('sessionToken', sessionRes.body.sessionToken)
        .attach('selfieImage', await selfieJpeg(), {
          filename: 'selfie.jpg',
          contentType: 'image/jpeg',
        })
        .expect(200);
    }

    return { id, token, refreshToken: verified.body.refreshToken, phone, deviceId };
  }

  async function adminLogin(email: string): Promise<string> {
    const res = await request(app.getHttpServer())
      .post('/api/v1/admin/auth/login')
      .send({ email, password: adminPassword })
      .expect(200);
    return res.body.adminAccessToken as string;
  }

  function signWebhook(rawBody: string): string {
    return crypto.createHmac('sha256', webhookSecret()).update(rawBody, 'utf8').digest('hex');
  }

  async function postWebhook(provider: string, payload: object, signature?: string) {
    const raw = JSON.stringify(payload);
    const req = request(app.getHttpServer())
      .post(`/api/v1/billing/webhooks/${provider}`)
      .set('Content-Type', 'application/json');
    if (signature !== undefined) req.set('x-sola-webhook-signature', signature);
    return req.send(raw);
  }

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.ENABLE_DEV_OTP_RESPONSE = 'true';

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication({ rawBody: true });
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true })
    );
    await app.init();

    prisma = app.get(PrismaService);
    redis = app.get(RedisService);
    storage = app.get(StorageService);
    cryptoService = app.get(CryptoService);
  });

  afterAll(async () => {
    // Restore mutated global state
    await prisma.appRemoteConfig.update({
      where: { key: 'free_daily_likes_limit' },
      data: { valueJson: 5 },
    });
    if (createdRuleIds.length > 0) {
      await prisma.contentFilterRule.deleteMany({ where: { id: { in: createdRuleIds } } });
    }
    if (createdQuestionIds.length > 0) {
      await prisma.questionBank.deleteMany({ where: { id: { in: createdQuestionIds } } });
    }
    if (createdPromoIds.length > 0) {
      await prisma.promoCode.deleteMany({ where: { id: { in: createdPromoIds } } });
    }

    // Remove permanent-ban cooldown entries created by this run
    const hashes = [
      ...createdPhones.map((p) => cryptoService.hmacHash(`+974${p}`)),
      ...createdDeviceIds.map((d) => cryptoService.hmacHash(d)),
    ];
    await prisma.cooldownRegistry.deleteMany({ where: { identifierHash: { in: hashes } } });

    if (createdUserIds.length > 0) {
      const kycs = await prisma.verificationRequest.findMany({
        where: { userId: { in: createdUserIds } },
        select: { selfieObjectKey: true },
      });
      await Promise.all(
        kycs
          .filter((k) => k.selfieObjectKey)
          .map((k) => storage.deleteObject(storage.bucketKycEncrypted, k.selfieObjectKey!))
      );
      await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
    }

    for (const phone of createdPhones) {
      const hash = cryptoService.hmacHash(`+974${phone}`);
      await redis.del(`otp:code:${hash}`);
      await redis.del(`otp:attempts:${hash}`);
      await redis.del(`rl:otp:phone:${hash}`);
    }

    await app.close();
  });

  it('1. Protects verified women from paying (409 ALREADY_FREE_FOR_VERIFIED_FEMALE)', async () => {
    const female = await createUser({ gender: 'female', firstName: 'ريم', selfieVerified: true });

    const web = await request(app.getHttpServer())
      .post('/api/v1/billing/web-checkout/session')
      .set('Authorization', `Bearer ${female.token}`)
      .send({ countryCode: 'QA', tier: 'gold', billingCycle: 'monthly', gateway: 'qpay' })
      .expect(409);
    expect(web.body.error).toBe('ALREADY_FREE_FOR_VERIFIED_FEMALE');

    const iap = await request(app.getHttpServer())
      .post('/api/v1/billing/iap/verify')
      .set('Authorization', `Bearer ${female.token}`)
      .send({
        platform: 'apple_iap',
        receiptOrToken: `sandbox_apple_gold_${runTag}`,
        productId: 'com.sola.gold.monthly.qa',
        countryCode: 'QA',
      })
      .expect(409);
    expect(iap.body.error).toBe('ALREADY_FREE_FOR_VERIFIED_FEMALE');

    const sub = await request(app.getHttpServer())
      .get('/api/v1/billing/subscription')
      .set('Authorization', `Bearer ${female.token}`)
      .expect(200);
    expect(sub.body.effectiveTier).toBe('diamond');
    expect(sub.body.isFreeFemalePrivilege).toBe(true);
  });

  it('2. Web checkout + HMAC webhook + idempotency + cancel', async () => {
    const male = await createUser({ gender: 'male', firstName: 'خالد' });

    const plans = await request(app.getHttpServer()).get('/api/v1/config/countries-plans').expect(200);
    expect(plans.body.countries.length).toBeGreaterThanOrEqual(6);

    const coupon = await request(app.getHttpServer())
      .post('/api/v1/billing/coupon/validate')
      .set('Authorization', `Bearer ${male.token}`)
      .send({ code: 'sola10', countryCode: 'QA', tier: 'gold', billingCycle: 'monthly' })
      .expect(200);
    expect(coupon.body.valid).toBe(true);
    expect(coupon.body.discountPercent).toBe(10);
    expect(coupon.body.finalPrice).toBeCloseTo(coupon.body.basePrice * 0.9, 2);

    const usesBefore = (await prisma.promoCode.findUniqueOrThrow({ where: { code: 'SOLA10' } }))
      .currentUses;

    const session = await request(app.getHttpServer())
      .post('/api/v1/billing/web-checkout/session')
      .set('Authorization', `Bearer ${male.token}`)
      .send({
        countryCode: 'QA',
        tier: 'gold',
        billingCycle: 'monthly',
        gateway: 'qpay',
        promoCode: 'SOLA10',
      })
      .expect(201);
    expect(session.body.status).toBe('pending');
    expect(session.body.checkoutUrl).toContain(session.body.externalRef);
    expect(session.body.discountAmount).toBeGreaterThan(0);

    const payload = { event: 'payment.succeeded', externalRef: session.body.externalRef };

    // Wrong signature
    const bad = await postWebhook('qpay', payload, 'a'.repeat(64));
    expect(bad.status).toBe(401);
    expect(bad.body.error).toBe('INVALID_WEBHOOK_SIGNATURE');

    // Missing signature
    const missing = await postWebhook('qpay', payload);
    expect(missing.status).toBe(401);

    const sig = signWebhook(JSON.stringify(payload));
    const ok = await postWebhook('qpay', payload, sig);
    expect(ok.status).toBe(200);
    expect(ok.body.alreadyProcessed).toBe(false);

    const afterSub = await request(app.getHttpServer())
      .get('/api/v1/billing/subscription')
      .set('Authorization', `Bearer ${male.token}`)
      .expect(200);
    expect(afterSub.body.effectiveTier).toBe('gold');

    const usesAfter = (await prisma.promoCode.findUniqueOrThrow({ where: { code: 'SOLA10' } }))
      .currentUses;
    expect(usesAfter).toBe(usesBefore + 1);

    // Replay -> idempotent
    const replay = await postWebhook('qpay', payload, sig);
    expect(replay.status).toBe(200);
    expect(replay.body.alreadyProcessed).toBe(true);
    const usesReplay = (await prisma.promoCode.findUniqueOrThrow({ where: { code: 'SOLA10' } }))
      .currentUses;
    expect(usesReplay).toBe(usesAfter);
    expect(
      await prisma.subscription.count({ where: { userId: male.id, status: 'active' } })
    ).toBe(1);

    const cancel = await request(app.getHttpServer())
      .post('/api/v1/billing/subscription/cancel')
      .set('Authorization', `Bearer ${male.token}`)
      .expect(200);
    expect(cancel.body.cancelled).toBe(true);
    expect(cancel.body.status).toBe('cancelled');

    // Signed refund webhook immediately expires the subscription
    const refundPayload = { event: 'payment.refunded', externalRef: session.body.externalRef };
    const refundSig = signWebhook(JSON.stringify(refundPayload));
    const refundRes = await postWebhook('qpay', refundPayload, refundSig);
    expect(refundRes.status).toBe(200);
    expect(refundRes.body.status).toBe('refunded');
    expect(refundRes.body.subscriptionRevoked).toBe(true);

    const postRefundSub = await request(app.getHttpServer())
      .get('/api/v1/billing/subscription')
      .set('Authorization', `Bearer ${male.token}`)
      .expect(200);
    expect(postRefundSub.body.effectiveTier).toBe('free');
  });

  it('3. Apple IAP verify (diamond) unlocks shortlist & restore works; invalid receipt rejected', async () => {
    const male = await createUser({ gender: 'male', firstName: 'يوسف' });

    const invalid = await request(app.getHttpServer())
      .post('/api/v1/billing/iap/verify')
      .set('Authorization', `Bearer ${male.token}`)
      .send({
        platform: 'apple_iap',
        receiptOrToken: 'garbage_receipt_value',
        productId: 'com.sola.diamond.monthly.qa',
        countryCode: 'QA',
      })
      .expect(400);
    expect(invalid.body.error).toBe('INVALID_RECEIPT');

    await request(app.getHttpServer())
      .get('/api/v1/discovery/shortlist')
      .set('Authorization', `Bearer ${male.token}`)
      .expect(403);

    const token = `sandbox_apple_diamond_txn_${runTag}`;
    const verified = await request(app.getHttpServer())
      .post('/api/v1/billing/iap/verify')
      .set('Authorization', `Bearer ${male.token}`)
      .send({
        platform: 'apple_iap',
        receiptOrToken: token,
        productId: 'com.sola.diamond.monthly.qa',
        countryCode: 'QA',
      })
      .expect(200);
    expect(verified.body.effectiveTier).toBe('diamond');
    expect(verified.body.alreadyProcessed).toBe(false);

    const again = await request(app.getHttpServer())
      .post('/api/v1/billing/iap/verify')
      .set('Authorization', `Bearer ${male.token}`)
      .send({
        platform: 'apple_iap',
        receiptOrToken: token,
        productId: 'com.sola.diamond.monthly.qa',
        countryCode: 'QA',
      })
      .expect(200);
    expect(again.body.alreadyProcessed).toBe(true);
    expect(
      await prisma.subscription.count({ where: { userId: male.id, status: 'active' } })
    ).toBe(1);

    await request(app.getHttpServer())
      .get('/api/v1/discovery/shortlist')
      .set('Authorization', `Bearer ${male.token}`)
      .expect(200);

    const restore = await request(app.getHttpServer())
      .post('/api/v1/billing/iap/restore')
      .set('Authorization', `Bearer ${male.token}`)
      .send({ platform: 'apple_iap', receiptOrToken: token })
      .expect(200);
    expect(restore.body.restored).toBe(true);
    expect(restore.body.effectiveTier).toBe('diamond');

    const cancel = await request(app.getHttpServer())
      .post('/api/v1/billing/subscription/cancel')
      .set('Authorization', `Bearer ${male.token}`)
      .expect(200);
    expect(cancel.body.managedByStore).toBe(true);
  });

  it('4. Gender-isolated report queue (403 FEMALE_MODERATOR_REQUIRED) + permanent ban_user', async () => {
    const female = await createUser({ gender: 'female', firstName: 'نور' });
    const male = await createUser({ gender: 'male', firstName: 'مزعج' });

    await request(app.getHttpServer())
      .post('/api/v1/safety/block')
      .set('Authorization', `Bearer ${female.token}`)
      .send({ targetUserId: male.id, reasonCode: 'harassment', details: 'إزعاج متكرر' })
      .expect(200);

    const report = await prisma.report.findFirstOrThrow({
      where: { reporterId: female.id, reportedUserId: male.id },
    });
    expect(report.reporterGender).toBe('female');

    const superAdmin = await adminLogin('superadmin@sola.local');
    const maleMod = await adminLogin('mod.male@sola.local');
    const femaleMod = await adminLogin('mod.female@sola.local');

    for (const token of [maleMod, superAdmin]) {
      const list = await request(app.getHttpServer())
        .get('/api/v1/admin/reports?limit=100')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
      expect(list.body.items.find((r: { id: string }) => r.id === report.id)).toBeUndefined();

      const detail = await request(app.getHttpServer())
        .get(`/api/v1/admin/reports/${report.id}`)
        .set('Authorization', `Bearer ${token}`)
        .expect(403);
      expect(detail.body.error).toBe('FEMALE_MODERATOR_REQUIRED');

      const act = await request(app.getHttpServer())
        .post(`/api/v1/admin/reports/${report.id}/action`)
        .set('Authorization', `Bearer ${token}`)
        .send({ action: 'ban_user', resolutionNote: 'محاولة غير مصرح بها' })
        .expect(403);
      expect(act.body.error).toBe('FEMALE_MODERATOR_REQUIRED');
    }

    const femaleList = await request(app.getHttpServer())
      .get('/api/v1/admin/reports?limit=100')
      .set('Authorization', `Bearer ${femaleMod}`)
      .expect(200);
    expect(femaleList.body.items.find((r: { id: string }) => r.id === report.id)).toBeDefined();

    await request(app.getHttpServer())
      .get(`/api/v1/admin/reports/${report.id}`)
      .set('Authorization', `Bearer ${femaleMod}`)
      .expect(200);

    const viewedLog = await prisma.adminAuditLog.findFirst({
      where: { action: 'REPORT_VIEWED', targetId: report.id },
    });
    expect(viewedLog).not.toBeNull();

    const ban = await request(app.getHttpServer())
      .post(`/api/v1/admin/reports/${report.id}/action`)
      .set('Authorization', `Bearer ${femaleMod}`)
      .send({ action: 'ban_user', resolutionNote: 'تحرش مؤكد - حظر دائم' })
      .expect(200);
    expect(ban.body.status).toBe('resolved');

    const dbMale = await prisma.user.findUniqueOrThrow({ where: { id: male.id } });
    expect(dbMale.status).toBe('banned');
    expect(
      await prisma.refreshToken.count({ where: { userId: male.id, revokedAt: null } })
    ).toBe(0);

    const cooldown = await prisma.cooldownRegistry.findUnique({
      where: { identifierHash: dbMale.phoneHash },
    });
    expect(cooldown?.reason).toBe('permanent_ban');
    expect(cooldown?.expiresAt).toBeNull();

    await request(app.getHttpServer())
      .get('/api/v1/me')
      .set('Authorization', `Bearer ${male.token}`)
      .expect(401);

    await request(app.getHttpServer())
      .post('/api/v1/auth/otp/request')
      .set('x-forwarded-for', '10.60.0.1')
      .send({ countryCode: 'QA', phone: male.phone, deviceId: male.deviceId })
      .expect(403);

    const actionLog = await prisma.adminAuditLog.findFirst({
      where: { action: 'REPORT_ACTION_TAKEN', targetId: report.id },
    });
    expect(actionLog).not.toBeNull();
  });

  it('5. RBAC matrix for finance_manager and female_moderator', async () => {
    const finance = await adminLogin('finance@sola.local');
    const femaleMod = await adminLogin('mod.female@sola.local');

    const original = await prisma.countryPricing.findUniqueOrThrow({
      where: { countryCode: 'QA' },
    });

    await request(app.getHttpServer())
      .patch('/api/v1/admin/pricing/QA')
      .set('Authorization', `Bearer ${finance}`)
      .send({ goldMonthlyPrice: Number(original.goldMonthlyPrice) })
      .expect(200);

    const promo = await request(app.getHttpServer())
      .post('/api/v1/admin/promo-codes')
      .set('Authorization', `Bearer ${finance}`)
      .send({ code: `E2E${runTag}`, discountPercent: 15, maxUses: 5 })
      .expect(201);
    createdPromoIds.push(promo.body.id);

    await request(app.getHttpServer())
      .get('/api/v1/admin/transactions?limit=5')
      .set('Authorization', `Bearer ${finance}`)
      .expect(200);

    const finOverview = await request(app.getHttpServer())
      .get('/api/v1/admin/dashboard/overview')
      .set('Authorization', `Bearer ${finance}`)
      .expect(200);
    expect(finOverview.body.finance).not.toBeNull();

    for (const path of [
      '/api/v1/admin/reports',
      '/api/v1/admin/remote-config',
      '/api/v1/admin/staff',
      '/api/v1/admin/audit-logs',
    ]) {
      await request(app.getHttpServer())
        .get(path)
        .set('Authorization', `Bearer ${finance}`)
        .expect(403);
    }

    for (const path of ['/api/v1/admin/pricing', '/api/v1/admin/remote-config']) {
      await request(app.getHttpServer())
        .get(path)
        .set('Authorization', `Bearer ${femaleMod}`)
        .expect(403);
    }

    const modOverview = await request(app.getHttpServer())
      .get('/api/v1/admin/dashboard/overview')
      .set('Authorization', `Bearer ${femaleMod}`)
      .expect(200);
    expect(modOverview.body.finance).toBeNull();
    expect(modOverview.body.users.total).toBeGreaterThan(0);
  });

  it('6. Live control loop: filter rule, question bank, remote config, audit & PII safety', async () => {
    const superAdmin = await adminLogin('superadmin@sola.local');
    const user = await createUser({ gender: 'male', firstName: 'سالم' });
    const word = `كلمة_اختبار_محظورة`;

    const rule = await request(app.getHttpServer())
      .post('/api/v1/admin/content-filter/rules')
      .set('Authorization', `Bearer ${superAdmin}`)
      .send({ pattern: word, matchType: 'word', category: 'profanity' })
      .expect(201);
    createdRuleIds.push(rule.body.id);

    const blocked = await request(app.getHttpServer())
      .patch('/api/v1/me/profile')
      .set('Authorization', `Bearer ${user.token}`)
      .send({ bio: `نص يحتوي ${word} هنا` })
      .expect(422);
    expect(blocked.body.error).toBe('CONTENT_POLICY_VIOLATION');

    const q = await request(app.getHttpServer())
      .post('/api/v1/admin/questions')
      .set('Authorization', `Bearer ${superAdmin}`)
      .send({
        kind: 'icebreaker',
        categoryAr: 'اختبار',
        categoryEn: 'E2E',
        textAr: `سؤال اختبار ${runTag} جديد؟`,
        textEn: `New e2e question ${runTag}?`,
        sortOrder: 999,
      })
      .expect(201);
    createdQuestionIds.push(q.body.id);

    const icebreakers = await request(app.getHttpServer())
      .get('/api/v1/icebreaker/questions')
      .set('Authorization', `Bearer ${user.token}`)
      .expect(200);
    expect(icebreakers.body.questions.some((x: { id: string }) => x.id === q.body.id)).toBe(true);

    await request(app.getHttpServer())
      .patch('/api/v1/admin/remote-config/free_daily_likes_limit')
      .set('Authorization', `Bearer ${superAdmin}`)
      .send({ valueJson: 7 })
      .expect(200);

    const bootstrap = await request(app.getHttpServer()).get('/api/v1/config/bootstrap').expect(200);
    expect(bootstrap.body.remoteConfig.free_daily_likes_limit).toBe(7);

    const logs = await request(app.getHttpServer())
      .get('/api/v1/admin/audit-logs?limit=100')
      .set('Authorization', `Bearer ${superAdmin}`)
      .expect(200);
    const actions = logs.body.items.map((i: { action: string }) => i.action);
    expect(actions).toEqual(
      expect.arrayContaining([
        'CONTENT_FILTER_RULE_CREATED',
        'QUESTION_CREATED',
        'REMOTE_CONFIG_UPDATED',
      ])
    );

    const users = await request(app.getHttpServer())
      .get('/api/v1/admin/users?limit=100')
      .set('Authorization', `Bearer ${superAdmin}`)
      .expect(200);
    const serialized = JSON.stringify(users.body);
    expect(serialized).not.toContain('phoneEncrypted');
    expect(serialized).not.toContain('waliPhone');
    expect(serialized).not.toContain(user.phone);

    const staff = await request(app.getHttpServer())
      .get('/api/v1/admin/staff')
      .set('Authorization', `Bearer ${superAdmin}`)
      .expect(200);
    expect(JSON.stringify(staff.body)).not.toContain('passwordHash');
  });
});
