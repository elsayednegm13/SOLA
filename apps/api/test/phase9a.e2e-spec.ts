import 'dotenv/config';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { Test, TestingModule } from '@nestjs/testing';
import {
  CityCode,
  CountryCode,
  IdVerificationStatus,
  MarriageTimelineCode,
  PrayerLevelCode,
} from '@prisma/client';
import helmet from 'helmet';
import { AddressInfo } from 'node:net';
import sharp from 'sharp';
import { io, Socket } from 'socket.io-client';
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

function waitForSocketEvent<T = Record<string, unknown>>(
  socket: Socket,
  event: string,
  timeoutMs = 5000
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(event, onEvent);
      reject(new Error(`Timed out waiting for socket event "${event}"`));
    }, timeoutMs);

    const onEvent = (payload: T) => {
      clearTimeout(timer);
      resolve(payload);
    };

    socket.once(event, onEvent);
  });
}

describe('Sola Phase 9A: Additive Tinder Mechanics (Super Like, Boost, Mutual Match, Explore, Interests/Prompts & Activity) (E2E)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let redis: RedisService;
  let storage: StorageService;
  let cryptoService: CryptoService;
  let baseWsUrl = '';

  const baseNum = Number(String(Date.now()).slice(-6));
  let seq = 0;
  const createdUserIds: string[] = [];
  const createdUsersMeta: Array<{ countryCode: CountryCode; phone: string; deviceId: string }> = [];
  const activeSockets: Socket[] = [];
  const adminPassword = process.env.SEED_ADMIN_PASSWORD || 'SolaAdminDev!2026';

  async function createTestJpeg(r = 108, g = 59, b = 255): Promise<Buffer> {
    return sharp({
      create: {
        width: 480,
        height: 480,
        channels: 3,
        background: { r, g, b },
      },
    })
      .jpeg({ quality: 88 })
      .toBuffer();
  }

  function connectSocket(token: string): Socket {
    const socket = io(`${baseWsUrl}/ws`, {
      transports: ['websocket'],
      reconnection: false,
      auth: { token },
    });
    activeSockets.push(socket);
    return socket;
  }

  async function waitForConnected(socket: Socket, timeoutMs = 5000): Promise<void> {
    if (socket.connected) return;
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        cleanup();
        reject(new Error('Timed out waiting for socket connect'));
      }, timeoutMs);
      const onConnect = () => {
        cleanup();
        resolve();
      };
      const onError = (err: Error) => {
        cleanup();
        reject(err);
      };
      const cleanup = () => {
        clearTimeout(timer);
        socket.off('connect', onConnect);
        socket.off('connect_error', onError);
      };
      socket.on('connect', onConnect);
      socket.on('connect_error', onError);
    });
  }

  async function registerUser(opts: {
    gender: 'male' | 'female';
    firstName: string;
    countryCode?: CountryCode;
    cityCode?: CityCode;
    marriageTimeline?: MarriageTimelineCode;
    prayerLevel?: PrayerLevelCode;
    selfieVerified?: boolean;
    idVerified?: boolean;
    seriousnessScore?: number;
  }): Promise<TestUserHandle> {
    seq += 1;
    const country = opts.countryCode ?? CountryCode.QA;
    const phone = `6${String((baseNum + seq * 61) % 10000000).padStart(7, '0')}`;
    const deviceId = `e2e-p9a-dev-${baseNum}-${seq}`;
    const ip = `10.99.${Math.floor(seq / 200)}.${(seq % 200) + 1}`;

    const otpReq = await request(app.getHttpServer())
      .post('/api/v1/auth/otp/request')
      .set('x-forwarded-for', ip)
      .send({ countryCode: country, phone, deviceId })
      .expect(200);

    const verified = await request(app.getHttpServer())
      .post('/api/v1/auth/otp/verify')
      .send({
        countryCode: country,
        phone,
        otp: otpReq.body.devOtp,
        deviceId,
        platform: 'ios',
      })
      .expect(200);

    const id: string = verified.body.user.id;
    const token: string = verified.body.accessToken;

    createdUserIds.push(id);
    createdUsersMeta.push({ countryCode: country, phone, deviceId });

    await request(app.getHttpServer())
      .post('/api/v1/onboarding/complete')
      .set('Authorization', `Bearer ${token}`)
      .send({
        gender: opts.gender,
        marriageTimeline: opts.marriageTimeline ?? MarriageTimelineCode.six_to_twelve_months,
        firstName: opts.firstName,
        age: opts.gender === 'female' ? 25 : 30,
        countryCode: country,
        cityCode: opts.cityCode ?? CityCode.doha,
        prayerLevel: opts.prayerLevel ?? PrayerLevelCode.five_daily,
        heightCm: opts.gender === 'female' ? 164 : 181,
        weightKg: opts.gender === 'female' ? 57 : 79,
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
        .attach('selfieImage', await createTestJpeg(120, 140, 200), {
          filename: 'selfie.jpg',
          contentType: 'image/jpeg',
        })
        .expect(200);
    }

    if (opts.idVerified || opts.seriousnessScore !== undefined) {
      await prisma.user.update({
        where: { id },
        data: {
          ...(opts.idVerified
            ? { idVerified: true, idStatus: IdVerificationStatus.verified }
            : {}),
          ...(opts.seriousnessScore !== undefined
            ? { seriousnessScore: opts.seriousnessScore }
            : {}),
        },
      });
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

    const swaggerConfig = new DocumentBuilder()
      .setTitle('Sola Platform API')
      .setVersion('1.0.0')
      .addBearerAuth()
      .build();
    const document = SwaggerModule.createDocument(app, swaggerConfig);
    SwaggerModule.setup('api/docs', app, document);

    await app.init();
    await app.listen(0);
    const addr = app.getHttpServer().address() as AddressInfo;
    baseWsUrl = `http://127.0.0.1:${addr.port}`;

    prisma = app.get(PrismaService);
    redis = app.get(RedisService);
    storage = app.get(StorageService);
    cryptoService = app.get(CryptoService);
  });

  afterAll(async () => {
    for (const s of activeSockets) {
      if (s.connected) s.disconnect();
      s.close();
    }

    // Guarantee require_icebreaker_before_chat is restored to default true
    await prisma.appRemoteConfig
      .upsert({
        where: { key: 'require_icebreaker_before_chat' },
        update: { valueJson: true },
        create: {
          key: 'require_icebreaker_before_chat',
          valueJson: true,
          description: 'When true, mutual match opens Starter Vault first.',
        },
      })
      .catch(() => {});

    if (createdUserIds.length > 0) {
      // Clean up MinIO photos & KYC selfie objects
      const [photos, verifs] = await Promise.all([
        prisma.userPhoto.findMany({
          where: { userId: { in: createdUserIds } },
          select: { originalObjectKey: true, blurredObjectKey: true },
        }),
        prisma.verificationRequest.findMany({
          where: { userId: { in: createdUserIds } },
          select: { selfieObjectKey: true, frontObjectKey: true, backObjectKey: true },
        }),
      ]);

      for (const p of photos) {
        await storage.deleteObject(storage.bucketPrivateMedia, p.originalObjectKey).catch(() => {});
        await storage.deleteObject(storage.bucketPublicBlurred, p.blurredObjectKey).catch(() => {});
      }
      for (const v of verifs) {
        for (const k of [v.selfieObjectKey, v.frontObjectKey, v.backObjectKey]) {
          if (k) await storage.deleteObject(storage.bucketKycEncrypted, k).catch(() => {});
        }
      }

      // Clean up DB rows
      await prisma.profileBoostLog.deleteMany({ where: { userId: { in: createdUserIds } } });
      await prisma.conversation.deleteMany({
        where: {
          OR: [{ maleUserId: { in: createdUserIds } }, { femaleUserId: { in: createdUserIds } }],
        },
      });
      await prisma.matchRequest.deleteMany({
        where: {
          OR: [{ senderId: { in: createdUserIds } }, { receiverId: { in: createdUserIds } }],
        },
      });
      await prisma.dailySuggestion.deleteMany({
        where: {
          OR: [{ userId: { in: createdUserIds } }, { suggestedUserId: { in: createdUserIds } }],
        },
      });
      await prisma.dailyQuotaUsage.deleteMany({ where: { userId: { in: createdUserIds } } });
      await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });

      // Clean up Redis activity & pass keys
      for (const uid of createdUserIds) {
        await redis.del(`activity:touch:${uid}`);
        await redis.del(`discovery:last_pass:${uid}`);
      }
    }

    for (const meta of createdUsersMeta) {
      const phoneHash = cryptoService.hmacHash(`${meta.countryCode}:${meta.phone}`);
      await redis.del(`otp:code:${phoneHash}`);
      await redis.del(`otp:cooldown:${phoneHash}`);
      await redis.del(`otp:attempts:${phoneHash}`);
      await redis.del(`otp:dev:${cryptoService.hmacHash(meta.deviceId)}`);
    }

    await app.close();
  });

  // ===========================================================================
  // 1. INTERESTS, PROMPTS, CONTENT FILTER & THROTTLED ACTIVITY PRESENCE
  // ===========================================================================
  it('1) saves interests & prompts, rejects phone-number leaks in prompts (422), and tracks throttled isOnlineNow/recentlyActive presence', async () => {
    const male = await registerUser({ gender: 'male', firstName: 'عبدالله' });
    const female = await registerUser({ gender: 'female', firstName: 'مريم' });

    // A. Save valid interests (4) and prompts (3)
    const patchRes = await request(app.getHttpServer())
      .patch('/api/v1/me/profile')
      .set('Authorization', `Bearer ${male.token}`)
      .send({
        interests: ['coffee', 'reading', 'travel', 'family_time'],
        prompts: [
          {
            promptCode: 'ideal_weekend',
            answer: 'قهوة هادئة صباح الجمعة ثم زيارة العائلة وقراءة كتاب نافع.',
          },
          {
            promptCode: 'life_goal_5y',
            answer: 'بناء أسرة مستقرة تقوم على المودة والرحمة والنجاح المهني.',
          },
          {
            promptCode: 'green_flag',
            answer: 'الصدق والوضوح والاحترام المتبادل وقت الاختلاف.',
          },
        ],
      })
      .expect(200);

    expect(patchRes.body.profile.interests).toEqual([
      'coffee',
      'reading',
      'travel',
      'family_time',
    ]);
    expect(patchRes.body.profile.prompts).toHaveLength(3);
    expect(patchRes.body.user.isOnlineNow).toBe(true);
    expect(patchRes.body.user.recentlyActive).toBe(true);
    expect(patchRes.body.entitlements.superLikes).toMatchObject({
      weeklyQuota: 1,
      usedThisWeek: 0,
      remainingThisWeek: 1,
    });
    expect(patchRes.body.entitlements.boosts).toMatchObject({
      isActive: false,
      monthlyQuota: 0,
      usedThisMonth: 0,
      remainingThisMonth: 0,
    });

    // Verify Redis throttle key exists for activity tracking
    const touchThrottleVal = await redis.get(`activity:touch:${male.id}`);
    expect(touchThrottleVal).toBe('1');

    // B. Arabic content filter blocks phone number / WhatsApp leak inside prompt answer -> 422
    const leakRes = await request(app.getHttpServer())
      .patch('/api/v1/me/profile')
      .set('Authorization', `Bearer ${male.token}`)
      .send({
        prompts: [
          {
            promptCode: 'ideal_weekend',
            answer: 'تواصل معي على واتساب ٠٥٥١٢٣٤٥٦٧ خارج التطبيق.',
          },
        ],
      })
      .expect(422);

    expect(leakRes.body.error).toBe('CONTENT_POLICY_VIOLATION');

    // C. Duplicate promptCode is rejected with 400
    await request(app.getHttpServer())
      .patch('/api/v1/me/profile')
      .set('Authorization', `Bearer ${male.token}`)
      .send({
        prompts: [
          { promptCode: 'green_flag', answer: 'إجابة أولى نظيفة ومحترمة.' },
          { promptCode: 'green_flag', answer: 'إجابة ثانية بنفس القالب.' },
        ],
      })
      .expect(400);

    // D. Opposite gender sees male's interests, prompts, and live presence in proposals
    const proposalsRes = await request(app.getHttpServer())
      .get('/api/v1/discovery/proposals?limit=20')
      .set('Authorization', `Bearer ${female.token}`)
      .expect(200);

    const maleCard = proposalsRes.body.proposals.find(
      (p: { userId: string }) => p.userId === male.id
    );
    expect(maleCard).toBeDefined();
    expect(maleCard.interests).toEqual(['coffee', 'reading', 'travel', 'family_time']);
    expect(maleCard.prompts).toHaveLength(3);
    expect(maleCard.isOnlineNow).toBe(true);
    expect(maleCard.recentlyActive).toBe(true);
    expect(maleCard.isBoosted).toBe(false);
  });

  // ===========================================================================
  // 2. SUPER LIKE, PRIORITY SORTING & WEEKLY QUOTA (429 SUPER_LIKE_LIMIT_REACHED)
  // ===========================================================================
  it('2) enforces Super Like weekly quota (Free=1 -> 429) and ranks Super Like first in incoming requests and admirers', async () => {
    const freeSuperMale = await registerUser({
      gender: 'male',
      firstName: 'سالم',
      seriousnessScore: 55,
    });
    const highScoreNormalMale = await registerUser({
      gender: 'male',
      firstName: 'خالد',
      selfieVerified: true,
      idVerified: true,
      seriousnessScore: 96,
    });
    const targetFemale = await registerUser({
      gender: 'female',
      firstName: 'سارة',
      selfieVerified: true, // Verified female -> Diamond entitlements -> unlocked admirers
    });
    const secondFemale = await registerUser({
      gender: 'female',
      firstName: 'العنود',
    });

    // A. ID-verified high-score male sends normal like first
    await request(app.getHttpServer())
      .post('/api/v1/discovery/like')
      .set('Authorization', `Bearer ${highScoreNormalMale.token}`)
      .send({
        targetUserId: targetFemale.id,
        introSentence: 'السلام عليكم، أتطلع لتعارف جاد وواضح على سنة الله ورسوله.',
      })
      .expect(201);

    // B. Free male sends Super Like (omitting introSentence to also verify respectful default)
    const superRes = await request(app.getHttpServer())
      .post('/api/v1/discovery/like')
      .set('Authorization', `Bearer ${freeSuperMale.token}`)
      .send({
        targetUserId: targetFemale.id,
        isSuperLike: true,
      })
      .expect(201);

    expect(superRes.body.matched).toBe(false);
    expect(superRes.body.isMutualMatch).toBe(false);
    expect(superRes.body.isSuperLike).toBe(true);
    expect(superRes.body.quota.superLikesUsedThisWeek).toBe(1);
    expect(superRes.body.quota.superLikesWeeklyLimit).toBe(1);
    expect(superRes.body.quota.remainingSuperLikesThisWeek).toBe(0);

    // C. Target female's incoming requests rank Super Like #1 above ID-verified normal like
    const incomingRes = await request(app.getHttpServer())
      .get('/api/v1/requests/incoming')
      .set('Authorization', `Bearer ${targetFemale.token}`)
      .expect(200);

    expect(incomingRes.body.requests.length).toBeGreaterThanOrEqual(2);
    expect(incomingRes.body.requests[0].sender.userId).toBe(freeSuperMale.id);
    expect(incomingRes.body.requests[0].isSuperLike).toBe(true);
    expect(incomingRes.body.requests[1].sender.userId).toBe(highScoreNormalMale.id);
    expect(incomingRes.body.requests[1].isSuperLike).toBe(false);

    // D. Target female's admirers also rank Super Like #1
    const admirersRes = await request(app.getHttpServer())
      .get('/api/v1/discovery/admirers')
      .set('Authorization', `Bearer ${targetFemale.token}`)
      .expect(200);

    expect(admirersRes.body.isLocked).toBe(false);
    expect(admirersRes.body.admirers[0].userId).toBe(freeSuperMale.id);
    expect(admirersRes.body.admirers[0].isSuperLike).toBe(true);

    // E. 2nd Super Like by the same Free male in the same week -> 429 SUPER_LIKE_LIMIT_REACHED
    const limitRes = await request(app.getHttpServer())
      .post('/api/v1/discovery/like')
      .set('Authorization', `Bearer ${freeSuperMale.token}`)
      .send({
        targetUserId: secondFemale.id,
        isSuperLike: true,
      })
      .expect(429);

    expect(limitRes.body.error).toBe('SUPER_LIKE_LIMIT_REACHED');
    expect(typeof limitRes.body.resetAt).toBe('string');
  });

  // ===========================================================================
  // 3. MUTUAL INSTANT MATCH + SOCKET.IO + require_icebreaker_before_chat TOGGLE
  // ===========================================================================
  it('3) creates atomic Mutual Match with Socket.IO match:mutual and respects Admin require_icebreaker_before_chat toggle', async () => {
    const superAdmin = await adminLogin('superadmin@sola.local');

    // --- PART A: Default require_icebreaker_before_chat = true -> stage='icebreaker' ---
    const maleA = await registerUser({
      gender: 'male',
      firstName: 'يوسف',
      selfieVerified: true,
    });
    const femaleB = await registerUser({
      gender: 'female',
      firstName: 'نورة',
      selfieVerified: true,
    });

    // Upload a profile photo for maleA to verify PhotoAccessService blur protection inside match:mutual
    await request(app.getHttpServer())
      .post('/api/v1/me/photos')
      .set('Authorization', `Bearer ${maleA.token}`)
      .attach('file', await createTestJpeg(108, 59, 255), {
        filename: 'portrait.jpg',
        contentType: 'image/jpeg',
      })
      .expect(201);

    const socketA = connectSocket(maleA.token);
    const socketB = connectSocket(femaleB.token);
    await Promise.all([waitForConnected(socketA), waitForConnected(socketB)]);

    // Male A likes Female B -> standard pending request
    const firstLike = await request(app.getHttpServer())
      .post('/api/v1/discovery/like')
      .set('Authorization', `Bearer ${maleA.token}`)
      .send({ targetUserId: femaleB.id })
      .expect(201);
    expect(firstLike.body.matched).toBe(false);

    // Prepare Socket.IO listeners on BOTH users before Female B likes back
    const eventAPromise = waitForSocketEvent<{
      conversationId: string;
      stage: string;
      partnerPreview: { userId: string; isBlurred: boolean; photos: Array<{ blurredUrl: string; originalUrl: string | null }> };
    }>(socketA, 'match:mutual');
    const eventBPromise = waitForSocketEvent<{
      conversationId: string;
      stage: string;
      partnerPreview: { userId: string; isBlurred: boolean; photos: Array<{ blurredUrl: string; originalUrl: string | null }> };
    }>(socketB, 'match:mutual');

    // Female B likes Male A -> Instant Mutual Match on stage='icebreaker'
    const mutualResA = await request(app.getHttpServer())
      .post('/api/v1/discovery/like')
      .set('Authorization', `Bearer ${femaleB.token}`)
      .send({ targetUserId: maleA.id })
      .expect(201);

    expect(mutualResA.body.matched).toBe(true);
    expect(mutualResA.body.isMutualMatch).toBe(true);
    expect(mutualResA.body.stage).toBe('icebreaker');
    expect(mutualResA.body.conversationId).toBeDefined();
    expect(mutualResA.body.partnerPreview.userId).toBe(maleA.id);
    expect(mutualResA.body.partnerPreview.isBlurred).toBe(true);
    expect(mutualResA.body.partnerPreview.photos).toHaveLength(1);
    expect(mutualResA.body.partnerPreview.photos[0].originalUrl).toBeNull();

    const [eventA, eventB] = await Promise.all([eventAPromise, eventBPromise]);
    expect(eventA.conversationId).toBe(mutualResA.body.conversationId);
    expect(eventA.stage).toBe('icebreaker');
    expect(eventA.partnerPreview.userId).toBe(femaleB.id);

    expect(eventB.conversationId).toBe(mutualResA.body.conversationId);
    expect(eventB.stage).toBe('icebreaker');
    expect(eventB.partnerPreview.userId).toBe(maleA.id);
    expect(eventB.partnerPreview.photos[0].originalUrl).toBeNull();

    socketA.disconnect();
    socketB.disconnect();

    // --- PART B: Admin sets require_icebreaker_before_chat = false -> direct stage='chat' ---
    try {
      await request(app.getHttpServer())
        .patch('/api/v1/admin/remote-config/require_icebreaker_before_chat')
        .set('Authorization', `Bearer ${superAdmin.token}`)
        .send({ valueJson: false })
        .expect(200);

      // Verify bootstrap reflects toggle AND exposes Phase 9A lookups
      const bootstrapRes = await request(app.getHttpServer())
        .get('/api/v1/config/bootstrap')
        .expect(200);
      expect(bootstrapRes.body.remoteConfig.require_icebreaker_before_chat).toBe(false);
      expect(Object.keys(bootstrapRes.body.lookups.exploreCategories)).toHaveLength(6);
      expect(Object.keys(bootstrapRes.body.lookups.interests)).toHaveLength(24);
      expect(Object.keys(bootstrapRes.body.lookups.promptTemplates)).toHaveLength(10);

      const maleC = await registerUser({
        gender: 'male',
        firstName: 'طارق',
        selfieVerified: true,
      });
      const femaleD = await registerUser({
        gender: 'female',
        firstName: 'دانة',
        selfieVerified: true,
      });

      await request(app.getHttpServer())
        .post('/api/v1/discovery/like')
        .set('Authorization', `Bearer ${maleC.token}`)
        .send({ targetUserId: femaleD.id })
        .expect(201);

      const mutualDirectRes = await request(app.getHttpServer())
        .post('/api/v1/discovery/like')
        .set('Authorization', `Bearer ${femaleD.token}`)
        .send({ targetUserId: maleC.id })
        .expect(201);

      expect(mutualDirectRes.body.matched).toBe(true);
      expect(mutualDirectRes.body.isMutualMatch).toBe(true);
      expect(mutualDirectRes.body.stage).toBe('chat');

      const directConvId: string = mutualDirectRes.body.conversationId;

      // Male C can send a message IMMEDIATELY without going through Starter Vault!
      const msgRes = await request(app.getHttpServer())
        .post(`/api/v1/conversations/${directConvId}/messages`)
        .set('Authorization', `Bearer ${maleC.token}`)
        .send({ text: 'السلام عليكم، تشرفت بالتطابق المباشر وأسأل الله لنا التوفيق.' })
        .expect(201);

      expect(msgRes.body.message.content).toContain('تشرفت بالتطابق المباشر');

      // Conversation list exposes partner presence (isOnlineNow)
      const convListRes = await request(app.getHttpServer())
        .get('/api/v1/conversations')
        .set('Authorization', `Bearer ${maleC.token}`)
        .expect(200);
      const foundConv = convListRes.body.conversations.find(
        (c: { conversationId: string }) => c.conversationId === directConvId
      );
      expect(foundConv).toBeDefined();
      expect(foundConv.stage).toBe('chat');
      expect(foundConv.partner.isOnlineNow).toBe(true);
    } finally {
      await request(app.getHttpServer())
        .patch('/api/v1/admin/remote-config/require_icebreaker_before_chat')
        .set('Authorization', `Bearer ${superAdmin.token}`)
        .send({ valueJson: true })
        .expect(200);
    }
  });

  // ===========================================================================
  // 4. PROFILE BOOST (30 MINUTES) — QUOTA, 403/409 & TOP-OF-PROPOSALS LIFT
  // ===========================================================================
  it('4) enforces 30-min Profile Boost tier rules (Free=403, Verified Female=3/mo, active=409) and elevates boosted profile to top of proposals', async () => {
    const viewerMale = await registerUser({
      gender: 'male',
      firstName: 'حمد',
      cityCode: CityCode.doha,
    });
    const highScoreUnboostedFemale = await registerUser({
      gender: 'female',
      firstName: 'لطيفة',
      cityCode: CityCode.doha,
      selfieVerified: true,
      idVerified: true,
      seriousnessScore: 99,
    });
    const boostedFemale = await registerUser({
      gender: 'female',
      firstName: 'جواهر',
      cityCode: CityCode.doha,
      selfieVerified: true, // Automatic Diamond -> 3 boosts/month
      seriousnessScore: 55,
    });

    // A. Free male cannot activate Boost -> 403 UPGRADE_REQUIRED
    const freeBoostRes = await request(app.getHttpServer())
      .post('/api/v1/discovery/boost/activate')
      .set('Authorization', `Bearer ${viewerMale.token}`)
      .expect(403);
    expect(freeBoostRes.body.error).toBe('UPGRADE_REQUIRED');

    // B. Verified female checks boost status -> inactive, 3/month
    const statusBefore = await request(app.getHttpServer())
      .get('/api/v1/discovery/boost/status')
      .set('Authorization', `Bearer ${boostedFemale.token}`)
      .expect(200);
    expect(statusBefore.body).toMatchObject({
      isActive: false,
      monthlyQuota: 3,
      usedThisMonth: 0,
      remainingThisMonth: 3,
    });

    // C. Verified female activates 30-min boost -> 200
    const activated = await request(app.getHttpServer())
      .post('/api/v1/discovery/boost/activate')
      .set('Authorization', `Bearer ${boostedFemale.token}`)
      .expect(200);
    expect(activated.body.isActive).toBe(true);
    expect(activated.body.remainingSeconds).toBeGreaterThanOrEqual(1700);
    expect(activated.body.usedThisMonth).toBe(1);
    expect(activated.body.remainingThisMonth).toBe(2);

    // D. Re-activating while active -> 409 BOOST_ALREADY_ACTIVE
    const dupBoost = await request(app.getHttpServer())
      .post('/api/v1/discovery/boost/activate')
      .set('Authorization', `Bearer ${boostedFemale.token}`)
      .expect(409);
    expect(dupBoost.body.error).toBe('BOOST_ALREADY_ACTIVE');

    // E. Viewer male sees boosted female at index 0 ahead of non-boosted high-score female
    const proposals = await request(app.getHttpServer())
      .get('/api/v1/discovery/proposals?limit=20')
      .set('Authorization', `Bearer ${viewerMale.token}`)
      .expect(200);

    expect(proposals.body.proposals.length).toBeGreaterThanOrEqual(2);
    expect(proposals.body.proposals[0].userId).toBe(boostedFemale.id);
    expect(proposals.body.proposals[0].isBoosted).toBe(true);
    expect(proposals.body.proposals[0].boostedUntil).toBeTruthy();

    const unboostedIndex = proposals.body.proposals.findIndex(
      (p: { userId: string }) => p.userId === highScoreUnboostedFemale.id
    );
    expect(unboostedIndex).toBeGreaterThan(0);
  });

  // ===========================================================================
  // 5. EXPLORE CATEGORIES & SWAGGER OPENAPI DOCUMENTATION COVERAGE
  // ===========================================================================
  it('5) returns accurate Explore category counts, filters proposals by exploreCategory for all tiers (including Free), and documents new endpoints in Swagger', async () => {
    const freeExplorerMale = await registerUser({
      gender: 'male',
      firstName: 'فيصل',
      countryCode: CountryCode.QA,
      cityCode: CityCode.doha,
    });

    const dohaVerifiedReadyFemale = await registerUser({
      gender: 'female',
      firstName: 'مها',
      countryCode: CountryCode.QA,
      cityCode: CityCode.doha,
      marriageTimeline: MarriageTimelineCode.within_6_months,
      idVerified: true,
    });

    const riyadhUnverifiedLaterFemale = await registerUser({
      gender: 'female',
      firstName: 'ريم',
      countryCode: CountryCode.SA,
      cityCode: CityCode.riyadh,
      marriageTimeline: MarriageTimelineCode.when_right_match,
      idVerified: false,
    });

    // A. Explore categories list returns all 6 categories with real live counts
    const catRes = await request(app.getHttpServer())
      .get('/api/v1/discovery/explore-categories')
      .set('Authorization', `Bearer ${freeExplorerMale.token}`)
      .expect(200);

    expect(catRes.body.categories).toHaveLength(6);
    const byCode = new Map<string, { count: number; title: { ar: string; en: string } }>(
      catRes.body.categories.map(
        (c: { code: string; count: number; title: { ar: string; en: string } }) => [c.code, c]
      )
    );
    expect(byCode.get('ready_soon')?.count).toBeGreaterThanOrEqual(1);
    expect(byCode.get('verified_id')?.count).toBeGreaterThanOrEqual(1);
    expect(byCode.get('same_city')?.count).toBeGreaterThanOrEqual(1);
    expect(byCode.get('new_members')?.count).toBeGreaterThanOrEqual(2);
    expect(byCode.get('active_now')?.count).toBeGreaterThanOrEqual(1);
    expect(byCode.get('family_oriented')?.count).toBeGreaterThanOrEqual(1);

    // B. exploreCategory=verified_id works for FREE tier and returns ONLY ID-verified profiles
    const verifiedRes = await request(app.getHttpServer())
      .get('/api/v1/discovery/proposals?exploreCategory=verified_id&limit=20')
      .set('Authorization', `Bearer ${freeExplorerMale.token}`)
      .expect(200);

    expect(verifiedRes.body.exploreCategory).toBe('verified_id');
    expect(verifiedRes.body.proposals.length).toBeGreaterThanOrEqual(1);
    for (const p of verifiedRes.body.proposals) {
      expect(p.idVerified).toBe(true);
    }
    expect(
      verifiedRes.body.proposals.some(
        (p: { userId: string }) => p.userId === dohaVerifiedReadyFemale.id
      )
    ).toBe(true);
    expect(
      verifiedRes.body.proposals.some(
        (p: { userId: string }) => p.userId === riyadhUnverifiedLaterFemale.id
      )
    ).toBe(false);

    // C. exploreCategory=same_city returns ONLY Doha candidates
    const sameCityRes = await request(app.getHttpServer())
      .get('/api/v1/discovery/proposals?exploreCategory=same_city&limit=20')
      .set('Authorization', `Bearer ${freeExplorerMale.token}`)
      .expect(200);

    expect(sameCityRes.body.proposals.length).toBeGreaterThanOrEqual(1);
    for (const p of sameCityRes.body.proposals) {
      expect(p.effectiveCityCode).toBe('doha');
    }
    expect(
      sameCityRes.body.proposals.some(
        (p: { userId: string }) => p.userId === dohaVerifiedReadyFemale.id
      )
    ).toBe(true);
    expect(
      sameCityRes.body.proposals.some(
        (p: { userId: string }) => p.userId === riyadhUnverifiedLaterFemale.id
      )
    ).toBe(false);

    // D. exploreCategory=ready_soon returns ONLY within_6_months candidates
    const readyRes = await request(app.getHttpServer())
      .get('/api/v1/discovery/proposals?exploreCategory=ready_soon&limit=20')
      .set('Authorization', `Bearer ${freeExplorerMale.token}`)
      .expect(200);

    expect(readyRes.body.proposals.length).toBeGreaterThanOrEqual(1);
    for (const p of readyRes.body.proposals) {
      expect(p.marriageTimeline).toBe('within_6_months');
    }
    expect(
      readyRes.body.proposals.some(
        (p: { userId: string }) => p.userId === dohaVerifiedReadyFemale.id
      )
    ).toBe(true);
    expect(
      readyRes.body.proposals.some(
        (p: { userId: string }) => p.userId === riyadhUnverifiedLaterFemale.id
      )
    ).toBe(false);

    // E. Swagger OpenAPI documents all new Phase 9A endpoints
    const swaggerRes = await request(app.getHttpServer()).get('/api/docs-json').expect(200);
    const paths = Object.keys(swaggerRes.body.paths ?? {});
    expect(paths).toContain('/api/v1/discovery/explore-categories');
    expect(paths).toContain('/api/v1/discovery/boost/status');
    expect(paths).toContain('/api/v1/discovery/boost/activate');
  });
});
