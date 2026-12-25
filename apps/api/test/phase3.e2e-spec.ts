import 'dotenv/config';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { Test, TestingModule } from '@nestjs/testing';
import { CityCode, Gender, IdVerificationStatus, PrayerLevelCode } from '@prisma/client';
import sharp from 'sharp';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { CryptoService } from '../src/common/crypto/crypto.service';
import { RedisService } from '../src/common/redis/redis.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { RequestExpiryService } from '../src/requests/request-expiry.service';
import { StorageService } from '../src/storage/storage.service';

interface TestUserHandle {
  id: string;
  token: string;
  phone: string;
  deviceId: string;
}

describe('Sola Phase 3: Discovery, Protected Inbox & Atomic Starter Vault (E2E)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let redis: RedisService;
  let storage: StorageService;
  let cryptoService: CryptoService;
  let requestExpiryService: RequestExpiryService;

  const baseNum = Number(String(Date.now()).slice(-6));
  let seq = 0;
  const createdUserIds: string[] = [];
  const createdPhones: string[] = [];

  async function createSampleJpeg(): Promise<Buffer> {
    return sharp({
      create: {
        width: 240,
        height: 240,
        channels: 3,
        background: { r: 108, g: 59, b: 255 },
      },
    })
      .jpeg({ quality: 85 })
      .toBuffer();
  }

  async function createUser(opts: {
    gender: 'male' | 'female';
    firstName: string;
    age?: number;
    cityCode?: CityCode;
    prayerLevel?: PrayerLevelCode;
    selfieVerified?: boolean;
    idVerified?: boolean;
    seriousnessScore?: number;
    pauseMatchmaking?: boolean;
    incognitoMode?: boolean;
    blockedCities?: CityCode[];
    dailyRequestCap?: number;
    uploadPhoto?: boolean;
  }): Promise<TestUserHandle> {
    seq += 1;
    const phone = `7${String((baseNum + seq * 17) % 10000000).padStart(7, '0')}`;
    const deviceId = `e2e-p3-dev-${baseNum}-${seq}`;
    const ip = `10.30.${Math.floor(seq / 200)}.${(seq % 200) + 1}`;

    const otpReq = await request(app.getHttpServer())
      .post('/api/v1/auth/otp/request')
      .set('x-forwarded-for', ip)
      .send({ countryCode: 'QA', phone, deviceId })
      .expect(200);

    const verified = await request(app.getHttpServer())
      .post('/api/v1/auth/otp/verify')
      .send({
        countryCode: 'QA',
        phone,
        otp: otpReq.body.devOtp,
        deviceId,
        platform: 'ios',
      })
      .expect(200);

    const id: string = verified.body.user.id;
    const token: string = verified.body.accessToken;
    createdUserIds.push(id);
    createdPhones.push(phone);

    await request(app.getHttpServer())
      .post('/api/v1/onboarding/complete')
      .set('Authorization', `Bearer ${token}`)
      .send({
        gender: opts.gender,
        marriageTimeline: 'six_to_twelve_months',
        firstName: opts.firstName,
        age: opts.age ?? (opts.gender === 'female' ? 25 : 29),
        countryCode: 'QA',
        cityCode: opts.cityCode ?? CityCode.doha,
        prayerLevel: opts.prayerLevel ?? PrayerLevelCode.five_daily,
      })
      .expect(200);

    if (opts.selfieVerified || opts.idVerified || opts.seriousnessScore !== undefined) {
      await prisma.user.update({
        where: { id },
        data: {
          selfieVerified: opts.selfieVerified ?? false,
          selfieVerifiedAt: opts.selfieVerified ? new Date() : null,
          idVerified: opts.idVerified ?? false,
          idStatus: opts.idVerified ? IdVerificationStatus.verified : IdVerificationStatus.none,
          seriousnessScore: opts.seriousnessScore ?? 50,
        },
      });
    }

    if (
      opts.pauseMatchmaking !== undefined ||
      opts.incognitoMode !== undefined ||
      opts.dailyRequestCap !== undefined
    ) {
      await prisma.privacySettings.update({
        where: { userId: id },
        data: {
          ...(opts.pauseMatchmaking !== undefined ? { pauseMatchmaking: opts.pauseMatchmaking } : {}),
          ...(opts.incognitoMode !== undefined ? { incognitoMode: opts.incognitoMode } : {}),
          ...(opts.dailyRequestCap !== undefined ? { dailyRequestCap: opts.dailyRequestCap } : {}),
        },
      });
    }

    if (opts.blockedCities && opts.blockedCities.length > 0) {
      await prisma.blockedCity.createMany({
        data: opts.blockedCities.map((cityCode) => ({ userId: id, cityCode })),
        skipDuplicates: true,
      });
    }

    if (opts.uploadPhoto) {
      const jpeg = await createSampleJpeg();
      await request(app.getHttpServer())
        .post('/api/v1/me/photos')
        .set('Authorization', `Bearer ${token}`)
        .attach('file', jpeg, { filename: 'p3.jpg', contentType: 'image/jpeg' })
        .expect(201);
    }

    return { id, token, phone, deviceId };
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
    requestExpiryService = app.get(RequestExpiryService);
  });

  afterAll(async () => {
    const photos = await prisma.userPhoto.findMany({
      where: { userId: { in: createdUserIds } },
    });
    for (const p of photos) {
      await storage.deleteObject(storage.bucketPrivateMedia, p.originalObjectKey);
      await storage.deleteObject(storage.bucketPublicBlurred, p.blurredObjectKey);
    }

    if (createdUserIds.length > 0) {
      await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
    }

    for (const p of createdPhones) {
      const h = cryptoService.hmacHash(`+974${p}`);
      await redis.del(`otp:${h}`, `rl:otp:phone:${h}`);
    }
    for (const uid of createdUserIds) {
      await redis.del(`discovery:last_pass:${uid}`);
    }

    await app.close();
  });

  it('1. Swagger documents all Phase 3 routes; quiz submission updates compatibility; hard constraints & photo blur enforced in discovery', async () => {
    const swagger = await request(app.getHttpServer()).get('/api/docs-json').expect(200);
    const paths = Object.keys(swagger.body.paths || {});
    expect(paths).toContain('/api/v1/compatibility-quiz');
    expect(paths).toContain('/api/v1/discovery/proposals');
    expect(paths).toContain('/api/v1/discovery/shortlist');
    expect(paths).toContain('/api/v1/discovery/admirers');
    expect(paths).toContain('/api/v1/profiles/{userId}/compatibility');
    expect(paths).toContain('/api/v1/discovery/like');
    expect(paths).toContain('/api/v1/discovery/pass');
    expect(paths).toContain('/api/v1/discovery/undo');
    expect(paths).toContain('/api/v1/requests/incoming');
    expect(paths).toContain('/api/v1/requests/outgoing');
    expect(paths).toContain('/api/v1/icebreaker/questions');
    expect(paths).toContain('/api/v1/requests/{requestId}/accept');
    expect(paths).toContain('/api/v1/requests/{requestId}/decline');
    expect(paths).toContain('/api/v1/conversations/{conversationId}/icebreaker');
    expect(paths).toContain('/api/v1/conversations/{conversationId}/icebreaker/answer');

    const maleViewer = await createUser({
      gender: 'male',
      firstName: 'أحمد',
      cityCode: CityCode.doha,
      blockedCities: [CityCode.riyadh],
    });
    const femaleEligible = await createUser({
      gender: 'female',
      firstName: 'نورة',
      cityCode: CityCode.doha,
      selfieVerified: true,
      idVerified: true,
      uploadPhoto: true,
    });
    const femalePaused = await createUser({
      gender: 'female',
      firstName: 'سارة',
      pauseMatchmaking: true,
    });
    const femaleIncognito = await createUser({
      gender: 'female',
      firstName: 'ريم',
      selfieVerified: true,
      incognitoMode: true,
    });
    const femaleInBlockedCity = await createUser({
      gender: 'female',
      firstName: 'مها',
      cityCode: CityCode.riyadh,
    });
    const femaleBlocksViewerCity = await createUser({
      gender: 'female',
      firstName: 'ليلى',
      cityCode: CityCode.dubai,
      blockedCities: [CityCode.doha],
    });
    const femaleBlockedUser = await createUser({
      gender: 'female',
      firstName: 'دانة',
      cityCode: CityCode.doha,
    });

    // Male blocks femaleBlockedUser
    await request(app.getHttpServer())
      .post('/api/v1/safety/block')
      .set('Authorization', `Bearer ${maleViewer.token}`)
      .send({ targetUserId: femaleBlockedUser.id })
      .expect(200);

    // Complete 30-second compatibility quiz for both maleViewer and femaleEligible
    const quizGet = await request(app.getHttpServer())
      .get('/api/v1/compatibility-quiz')
      .set('Authorization', `Bearer ${maleViewer.token}`)
      .expect(200);
    expect(quizGet.body.questions).toHaveLength(3);

    const quizAnswers = quizGet.body.questions.map(
      (q: { id: string; options: Array<{ key: string }> }) => ({
        questionId: q.id,
        selectedOptionKey: q.options[0].key,
      })
    );

    await request(app.getHttpServer())
      .post('/api/v1/compatibility-quiz')
      .set('Authorization', `Bearer ${maleViewer.token}`)
      .send({ answers: quizAnswers })
      .expect(200);

    await request(app.getHttpServer())
      .post('/api/v1/compatibility-quiz')
      .set('Authorization', `Bearer ${femaleEligible.token}`)
      .send({ answers: quizAnswers })
      .expect(200);

    // Query discovery proposals for maleViewer
    const propRes = await request(app.getHttpServer())
      .get('/api/v1/discovery/proposals?limit=20')
      .set('Authorization', `Bearer ${maleViewer.token}`)
      .expect(200);

    const returnedIds: string[] = propRes.body.proposals.map((p: { userId: string }) => p.userId);
    expect(returnedIds).toContain(femaleEligible.id);
    expect(returnedIds).not.toContain(femalePaused.id);
    expect(returnedIds).not.toContain(femaleIncognito.id);
    expect(returnedIds).not.toContain(femaleInBlockedCity.id);
    expect(returnedIds).not.toContain(femaleBlocksViewerCity.id);
    expect(returnedIds).not.toContain(femaleBlockedUser.id);

    // Verify server-side blurred photo enforcement via PhotoAccessService
    const targetCard = propRes.body.proposals.find(
      (p: { userId: string }) => p.userId === femaleEligible.id
    );
    expect(targetCard.compatibilityScore).toBeGreaterThanOrEqual(85);
    expect(targetCard.isBlurred).toBe(true);
    expect(targetCard.photos[0].originalUrl).toBeNull();
    expect(targetCard.photos[0].blurredUrl).toContain('sola-public-blurred');

    // Verified female (automatic diamond) retrieves 3-axis compatibility breakdown
    const compatRes = await request(app.getHttpServer())
      .get(`/api/v1/profiles/${maleViewer.id}/compatibility`)
      .set('Authorization', `Bearer ${femaleEligible.token}`)
      .expect(200);
    expect(compatRes.body.overallScore).toBeGreaterThanOrEqual(85);
    expect(compatRes.body.details).toHaveLength(3);
    expect(compatRes.body.details.map((d: { key: string }) => d.key)).toEqual([
      'faith_and_values',
      'marriage_timeline',
      'lifestyle_and_family',
    ]);
  });

  it('2. Tier gating & daily likes quota (5/day Free limit -> 429; verified female gets shortlist, undo, unlocked admirers)', async () => {
    const maleFree = await createUser({ gender: 'male', firstName: 'عمر' });
    const femaleDiamond = await createUser({
      gender: 'female',
      firstName: 'مريم',
      selfieVerified: true,
      uploadPhoto: true,
    });

    // Free male blocked from advanced filters, shortlist, undo, and compatibility report (403 UPGRADE_REQUIRED)
    const advFilter = await request(app.getHttpServer())
      .get('/api/v1/discovery/proposals?verifiedOnly=true')
      .set('Authorization', `Bearer ${maleFree.token}`)
      .expect(403);
    expect(advFilter.body.error).toBe('UPGRADE_REQUIRED');

    const freeShortlist = await request(app.getHttpServer())
      .get('/api/v1/discovery/shortlist')
      .set('Authorization', `Bearer ${maleFree.token}`)
      .expect(403);
    expect(freeShortlist.body.error).toBe('UPGRADE_REQUIRED');

    const freeUndo = await request(app.getHttpServer())
      .post('/api/v1/discovery/undo')
      .set('Authorization', `Bearer ${maleFree.token}`)
      .expect(403);
    expect(freeUndo.body.error).toBe('UPGRADE_REQUIRED');

    const freeCompat = await request(app.getHttpServer())
      .get(`/api/v1/profiles/${femaleDiamond.id}/compatibility`)
      .set('Authorization', `Bearer ${maleFree.token}`)
      .expect(403);
    expect(freeCompat.body.error).toBe('UPGRADE_REQUIRED');

    // Female likes maleFree -> maleFree sees locked/masked admirers list
    await request(app.getHttpServer())
      .post('/api/v1/discovery/like')
      .set('Authorization', `Bearer ${femaleDiamond.token}`)
      .send({
        targetUserId: maleFree.id,
        introSentence: 'السلام عليكم، أعجبني التزامك وأسعى لتعارف جاد للزواج.',
      })
      .expect(201);

    const lockedAdmirers = await request(app.getHttpServer())
      .get('/api/v1/discovery/admirers')
      .set('Authorization', `Bearer ${maleFree.token}`)
      .expect(200);
    expect(lockedAdmirers.body.isLocked).toBe(true);
    expect(lockedAdmirers.body.totalCount).toBe(1);
    expect(lockedAdmirers.body.admirers[0].firstName).toBeNull();
    expect(lockedAdmirers.body.admirers[0].userId).toBeUndefined();
    expect(lockedAdmirers.body.admirers[0].blurredUrl).toContain('sola-public-blurred');

    // Create 6 females so maleFree consumes his 5/day quota and hits 429 on #6
    const fTargets: TestUserHandle[] = [];
    for (let i = 1; i <= 6; i++) {
      fTargets.push(await createUser({ gender: 'female', firstName: `فتاة${i}` }));
    }

    for (let i = 0; i < 5; i++) {
      const likeRes = await request(app.getHttpServer())
        .post('/api/v1/discovery/like')
        .set('Authorization', `Bearer ${maleFree.token}`)
        .send({
          targetUserId: fTargets[i].id,
          introSentence: 'السلام عليكم، نيتي الزواج الجاد بإذن الله وأحترم خصوصيتك.',
        })
        .expect(201);
      expect(likeRes.body.quota.likesUsed).toBe(i + 1);
      expect(likeRes.body.quota.remainingLikes).toBe(5 - (i + 1));
    }

    // 6th like MUST return 429 DAILY_LIMIT_REACHED
    const sixth = await request(app.getHttpServer())
      .post('/api/v1/discovery/like')
      .set('Authorization', `Bearer ${maleFree.token}`)
      .send({
        targetUserId: fTargets[5].id,
        introSentence: 'السلام عليكم، نيتي الزواج الجاد بإذن الله وأحترم خصوصيتك.',
      })
      .expect(429);
    expect(sixth.body.error).toBe('DAILY_LIMIT_REACHED');

    // Verified female (free diamond): shortlist (max 3), pass -> undo, and unlocked admirers
    const m1 = await createUser({ gender: 'male', firstName: 'طارق', selfieVerified: true });
    const m2 = await createUser({ gender: 'male', firstName: 'يوسف', idVerified: true });
    const m3 = await createUser({ gender: 'male', firstName: 'فيصل' });
    const m4 = await createUser({ gender: 'male', firstName: 'سعد' });

    const shortlistRes = await request(app.getHttpServer())
      .get('/api/v1/discovery/shortlist')
      .set('Authorization', `Bearer ${femaleDiamond.token}`)
      .expect(200);
    expect(shortlistRes.body.shortlist.length).toBeLessThanOrEqual(3);
    expect(shortlistRes.body.shortlist.length).toBeGreaterThanOrEqual(1);

    // Pass m4 -> Undo -> m4 restored
    await request(app.getHttpServer())
      .post('/api/v1/discovery/pass')
      .set('Authorization', `Bearer ${femaleDiamond.token}`)
      .send({ targetUserId: m4.id })
      .expect(200);

    const undoRes = await request(app.getHttpServer())
      .post('/api/v1/discovery/undo')
      .set('Authorization', `Bearer ${femaleDiamond.token}`)
      .expect(200);
    expect(undoRes.body.restored).toBe(true);
    expect(undoRes.body.restoredUserId).toBe(m4.id);

    // m1 sends request to femaleDiamond -> femaleDiamond sees unlocked admirer details
    await request(app.getHttpServer())
      .post('/api/v1/discovery/like')
      .set('Authorization', `Bearer ${m1.token}`)
      .send({
        targetUserId: femaleDiamond.id,
        introSentence: 'السلام عليكم، أتطلع لتعارف جاد وواضح عبر سؤال البداية.',
      })
      .expect(201);

    const unlockedAdmirers = await request(app.getHttpServer())
      .get('/api/v1/discovery/admirers')
      .set('Authorization', `Bearer ${femaleDiamond.token}`)
      .expect(200);
    expect(unlockedAdmirers.body.isLocked).toBe(false);
    expect(
      unlockedAdmirers.body.admirers.some((a: { userId: string; firstName: string }) => a.userId === m1.id && a.firstName === 'طارق')
    ).toBe(true);

    // Keep references used
    expect(m2.id && m3.id).toBeTruthy();
  });

  it('3. Protected Inbox ranking (ID-verified first), Arabic filter on intro, dailyRequestCap (5), active_chat_cap (3), and 7-day request expiry', async () => {
    const femaleInbox = await createUser({
      gender: 'female',
      firstName: 'هند',
      selfieVerified: true,
      dailyRequestCap: 5,
    });

    const maleLowUnverified = await createUser({
      gender: 'male',
      firstName: 'سالم',
      selfieVerified: false,
      idVerified: false,
      seriousnessScore: 50,
    });
    const maleHighVerified = await createUser({
      gender: 'male',
      firstName: 'عبدالله',
      selfieVerified: true,
      idVerified: true,
      seriousnessScore: 95,
    });
    const m3 = await createUser({ gender: 'male', firstName: 'خالد', selfieVerified: true, seriousnessScore: 70 });
    const m4 = await createUser({ gender: 'male', firstName: 'ناصر', selfieVerified: true, seriousnessScore: 65 });
    const m5 = await createUser({ gender: 'male', firstName: 'ماجد', selfieVerified: false, seriousnessScore: 60 });
    const m6OverCap = await createUser({ gender: 'male', firstName: 'راشد' });

    // Content filter rejects phone number / WhatsApp in introSentence (422)
    const badIntro = await request(app.getHttpServer())
      .post('/api/v1/discovery/like')
      .set('Authorization', `Bearer ${maleLowUnverified.token}`)
      .send({
        targetUserId: femaleInbox.id,
        introSentence: 'تواصل معي على واتساب ٠٥٥١٢٣٤٥٦٧ مباشرة',
      })
      .expect(422);
    expect(badIntro.body.error).toBe('CONTENT_POLICY_VIOLATION');

    // Send 5 valid requests (unverified FIRST, ID-verified SECOND to prove smart sort overrides time)
    const reqLow = await request(app.getHttpServer())
      .post('/api/v1/discovery/like')
      .set('Authorization', `Bearer ${maleLowUnverified.token}`)
      .send({
        targetUserId: femaleInbox.id,
        introSentence: 'السلام عليكم، أسعى لزواج جاد وبداية هادئة ومحترمة.',
      })
      .expect(201);

    const reqHigh = await request(app.getHttpServer())
      .post('/api/v1/discovery/like')
      .set('Authorization', `Bearer ${maleHighVerified.token}`)
      .send({
        targetUserId: femaleInbox.id,
        introSentence: 'السلام عليكم، نيتي الزواج الجاد بإذن الله وبمباركة الأهل.',
      })
      .expect(201);

    const req3 = await request(app.getHttpServer())
      .post('/api/v1/discovery/like')
      .set('Authorization', `Bearer ${m3.token}`)
      .send({
        targetUserId: femaleInbox.id,
        introSentence: 'تحية طيبة، أبحث عن شريكة حياة جادة ومتزنة.',
      })
      .expect(201);

    const req4 = await request(app.getHttpServer())
      .post('/api/v1/discovery/like')
      .set('Authorization', `Bearer ${m4.token}`)
      .send({
        targetUserId: femaleInbox.id,
        introSentence: 'السلام عليكم، يسعدني البدء بسؤال البداية المشترك.',
      })
      .expect(201);

    const req5 = await request(app.getHttpServer())
      .post('/api/v1/discovery/like')
      .set('Authorization', `Bearer ${m5.token}`)
      .send({
        targetUserId: femaleInbox.id,
        introSentence: 'السلام عليكم، نيتي الزواج خلال هذا العام بإذن الله.',
      })
      .expect(201);

    // 6th incoming request MUST be rejected by receiver's dailyRequestCap (5)
    const capRes = await request(app.getHttpServer())
      .post('/api/v1/discovery/like')
      .set('Authorization', `Bearer ${m6OverCap.token}`)
      .send({
        targetUserId: femaleInbox.id,
        introSentence: 'السلام عليكم، أتطلع لبداية محترمة للزواج الشرعي.',
      })
      .expect(409);
    expect(capRes.body.error).toBe('RECEIVER_DAILY_CAP_REACHED');

    // Verify outgoing endpoint for maleHighVerified
    const outRes = await request(app.getHttpServer())
      .get('/api/v1/requests/outgoing')
      .set('Authorization', `Bearer ${maleHighVerified.token}`)
      .expect(200);
    expect(outRes.body.requests[0].requestId).toBe(reqHigh.body.requestId);

    // Verify incoming inbox smart sort: ID-verified high seriousness MUST be ranked #1
    const inboxRes = await request(app.getHttpServer())
      .get('/api/v1/requests/incoming')
      .set('Authorization', `Bearer ${femaleInbox.token}`)
      .expect(200);
    expect(inboxRes.body.dailyCap).toBe(5);
    expect(inboxRes.body.receivedToday).toBe(5);
    expect(inboxRes.body.requests).toHaveLength(5);
    expect(inboxRes.body.requests[0].sender.userId).toBe(maleHighVerified.id);
    expect(inboxRes.body.requests[0].sender.idVerified).toBe(true);

    // Fetch active icebreaker questions
    const qRes = await request(app.getHttpServer())
      .get('/api/v1/icebreaker/questions')
      .set('Authorization', `Bearer ${femaleInbox.token}`)
      .expect(200);
    expect(qRes.body.questions.length).toBeGreaterThanOrEqual(5);
    const q1Id: string = qRes.body.questions[0].id;

    // Accept 3 requests -> fills active_chat_cap (3)
    for (const rId of [reqHigh.body.requestId, req3.body.requestId, req4.body.requestId]) {
      const acc = await request(app.getHttpServer())
        .post(`/api/v1/requests/${rId}/accept`)
        .set('Authorization', `Bearer ${femaleInbox.token}`)
        .send({ selectedQuestionId: q1Id })
        .expect(200);
      expect(acc.body.stage).toBe('icebreaker');
    }

    // Accepting a 4th request MUST be rejected with 409 ACTIVE_CHAT_CAP_REACHED
    const fourthAccept = await request(app.getHttpServer())
      .post(`/api/v1/requests/${req5.body.requestId}/accept`)
      .set('Authorization', `Bearer ${femaleInbox.token}`)
      .send({ selectedQuestionId: q1Id })
      .expect(409);
    expect(fourthAccept.body.error).toBe('ACTIVE_CHAT_CAP_REACHED');

    // Decline reqLow
    const decRes = await request(app.getHttpServer())
      .post(`/api/v1/requests/${reqLow.body.requestId}/decline`)
      .set('Authorization', `Bearer ${femaleInbox.token}`)
      .expect(200);
    expect(decRes.body.status).toBe('declined');

    // Simulate 7-day expiry on req5 -> expireStaleRequests() marks it 'expired' & blocks acceptance
    await prisma.matchRequest.update({
      where: { id: req5.body.requestId },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    const expRes = await requestExpiryService.expireStaleRequests();
    expect(expRes.expiredCount).toBeGreaterThanOrEqual(1);

    const expiredRow = await prisma.matchRequest.findUniqueOrThrow({
      where: { id: req5.body.requestId },
    });
    expect(expiredRow.status).toBe('expired');

    const acceptExpired = await request(app.getHttpServer())
      .post(`/api/v1/requests/${req5.body.requestId}/accept`)
      .set('Authorization', `Bearer ${femaleInbox.token}`)
      .send({ selectedQuestionId: q1Id })
      .expect(409);
    expect(acceptExpired.body.error).toBe('REQUEST_EXPIRED_OR_HANDLED');
  });

  it('4. Starter Vault Zero-Leak security, content filtering, reveal transition to chat, and real Promise.all concurrency lock', async () => {
    const femaleVault = await createUser({
      gender: 'female',
      firstName: 'آمنة',
      selfieVerified: true,
      uploadPhoto: true,
    });
    const maleSeq = await createUser({ gender: 'male', firstName: 'زياد', selfieVerified: true });
    const maleConc = await createUser({ gender: 'male', firstName: 'بدر', selfieVerified: true });

    const qRes = await request(app.getHttpServer())
      .get('/api/v1/icebreaker/questions')
      .set('Authorization', `Bearer ${femaleVault.token}`)
      .expect(200);
    const questionId: string = qRes.body.questions[0].id;

    // Create Conversation #1 (Sequential Zero-Leak Verification)
    const like1 = await request(app.getHttpServer())
      .post('/api/v1/discovery/like')
      .set('Authorization', `Bearer ${maleSeq.token}`)
      .send({
        targetUserId: femaleVault.id,
        introSentence: 'السلام عليكم، أسعى لبناء بيت مستقر على المودة والرحمة.',
      })
      .expect(201);

    const acc1 = await request(app.getHttpServer())
      .post(`/api/v1/requests/${like1.body.requestId}/accept`)
      .set('Authorization', `Bearer ${femaleVault.token}`)
      .send({ selectedQuestionId: questionId })
      .expect(200);
    const conv1Id: string = acc1.body.conversationId;

    const secretMaleAnswer = 'السكينة الفريدة تأتي من الصدق والرحمة والحوار الهادئ داخل البيت.';

    // Male submits first -> remains locked in icebreaker stage
    const maleSubmit = await request(app.getHttpServer())
      .post(`/api/v1/conversations/${conv1Id}/icebreaker/answer`)
      .set('Authorization', `Bearer ${maleSeq.token}`)
      .send({ answer: secretMaleAnswer })
      .expect(200);
    expect(maleSubmit.body.stage).toBe('icebreaker');
    expect(maleSubmit.body.isRevealed).toBe(false);
    expect(maleSubmit.body.partnerAnswer).toBeNull();

    // Duplicate answer by same party blocked with 409 ALREADY_ANSWERED
    const dupAnswer = await request(app.getHttpServer())
      .post(`/api/v1/conversations/${conv1Id}/icebreaker/answer`)
      .set('Authorization', `Bearer ${maleSeq.token}`)
      .send({ answer: 'محاولة تعديل الإجابة مرة أخرى قبل الكشف' })
      .expect(409);
    expect(dupAnswer.body.error).toBe('ALREADY_ANSWERED');

    // ZERO-LEAK CHECK: Female fetches vault before answering -> MUST NOT see male's text anywhere!
    const vaultBeforeFemale = await request(app.getHttpServer())
      .get(`/api/v1/conversations/${conv1Id}/icebreaker`)
      .set('Authorization', `Bearer ${femaleVault.token}`)
      .expect(200);
    expect(vaultBeforeFemale.body.isRevealed).toBe(false);
    expect(vaultBeforeFemale.body.partnerHasAnswered).toBe(true);
    expect(vaultBeforeFemale.body.partnerAnswer).toBeNull();
    expect(JSON.stringify(vaultBeforeFemale.body)).not.toContain('الفريدة');
    expect(JSON.stringify(vaultBeforeFemale.body)).not.toContain(secretMaleAnswer);

    // Content filter rejects phone number in icebreaker answer (422)
    await request(app.getHttpServer())
      .post(`/api/v1/conversations/${conv1Id}/icebreaker/answer`)
      .set('Authorization', `Bearer ${femaleVault.token}`)
      .send({ answer: 'الوضوح مهم، وهذا رقمي 55123456 للتواصل السريع' })
      .expect(422);

    // Female submits clean answer -> BOTH revealed & stage transitions to 'chat' + system message created
    const femaleAnswer = 'أرى أن الاحترام المتبادل والهدوء وقت الاختلاف أساس الطمأنينة.';
    const femaleSubmit = await request(app.getHttpServer())
      .post(`/api/v1/conversations/${conv1Id}/icebreaker/answer`)
      .set('Authorization', `Bearer ${femaleVault.token}`)
      .send({ answer: femaleAnswer })
      .expect(200);

    expect(femaleSubmit.body.stage).toBe('chat');
    expect(femaleSubmit.body.isRevealed).toBe(true);
    expect(femaleSubmit.body.myAnswer).toBe(femaleAnswer);
    expect(femaleSubmit.body.partnerAnswer).toBe(secretMaleAnswer);

    const sysMsgs1 = await prisma.message.findMany({
      where: { conversationId: conv1Id, senderType: 'system' },
    });
    expect(sysMsgs1.some((m) => m.content?.includes('تم فتح المحادثة'))).toBe(true);

    // =========================================================================
    // REAL CONCURRENCY TEST: Both parties submit at the exact same millisecond!
    // =========================================================================
    const like2 = await request(app.getHttpServer())
      .post('/api/v1/discovery/like')
      .set('Authorization', `Bearer ${maleConc.token}`)
      .send({
        targetUserId: femaleVault.id,
        introSentence: 'السلام عليكم، أتطلع لبداية جادة ومطمئنة عبر سولا.',
      })
      .expect(201);

    const acc2 = await request(app.getHttpServer())
      .post(`/api/v1/requests/${like2.body.requestId}/accept`)
      .set('Authorization', `Bearer ${femaleVault.token}`)
      .send({ selectedQuestionId: questionId })
      .expect(200);
    const conv2Id: string = acc2.body.conversationId;

    const [resMale, resFemale] = await Promise.all([
      request(app.getHttpServer())
        .post(`/api/v1/conversations/${conv2Id}/icebreaker/answer`)
        .set('Authorization', `Bearer ${maleConc.token}`)
        .send({ answer: 'إجابة الشاب المتزامنة: الأمانة والرحمة أساس السكن.' }),
      request(app.getHttpServer())
        .post(`/api/v1/conversations/${conv2Id}/icebreaker/answer`)
        .set('Authorization', `Bearer ${femaleVault.token}`)
        .send({ answer: 'إجابة الفتاة المتزامنة: المودة والحوار الصادق سر الاستقرار.' }),
    ]);

    expect(resMale.status).toBe(200);
    expect(resFemale.status).toBe(200);
    // Exactly one of the two serialized transactions saw the partner's answer and triggered reveal!
    const revealedResponses = [resMale.body.isRevealed, resFemale.body.isRevealed].filter(Boolean);
    expect(revealedResponses).toHaveLength(1);

    // Final DB state must hold BOTH answers, stage='chat', revealed timestamp, and exactly 1 unlock system message
    const conv2Final = await prisma.conversation.findUniqueOrThrow({ where: { id: conv2Id } });
    expect(conv2Final.stage).toBe('chat');
    expect(conv2Final.maleIcebreakerAnswer).toContain('الأمانة والرحمة');
    expect(conv2Final.femaleIcebreakerAnswer).toContain('المودة والحوار');
    expect(conv2Final.icebreakerRevealedAt).not.toBeNull();

    const unlockSysMsgs = await prisma.message.findMany({
      where: {
        conversationId: conv2Id,
        senderType: 'system',
        content: { contains: 'تم فتح المحادثة' },
      },
    });
    expect(unlockSysMsgs).toHaveLength(1);
  });
});
