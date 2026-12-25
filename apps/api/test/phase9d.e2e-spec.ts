import 'dotenv/config';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { CityCode, CountryCode, MarriageTimelineCode, PrayerLevelCode } from '@prisma/client';
import helmet from 'helmet';
import { AddressInfo } from 'node:net';
import { io, Socket } from 'socket.io-client';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { CryptoService } from '../src/common/crypto/crypto.service';
import { RedisService } from '../src/common/redis/redis.service';
import { PrismaService } from '../src/prisma/prisma.service';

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

describe('Sola Phase 9D: Admin Grant Boost, Enriched Member Summary & Engagement KPIs (E2E)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let redis: RedisService;
  let cryptoService: CryptoService;
  let baseWsUrl = '';

  const baseNum = Number(String(Date.now()).slice(-6));
  let seq = 0;
  const createdUserIds: string[] = [];
  const createdUsersMeta: Array<{ countryCode: CountryCode; phone: string; deviceId: string }> = [];
  const activeSockets: Socket[] = [];
  const adminPassword = process.env.SEED_ADMIN_PASSWORD || 'SolaAdminDev!2026';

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
  }): Promise<TestUserHandle> {
    seq += 1;
    const country = opts.countryCode ?? CountryCode.QA;
    const phone = `6${String((baseNum + seq * 73) % 10000000).padStart(7, '0')}`;
    const deviceId = `dev-p9d-${baseNum}-${seq}`;
    const ip = `10.94.${Math.floor(seq / 200)}.${(seq % 200) + 1}`;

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
        platform: 'ios',
      })
      .expect(200);

    const token = verifyRes.body.accessToken as string;
    const id = verifyRes.body.user.id as string;
    createdUserIds.push(id);
    createdUsersMeta.push({ countryCode: country, phone, deviceId });

    await request(app.getHttpServer())
      .post('/api/v1/onboarding/complete')
      .set('Authorization', `Bearer ${token}`)
      .send({
        gender: opts.gender,
        marriageTimeline: MarriageTimelineCode.within_6_months,
        firstName: opts.firstName,
        age: 28,
        countryCode: country,
        cityCode: opts.cityCode ?? CityCode.doha,
        prayerLevel: PrayerLevelCode.five_daily,
        heightCm: 179,
        weightKg: 77,
        skinTone: 'wheatish',
      })
      .expect(200);

    await request(app.getHttpServer())
      .patch('/api/v1/me/profile')
      .set('Authorization', `Bearer ${token}`)
      .send({
        interests: ['coffee', 'reading', 'travel'],
        prompts: [
          {
            promptCode: 'ideal_weekend',
            answer: 'جلسة عائلية هادئة وقراءة كتاب نافع في الصباح',
          },
        ],
      })
      .expect(200);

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

    await app.init();
    await app.listen(0);
    const addr = app.getHttpServer().address() as AddressInfo;
    baseWsUrl = `http://127.0.0.1:${addr.port}`;

    prisma = app.get(PrismaService);
    redis = app.get(RedisService);
    cryptoService = app.get(CryptoService);
  });

  afterAll(async () => {
    try {
      for (const s of activeSockets) {
        if (s.connected) s.disconnect();
        s.close();
      }

      if (createdUserIds.length > 0) {
        await prisma.adminAuditLog
          .deleteMany({ where: { targetId: { in: createdUserIds } } })
          .catch(() => {});
        await prisma.profileBoostLog
          .deleteMany({ where: { userId: { in: createdUserIds } } })
          .catch(() => {});
        await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } }).catch(() => {});

        for (const uid of createdUserIds) {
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

  it('1) enforces strict RBAC on POST /admin/users/:userId/boost/grant (403 for support_agent & female_moderator)', async () => {
    const member = await registerUser({ gender: 'male', firstName: 'طارق' });
    const support = await adminLogin('support@sola.local');
    const femaleMod = await adminLogin('mod.female@sola.local');

    await request(app.getHttpServer())
      .post(`/api/v1/admin/users/${member.id}/boost/grant`)
      .set('Authorization', `Bearer ${support.token}`)
      .send({ durationMinutes: 30, reason: 'محاولة غير مصرحة من الدعم' })
      .expect(403);

    await request(app.getHttpServer())
      .post(`/api/v1/admin/users/${member.id}/boost/grant`)
      .set('Authorization', `Bearer ${femaleMod.token}`)
      .send({ durationMinutes: 30, reason: 'محاولة غير مصرحة من الإشراف' })
      .expect(403);
  });

  it('2) allows super_admin & finance_manager to grant Boost with Socket.IO push, Audit Log, enriched member details & live engagement KPIs', async () => {
    const member = await registerUser({ gender: 'male', firstName: 'خالد' });
    const superAdmin = await adminLogin('superadmin@sola.local');
    const finance = await adminLogin('finance@sola.local');

    // Baseline overview KPIs
    const beforeOverview = await request(app.getHttpServer())
      .get('/api/v1/admin/dashboard/overview')
      .set('Authorization', `Bearer ${superAdmin.token}`)
      .expect(200);

    expect(beforeOverview.body.engagement).toBeDefined();
    expect(typeof beforeOverview.body.engagement.totalSuperLikes).toBe('number');
    expect(typeof beforeOverview.body.engagement.activeBoosts).toBe('number');
    expect(typeof beforeOverview.body.engagement.totalBoosts).toBe('number');
    expect(typeof beforeOverview.body.engagement.onlineNowUsers).toBe('number');
    expect(beforeOverview.body.engagement.onlineNowUsers).toBeGreaterThanOrEqual(1);

    const baselineActiveBoosts = beforeOverview.body.engagement.activeBoosts as number;
    const baselineTotalBoosts = beforeOverview.body.engagement.totalBoosts as number;

    // Validate duration bounds (15..1440)
    await request(app.getHttpServer())
      .post(`/api/v1/admin/users/${member.id}/boost/grant`)
      .set('Authorization', `Bearer ${superAdmin.token}`)
      .send({ durationMinutes: 5, reason: 'مدة أقل من الحد المسموح' })
      .expect(400);

    // Connect member socket to verify live push
    const socket = connectSocket(member.token);
    await waitForConnected(socket);
    const boostEventPromise = waitForSocketEvent<{
      status: string;
      source: string;
      isBoosted: boolean;
      durationMinutes: number;
    }>(socket, 'subscription:updated');

    // Super Admin grants 60-minute Boost
    const superGrant = await request(app.getHttpServer())
      .post(`/api/v1/admin/users/${member.id}/boost/grant`)
      .set('Authorization', `Bearer ${superAdmin.token}`)
      .send({ durationMinutes: 60, reason: 'تعزيز ترحيبي للحساب الموثّق' })
      .expect(200);

    expect(superGrant.body.granted).toBe(true);
    expect(superGrant.body.isBoosted).toBe(true);
    expect(superGrant.body.durationMinutes).toBe(60);
    expect(superGrant.body.source).toBe('admin_grant');
    expect(superGrant.body.boostedUntil).toBeTruthy();

    const socketPayload = await boostEventPromise;
    expect(socketPayload.status).toBe('boost_granted');
    expect(socketPayload.source).toBe('admin_grant');
    expect(socketPayload.isBoosted).toBe(true);
    expect(socketPayload.durationMinutes).toBe(60);

    // Verify GET /admin/users/:userId exposes enriched Phase 9A fields & zero PII
    const userDetail = await request(app.getHttpServer())
      .get(`/api/v1/admin/users/${member.id}`)
      .set('Authorization', `Bearer ${superAdmin.token}`)
      .expect(200);

    expect(userDetail.body.isBoosted).toBe(true);
    expect(userDetail.body.boostedUntil).toBeTruthy();
    expect(userDetail.body.isOnlineNow).toBe(true);
    expect(userDetail.body.recentlyActive).toBe(true);
    expect(userDetail.body.lastActiveAt).toBeTruthy();
    expect(userDetail.body.interests).toEqual(['coffee', 'reading', 'travel']);
    expect(Array.isArray(userDetail.body.prompts)).toBe(true);
    expect(userDetail.body.prompts).toHaveLength(1);
    expect(userDetail.body.prompts[0].promptCode).toBe('ideal_weekend');

    const serializedDetail = JSON.stringify(userDetail.body);
    expect(serializedDetail).not.toContain('phoneEncrypted');
    expect(serializedDetail).not.toContain('waliPhoneEncrypted');
    expect(serializedDetail).not.toContain(member.phone);

    // Verify ADMIN_BOOST_GRANTED audit entry
    const auditRes = await request(app.getHttpServer())
      .get('/api/v1/admin/audit-logs?action=ADMIN_BOOST_GRANTED&limit=20')
      .set('Authorization', `Bearer ${superAdmin.token}`)
      .expect(200);

    expect(
      (auditRes.body.items as Array<{ targetId: string; action: string }>).some(
        (item) => item.targetId === member.id && item.action === 'ADMIN_BOOST_GRANTED'
      )
    ).toBe(true);

    // Verify engagement.activeBoosts & engagement.totalBoosts increased live
    const afterOverview = await request(app.getHttpServer())
      .get('/api/v1/admin/dashboard/overview')
      .set('Authorization', `Bearer ${superAdmin.token}`)
      .expect(200);

    expect(afterOverview.body.engagement.activeBoosts).toBeGreaterThanOrEqual(
      baselineActiveBoosts + 1
    );
    expect(afterOverview.body.engagement.totalBoosts).toBeGreaterThanOrEqual(
      baselineTotalBoosts + 1
    );

    // Finance Manager can also grant Boost (default 30 min) and inspect user summary,
    // while still blocked (403) from mutating user account status
    const financeGrant = await request(app.getHttpServer())
      .post(`/api/v1/admin/users/${member.id}/boost/grant`)
      .set('Authorization', `Bearer ${finance.token}`)
      .send({ reason: 'تعويض مالي فوري بتعزيز ظهور 30 دقيقة' })
      .expect(200);

    expect(financeGrant.body.granted).toBe(true);
    expect(financeGrant.body.durationMinutes).toBe(30);
    expect(financeGrant.body.isBoosted).toBe(true);

    const financeDetail = await request(app.getHttpServer())
      .get(`/api/v1/admin/users/${member.id}`)
      .set('Authorization', `Bearer ${finance.token}`)
      .expect(200);
    expect(financeDetail.body.isBoosted).toBe(true);

    await request(app.getHttpServer())
      .patch(`/api/v1/admin/users/${member.id}/status`)
      .set('Authorization', `Bearer ${finance.token}`)
      .send({ status: 'suspended', reason: 'محاولة غير مصرحة للمالي' })
      .expect(403);
  });
});
