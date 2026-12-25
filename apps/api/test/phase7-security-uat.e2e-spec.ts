import 'dotenv/config';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { CityCode, PrayerLevelCode } from '@prisma/client';
import helmet from 'helmet';
import * as crypto from 'node:crypto';
import { AddressInfo } from 'node:net';
import sharp from 'sharp';
import { io, Socket } from 'socket.io-client';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { CryptoService } from '../src/common/crypto/crypto.service';
import { parseAllowedCorsOrigins } from '../src/common/http/cors.util';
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

function waitForSocketEvent<T = unknown>(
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

function emitWithAck<T = unknown>(
  socket: Socket,
  event: string,
  payload: unknown,
  timeoutMs = 5000
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`Timed out waiting for ack on "${event}"`));
    }, timeoutMs);

    socket.emit(event, payload, (ack: T) => {
      clearTimeout(timer);
      resolve(ack);
    });
  });
}

describe('Sola Phase 7: Security Pentest (OWASP/IDOR/Fuzzing) & Full 12-Step Marriage UAT (E2E)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let redis: RedisService;
  let storage: StorageService;
  let cryptoService: CryptoService;
  let baseWsUrl = '';

  const baseNum = Number(String(Date.now()).slice(-6));
  let seq = 0;
  const createdUserIds: string[] = [];
  const createdPhones: string[] = [];
  const createdDeviceIds: string[] = [];
  const activeSockets: Socket[] = [];
  const adminPassword = process.env.SEED_ADMIN_PASSWORD || 'SolaAdminDev!2026';
  const webhookSecret = () => process.env.BILLING_WEBHOOK_SECRET as string;

  async function createJpegWithExif(r = 120, g = 80, b = 180): Promise<Buffer> {
    return sharp({
      create: {
        width: 480,
        height: 480,
        channels: 3,
        background: { r, g, b },
      },
    })
      .jpeg({ quality: 90 })
      .withExif({
        IFD0: {
          Make: 'PentestPhone',
          Model: 'SensitiveGPSModel',
          ImageDescription: 'GPS_COORDS_25.2854_51.5310',
        },
      })
      .toBuffer();
  }

  function signWebhook(rawBody: string): string {
    return crypto.createHmac('sha256', webhookSecret()).update(rawBody, 'utf8').digest('hex');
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
    cityCode?: CityCode;
    completeOnboarding?: boolean;
    selfieVerified?: boolean;
  }): Promise<TestUserHandle> {
    seq += 1;
    const phone = `7${String((baseNum + seq * 47) % 10000000).padStart(7, '0')}`;
    const deviceId = `e2e-p7-dev-${baseNum}-${seq}`;
    const ip = `10.77.${Math.floor(seq / 200)}.${(seq % 200) + 1}`;

    const otpReq = await request(app.getHttpServer())
      .post('/api/v1/auth/otp/request')
      .set('x-forwarded-for', ip)
      .send({ countryCode: 'QA', phone, deviceId })
      .expect(200);

    expect(String(otpReq.body.devOtp)).toMatch(/^\d{6}$/);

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
    const refreshToken: string = verified.body.refreshToken;

    createdUserIds.push(id);
    createdPhones.push(phone);
    createdDeviceIds.push(deviceId);

    if (opts.completeOnboarding !== false) {
      await request(app.getHttpServer())
        .post('/api/v1/onboarding/complete')
        .set('Authorization', `Bearer ${token}`)
        .send({
          gender: opts.gender,
          marriageTimeline: 'six_to_twelve_months',
          firstName: opts.firstName,
          age: opts.gender === 'female' ? 25 : 29,
          countryCode: 'QA',
          cityCode: opts.cityCode ?? CityCode.doha,
          prayerLevel: PrayerLevelCode.five_daily,
          heightCm: opts.gender === 'female' ? 163 : 179,
          weightKg: opts.gender === 'female' ? 57 : 77,
          skinTone: 'wheatish',
        })
        .expect(200);
    }

    if (opts.selfieVerified) {
      await completeSelfie(token);
    }

    return { id, token, refreshToken, phone, deviceId };
  }

  async function completeSelfie(token: string) {
    const sessionRes = await request(app.getHttpServer())
      .post('/api/v1/verification/selfie/session')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    return request(app.getHttpServer())
      .post('/api/v1/verification/selfie/submit')
      .set('Authorization', `Bearer ${token}`)
      .field('sessionToken', sessionRes.body.sessionToken)
      .attach('selfieImage', await createJpegWithExif(100, 150, 200), {
        filename: 'live_selfie.jpg',
        contentType: 'image/jpeg',
      })
      .expect(200);
  }

  async function adminLogin(email: string): Promise<{ token: string; adminId: string }> {
    const res = await request(app.getHttpServer())
      .post('/api/v1/admin/auth/login')
      .send({ email, password: adminPassword })
      .expect(200);
    return { token: res.body.adminAccessToken as string, adminId: res.body.admin.id as string };
  }

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.ENABLE_DEV_OTP_RESPONSE = 'true';
    process.env.CORS_ORIGIN = 'http://localhost:3000,http://localhost:8081';

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication({ rawBody: true });
    app.use(helmet());
    app.setGlobalPrefix('api/v1');

    const corsOrigins = parseAllowedCorsOrigins();
    app.enableCors({
      origin: (
        origin: string | undefined,
        callback: (err: Error | null, allow?: boolean) => void
      ) => {
        if (!origin) {
          callback(null, true);
          return;
        }
        callback(null, corsOrigins.includes(origin));
      },
      credentials: true,
    });

    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      })
    );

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
      try {
        s.removeAllListeners();
        s.disconnect();
      } catch {
        // ignore
      }
    }

    if (createdUserIds.length > 0) {
      // Clean MinIO objects uploaded during tests
      const [photos, kycReqs, messages] = await Promise.all([
        prisma.userPhoto.findMany({
          where: { userId: { in: createdUserIds } },
          select: { originalObjectKey: true, blurredObjectKey: true },
        }),
        prisma.verificationRequest.findMany({
          where: { userId: { in: createdUserIds } },
          select: { frontObjectKey: true, backObjectKey: true, selfieObjectKey: true },
        }),
        prisma.message.findMany({
          where: { senderId: { in: createdUserIds } },
          select: { mediaOriginalKey: true, mediaBlurredKey: true },
        }),
      ]);

      const deletions: Promise<void>[] = [];
      for (const p of photos) {
        deletions.push(storage.deleteObject(storage.bucketPrivateMedia, p.originalObjectKey).catch(() => {}));
        deletions.push(storage.deleteObject(storage.bucketPublicBlurred, p.blurredObjectKey).catch(() => {}));
      }
      for (const k of kycReqs) {
        if (k.frontObjectKey) deletions.push(storage.deleteObject(storage.bucketKycEncrypted, k.frontObjectKey).catch(() => {}));
        if (k.backObjectKey) deletions.push(storage.deleteObject(storage.bucketKycEncrypted, k.backObjectKey).catch(() => {}));
        if (k.selfieObjectKey) deletions.push(storage.deleteObject(storage.bucketKycEncrypted, k.selfieObjectKey).catch(() => {}));
      }
      for (const m of messages) {
        if (m.mediaOriginalKey) deletions.push(storage.deleteObject(storage.bucketPrivateMedia, m.mediaOriginalKey).catch(() => {}));
        if (m.mediaBlurredKey) deletions.push(storage.deleteObject(storage.bucketPublicBlurred, m.mediaBlurredKey).catch(() => {}));
      }
      await Promise.all(deletions);

      // Decrement SOLA10 usage if incremented by our UAT test
      const uatPromoTxns = await prisma.paymentTransaction.count({
        where: { userId: { in: createdUserIds }, promoCode: 'SOLA10', status: 'succeeded' },
      });
      if (uatPromoTxns > 0) {
        const promo = await prisma.promoCode.findUnique({ where: { code: 'SOLA10' } });
        if (promo) {
          await prisma.promoCode.update({
            where: { id: promo.id },
            data: { currentUses: Math.max(0, promo.currentUses - uatPromoTxns) },
          });
        }
      }

      // Clean DB rows for created users
      await prisma.paymentTransaction.deleteMany({ where: { userId: { in: createdUserIds } } });
      await prisma.subscription.deleteMany({ where: { userId: { in: createdUserIds } } });
      await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
    }

    // Clean Redis OTP & rate-limit keys for test phones/devices
    for (const phone of createdPhones) {
      const normalizedPhone = `+974${phone}`;
      const hash = cryptoService.hmacHash(normalizedPhone);
      await redis.del(`otp:code:${hash}`).catch(() => {});
      await redis.del(`otp:rl:phone:${hash}`).catch(() => {});
    }

    await app.close();
  });

  // ===========================================================================
  // PART A: SECURITY & PENTEST SUITE (OWASP / IDOR / FUZZING / FILTER / ADMIN)
  // ===========================================================================

  describe('Part A: Security & Penetration Testing', () => {
    it('A1. Complete IDOR Matrix — Intruder C cannot access or mutate resources of A & B', async () => {
      const userA = await registerUser({ gender: 'male', firstName: 'طارق', selfieVerified: true });
      const userB = await registerUser({ gender: 'female', firstName: 'ليلى', selfieVerified: true });
      const intruderC = await registerUser({ gender: 'male', firstName: 'دخيل', selfieVerified: true });
      const userB2 = await registerUser({ gender: 'female', firstName: 'سارة', selfieVerified: true });

      // A uploads a profile photo; B requests nothing yet, A requests reveal on B
      const photoA = await request(app.getHttpServer())
        .post('/api/v1/me/photos')
        .set('Authorization', `Bearer ${userA.token}`)
        .attach('file', await createJpegWithExif(30, 80, 140), {
          filename: 'a.jpg',
          contentType: 'image/jpeg',
        })
        .expect(201);
      const photoAId: string = photoA.body.id;

      await request(app.getHttpServer())
        .post('/api/v1/photos/reveal-request')
        .set('Authorization', `Bearer ${userA.token}`)
        .send({ targetUserId: userB.id })
        .expect(200);

      // A sends match request to B2 (stays pending for IDOR test on MatchRequest)
      const pendingReqRes = await request(app.getHttpServer())
        .post('/api/v1/discovery/like')
        .set('Authorization', `Bearer ${userA.token}`)
        .send({
          targetUserId: userB2.id,
          introSentence: 'السلام عليكم ورحمة الله، أتطلع لتعارف جاد ومحترم بإذن الله.',
        })
        .expect(201);
      const pendingRequestId: string = pendingReqRes.body.requestId;

      // A sends match request to B -> B accepts -> creates Icebreaker conversation
      const reqAB = await request(app.getHttpServer())
        .post('/api/v1/discovery/like')
        .set('Authorization', `Bearer ${userA.token}`)
        .send({
          targetUserId: userB.id,
          introSentence: 'السلام عليكم، أعجبني توافقنا في القيم وأسعى للزواج الجاد.',
        })
        .expect(201);

      const qRes = await request(app.getHttpServer())
        .get('/api/v1/icebreaker/questions')
        .set('Authorization', `Bearer ${userB.token}`)
        .expect(200);
      const qId: string = qRes.body.questions[0].id;

      const acceptRes = await request(app.getHttpServer())
        .post(`/api/v1/requests/${reqAB.body.requestId}/accept`)
        .set('Authorization', `Bearer ${userB.token}`)
        .send({ selectedQuestionId: qId })
        .expect(200);
      const convId: string = acceptRes.body.conversationId;

      // IDOR 1: Intruder C tries to read or answer (A, B)'s Starter Vault -> 403
      await request(app.getHttpServer())
        .get(`/api/v1/conversations/${convId}/icebreaker`)
        .set('Authorization', `Bearer ${intruderC.token}`)
        .expect(403);

      await request(app.getHttpServer())
        .post(`/api/v1/conversations/${convId}/icebreaker/answer`)
        .set('Authorization', `Bearer ${intruderC.token}`)
        .send({ answer: 'محاولة إجابة غير مصرح بها من طرف خارجي.' })
        .expect(403);

      // Move (A, B) to chat stage and send a blurred image from A -> B
      await request(app.getHttpServer())
        .post(`/api/v1/conversations/${convId}/icebreaker/answer`)
        .set('Authorization', `Bearer ${userA.token}`)
        .send({ answer: 'الصدق والاحترام المتبادل أساس السكينة في البيت.' })
        .expect(200);
      await request(app.getHttpServer())
        .post(`/api/v1/conversations/${convId}/icebreaker/answer`)
        .set('Authorization', `Bearer ${userB.token}`)
        .send({ answer: 'المودة والرحمة والحوار الهادئ هما أهم ركائز الأسرة.' })
        .expect(200);

      const chatImgRes = await request(app.getHttpServer())
        .post(`/api/v1/conversations/${convId}/messages/image`)
        .set('Authorization', `Bearer ${userA.token}`)
        .attach('image', await createJpegWithExif(50, 140, 90), {
          filename: 'chat.jpg',
          contentType: 'image/jpeg',
        })
        .expect(201);
      const imgMessageId: string = chatImgRes.body.message.id;

      // IDOR 2: Intruder C attempts EVERY conversation endpoint on (A, B) -> ALL 403
      await request(app.getHttpServer())
        .get(`/api/v1/conversations/${convId}/messages`)
        .set('Authorization', `Bearer ${intruderC.token}`)
        .expect(403);

      await request(app.getHttpServer())
        .post(`/api/v1/conversations/${convId}/messages`)
        .set('Authorization', `Bearer ${intruderC.token}`)
        .send({ text: 'رسالة دخيلة غير مصرح بها' })
        .expect(403);

      await request(app.getHttpServer())
        .post(`/api/v1/conversations/${convId}/messages/image`)
        .set('Authorization', `Bearer ${intruderC.token}`)
        .attach('image', await createJpegWithExif(), {
          filename: 'intruder.jpg',
          contentType: 'image/jpeg',
        })
        .expect(403);

      await request(app.getHttpServer())
        .post(`/api/v1/conversations/${convId}/messages/${imgMessageId}/reveal`)
        .set('Authorization', `Bearer ${intruderC.token}`)
        .expect(403);

      await request(app.getHttpServer())
        .post(`/api/v1/conversations/${convId}/read`)
        .set('Authorization', `Bearer ${intruderC.token}`)
        .expect(403);

      await request(app.getHttpServer())
        .post(`/api/v1/conversations/${convId}/seriousness/confirm`)
        .set('Authorization', `Bearer ${intruderC.token}`)
        .expect(403);

      await request(app.getHttpServer())
        .get(`/api/v1/conversations/${convId}/family-step`)
        .set('Authorization', `Bearer ${intruderC.token}`)
        .expect(403);

      await request(app.getHttpServer())
        .post(`/api/v1/conversations/${convId}/wali-contact/share`)
        .set('Authorization', `Bearer ${intruderC.token}`)
        .expect(403);

      await request(app.getHttpServer())
        .post(`/api/v1/conversations/${convId}/behavior-rating`)
        .set('Authorization', `Bearer ${intruderC.token}`)
        .send({ stars: 1 })
        .expect(403);

      await request(app.getHttpServer())
        .post(`/api/v1/conversations/${convId}/close`)
        .set('Authorization', `Bearer ${intruderC.token}`)
        .expect(403);

      // IDOR 3: Intruder C tries to accept or decline pending MatchRequest addressed to B2 -> 403
      await request(app.getHttpServer())
        .post(`/api/v1/requests/${pendingRequestId}/accept`)
        .set('Authorization', `Bearer ${intruderC.token}`)
        .send({ selectedQuestionId: qId })
        .expect(403);

      await request(app.getHttpServer())
        .post(`/api/v1/requests/${pendingRequestId}/decline`)
        .set('Authorization', `Bearer ${intruderC.token}`)
        .expect(403);

      // IDOR 4: Intruder C (male) & Intruder B2 (female) cannot approve or revoke B's photo reveal permission for A -> 403/404
      const idorApproveSameGender = await request(app.getHttpServer())
        .post(`/api/v1/photos/reveal-permissions/${userA.id}/approve`)
        .set('Authorization', `Bearer ${intruderC.token}`);
      expect(idorApproveSameGender.status).toBe(403);

      const idorApproveOppositeNoReq = await request(app.getHttpServer())
        .post(`/api/v1/photos/reveal-permissions/${userA.id}/approve`)
        .set('Authorization', `Bearer ${userB2.token}`);
      expect(idorApproveOppositeNoReq.status).toBe(404);

      const idorRevoke = await request(app.getHttpServer())
        .delete(`/api/v1/photos/reveal-permissions/${userA.id}`)
        .set('Authorization', `Bearer ${intruderC.token}`);
      expect(idorRevoke.status).toBe(404);

      // Verify B's reveal permission for A was NOT touched
      const permCheck = await prisma.photoRevealPermission.findUnique({
        where: { ownerUserId_viewerUserId: { ownerUserId: userB.id, viewerUserId: userA.id } },
      });
      expect(permCheck?.status).toBe('requested');

      // IDOR 5: Intruder C tries to set primary or delete A's photo -> 403/404
      const idorPrimary = await request(app.getHttpServer())
        .patch(`/api/v1/me/photos/${photoAId}/primary`)
        .set('Authorization', `Bearer ${intruderC.token}`);
      expect([403, 404]).toContain(idorPrimary.status);

      const idorDelete = await request(app.getHttpServer())
        .delete(`/api/v1/me/photos/${photoAId}`)
        .set('Authorization', `Bearer ${intruderC.token}`);
      expect([403, 404]).toContain(idorDelete.status);

      // Confirm A's photo still exists intact in PostgreSQL
      const stillExists = await prisma.userPhoto.findUnique({ where: { id: photoAId } });
      expect(stillExists).not.toBeNull();
    });

    it('A2. Input Hardening: UUID Fuzzing (always 400, never 500), Mass Assignment Block, Helmet & CORS', async () => {
      const user = await registerUser({
        gender: 'male',
        firstName: 'فهد',
        completeOnboarding: false,
      });

      // 1. Mass Assignment / Privilege Escalation attempt on POST /onboarding/complete -> 400
      const massOnboard = await request(app.getHttpServer())
        .post('/api/v1/onboarding/complete')
        .set('Authorization', `Bearer ${user.token}`)
        .send({
          gender: 'male',
          marriageTimeline: 'six_to_twelve_months',
          firstName: 'فهد',
          age: 30,
          countryCode: 'QA',
          cityCode: 'doha',
          role: 'super_admin',
          selfieVerified: true,
          idVerified: true,
          seriousnessScore: 100,
        })
        .expect(400);
      expect(massOnboard.body.stack).toBeUndefined();

      // Complete valid onboarding cleanly
      await request(app.getHttpServer())
        .post('/api/v1/onboarding/complete')
        .set('Authorization', `Bearer ${user.token}`)
        .send({
          gender: 'male',
          marriageTimeline: 'six_to_twelve_months',
          firstName: 'فهد',
          age: 30,
          countryCode: 'QA',
          cityCode: 'doha',
        })
        .expect(200);

      // 2. Mass Assignment attempt on PATCH /me/profile -> 400
      const massProfile = await request(app.getHttpServer())
        .patch('/api/v1/me/profile')
        .set('Authorization', `Bearer ${user.token}`)
        .send({
          bio: 'نبذة محترمة',
          role: 'super_admin',
          selfieVerified: true,
          idVerified: true,
          seriousnessScore: 100,
        })
        .expect(400);
      expect(massProfile.body.stack).toBeUndefined();

      // Verify DB values were NOT escalated
      const dbUser = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
      expect(dbUser.role).toBe('user');
      expect(dbUser.selfieVerified).toBe(false);
      expect(dbUser.idVerified).toBe(false);
      expect(dbUser.seriousnessScore).toBeLessThan(100);

      // 3. UUID Fuzzing & SQLi payloads across path parameters -> MUST be 400 (never 500!)
      const badUuids = ['not-a-uuid', "' OR 1=1 --", '12345; DROP TABLE users;--'];
      for (const bad of badUuids) {
        const encoded = encodeURIComponent(bad);
        const endpoints = [
          request(app.getHttpServer()).get(`/api/v1/conversations/${encoded}/messages`).set('Authorization', `Bearer ${user.token}`),
          request(app.getHttpServer()).get(`/api/v1/conversations/${encoded}/icebreaker`).set('Authorization', `Bearer ${user.token}`),
          request(app.getHttpServer()).post(`/api/v1/requests/${encoded}/decline`).set('Authorization', `Bearer ${user.token}`),
          request(app.getHttpServer()).get(`/api/v1/profiles/${encoded}/photos`).set('Authorization', `Bearer ${user.token}`),
          request(app.getHttpServer()).get(`/api/v1/profiles/${encoded}/compatibility`).set('Authorization', `Bearer ${user.token}`),
          request(app.getHttpServer()).delete(`/api/v1/me/photos/${encoded}`).set('Authorization', `Bearer ${user.token}`),
          request(app.getHttpServer()).delete(`/api/v1/safety/blocked-users/${encoded}`).set('Authorization', `Bearer ${user.token}`),
        ];

        for (const reqPromise of endpoints) {
          const res = await reqPromise;
          expect(res.status).toBe(400);
          expect(res.body.stack).toBeUndefined();
        }
      }

      // 4. Helmet security headers & CORS check (Expo Web :8081 allowed; evil origin rejected)
      const healthRes = await request(app.getHttpServer())
        .get('/api/v1/health')
        .set('Origin', 'http://localhost:8081')
        .expect(200);

      expect(healthRes.headers['x-content-type-options']).toBe('nosniff');
      expect(healthRes.headers['x-frame-options']).toBeDefined();
      expect(healthRes.headers['x-powered-by']).toBeUndefined();
      expect(healthRes.headers['access-control-allow-origin']).toBe('http://localhost:8081');

      const evilCorsRes = await request(app.getHttpServer())
        .get('/api/v1/config/bootstrap')
        .set('Origin', 'https://evil-attacker.example')
        .expect(200);
      expect(evilCorsRes.headers['access-control-allow-origin']).toBeUndefined();
    });

    it('A3. Arabic Content Filter Bypass Pentest (zero-width, tatweel, Arabic-Indic numerals, full tashkeel -> 422)', async () => {
      const user = await registerUser({ gender: 'male', firstName: 'ماجد' });

      const evasionPayloads = [
        'تواصل معي عبر وا\u200Bت\u200Bساب الآن من فضلك', // Zero-width inside واتساب
        'يمكنك مراسلتي على ســــنـــاب بكل سهولة', // Excessive tatweel inside سناب
        'رقمي المباشر هو ٠-٥-٥-١-٢-٣-٤-٥-٦-٧ للتواصل', // Arabic-Indic numerals with dashes
        'أرسل لي رسالة على وَاتْسَابْ اليوم بإذن الله', // Full Arabic diacritics / tashkeel
      ];

      for (const payload of evasionPayloads) {
        const res = await request(app.getHttpServer())
          .patch('/api/v1/me/profile')
          .set('Authorization', `Bearer ${user.token}`)
          .send({ bio: payload })
          .expect(422);

        expect(res.body.error).toBe('CONTENT_POLICY_VIOLATION');
      }
    });

    it('A4. Admin Staff RBAC Hardening, Super-Admin Self-Lockout Guard & Signed Webhook Tampering (401)', async () => {
      const superAdmin = await adminLogin('superadmin@sola.local');
      const femaleMod = await adminLogin('mod.female@sola.local');
      const financeMgr = await adminLogin('finance@sola.local');

      // Non-super_admin cannot create staff -> 403
      await request(app.getHttpServer())
        .post('/api/v1/admin/staff')
        .set('Authorization', `Bearer ${femaleMod.token}`)
        .send({
          email: `rogue-${baseNum}@sola.local`,
          password: 'StrongPassword!2026',
          fullName: 'Rogue Staff',
          role: 'super_admin',
          gender: 'female',
        })
        .expect(403);

      await request(app.getHttpServer())
        .post('/api/v1/admin/staff')
        .set('Authorization', `Bearer ${financeMgr.token}`)
        .send({
          email: `rogue2-${baseNum}@sola.local`,
          password: 'StrongPassword!2026',
          fullName: 'Rogue Finance',
          role: 'super_admin',
          gender: 'male',
        })
        .expect(403);

      // Super admin cannot deactivate own account -> 400 CANNOT_DEACTIVATE_SELF
      const selfDisable = await request(app.getHttpServer())
        .patch(`/api/v1/admin/staff/${superAdmin.adminId}`)
        .set('Authorization', `Bearer ${superAdmin.token}`)
        .send({ isActive: false })
        .expect(400);
      expect(selfDisable.body.error).toBe('CANNOT_DEACTIVATE_SELF');

      // Webhook HMAC tampering: sign original body, then alter 1 character in sent body -> 401
      const originalBody = JSON.stringify({
        event: 'payment.succeeded',
        externalRef: 'web_nonexistent_ref_123456',
      });
      const validSigForOriginal = signWebhook(originalBody);
      const tamperedBody = originalBody.replace('123456', '123457');

      const tamperedRes = await request(app.getHttpServer())
        .post('/api/v1/billing/webhooks/myfatoorah')
        .set('Content-Type', 'application/json')
        .set('x-sola-webhook-signature', validSigForOriginal)
        .send(tamperedBody)
        .expect(401);
      expect(tamperedRes.body.error).toBe('INVALID_WEBHOOK_SIGNATURE');

      // Missing signature -> 401
      await request(app.getHttpServer())
        .post('/api/v1/billing/webhooks/myfatoorah')
        .set('Content-Type', 'application/json')
        .send(originalBody)
        .expect(401);
    });
  });

  // ===========================================================================
  // PART B: FULL 12-STEP END-TO-END ISLAMIC MARRIAGE LIFECYCLE UAT
  // ===========================================================================

  describe('Part B: Full 12-Step Marriage Lifecycle UAT (Ahmed & Noura + Admin Console)', () => {
    it('executes all 12 real-world steps seamlessly with zero privacy leaks and accurate KPIs', async () => {
      const superAdmin = await adminLogin('superadmin@sola.local');
      const maleMod = await adminLogin('mod.male@sola.local');
      const kycOfficer = await adminLogin('kyc@sola.local');

      // Capture baseline overview funnel metrics before the UAT journey
      const beforeOverview = await request(app.getHttpServer())
        .get('/api/v1/admin/dashboard/overview')
        .set('Authorization', `Bearer ${superAdmin.token}`)
        .expect(200);
      const beforeSerious: number = beforeOverview.body.funnel.conversationsSeriousConfirmed;
      const beforeFamily: number = beforeOverview.body.funnel.familyStepUnlocked;
      const beforeWali: number = beforeOverview.body.funnel.waliContactShared;

      // STEP 1: Register Male (أحمد) & Female (نورة) via 6-digit OTP + Onboarding
      const ahmed = await registerUser({
        gender: 'male',
        firstName: 'أحمد',
        cityCode: CityCode.doha,
      });
      const noura = await registerUser({
        gender: 'female',
        firstName: 'نورة',
        cityCode: CityCode.doha,
      });

      // STEP 2: Both upload EXIF-injected photos -> verify server-side blur & EXIF stripping
      const exifBuf = await createJpegWithExif(210, 95, 130);
      const rawMeta = await sharp(exifBuf).metadata();
      expect(rawMeta.exif).toBeDefined();

      const ahmedPhotoRes = await request(app.getHttpServer())
        .post('/api/v1/me/photos')
        .set('Authorization', `Bearer ${ahmed.token}`)
        .attach('file', exifBuf, { filename: 'ahmed.jpg', contentType: 'image/jpeg' })
        .expect(201);
      expect(ahmedPhotoRes.body.exifStripped).toBe(true);

      const nouraPhotoRes = await request(app.getHttpServer())
        .post('/api/v1/me/photos')
        .set('Authorization', `Bearer ${noura.token}`)
        .attach('file', exifBuf, { filename: 'noura.jpg', contentType: 'image/jpeg' })
        .expect(201);
      expect(nouraPhotoRes.body.exifStripped).toBe(true);

      // Download actual processed objects from MinIO signed & public URLs and inspect binary EXIF
      const [blurredFetch, originalFetch] = await Promise.all([
        fetch(nouraPhotoRes.body.blurredUrl as string),
        fetch(nouraPhotoRes.body.originalUrl as string),
      ]);
      expect(blurredFetch.ok).toBe(true);
      expect(originalFetch.ok).toBe(true);

      const blurredBin = Buffer.from(await blurredFetch.arrayBuffer());
      const originalBin = Buffer.from(await originalFetch.arrayBuffer());
      const blurredMeta = await sharp(blurredBin).metadata();
      const originalMeta = await sharp(originalBin).metadata();
      expect(blurredMeta.exif).toBeUndefined();
      expect(originalMeta.exif).toBeUndefined();
      expect((blurredMeta.width ?? 999)).toBeLessThanOrEqual(320);

      // STEP 3: Noura completes live selfie -> instantly Diamond free; submits ID -> Male Mod blocked (403) -> Female KYC Officer approves
      const nouraSelfie = await completeSelfie(noura.token);
      expect(nouraSelfie.body.effectiveTier).toBe('diamond');

      const nouraIdSubmit = await request(app.getHttpServer())
        .post('/api/v1/verification/id/submit')
        .set('Authorization', `Bearer ${noura.token}`)
        .field('docType', 'national_id')
        .field('fullName', 'نورة محمد الكواري')
        .field('last4', '8421')
        .attach('frontImage', await createJpegWithExif(150, 150, 150), {
          filename: 'id_front.jpg',
          contentType: 'image/jpeg',
        })
        .attach('backImage', await createJpegWithExif(130, 130, 130), {
          filename: 'id_back.jpg',
          contentType: 'image/jpeg',
        })
        .expect(201);
      const kycRequestId: string = nouraIdSubmit.body.requestId;

      // Male moderator must be denied access to female KYC review
      await request(app.getHttpServer())
        .get(`/api/v1/admin/kyc/${kycRequestId}`)
        .set('Authorization', `Bearer ${maleMod.token}`)
        .expect(403);

      // Female KYC officer inspects & approves Noura's ID
      const kycDetail = await request(app.getHttpServer())
        .get(`/api/v1/admin/kyc/${kycRequestId}`)
        .set('Authorization', `Bearer ${kycOfficer.token}`)
        .expect(200);
      expect(kycDetail.body.fullName).toBe('نورة محمد الكواري');

      await request(app.getHttpServer())
        .post(`/api/v1/admin/kyc/${kycRequestId}/decision`)
        .set('Authorization', `Bearer ${kycOfficer.token}`)
        .send({ decision: 'verified' })
        .expect(200);

      // STEP 4: Noura enables encrypted Wali Mode & configures daily comfort cap
      const rawWaliPhone = '+97455998877';
      await request(app.getHttpServer())
        .patch('/api/v1/me/privacy')
        .set('Authorization', `Bearer ${noura.token}`)
        .send({
          blurMyPhotos: true,
          waliMode: true,
          waliName: 'الوالد محمد الكواري',
          waliPhone: rawWaliPhone,
          dailyRequestCap: 10,
        })
        .expect(200);

      const dbPrivacy = await prisma.privacySettings.findUniqueOrThrow({
        where: { userId: noura.id },
      });
      expect(dbPrivacy.waliPhoneEncrypted).toBeTruthy();
      expect(dbPrivacy.waliPhoneEncrypted).not.toContain('55998877');

      // STEP 5: Ahmed upgrades via Web Checkout + SOLA10 coupon + HMAC-signed Webhook
      const couponCheck = await request(app.getHttpServer())
        .post('/api/v1/billing/coupon/validate')
        .set('Authorization', `Bearer ${ahmed.token}`)
        .send({ code: 'SOLA10', countryCode: 'QA', tier: 'gold', billingCycle: 'monthly' })
        .expect(200);
      expect(couponCheck.body.valid).toBe(true);
      expect(couponCheck.body.discountPercent).toBe(10);

      const sessionRes = await request(app.getHttpServer())
        .post('/api/v1/billing/web-checkout/session')
        .set('Authorization', `Bearer ${ahmed.token}`)
        .send({
          countryCode: 'QA',
          tier: 'gold',
          billingCycle: 'monthly',
          gateway: 'qpay',
          promoCode: 'SOLA10',
        })
        .expect(201);
      const externalRef: string = sessionRes.body.externalRef;

      const whPayload = JSON.stringify({ event: 'payment.succeeded', externalRef });
      await request(app.getHttpServer())
        .post('/api/v1/billing/webhooks/qpay')
        .set('Content-Type', 'application/json')
        .set('x-sola-webhook-signature', signWebhook(whPayload))
        .send(whPayload)
        .expect(200);

      const ahmedSub = await request(app.getHttpServer())
        .get('/api/v1/billing/subscription')
        .set('Authorization', `Bearer ${ahmed.token}`)
        .expect(200);
      expect(ahmedSub.body.effectiveTier).toBe('gold');

      // STEP 6: Ahmed fetches discovery proposals -> Noura is strictly blurred (originalUrl: null) -> sends photo reveal request + intro request
      const proposalsRes = await request(app.getHttpServer())
        .get('/api/v1/discovery/proposals?limit=20&verifiedOnly=true')
        .set('Authorization', `Bearer ${ahmed.token}`)
        .expect(200);
      const nouraCard = (proposalsRes.body.proposals as Array<Record<string, unknown>>).find(
        (p) => p.userId === noura.id
      );
      expect(nouraCard).toBeDefined();
      expect(nouraCard?.isBlurred).toBe(true);
      const nouraCardPhotos = nouraCard?.photos as Array<{ originalUrl: string | null; blurredUrl: string }>;
      expect(nouraCardPhotos[0].originalUrl).toBeNull();
      expect(nouraCardPhotos[0].blurredUrl).toBeTruthy();

      await request(app.getHttpServer())
        .post('/api/v1/photos/reveal-request')
        .set('Authorization', `Bearer ${ahmed.token}`)
        .send({ targetUserId: noura.id })
        .expect(200);

      const likeRes = await request(app.getHttpServer())
        .post('/api/v1/discovery/like')
        .set('Authorization', `Bearer ${ahmed.token}`)
        .send({
          targetUserId: noura.id,
          introSentence: 'السلام عليكم، أعجبني التزامك وأتطلع لتعارف جاد بنية الزواج.',
        })
        .expect(201);

      // STEP 7: Noura fetches incoming inbox -> accepts Ahmed's request with an icebreaker question
      const inboxRes = await request(app.getHttpServer())
        .get('/api/v1/requests/incoming')
        .set('Authorization', `Bearer ${noura.token}`)
        .expect(200);
      const ahmedReq = (inboxRes.body.requests as Array<{ requestId: string }>).find(
        (r) => r.requestId === likeRes.body.requestId
      );
      expect(ahmedReq).toBeDefined();

      const questionsRes = await request(app.getHttpServer())
        .get('/api/v1/icebreaker/questions')
        .set('Authorization', `Bearer ${noura.token}`)
        .expect(200);
      const selectedQId: string = questionsRes.body.questions[0].id;

      const acceptRes = await request(app.getHttpServer())
        .post(`/api/v1/requests/${ahmedReq!.requestId}/accept`)
        .set('Authorization', `Bearer ${noura.token}`)
        .send({ selectedQuestionId: selectedQId })
        .expect(200);
      const conversationId: string = acceptRes.body.conversationId;

      // STEP 8: Starter Vault zero-leak test -> Ahmed answers first -> Noura cannot see answer until she submits
      await request(app.getHttpServer())
        .post(`/api/v1/conversations/${conversationId}/icebreaker/answer`)
        .set('Authorization', `Bearer ${ahmed.token}`)
        .send({ answer: 'السكينة تأتي من التفاهم والاحترام المتبادل وتقوى الله.' })
        .expect(200);

      const sealedVault = await request(app.getHttpServer())
        .get(`/api/v1/conversations/${conversationId}/icebreaker`)
        .set('Authorization', `Bearer ${noura.token}`)
        .expect(200);
      expect(sealedVault.body.isRevealed).toBe(false);
      expect(sealedVault.body.partnerHasAnswered).toBe(true);
      expect(sealedVault.body.partnerAnswer).toBeNull();

      const revealedVault = await request(app.getHttpServer())
        .post(`/api/v1/conversations/${conversationId}/icebreaker/answer`)
        .set('Authorization', `Bearer ${noura.token}`)
        .send({ answer: 'الوضوح واللطف والهدوء في الحوار هم أساس البيت السعيد.' })
        .expect(200);
      expect(revealedVault.body.isRevealed).toBe(true);
      expect(revealedVault.body.stage).toBe('chat');
      expect(revealedVault.body.partnerAnswer).toContain('السكينة');

      // STEP 9: Live Socket.IO Chat — Ahmed selfie gate -> verifies selfie -> sends text + blurred image -> Noura reveals image, answers daily Q, approves profile photo reveal
      // First verify selfie gate blocks unverified Ahmed from sending messages
      await request(app.getHttpServer())
        .post(`/api/v1/conversations/${conversationId}/messages`)
        .set('Authorization', `Bearer ${ahmed.token}`)
        .send({ text: 'السلام عليكم ورحمة الله وبركاته' })
        .expect(403);

      await completeSelfie(ahmed.token);

      const ahmedSocket = connectSocket(ahmed.token);
      const nouraSocket = connectSocket(noura.token);
      await Promise.all([waitForConnected(ahmedSocket), waitForConnected(nouraSocket)]);

      const [joinA, joinN] = await Promise.all([
        emitWithAck<{ ok: boolean }>(ahmedSocket, 'chat:join', { conversationId }),
        emitWithAck<{ ok: boolean }>(nouraSocket, 'chat:join', { conversationId }),
      ]);
      expect(joinA.ok).toBe(true);
      expect(joinN.ok).toBe(true);

      const msgWaiter = waitForSocketEvent<{ conversationId: string; message: { content: string } }>(
        nouraSocket,
        'chat:message.new'
      );
      await request(app.getHttpServer())
        .post(`/api/v1/conversations/${conversationId}/messages`)
        .set('Authorization', `Bearer ${ahmed.token}`)
        .send({ text: 'السلام عليكم ورحمة الله، سعدت بتوافقنا في القيم.' })
        .expect(201);
      const liveTextEvent = await msgWaiter;
      expect(liveTextEvent.conversationId).toBe(conversationId);
      expect(liveTextEvent.message.content).toContain('سعدت');

      // Ahmed sends blurred chat image -> Socket.IO broadcast must NOT leak mediaOriginalUrl!
      const imgWaiter = waitForSocketEvent<{
        message: { id: string; mediaBlurredUrl: string | null; mediaOriginalUrl: string | null };
      }>(nouraSocket, 'chat:message.new');
      await request(app.getHttpServer())
        .post(`/api/v1/conversations/${conversationId}/messages/image`)
        .set('Authorization', `Bearer ${ahmed.token}`)
        .attach('image', await createJpegWithExif(60, 120, 160), {
          filename: 'blurred_chat.jpg',
          contentType: 'image/jpeg',
        })
        .expect(201);
      const liveImgEvent = await imgWaiter;
      expect(liveImgEvent.message.mediaBlurredUrl).toBeTruthy();
      expect(liveImgEvent.message.mediaOriginalUrl).toBeNull();

      // Noura explicitly reveals the chat image, replies to Daily Question, and approves Ahmed's profile photo reveal
      const revealImgRes = await request(app.getHttpServer())
        .post(`/api/v1/conversations/${conversationId}/messages/${liveImgEvent.message.id}/reveal`)
        .set('Authorization', `Bearer ${noura.token}`)
        .expect(200);
      expect(revealImgRes.body.mediaOriginalUrl).toBeTruthy();

      await request(app.getHttpServer())
        .post(`/api/v1/conversations/${conversationId}/messages`)
        .set('Authorization', `Bearer ${noura.token}`)
        .send({ text: 'وعليكم السلام، إجابتي على سؤال اليوم هي الاحترام والتقدير المستمر.', isDailyAnswer: true })
        .expect(201);

      await request(app.getHttpServer())
        .post(`/api/v1/photos/reveal-permissions/${ahmed.id}/approve`)
        .set('Authorization', `Bearer ${noura.token}`)
        .expect(200);

      const ahmedSeesNoura = await request(app.getHttpServer())
        .get(`/api/v1/profiles/${noura.id}/photos`)
        .set('Authorization', `Bearer ${ahmed.token}`)
        .expect(200);
      expect(ahmedSeesNoura.body.isBlurred).toBe(false);
      expect(ahmedSeesNoura.body.photos[0].originalUrl).toBeTruthy();

      // STEP 10: Mutual Seriousness Confirmation -> Family Step -> Zero-leak Wali guard -> Explicit Female Share
      await request(app.getHttpServer())
        .post(`/api/v1/conversations/${conversationId}/seriousness/confirm`)
        .set('Authorization', `Bearer ${ahmed.token}`)
        .expect(200);

      const bothSerious = await request(app.getHttpServer())
        .post(`/api/v1/conversations/${conversationId}/seriousness/confirm`)
        .set('Authorization', `Bearer ${noura.token}`)
        .expect(200);
      expect(bothSerious.body.stage).toBe('serious_confirmed');
      expect(bothSerious.body.familyStepUnlocked).toBe(true);

      // Before Noura explicitly shares, Ahmed MUST NOT see Wali contact
      const preShareFamily = await request(app.getHttpServer())
        .get(`/api/v1/conversations/${conversationId}/family-step`)
        .set('Authorization', `Bearer ${ahmed.token}`)
        .expect(200);
      expect(preShareFamily.body.waliContactShared).toBe(false);
      expect(preShareFamily.body.waliContact).toBeNull();

      // Noura explicitly shares Wali contact
      await request(app.getHttpServer())
        .post(`/api/v1/conversations/${conversationId}/wali-contact/share`)
        .set('Authorization', `Bearer ${noura.token}`)
        .expect(200);

      // Now Ahmed sees decrypted Wali name & phone
      const postShareFamily = await request(app.getHttpServer())
        .get(`/api/v1/conversations/${conversationId}/family-step`)
        .set('Authorization', `Bearer ${ahmed.token}`)
        .expect(200);
      expect(postShareFamily.body.waliContactShared).toBe(true);
      expect(postShareFamily.body.waliContact).toEqual({
        name: 'الوالد محمد الكواري',
        phone: rawWaliPhone,
      });

      // STEP 11: Noura submits confidential 5-star behavior rating -> Ahmed seriousnessScore increases
      const beforeAhmedScore = (
        await prisma.user.findUniqueOrThrow({ where: { id: ahmed.id }, select: { seriousnessScore: true } })
      ).seriousnessScore;

      await request(app.getHttpServer())
        .post(`/api/v1/conversations/${conversationId}/behavior-rating`)
        .set('Authorization', `Bearer ${noura.token}`)
        .send({ stars: 5 })
        .expect(200);

      const afterAhmedScore = (
        await prisma.user.findUniqueOrThrow({ where: { id: ahmed.id }, select: { seriousnessScore: true } })
      ).seriousnessScore;
      expect(afterAhmedScore).toBeGreaterThan(beforeAhmedScore);

      // STEP 12: Super Admin Dashboard Overview reflects funnel progression & settled revenue accurately
      const afterOverview = await request(app.getHttpServer())
        .get('/api/v1/admin/dashboard/overview')
        .set('Authorization', `Bearer ${superAdmin.token}`)
        .expect(200);

      expect(afterOverview.body.funnel.conversationsSeriousConfirmed).toBeGreaterThanOrEqual(
        beforeSerious + 1
      );
      expect(afterOverview.body.funnel.familyStepUnlocked).toBeGreaterThanOrEqual(
        beforeFamily + 1
      );
      expect(afterOverview.body.funnel.waliContactShared).toBeGreaterThanOrEqual(beforeWali + 1);
      expect(afterOverview.body.finance).not.toBeNull();
      const qarRev = (
        afterOverview.body.finance.revenueByCurrency as Array<{
          currencyCode: string;
          totalAmount: number;
        }>
      ).find((r) => r.currencyCode === 'QAR');
      expect(qarRev).toBeDefined();
      expect(qarRev!.totalAmount).toBeGreaterThan(0);
    });
  });
});
