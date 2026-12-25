import 'dotenv/config';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { CityCode, CountryCode, MarriageTimelineCode, PrayerLevelCode } from '@prisma/client';
import {
  findGovernorateByCityCode,
  getCitiesByGovernorate,
  getGovernoratesByCountry,
  normalizeArabicText,
  searchCitiesInCountry,
  searchGovernoratesInCountry,
} from '@sola/shared';
import helmet from 'helmet';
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
  phone: string;
  deviceId: string;
  countryCode: CountryCode;
}

describe('Sola Phase 10A: 6-Country Cascading Locations, Arabic Search, KYC Selfie Preview & Demo Studio (E2E)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let redis: RedisService;
  let cryptoService: CryptoService;
  let storage: StorageService;
  let validPngBuffer: Buffer;

  const baseNum = Number(String(Date.now()).slice(-6));
  let seq = 0;
  const createdRealUserIds: string[] = [];
  const createdUsersMeta: Array<{ countryCode: CountryCode; phone: string; deviceId: string }> = [];
  const adminPassword = process.env.SEED_ADMIN_PASSWORD || 'SolaAdminDev!2026';

  async function registerRealUser(opts: {
    gender: 'male' | 'female';
    firstName: string;
    countryCode?: CountryCode;
    cityCode?: CityCode;
    governorateCode?: string;
    selfieVerified?: boolean;
  }): Promise<TestUserHandle> {
    seq += 1;
    const country = opts.countryCode ?? CountryCode.EG;
    const phone = `10${String((baseNum + seq * 89) % 100000000).padStart(8, '0')}`;
    const deviceId = `dev-p10a-${baseNum}-${seq}`;
    const ip = `10.101.${Math.floor(seq / 200)}.${(seq % 200) + 1}`;

    const otpRes = await request(app.getHttpServer())
      .post('/api/v1/auth/otp/request')
      .set('x-forwarded-for', ip)
      .send({ countryCode: country, phone, deviceId })
      .expect(200);

    const verifyRes = await request(app.getHttpServer())
      .post('/api/v1/auth/otp/verify')
      .send({
        countryCode: country,
        phone,
        otp: otpRes.body.devOtp,
        deviceId,
        platform: 'android',
      })
      .expect(200);

    const token = verifyRes.body.accessToken as string;
    const id = verifyRes.body.user.id as string;
    createdRealUserIds.push(id);
    createdUsersMeta.push({ countryCode: country, phone, deviceId });

    await request(app.getHttpServer())
      .post('/api/v1/onboarding/complete')
      .set('Authorization', `Bearer ${token}`)
      .send({
        gender: opts.gender,
        marriageTimeline: MarriageTimelineCode.within_6_months,
        firstName: opts.firstName,
        age: 27,
        countryCode: country,
        ...(opts.governorateCode ? { governorateCode: opts.governorateCode } : {}),
        cityCode: opts.cityCode ?? CityCode.cairo,
        prayerLevel: PrayerLevelCode.five_daily,
        heightCm: opts.gender === 'female' ? 164 : 180,
        weightKg: opts.gender === 'female' ? 58 : 78,
        skinTone: 'wheatish',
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
        .attach('selfieImage', validPngBuffer, { filename: 'selfie.png', contentType: 'image/png' })
        .expect(200);
    }

    return { id, token, phone, deviceId, countryCode: country };
  }

  async function adminLogin(email: string): Promise<{ token: string; adminId: string }> {
    const res = await request(app.getHttpServer())
      .post('/api/v1/admin/auth/login')
      .send({ email, password: adminPassword })
      .expect(200);
    return {
      token: res.body.adminAccessToken as string,
      adminId: res.body.admin.id as string,
    };
  }

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.ENABLE_DEV_OTP_RESPONSE = 'true';

    validPngBuffer = await sharp({
      create: {
        width: 320,
        height: 320,
        channels: 3,
        background: { r: 70, g: 120, b: 170 },
      },
    })
      .png()
      .toBuffer();

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication({ rawBody: true });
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
    redis = app.get(RedisService);
    cryptoService = app.get(CryptoService);
    storage = app.get(StorageService);
  });

  afterAll(async () => {
    try {
      // Clean up any leftover demo users just in case a test failed midway
      const leftoverDemos = await prisma.user.findMany({
        where: { isDemo: true },
        select: {
          id: true,
          photos: { select: { originalObjectKey: true, blurredObjectKey: true } },
        },
      });
      for (const u of leftoverDemos) {
        for (const p of u.photos) {
          await storage.deleteObject(storage.bucketPrivateMedia, p.originalObjectKey).catch(() => {});
          await storage.deleteObject(storage.bucketPublicBlurred, p.blurredObjectKey).catch(() => {});
        }
      }
      if (leftoverDemos.length > 0) {
        await prisma.user.deleteMany({ where: { isDemo: true } }).catch(() => {});
      }

      if (createdRealUserIds.length > 0) {
        const kycReqs = await prisma.verificationRequest.findMany({
          where: { userId: { in: createdRealUserIds } },
          select: { frontObjectKey: true, backObjectKey: true, selfieObjectKey: true },
        });
        for (const req of kycReqs) {
          for (const k of [req.frontObjectKey, req.backObjectKey, req.selfieObjectKey]) {
            if (k) {
              await storage.deleteObject(storage.bucketKycEncrypted, k).catch(() => {});
            }
          }
        }

        await prisma.adminAuditLog
          .deleteMany({ where: { targetId: { in: createdRealUserIds } } })
          .catch(() => {});
        await prisma.user
          .deleteMany({ where: { id: { in: createdRealUserIds } } })
          .catch(() => {});

        for (const uid of createdRealUserIds) {
          await redis.del(`activity:touch:${uid}`).catch(() => {});
        }
      }

      for (const meta of createdUsersMeta) {
        const phoneHash = cryptoService.hmacHash(`${meta.countryCode}:${meta.phone}`);
        await redis.del(`otp:code:${phoneHash}`).catch(() => {});
        await redis.del(`otp:cooldown:${phoneHash}`).catch(() => {});
        await redis.del(`otp:attempts:${phoneHash}`).catch(() => {});
        await redis.del(`otp:dev:${cryptoService.hmacHash(meta.deviceId)}`).catch(() => {});
      }
    } finally {
      await app.close();
    }
  });

  it('1) validates complete 6-country governorate hierarchy and normalized Arabic city/governorate search in @sola/shared', () => {
    expect(getGovernoratesByCountry('EG')).toHaveLength(27);
    expect(getGovernoratesByCountry('SA')).toHaveLength(13);
    expect(getGovernoratesByCountry('AE')).toHaveLength(7);
    expect(getGovernoratesByCountry('KW')).toHaveLength(6);
    expect(getGovernoratesByCountry('QA')).toHaveLength(8);
    expect(getGovernoratesByCountry('JO')).toHaveLength(12);

    // Arabic normalization: hamza, ta marbuta, alif maqsura, tashkeel, tatweel
    expect(normalizeArabicText('  الإِسْكَنْدَرِيَّة  ')).toBe('الاسكندريه');
    expect(normalizeArabicText('أبــو حـمّـاد')).toBe('ابو حماد');
    expect(normalizeArabicText('مُستشفى')).toBe('مستشفي');

    // Normalized Arabic search across Egypt
    const alexResults = searchCitiesInCountry('EG', 'اسكندريه');
    expect(alexResults.length).toBeGreaterThan(0);
    expect(alexResults[0].city.code).toBe('alexandria');
    expect(alexResults[0].governorate.code).toBe('eg_alexandria');

    const sharqiaGovs = searchGovernoratesInCountry('EG', 'شرقيه');
    expect(sharqiaGovs[0]?.code).toBe('eg_sharqia');

    const zagazigResults = searchCitiesInCountry('EG', 'الزقازيق', 'eg_sharqia');
    expect(zagazigResults[0]?.city.code).toBe('zagazig');
    expect(findGovernorateByCityCode('zagazig')?.code).toBe('eg_sharqia');
    expect(findGovernorateByCityCode('doha')?.code).toBe('qa_doha');
    expect(getCitiesByGovernorate('eg_sharqia').some((c) => c.code === 'tenth_of_ramadan')).toBe(
      true
    );
  });

  it('2) returns non-null signed selfieImageUrl alongside front & back ID documents in KYC review (including legacy null fallback & gender isolation)', async () => {
    const femaleApplicant = await registerRealUser({
      gender: 'female',
      firstName: 'نورهان',
      countryCode: CountryCode.EG,
      cityCode: CityCode.nasr_city,
      selfieVerified: true,
    });

    // Submit government ID after live selfie
    const idSubmitRes = await request(app.getHttpServer())
      .post('/api/v1/verification/id/submit')
      .set('Authorization', `Bearer ${femaleApplicant.token}`)
      .field('docType', 'national_id')
      .field('fullName', 'نورهان محمد علي')
      .field('last4', '4321')
      .attach('frontImage', validPngBuffer, { filename: 'front.png', contentType: 'image/png' })
      .attach('backImage', validPngBuffer, { filename: 'back.png', contentType: 'image/png' })
      .expect(201);

    const requestId = idSubmitRes.body.requestId as string;

    const maleSuperAdmin = await adminLogin('superadmin@sola.local');
    const femaleKycOfficer = await adminLogin('kyc@sola.local');

    // Male super_admin MUST remain blocked (403 FEMALE_REVIEWER_REQUIRED)
    const blockedRes = await request(app.getHttpServer())
      .get(`/api/v1/admin/kyc/${requestId}`)
      .set('Authorization', `Bearer ${maleSuperAdmin.token}`)
      .expect(403);
    expect(blockedRes.body.error).toBe('FEMALE_REVIEWER_REQUIRED');

    // Female KYC officer sees front, back, AND live selfie signed URLs
    const detailsRes = await request(app.getHttpServer())
      .get(`/api/v1/admin/kyc/${requestId}`)
      .set('Authorization', `Bearer ${femaleKycOfficer.token}`)
      .expect(200);

    expect(detailsRes.body.frontImageUrl).toBeTruthy();
    expect(detailsRes.body.backImageUrl).toBeTruthy();
    expect(detailsRes.body.selfieImageUrl).toBeTruthy();
    expect(detailsRes.body.documents.frontUrl).toBe(detailsRes.body.frontImageUrl);
    expect(detailsRes.body.documents.backUrl).toBe(detailsRes.body.backImageUrl);
    expect(detailsRes.body.documents.selfieUrl).toBe(detailsRes.body.selfieImageUrl);

    // Simulate legacy pre-10A ID record with selfieObjectKey = null -> fallback MUST still resolve latest live selfie!
    await prisma.verificationRequest.update({
      where: { id: requestId },
      data: { selfieObjectKey: null },
    });

    const fallbackDetailsRes = await request(app.getHttpServer())
      .get(`/api/v1/admin/kyc/${requestId}`)
      .set('Authorization', `Bearer ${femaleKycOfficer.token}`)
      .expect(200);

    expect(fallbackDetailsRes.body.selfieImageUrl).toBeTruthy();
    expect(fallbackDetailsRes.body.documents.selfieUrl).toBeTruthy();

    // Verify KYC_VIEWED audit entry
    const auditLogs = await prisma.adminAuditLog.findMany({
      where: { action: 'KYC_VIEWED', targetId: requestId },
    });
    expect(auditLogs.length).toBeGreaterThanOrEqual(2);
  });

  it('3) enforces cascading governorate/city validation on PATCH /me/profile & filters Discovery by governorateCode and cityCode', async () => {
    // Verified female receives Gold/Diamond privileges (including location filters) automatically
    const viewerFemale = await registerRealUser({
      gender: 'female',
      firstName: 'ياسمين',
      countryCode: CountryCode.EG,
      cityCode: CityCode.zagazig,
      selfieVerified: true,
    });

    // Reject mismatched city for governorate (400 INVALID_CITY_FOR_GOVERNORATE)
    const mismatchRes = await request(app.getHttpServer())
      .patch('/api/v1/me/profile')
      .set('Authorization', `Bearer ${viewerFemale.token}`)
      .send({ governorateCode: 'eg_cairo', cityCode: 'zagazig' })
      .expect(400);
    expect(mismatchRes.body.error).toBe('INVALID_CITY_FOR_GOVERNORATE');

    // Reject out-of-range heightCm (<130) & weightKg (>220)
    await request(app.getHttpServer())
      .patch('/api/v1/me/profile')
      .set('Authorization', `Bearer ${viewerFemale.token}`)
      .send({ heightCm: 120 })
      .expect(400);

    await request(app.getHttpServer())
      .patch('/api/v1/me/profile')
      .set('Authorization', `Bearer ${viewerFemale.token}`)
      .send({ weightKg: 230 })
      .expect(400);

    // Sending cityCode only automatically infers governorateCode
    const inferRes = await request(app.getHttpServer())
      .patch('/api/v1/me/profile')
      .set('Authorization', `Bearer ${viewerFemale.token}`)
      .send({ cityCode: 'tenth_of_ramadan', heightCm: 165, weightKg: 59, prayerLevel: 'five_daily' })
      .expect(200);

    expect(inferRes.body.profile.cityCode).toBe('tenth_of_ramadan');
    expect(inferRes.body.profile.governorateCode).toBe('eg_sharqia');
    expect(inferRes.body.profile.heightCm).toBe(165);
    expect(inferRes.body.profile.weightKg).toBe(59);
    expect(inferRes.body.profile.prayerLevel).toBe('five_daily');

    // Create 3 male candidates across Sharqia (2 cities) and Cairo (1 city)
    const maleZagazig = await registerRealUser({
      gender: 'male',
      firstName: 'طارق',
      countryCode: CountryCode.EG,
      cityCode: CityCode.zagazig,
    });
    const maleTenth = await registerRealUser({
      gender: 'male',
      firstName: 'بلال',
      countryCode: CountryCode.EG,
      cityCode: CityCode.tenth_of_ramadan,
    });
    const maleCairo = await registerRealUser({
      gender: 'male',
      firstName: 'حسام',
      countryCode: CountryCode.EG,
      cityCode: CityCode.nasr_city,
    });

    // Reject mismatched governorateCode + cityCode in Discovery query
    const badFilterRes = await request(app.getHttpServer())
      .get('/api/v1/discovery/proposals?governorateCode=eg_cairo&cityCode=zagazig')
      .set('Authorization', `Bearer ${viewerFemale.token}`)
      .expect(400);
    expect(badFilterRes.body.error).toBe('INVALID_CITY_FOR_GOVERNORATE');

    // Filter by governorateCode=eg_sharqia returns BOTH Sharqia cities and excludes Cairo
    const govFilterRes = await request(app.getHttpServer())
      .get('/api/v1/discovery/proposals?governorateCode=eg_sharqia&limit=20')
      .set('Authorization', `Bearer ${viewerFemale.token}`)
      .expect(200);

    const govProposalIds = (govFilterRes.body.proposals as Array<{ userId: string }>).map(
      (p) => p.userId
    );
    expect(govProposalIds).toContain(maleZagazig.id);
    expect(govProposalIds).toContain(maleTenth.id);
    expect(govProposalIds).not.toContain(maleCairo.id);

    // Filter by cityCode=zagazig narrows strictly to Zagazig
    const cityFilterRes = await request(app.getHttpServer())
      .get('/api/v1/discovery/proposals?cityCode=zagazig&limit=20')
      .set('Authorization', `Bearer ${viewerFemale.token}`)
      .expect(200);

    const cityProposalIds = (cityFilterRes.body.proposals as Array<{ userId: string }>).map(
      (p) => p.userId
    );
    expect(cityProposalIds).toContain(maleZagazig.id);
    expect(cityProposalIds).not.toContain(maleTenth.id);
    expect(cityProposalIds).not.toContain(maleCairo.id);
  });

  it('4) enforces super_admin RBAC on Demo Users Studio, exposes demo users in Discover, filters accountType, and safely purges ONLY isDemo=true', async () => {
    const superAdmin = await adminLogin('superadmin@sola.local');
    const finance = await adminLogin('finance@sola.local');
    const femaleMod = await adminLogin('mod.female@sola.local');
    const support = await adminLogin('support@sola.local');

    // Non-super_admin roles MUST be rejected with 403 on all Demo Studio endpoints
    for (const nonSuper of [finance, femaleMod, support]) {
      await request(app.getHttpServer())
        .post('/api/v1/admin/users/demo')
        .set('Authorization', `Bearer ${nonSuper.token}`)
        .send({
          firstName: 'ممنوع',
          gender: 'female',
          age: 25,
          countryCode: 'EG',
          governorateCode: 'eg_sharqia',
          cityCode: 'zagazig',
          heightCm: 164,
          weightKg: 58,
          prayerLevel: 'five_daily',
        })
        .expect(403);

      await request(app.getHttpServer())
        .post('/api/v1/admin/users/demo/seed-batch')
        .set('Authorization', `Bearer ${nonSuper.token}`)
        .send({ countryCode: 'EG', countPerGender: 1 })
        .expect(403);

      await request(app.getHttpServer())
        .delete('/api/v1/admin/users/demo')
        .set('Authorization', `Bearer ${nonSuper.token}`)
        .expect(403);
    }

    // Real male viewer to confirm demo females appear live in Discover
    const realMaleViewer = await registerRealUser({
      gender: 'male',
      firstName: 'إياد',
      countryCode: CountryCode.EG,
      cityCode: CityCode.zagazig,
      selfieVerified: true,
    });

    // Reject mismatched governorate/city on demo creation
    const badDemoRes = await request(app.getHttpServer())
      .post('/api/v1/admin/users/demo')
      .set('Authorization', `Bearer ${superAdmin.token}`)
      .send({
        firstName: 'سلمى',
        gender: 'female',
        age: 26,
        countryCode: 'EG',
        governorateCode: 'eg_giza',
        cityCode: 'zagazig',
        heightCm: 165,
        weightKg: 58,
        prayerLevel: 'five_daily',
      })
      .expect(400);
    expect(badDemoRes.body.error).toBe('INVALID_CITY_FOR_GOVERNORATE');

    // Create a single demo user via multipart/form-data with uploaded PNG photo
    const singleDemoRes = await request(app.getHttpServer())
      .post('/api/v1/admin/users/demo')
      .set('Authorization', `Bearer ${superAdmin.token}`)
      .field('firstName', 'رضوى')
      .field('gender', 'female')
      .field('age', '25')
      .field('countryCode', 'EG')
      .field('governorateCode', 'eg_sharqia')
      .field('cityCode', 'zagazig')
      .field('heightCm', '165')
      .field('weightKg', '57')
      .field('prayerLevel', 'five_daily')
      .field('bio', 'ملف تجريبي لاختبار شاشة الاكتشاف والموقع الهرمي في الشرقية.')
      .field('interests', JSON.stringify(['coffee', 'reading', 'family_time']))
      .field('selfieVerificationStatus', 'verified')
      .attach('photo', validPngBuffer, { filename: 'demo-avatar.png', contentType: 'image/png' })
      .expect(201);

    const singleDemoId = singleDemoRes.body.id as string;
    expect(singleDemoRes.body.isDemo).toBe(true);
    expect(singleDemoRes.body.profile.governorateCode).toBe('eg_sharqia');
    expect(singleDemoRes.body.profile.cityCode).toBe('zagazig');
    expect(singleDemoRes.body.profile.heightCm).toBe(165);
    expect(singleDemoRes.body.profile.weightKg).toBe(57);
    expect(singleDemoRes.body.photo.blurredUrl).toBeTruthy();

    // Seed a demo batch (2 per gender = 4 demo users)
    const batchRes = await request(app.getHttpServer())
      .post('/api/v1/admin/users/demo/seed-batch')
      .set('Authorization', `Bearer ${superAdmin.token}`)
      .send({ countryCode: 'EG', countPerGender: 2 })
      .expect(201);

    expect(batchRes.body.createdCount).toBe(4);
    expect(batchRes.body.countryCode).toBe('EG');
    expect((batchRes.body.users as Array<{ isDemo: boolean }>).every((u) => u.isDemo)).toBe(true);

    // Real male viewer calls GET /discovery/proposals -> sees demo female accounts live!
    const discoverRes = await request(app.getHttpServer())
      .get('/api/v1/discovery/proposals?limit=20')
      .set('Authorization', `Bearer ${realMaleViewer.token}`)
      .expect(200);

    const proposals = discoverRes.body.proposals as Array<{
      userId: string;
      governorateCode: string | null;
      cityCode: string | null;
      heightCm: number | null;
      weightKg: number | null;
      prayerLevel: string | null;
      photos: unknown[];
    }>;
    const singleDemoCard = proposals.find((p) => p.userId === singleDemoId);
    expect(singleDemoCard).toBeDefined();
    expect(singleDemoCard?.governorateCode).toBe('eg_sharqia');
    expect(singleDemoCard?.cityCode).toBe('zagazig');
    expect(singleDemoCard?.heightCm).toBe(165);
    expect(singleDemoCard?.weightKg).toBe(57);
    expect(singleDemoCard?.prayerLevel).toBe('five_daily');
    expect(singleDemoCard?.photos.length).toBeGreaterThanOrEqual(1);

    // Verify accountType filter on GET /admin/users
    const demoListRes = await request(app.getHttpServer())
      .get('/api/v1/admin/users?accountType=demo&limit=50')
      .set('Authorization', `Bearer ${superAdmin.token}`)
      .expect(200);
    expect(demoListRes.body.total).toBeGreaterThanOrEqual(5);
    expect((demoListRes.body.items as Array<{ isDemo: boolean }>).every((u) => u.isDemo)).toBe(
      true
    );

    const realListRes = await request(app.getHttpServer())
      .get('/api/v1/admin/users?accountType=real&limit=50')
      .set('Authorization', `Bearer ${superAdmin.token}`)
      .expect(200);
    expect(
      (realListRes.body.items as Array<{ isDemo: boolean }>).every((u) => u.isDemo === false)
    ).toBe(true);

    // Purge ALL demo users -> MUST delete demo users ONLY and keep ALL real users 100% intact
    const purgeRes = await request(app.getHttpServer())
      .delete('/api/v1/admin/users/demo')
      .set('Authorization', `Bearer ${superAdmin.token}`)
      .expect(200);

    expect(purgeRes.body.deletedCount).toBeGreaterThanOrEqual(5);

    const remainingDemos = await prisma.user.count({ where: { isDemo: true } });
    expect(remainingDemos).toBe(0);

    // Every real user created in this test suite MUST still exist intact
    const survivingRealUsers = await prisma.user.count({
      where: { id: { in: createdRealUserIds }, isDemo: false },
    });
    expect(survivingRealUsers).toBe(createdRealUserIds.length);

    // Audit trail must record ADMIN_DEMO_USER_CREATED, ADMIN_DEMO_BATCH_SEEDED & ADMIN_DEMO_USERS_PURGED
    const demoAuditActions = await prisma.adminAuditLog.findMany({
      where: {
        action: {
          in: ['ADMIN_DEMO_USER_CREATED', 'ADMIN_DEMO_BATCH_SEEDED', 'ADMIN_DEMO_USERS_PURGED'],
        },
      },
      select: { action: true },
    });
    const actionSet = new Set(demoAuditActions.map((a) => a.action));
    expect(actionSet.has('ADMIN_DEMO_USER_CREATED')).toBe(true);
    expect(actionSet.has('ADMIN_DEMO_BATCH_SEEDED')).toBe(true);
    expect(actionSet.has('ADMIN_DEMO_USERS_PURGED')).toBe(true);
  });
});
