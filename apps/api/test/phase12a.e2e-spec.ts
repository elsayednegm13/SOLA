import 'dotenv/config';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { CityCode, CountryCode, MarriageTimelineCode, PrayerLevelCode } from '@prisma/client';
import helmet from 'helmet';
import sharp from 'sharp';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { CryptoService } from '../src/common/crypto/crypto.service';
import { PrismaService } from '../src/prisma/prisma.service';

describe('Sola Phase 12A: In-App Campaigns, Occasions & Offers Studio (E2E)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let cryptoService: CryptoService;

  const baseNum = Number(String(Date.now()).slice(-6));
  let seq = 0;
  const createdUserIds: string[] = [];
  const createdCampaignIds: string[] = [];
  const createdUsersMeta: Array<{ countryCode: CountryCode; phone: string; deviceId: string }> = [];
  const adminPassword = process.env.SEED_ADMIN_PASSWORD || 'SolaAdminDev!2026';

  async function adminLogin(email: string, password = adminPassword) {
    const res = await request(app.getHttpServer())
      .post('/api/v1/admin/auth/login')
      .send({ email, password })
      .expect(200);
    return {
      token: res.body.adminAccessToken as string,
      admin: res.body.admin as {
        id: string;
        email: string;
        role: string;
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
  }) {
    seq += 1;
    const phone =
      params.country === CountryCode.EG
        ? `11${String((baseNum + seq * 79) % 100000000).padStart(8, '0')}`
        : `5${String((baseNum + seq * 83) % 100000000).padStart(8, '0')}`;
    const deviceId = `dev-p12a-${baseNum}-${seq}`;
    const ip = `10.120.${Math.floor(seq / 200)}.${(seq % 200) + 1}`;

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
        age: 27,
        countryCode: params.country,
        governorateCode: params.governorateCode,
        cityCode: params.cityCode,
        prayerLevel: PrayerLevelCode.five_daily,
        heightCm: params.gender === 'female' ? 164 : 178,
        weightKg: params.gender === 'female' ? 58 : 76,
      })
      .expect(200);

    if (params.markSelfieVerified) {
      await prisma.user.update({
        where: { id },
        data: { selfieVerified: true, selfieVerifiedAt: new Date() },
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
  });

  afterAll(async () => {
    await prisma.adminUser
      .updateMany({
        where: { email: 'support@sola.local' },
        data: { directPermissions: [], revokedPermissions: [] },
      })
      .catch(() => {});

    if (createdCampaignIds.length > 0) {
      await prisma.inAppCampaign
        .deleteMany({ where: { id: { in: createdCampaignIds } } })
        .catch(() => {});
    }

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

    await app.close();
  });

  it('1. Rejects invalid schedule (endsAt <= startsAt) and non-HTTPS external CTA URLs', async () => {
    const superAdmin = await adminLogin('superadmin@sola.local');
    expect(superAdmin.admin.effectivePermissions).toContain('campaigns.manage');

    const now = new Date();
    const earlier = new Date(now.getTime() - 3600 * 1000);
    const later = new Date(now.getTime() + 3600 * 1000);

    // Invalid schedule: endsAt <= startsAt
    const badSchedule = await request(app.getHttpServer())
      .post('/api/v1/admin/campaigns')
      .set('Authorization', `Bearer ${superAdmin.token}`)
      .send({
        type: 'announcement',
        themeCode: 'brand_coral',
        status: 'active',
        titleAr: 'عنوان غير صالح زمنياً',
        titleEn: 'Invalid Schedule Title',
        bodyAr: 'وصف اختباري لجدولة خاطئة.',
        bodyEn: 'Invalid schedule test body.',
        startsAt: now.toISOString(),
        endsAt: earlier.toISOString(),
      })
      .expect(400);
    expect(badSchedule.body.error).toBe('INVALID_SCHEDULE');

    // Invalid CTA URL: http:// instead of https://
    const badUrl = await request(app.getHttpServer())
      .post('/api/v1/admin/campaigns')
      .set('Authorization', `Bearer ${superAdmin.token}`)
      .send({
        type: 'offer',
        themeCode: 'gold_offer',
        status: 'active',
        titleAr: 'عرض برابط غير آمن',
        titleEn: 'Unsafe URL Offer',
        bodyAr: 'يجب رفض أي رابط لا يبدأ بـ HTTPS.',
        bodyEn: 'Must reject non-HTTPS URL.',
        ctaAction: 'external_url',
        ctaLabelAr: 'افتح الرابط',
        ctaLabelEn: 'Open Link',
        ctaExternalUrl: 'http://insecure.example.com/promo',
        startsAt: now.toISOString(),
        endsAt: later.toISOString(),
      })
      .expect(400);
    expect(badUrl.body.error).toBe('INVALID_CTA_URL');
  });

  it('2. Creates occasion (with multipart image) & offer campaigns, enforces targeting, schedule window, frequency & live stats', async () => {
    const superAdmin = await adminLogin('superadmin@sola.local');

    const now = Date.now();
    const startedAgo = new Date(now - 60 * 60 * 1000).toISOString();
    const endsTomorrow = new Date(now + 24 * 60 * 60 * 1000).toISOString();
    const futureStart = new Date(now + 48 * 60 * 60 * 1000).toISOString();
    const futureEnd = new Date(now + 96 * 60 * 60 * 1000).toISOString();

    // Create a valid PNG image buffer via sharp
    const samplePng = await sharp({
      create: {
        width: 320,
        height: 180,
        channels: 3,
        background: { r: 15, g: 118, b: 110 },
      },
    })
      .png()
      .toBuffer();

    // 2a. Occasion campaign via multipart/form-data targeting EG + male (every_session)
    const eidRes = await request(app.getHttpServer())
      .post('/api/v1/admin/campaigns')
      .set('Authorization', `Bearer ${superAdmin.token}`)
      .field('type', 'occasion')
      .field('themeCode', 'eid_festive')
      .field('status', 'active')
      .field('titleAr', `عيد مبارك اختباري ${baseNum}`)
      .field('titleEn', `Eid Mubarak Test ${baseNum}`)
      .field('bodyAr', 'تهنئة بالعيد السعيد لأعضاء مصر.')
      .field('bodyEn', 'Happy Eid greeting for Egypt members.')
      .field('badgeAr', 'عيد مبارك')
      .field('badgeEn', 'Eid Mubarak')
      .field('ctaAction', 'open_explore')
      .field('ctaLabelAr', 'استكشف الآن')
      .field('ctaLabelEn', 'Explore Now')
      .field('dismissLabelAr', 'تخطي')
      .field('dismissLabelEn', 'Skip')
      .field('priority', '90')
      .field('frequency', 'every_session')
      .field('startsAt', startedAgo)
      .field('endsAt', endsTomorrow)
      .field('targetCountries', JSON.stringify(['EG']))
      .field('targetGenders', JSON.stringify(['male']))
      .attach('image', samplePng, { filename: 'eid-banner.png', contentType: 'image/png' })
      .expect(201);

    const eidId = eidRes.body.id as string;
    createdCampaignIds.push(eidId);
    expect(eidRes.body.imageUrl).toContain('campaigns/');
    expect(eidRes.body.scheduleState).toBe('live');

    // 2b. Offer campaign targeting free tier only (once_per_user) with valid https:// CTA
    const offerRes = await request(app.getHttpServer())
      .post('/api/v1/admin/campaigns')
      .set('Authorization', `Bearer ${superAdmin.token}`)
      .send({
        type: 'offer',
        themeCode: 'gold_offer',
        status: 'active',
        titleAr: `عرض ذهبي خاص ${baseNum}`,
        titleEn: `Special Gold Offer ${baseNum}`,
        bodyAr: 'خصم خاص لحسابات الباقة المجانية.',
        bodyEn: 'Special discount for free-tier users.',
        badgeAr: 'عرض 48 ساعة',
        badgeEn: '48h Offer',
        ctaAction: 'external_url',
        ctaLabelAr: 'عرض التفاصيل',
        ctaLabelEn: 'View Details',
        ctaExternalUrl: 'https://sola.app/gold-offer',
        dismissLabelAr: 'لاحقاً',
        dismissLabelEn: 'Later',
        priority: 80,
        frequency: 'once_per_user',
        startsAt: startedAgo,
        endsAt: endsTomorrow,
        targetTiers: ['free'],
      })
      .expect(201);

    const offerId = offerRes.body.id as string;
    createdCampaignIds.push(offerId);

    // 2c. Future-scheduled campaign (must NOT show up in /active)
    const futureRes = await request(app.getHttpServer())
      .post('/api/v1/admin/campaigns')
      .set('Authorization', `Bearer ${superAdmin.token}`)
      .send({
        type: 'announcement',
        themeCode: 'royal_emerald',
        status: 'active',
        titleAr: `حملة مستقبلية ${baseNum}`,
        titleEn: `Future Campaign ${baseNum}`,
        bodyAr: 'لن تظهر قبل موعد بدايتها.',
        bodyEn: 'Should not appear before startsAt.',
        startsAt: futureStart,
        endsAt: futureEnd,
        priority: 99,
      })
      .expect(201);

    const futureId = futureRes.body.id as string;
    createdCampaignIds.push(futureId);
    expect(futureRes.body.scheduleState).toBe('scheduled');

    // Register User A (EG, male, free) -> matches BOTH Eid and Gold Offer, NOT Future
    const userA = await registerRealUser({
      firstName: 'أحمد حملات',
      gender: 'male',
      country: CountryCode.EG,
      governorateCode: 'eg_cairo',
      cityCode: CityCode.nasr_city,
    });

    // Register User B (SA, verified female -> diamond free privilege) -> matches NEITHER
    const userB = await registerRealUser({
      firstName: 'سارة حملات',
      gender: 'female',
      country: CountryCode.SA,
      governorateCode: 'sa_riyadh',
      cityCode: CityCode.riyadh,
      markSelfieVerified: true,
    });

    // User A sees Eid & Offer (ordered by priority DESC), never Future
    const activeA1 = await request(app.getHttpServer())
      .get('/api/v1/campaigns/active')
      .set('Authorization', `Bearer ${userA.token}`)
      .expect(200);

    const idsA1 = (activeA1.body.campaigns as Array<{ id: string }>).map((c) => c.id);
    expect(idsA1).toContain(eidId);
    expect(idsA1).toContain(offerId);
    expect(idsA1).not.toContain(futureId);
    expect(idsA1.indexOf(eidId)).toBeLessThan(idsA1.indexOf(offerId));

    // User B (SA + female + diamond) sees neither targeted campaign
    const activeB = await request(app.getHttpServer())
      .get('/api/v1/campaigns/active')
      .set('Authorization', `Bearer ${userB.token}`)
      .expect(200);
    const idsB = (activeB.body.campaigns as Array<{ id: string }>).map((c) => c.id);
    expect(idsB).not.toContain(eidId);
    expect(idsB).not.toContain(offerId);
    expect(idsB).not.toContain(futureId);

    // Record interactions for User A on once_per_user Gold Offer (rapid duplicate viewed -> deduped!)
    await request(app.getHttpServer())
      .post(`/api/v1/campaigns/${offerId}/interact`)
      .set('Authorization', `Bearer ${userA.token}`)
      .send({ action: 'viewed' })
      .expect(200);

    const dupView = await request(app.getHttpServer())
      .post(`/api/v1/campaigns/${offerId}/interact`)
      .set('Authorization', `Bearer ${userA.token}`)
      .send({ action: 'viewed' })
      .expect(200);
    expect(dupView.body.deduplicated).toBe(true);

    await request(app.getHttpServer())
      .post(`/api/v1/campaigns/${offerId}/interact`)
      .set('Authorization', `Bearer ${userA.token}`)
      .send({ action: 'clicked' })
      .expect(200);

    await request(app.getHttpServer())
      .post(`/api/v1/campaigns/${offerId}/interact`)
      .set('Authorization', `Bearer ${userA.token}`)
      .send({ action: 'dismissed' })
      .expect(200);

    // After interaction, once_per_user Offer disappears immediately for User A, while every_session Eid stays!
    const activeA2 = await request(app.getHttpServer())
      .get('/api/v1/campaigns/active')
      .set('Authorization', `Bearer ${userA.token}`)
      .expect(200);
    const idsA2 = (activeA2.body.campaigns as Array<{ id: string }>).map((c) => c.id);
    expect(idsA2).not.toContain(offerId);
    expect(idsA2).toContain(eidId);

    // Admin list returns live accurate stats (views=1, clicks=1, dismissals=1, ctr=100%)
    const adminList = await request(app.getHttpServer())
      .get(`/api/v1/admin/campaigns?q=${baseNum}`)
      .set('Authorization', `Bearer ${superAdmin.token}`)
      .expect(200);

    expect(adminList.body.summary.activeCount).toBeGreaterThanOrEqual(2);
    const offerRow = (
      adminList.body.campaigns as Array<{
        id: string;
        stats: {
          viewsCount: number;
          uniqueUsersCount: number;
          clicksCount: number;
          dismissalsCount: number;
          ctrPct: number;
        };
      }>
    ).find((c) => c.id === offerId);

    expect(offerRow).toBeDefined();
    expect(offerRow?.stats.viewsCount).toBe(1);
    expect(offerRow?.stats.uniqueUsersCount).toBe(1);
    expect(offerRow?.stats.clicksCount).toBe(1);
    expect(offerRow?.stats.dismissalsCount).toBe(1);
    expect(offerRow?.stats.ctrPct).toBe(100);

    // Pause Eid campaign + remove its banner image via PATCH
    const pausedEid = await request(app.getHttpServer())
      .patch(`/api/v1/admin/campaigns/${eidId}`)
      .set('Authorization', `Bearer ${superAdmin.token}`)
      .send({ status: 'paused', removeImage: true })
      .expect(200);
    expect(pausedEid.body.status).toBe('paused');
    expect(pausedEid.body.imageUrl).toBeNull();

    const activeA3 = await request(app.getHttpServer())
      .get('/api/v1/campaigns/active')
      .set('Authorization', `Bearer ${userA.token}`)
      .expect(200);
    expect((activeA3.body.campaigns as Array<{ id: string }>).map((c) => c.id)).not.toContain(
      eidId
    );

    // Delete future campaign cleanly & verify 404 on interact
    await request(app.getHttpServer())
      .delete(`/api/v1/admin/campaigns/${futureId}`)
      .set('Authorization', `Bearer ${superAdmin.token}`)
      .expect(200);

    await request(app.getHttpServer())
      .post(`/api/v1/campaigns/${futureId}/interact`)
      .set('Authorization', `Bearer ${userA.token}`)
      .send({ action: 'viewed' })
      .expect(404);
  });

  it('3. Enforces campaigns.manage RBAC isolation and honors direct permission grant from Phase 11 immediately', async () => {
    const superAdmin = await adminLogin('superadmin@sola.local');
    const support = await adminLogin('support@sola.local');

    expect(support.admin.effectivePermissions).not.toContain('campaigns.manage');

    // Denied by default (403)
    await request(app.getHttpServer())
      .get('/api/v1/admin/campaigns')
      .set('Authorization', `Bearer ${support.token}`)
      .expect(403);

    // Super admin grants campaigns.manage directly via Phase 11 permissions engine
    await request(app.getHttpServer())
      .patch(`/api/v1/admin/staff/${support.admin.id}/permissions`)
      .set('Authorization', `Bearer ${superAdmin.token}`)
      .send({
        directPermissions: ['campaigns.manage'],
        revokedPermissions: [],
        reason: 'Phase 12A E2E temporary campaign management delegation',
      })
      .expect(200);

    // Immediately succeeds with same JWT (AdminJwtGuard re-resolves DB permissions live)
    const allowedRes = await request(app.getHttpServer())
      .get('/api/v1/admin/campaigns')
      .set('Authorization', `Bearer ${support.token}`)
      .expect(200);
    expect(Array.isArray(allowedRes.body.campaigns)).toBe(true);

    // Revoke back to clean default state & verify 403 restored
    await request(app.getHttpServer())
      .patch(`/api/v1/admin/staff/${support.admin.id}/permissions`)
      .set('Authorization', `Bearer ${superAdmin.token}`)
      .send({
        directPermissions: [],
        revokedPermissions: [],
        reason: 'Restore support_agent defaults after Phase 12A E2E',
      })
      .expect(200);

    await request(app.getHttpServer())
      .get('/api/v1/admin/campaigns')
      .set('Authorization', `Bearer ${support.token}`)
      .expect(403);
  });
});
