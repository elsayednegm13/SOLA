import 'dotenv/config';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { Test, TestingModule } from '@nestjs/testing';
import { CityCode, CountryCode, PrayerLevelCode } from '@prisma/client';
import helmet from 'helmet';
import * as crypto from 'node:crypto';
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

describe('Sola Phase 8A: Hybrid Regional Payment Channels, Manual Transfers, Direct Grants & Support Center (E2E)', () => {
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
  const createdChannelCodes: string[] = [];
  const activeSockets: Socket[] = [];
  const adminPassword = process.env.SEED_ADMIN_PASSWORD || 'SolaAdminDev!2026';
  const webhookSecret = () => process.env.BILLING_WEBHOOK_SECRET as string;

  async function createJpegWithExif(r = 90, g = 140, b = 210): Promise<Buffer> {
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
          Make: 'SolaTestDevice',
          Model: 'ReceiptCamera',
          ImageDescription: 'SENSITIVE_GPS_30.0444_31.2357',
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
    countryCode?: CountryCode;
    cityCode?: CityCode;
    selfieVerified?: boolean;
  }): Promise<TestUserHandle> {
    seq += 1;
    const country = opts.countryCode ?? CountryCode.EG;
    const phone =
      country === CountryCode.EG
        ? `10${String((baseNum + seq * 53) % 100000000).padStart(8, '0')}`
        : `7${String((baseNum + seq * 53) % 10000000).padStart(7, '0')}`;
    const deviceId = `e2e-p8a-dev-${baseNum}-${seq}`;
    const ip = `10.88.${Math.floor(seq / 200)}.${(seq % 200) + 1}`;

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
        platform: 'android',
      })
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
        age: opts.gender === 'female' ? 24 : 30,
        countryCode: country,
        cityCode: opts.cityCode ?? (country === CountryCode.EG ? CityCode.cairo : CityCode.doha),
        prayerLevel: PrayerLevelCode.five_daily,
        heightCm: opts.gender === 'female' ? 162 : 180,
        weightKg: opts.gender === 'female' ? 56 : 78,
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
        .attach('selfieImage', await createJpegWithExif(120, 120, 120), {
          filename: 'selfie.jpg',
          contentType: 'image/jpeg',
        })
        .expect(200);
    }

    return { id, token, phone, deviceId };
  }

  async function adminLogin(email: string): Promise<{ token: string; adminId: string; role: string }> {
    const res = await request(app.getHttpServer())
      .post('/api/v1/admin/auth/login')
      .send({ email, password: adminPassword })
      .expect(200);
    return {
      token: res.body.adminAccessToken as string,
      adminId: res.body.admin.id as string,
      role: res.body.admin.role as string,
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

    // Ensure safe mode is restored to true
    await prisma.appRemoteConfig
      .upsert({
        where: { key: 'play_store_review_safe_mode' },
        update: { valueJson: true },
        create: {
          key: 'play_store_review_safe_mode',
          valueJson: true,
          description: 'Safe mode toggle',
        },
      })
      .catch(() => {});

    // Delete any uploaded receipts/support attachments & test records
    if (createdUserIds.length > 0) {
      const transfers = await prisma.manualPaymentRequest.findMany({
        where: { userId: { in: createdUserIds } },
        select: { receiptObjectKey: true },
      });
      const supportMsgs = await prisma.supportMessage.findMany({
        where: { ticket: { userId: { in: createdUserIds } } },
        select: { attachmentObjectKey: true },
      });
      const keys = [
        ...transfers.map((t) => t.receiptObjectKey),
        ...supportMsgs.map((m) => m.attachmentObjectKey),
      ].filter((k): k is string => Boolean(k));

      for (const key of keys) {
        await storage.deleteObject(storage.bucketPrivateMedia, key).catch(() => {});
      }

      const verifs = await prisma.verificationRequest.findMany({
        where: { userId: { in: createdUserIds } },
        select: { selfieObjectKey: true, frontObjectKey: true, backObjectKey: true },
      });
      for (const v of verifs) {
        for (const k of [v.selfieObjectKey, v.frontObjectKey, v.backObjectKey]) {
          if (k) await storage.deleteObject(storage.bucketKycEncrypted, k).catch(() => {});
        }
      }

      await prisma.supportTicket.deleteMany({ where: { userId: { in: createdUserIds } } });
      await prisma.manualPaymentRequest.deleteMany({ where: { userId: { in: createdUserIds } } });
      await prisma.paymentTransaction.deleteMany({ where: { userId: { in: createdUserIds } } });
      await prisma.subscription.deleteMany({ where: { userId: { in: createdUserIds } } });
      await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
    }

    if (createdChannelCodes.length > 0) {
      await prisma.paymentChannel.deleteMany({
        where: { code: { in: createdChannelCodes } },
      });
    }

    for (const phone of createdPhones) {
      for (const cc of ['EG', 'QA']) {
        const phoneHash = cryptoService.hmacHash(`${cc}:${phone}`);
        await redis.del(`otp:code:${phoneHash}`);
        await redis.del(`otp:cooldown:${phoneHash}`);
        await redis.del(`otp:attempts:${phoneHash}`);
      }
    }
    for (const dev of createdDeviceIds) {
      await redis.del(`otp:dev:${cryptoService.hmacHash(dev)}`);
    }

    await app.close();
  });

  // ===========================================================================
  // 1. DYNAMIC PAYMENT CHANNELS, SAFE MODE & REGIONAL GATEWAY ADAPTERS
  // ===========================================================================
  it('1) enforces Google Play review safe mode on Android/iOS, exposes regional web channels, allows finance CRUD & routes Paymob/MyFatoorah checkout', async () => {
    const finance = await adminLogin('finance@sola.local');
    const superAdmin = await adminLogin('superadmin@sola.local');
    const supportAgent = await adminLogin('support@sola.local');

    // A. Android with play_store_review_safe_mode=true -> ONLY store_iap (google_play)
    const androidRes = await request(app.getHttpServer())
      .get('/api/v1/config/countries-plans?platform=android')
      .expect(200);

    expect(androidRes.body.platform).toBe('android');
    expect(androidRes.body.playStoreReviewSafeMode).toBe(true);
    for (const country of androidRes.body.countries) {
      expect(country.channels.length).toBeGreaterThanOrEqual(1);
      for (const ch of country.channels) {
        expect(ch.type).toBe('store_iap');
        expect(ch.provider).toBe('google_play');
      }
    }

    // B. iOS with play_store_review_safe_mode=true -> ONLY store_iap (apple_iap)
    const iosRes = await request(app.getHttpServer())
      .get('/api/v1/config/countries-plans?platform=ios')
      .expect(200);

    for (const country of iosRes.body.countries) {
      expect(country.channels.length).toBeGreaterThanOrEqual(1);
      for (const ch of country.channels) {
        expect(ch.type).toBe('store_iap');
        expect(ch.provider).toBe('apple_iap');
      }
    }

    // C. Web -> shows online gateways & instant manual transfers per country
    const webRes = await request(app.getHttpServer())
      .get('/api/v1/config/countries-plans?platform=web')
      .expect(200);

    const egCountry = webRes.body.countries.find(
      (c: { countryCode: string }) => c.countryCode === 'EG'
    );
    const qaCountry = webRes.body.countries.find(
      (c: { countryCode: string }) => c.countryCode === 'QA'
    );
    expect(egCountry).toBeDefined();
    expect(qaCountry).toBeDefined();

    const egCodes = egCountry.channels.map((c: { code: string }) => c.code);
    expect(egCodes).toEqual(expect.arrayContaining(['eg_paymob', 'eg_instapay', 'eg_vodafone_cash']));
    const qaCodes = qaCountry.channels.map((c: { code: string }) => c.code);
    expect(qaCodes).toEqual(expect.arrayContaining(['qa_myfatoorah', 'qa_bank_transfer']));

    // D. Unauthorized role cannot create payment channels
    await request(app.getHttpServer())
      .post('/api/v1/admin/payment-channels')
      .set('Authorization', `Bearer ${supportAgent.token}`)
      .send({
        countryCode: 'EG',
        code: `eg_unauth_${baseNum}`,
        nameAr: 'محاولة غير مصرحة',
        nameEn: 'Unauthorized',
        type: 'manual_transfer',
        provider: 'bank_transfer',
      })
      .expect(403);

    // E. Finance manager creates a custom channel, updates it, verifies live visibility, then deletes it
    const customCode = `eg_orange_test_${baseNum}`;
    createdChannelCodes.push(customCode);

    const createdCh = await request(app.getHttpServer())
      .post('/api/v1/admin/payment-channels')
      .set('Authorization', `Bearer ${finance.token}`)
      .send({
        countryCode: 'EG',
        code: customCode,
        nameAr: 'أورنج كاش (اختبار)',
        nameEn: 'Orange Cash (Test)',
        type: 'manual_transfer',
        provider: 'vodafone_cash',
        accountTitle: 'Sola Test Wallet',
        accountIdentifier: '01200000099',
        showOnWeb: true,
        showOnAndroid: true,
        showOnIos: false,
        sortOrder: 99,
      })
      .expect(201);

    const webAfterCreate = await request(app.getHttpServer())
      .get('/api/v1/config/countries-plans?platform=web')
      .expect(200);
    const egAfterCreate = webAfterCreate.body.countries.find(
      (c: { countryCode: string }) => c.countryCode === 'EG'
    );
    expect(
      egAfterCreate.channels.some((c: { code: string }) => c.code === customCode)
    ).toBe(true);

    // Still hidden on Android while safe mode is ON
    const androidWhileSafe = await request(app.getHttpServer())
      .get('/api/v1/config/countries-plans?platform=android')
      .expect(200);
    const egAndroidSafe = androidWhileSafe.body.countries.find(
      (c: { countryCode: string }) => c.countryCode === 'EG'
    );
    expect(
      egAndroidSafe.channels.some((c: { code: string }) => c.code === customCode)
    ).toBe(false);

    // Temporarily disable safe mode -> custom channel with showOnAndroid=true becomes visible
    try {
      await request(app.getHttpServer())
        .patch('/api/v1/admin/remote-config/play_store_review_safe_mode')
        .set('Authorization', `Bearer ${superAdmin.token}`)
        .send({ valueJson: false })
        .expect(200);

      const androidAfterDisable = await request(app.getHttpServer())
        .get('/api/v1/config/countries-plans?platform=android')
        .expect(200);
      const egAndroidOpen = androidAfterDisable.body.countries.find(
        (c: { countryCode: string }) => c.countryCode === 'EG'
      );
      expect(
        egAndroidOpen.channels.some((c: { code: string }) => c.code === customCode)
      ).toBe(true);
    } finally {
      await request(app.getHttpServer())
        .patch('/api/v1/admin/remote-config/play_store_review_safe_mode')
        .set('Authorization', `Bearer ${superAdmin.token}`)
        .send({ valueJson: true })
        .expect(200);
    }

    await request(app.getHttpServer())
      .patch(`/api/v1/admin/payment-channels/${createdCh.body.id}`)
      .set('Authorization', `Bearer ${finance.token}`)
      .send({ nameEn: 'Orange Cash Updated' })
      .expect(200);

    await request(app.getHttpServer())
      .delete(`/api/v1/admin/payment-channels/${createdCh.body.id}`)
      .set('Authorization', `Bearer ${finance.token}`)
      .expect(200);

    // F. Hybrid Regional Gateway Adapters (Paymob Egypt + MyFatoorah QA) via channelCode
    const buyer = await registerUser({
      gender: 'male',
      firstName: 'أحمد',
      countryCode: CountryCode.EG,
    });

    const paymobSession = await request(app.getHttpServer())
      .post('/api/v1/billing/web-checkout/session')
      .set('Authorization', `Bearer ${buyer.token}`)
      .send({
        countryCode: 'EG',
        tier: 'gold',
        billingCycle: 'monthly',
        channelCode: 'eg_paymob',
      })
      .expect(201);

    expect(paymobSession.body.provider).toBe('paymob');
    expect(paymobSession.body.mode).toBe('sandbox');
    expect(paymobSession.body.channelCode).toBe('eg_paymob');
    expect(paymobSession.body.checkoutUrl).toContain('gateway=paymob');

    // Invalid webhook signature -> 401
    const whPayload = JSON.stringify({
      event: 'payment.succeeded',
      externalRef: paymobSession.body.externalRef,
    });
    await request(app.getHttpServer())
      .post('/api/v1/billing/webhooks/paymob')
      .set('Content-Type', 'application/json')
      .set('x-sola-webhook-signature', '0'.repeat(64))
      .send(whPayload)
      .expect(401);

    // Valid webhook signature -> settles subscription
    const whOk = await request(app.getHttpServer())
      .post('/api/v1/billing/webhooks/paymob')
      .set('Content-Type', 'application/json')
      .set('x-sola-webhook-signature', signWebhook(whPayload))
      .send(whPayload)
      .expect(200);
    expect(whOk.body.status).toBe('succeeded');
  });

  // ===========================================================================
  // 2. INSTANT MANUAL TRANSFERS, EXIF STRIP, ANTI-DUPLICATE REF & SOCKET PUSH
  // ===========================================================================
  it('2) processes manual transfers with EXIF-stripped private receipts, anti-duplicate normalized refs, verified-female guard & live Socket.IO activation from ticket', async () => {
    const finance = await adminLogin('finance@sola.local');
    const verifiedFemale = await registerUser({
      gender: 'female',
      firstName: 'سارة',
      countryCode: CountryCode.EG,
      selfieVerified: true,
    });
    const male1 = await registerUser({
      gender: 'male',
      firstName: 'كريم',
      countryCode: CountryCode.EG,
    });
    const male2 = await registerUser({
      gender: 'male',
      firstName: 'مصطفى',
      countryCode: CountryCode.EG,
    });

    const instaChannel = await prisma.paymentChannel.findUniqueOrThrow({
      where: { code: 'eg_instapay' },
    });

    const receiptBuffer = await createJpegWithExif(200, 100, 50);
    const originalMeta = await sharp(receiptBuffer).metadata();
    expect(originalMeta.exif).toBeDefined();

    // A. Verified female blocked from paying (409 ALREADY_FREE_FOR_VERIFIED_FEMALE)
    const femaleRes = await request(app.getHttpServer())
      .post('/api/v1/billing/manual-transfers')
      .set('Authorization', `Bearer ${verifiedFemale.token}`)
      .field('channelId', instaChannel.id)
      .field('tier', 'diamond')
      .field('billingCycle', 'monthly')
      .field('referenceNumber', `FEM-${baseNum}`)
      .attach('receiptImage', receiptBuffer, {
        filename: 'receipt.jpg',
        contentType: 'image/jpeg',
      })
      .expect(409);
    expect(femaleRes.body.error).toBe('ALREADY_FREE_FOR_VERIFIED_FEMALE');

    // B. Male #1 submits InstaPay transfer with EXIF-injected receipt + openSupportTicket=true
    const uniqueRef = `INSTA-998877-${baseNum}`;
    const submitRes = await request(app.getHttpServer())
      .post('/api/v1/billing/manual-transfers')
      .set('Authorization', `Bearer ${male1.token}`)
      .field('channelId', instaChannel.id)
      .field('tier', 'gold')
      .field('billingCycle', 'monthly')
      .field('referenceNumber', uniqueRef)
      .field('senderNote', 'تم التحويل من حسابي البنكي')
      .field('openSupportTicket', 'true')
      .attach('receiptImage', receiptBuffer, {
        filename: 'instapay_receipt.jpg',
        contentType: 'image/jpeg',
      })
      .expect(201);

    expect(submitRes.body.status).toBe('pending');
    expect(submitRes.body.receiptUrl).toBeTruthy();
    expect(submitRes.body.supportTicket).toBeTruthy();
    expect(submitRes.body.supportTicket.ticketNumber).toMatch(/^SOLA-\d+$/);

    // Verify receipt stored in private bucket (direct unsigned access 403) & EXIF stripped completely
    const dbReq = await prisma.manualPaymentRequest.findUniqueOrThrow({
      where: { id: submitRes.body.id },
    });
    expect(dbReq.receiptObjectKey).toBeTruthy();

    const s3PublicBase = (process.env.S3_PUBLIC_ENDPOINT || 'http://localhost:9000').replace(
      /\/+$/,
      ''
    );
    const directRes = await fetch(
      `${s3PublicBase}/${storage.bucketPrivateMedia}/${dbReq.receiptObjectKey}`
    );
    expect(directRes.status).toBe(403);

    const signedFetch = await fetch(submitRes.body.receiptUrl as string);
    expect(signedFetch.status).toBe(200);
    const downloadedBuf = Buffer.from(await signedFetch.arrayBuffer());
    const strippedMeta = await sharp(downloadedBuf).metadata();
    expect(strippedMeta.exif).toBeUndefined();

    // C. Anti-duplicate normalized reference checks (case + space + Arabic-Indic numerals)
    const dup1 = await request(app.getHttpServer())
      .post('/api/v1/billing/manual-transfers')
      .set('Authorization', `Bearer ${male2.token}`)
      .field('channelId', instaChannel.id)
      .field('tier', 'gold')
      .field('billingCycle', 'monthly')
      .field('referenceNumber', `insta 998877 ${baseNum}`)
      .attach('receiptImage', receiptBuffer, {
        filename: 'dup1.jpg',
        contentType: 'image/jpeg',
      })
      .expect(409);
    expect(dup1.body.error).toBe('DUPLICATE_PAYMENT_REFERENCE');

    const arabicDigits = String(baseNum).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);
    const dup2 = await request(app.getHttpServer())
      .post('/api/v1/billing/manual-transfers')
      .set('Authorization', `Bearer ${male2.token}`)
      .field('channelId', instaChannel.id)
      .field('tier', 'gold')
      .field('billingCycle', 'monthly')
      .field('referenceNumber', `INSTA-٩٩٨٨٧٧-${arabicDigits}`)
      .attach('receiptImage', receiptBuffer, {
        filename: 'dup2.jpg',
        contentType: 'image/jpeg',
      })
      .expect(409);
    expect(dup2.body.error).toBe('DUPLICATE_PAYMENT_REFERENCE');

    // D. Male #1 lists own manual transfers
    const myTransfers = await request(app.getHttpServer())
      .get('/api/v1/billing/manual-transfers/me')
      .set('Authorization', `Bearer ${male1.token}`)
      .expect(200);
    expect(myTransfers.body.requests.length).toBe(1);
    expect(myTransfers.body.requests[0].id).toBe(submitRes.body.id);

    // E. Live Socket.IO sync on one-click activation from linked Support Ticket
    const male1Socket = connectSocket(male1.token);
    await waitForConnected(male1Socket);

    const subEventPromise = waitForSocketEvent<{
      effectiveTier: string;
      status: string;
      source: string;
    }>(male1Socket, 'subscription:updated');
    const msgEventPromise = waitForSocketEvent<{
      ticketId: string;
      senderType: string;
      content: string;
    }>(male1Socket, 'support:message.new');

    const ticketId: string = submitRes.body.supportTicket.id;
    const activateRes = await request(app.getHttpServer())
      .post(`/api/v1/admin/support/tickets/${ticketId}/activate-subscription`)
      .set('Authorization', `Bearer ${finance.token}`)
      .send({ reason: 'تمت المطابقة البنكية الفورية' })
      .expect(200);

    expect(activateRes.body.activated).toBe(true);
    expect(activateRes.body.mode).toBe('manual_transfer_approved');
    expect(activateRes.body.effectiveTier).toBe('gold');

    const [subEvent, msgEvent] = await Promise.all([subEventPromise, msgEventPromise]);
    expect(subEvent.effectiveTier).toBe('gold');
    expect(subEvent.source).toBe('manual_transfer');
    expect(msgEvent.ticketId).toBe(ticketId);
    expect(msgEvent.senderType).toBe('system');

    // Verify user subscription updated, linked ticket resolved & audit log recorded
    const mySub = await request(app.getHttpServer())
      .get('/api/v1/billing/subscription')
      .set('Authorization', `Bearer ${male1.token}`)
      .expect(200);
    expect(mySub.body.effectiveTier).toBe('gold');

    const ticketAfter = await request(app.getHttpServer())
      .get(`/api/v1/support/tickets/${ticketId}`)
      .set('Authorization', `Bearer ${male1.token}`)
      .expect(200);
    expect(ticketAfter.body.status).toBe('resolved');
    expect(ticketAfter.body.messages.some((m: { senderType: string }) => m.senderType === 'system')).toBe(true);

    const auditLog = await prisma.adminAuditLog.findFirst({
      where: {
        action: 'MANUAL_TRANSFER_APPROVED',
        targetId: submitRes.body.id,
      },
    });
    expect(auditLog).toBeTruthy();

    // F. Double decision on same request -> 409 ALREADY_REVIEWED
    await request(app.getHttpServer())
      .post(`/api/v1/admin/manual-transfers/${submitRes.body.id}/decision`)
      .set('Authorization', `Bearer ${finance.token}`)
      .send({ decision: 'approved' })
      .expect(409);

    // G. Rejection flow requires reviewNote
    const rejectSubmit = await request(app.getHttpServer())
      .post('/api/v1/billing/manual-transfers')
      .set('Authorization', `Bearer ${male2.token}`)
      .field('channelId', instaChannel.id)
      .field('tier', 'gold')
      .field('billingCycle', 'monthly')
      .field('referenceNumber', `REJ-${baseNum}`)
      .attach('receiptImage', receiptBuffer, {
        filename: 'rej.jpg',
        contentType: 'image/jpeg',
      })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/v1/admin/manual-transfers/${rejectSubmit.body.id}/decision`)
      .set('Authorization', `Bearer ${finance.token}`)
      .send({ decision: 'rejected' })
      .expect(400);

    const rejectedRes = await request(app.getHttpServer())
      .post(`/api/v1/admin/manual-transfers/${rejectSubmit.body.id}/decision`)
      .set('Authorization', `Bearer ${finance.token}`)
      .send({ decision: 'rejected', reviewNote: 'الإيصال غير واضح والمبلغ ناقص' })
      .expect(200);
    expect(rejectedRes.body.status).toBe('rejected');
  });

  // ===========================================================================
  // 3. DIRECT ADMIN SUBSCRIPTION GRANT & REVOKE + RBAC ENFORCEMENT
  // ===========================================================================
  it('3) allows super_admin/finance_manager to grant & revoke subscriptions with instant shortlist unlock & blocks unauthorized roles', async () => {
    const superAdmin = await adminLogin('superadmin@sola.local');
    const femaleMod = await adminLogin('mod.female@sola.local');
    const supportAgent = await adminLogin('support@sola.local');

    const male = await registerUser({
      gender: 'male',
      firstName: 'طارق',
      countryCode: CountryCode.QA,
      cityCode: CityCode.doha,
    });
    const verifiedFemale = await registerUser({
      gender: 'female',
      firstName: 'مريم',
      countryCode: CountryCode.QA,
      cityCode: CityCode.doha,
      selfieVerified: true,
    });

    // Free male blocked from weekly Diamond shortlist
    await request(app.getHttpServer())
      .get('/api/v1/discovery/shortlist')
      .set('Authorization', `Bearer ${male.token}`)
      .expect(403);

    // Female moderator & support agent forbidden from granting plans
    await request(app.getHttpServer())
      .post(`/api/v1/admin/users/${male.id}/subscription/grant`)
      .set('Authorization', `Bearer ${femaleMod.token}`)
      .send({ tier: 'diamond', durationDays: 45, reason: 'محاولة غير مصرحة' })
      .expect(403);

    await request(app.getHttpServer())
      .post(`/api/v1/admin/users/${male.id}/subscription/grant`)
      .set('Authorization', `Bearer ${supportAgent.token}`)
      .send({ tier: 'diamond', durationDays: 45, reason: 'محاولة غير مصرحة' })
      .expect(403);

    // Connect Socket.IO -> super_admin grants Diamond for 45 days
    const maleSocket = connectSocket(male.token);
    await waitForConnected(maleSocket);
    const grantEventPromise = waitForSocketEvent<{
      effectiveTier: string;
      source: string;
    }>(maleSocket, 'subscription:updated');

    const grantRes = await request(app.getHttpServer())
      .post(`/api/v1/admin/users/${male.id}/subscription/grant`)
      .set('Authorization', `Bearer ${superAdmin.token}`)
      .send({
        tier: 'diamond',
        durationDays: 45,
        reason: 'تفعيل هدية ترحيبية للعميل الموثق',
      })
      .expect(200);

    expect(grantRes.body.granted).toBe(true);
    expect(grantRes.body.effectiveTier).toBe('diamond');
    expect(grantRes.body.subscription.provider).toBe('grant');

    const grantEvent = await grantEventPromise;
    expect(grantEvent.effectiveTier).toBe('diamond');
    expect(grantEvent.source).toBe('admin_grant');

    // Immediately unlocks Diamond weekly shortlist
    await request(app.getHttpServer())
      .get('/api/v1/discovery/shortlist')
      .set('Authorization', `Bearer ${male.token}`)
      .expect(200);

    // Revoke immediately reverts male to free
    const revokeEventPromise = waitForSocketEvent<{
      effectiveTier: string;
      source: string;
    }>(maleSocket, 'subscription:updated');

    const revokeRes = await request(app.getHttpServer())
      .post(`/api/v1/admin/users/${male.id}/subscription/revoke`)
      .set('Authorization', `Bearer ${superAdmin.token}`)
      .send({ reason: 'انتهاء فترة التجربة الإدارية' })
      .expect(200);

    expect(revokeRes.body.revoked).toBe(true);
    expect(revokeRes.body.effectiveTier).toBe('free');

    const revokeEvent = await revokeEventPromise;
    expect(revokeEvent.effectiveTier).toBe('free');
    expect(revokeEvent.source).toBe('admin_revoke');

    await request(app.getHttpServer())
      .get('/api/v1/discovery/shortlist')
      .set('Authorization', `Bearer ${male.token}`)
      .expect(403);

    // Revoking on a verified female preserves her permanent free Diamond privilege
    const femaleRevoke = await request(app.getHttpServer())
      .post(`/api/v1/admin/users/${verifiedFemale.id}/subscription/revoke`)
      .set('Authorization', `Bearer ${superAdmin.token}`)
      .send({ reason: 'اختبار الحفاظ على ميزة الفتاة الموثقة' })
      .expect(200);
    expect(femaleRevoke.body.isFreeFemalePrivilege).toBe(true);
    expect(femaleRevoke.body.effectiveTier).toBe('diamond');
  });

  // ===========================================================================
  // 4. SUPPORT TICKETING, IDOR, RBAC GENDER ISOLATION, DASHBOARD & SWAGGER
  // ===========================================================================
  it('4) enforces support ticket IDOR protection, EXIF-stripped private attachments, strict role/gender RBAC, dashboard KPIs & OpenAPI coverage', async () => {
    const superAdmin = await adminLogin('superadmin@sola.local');
    const supportAgent = await adminLogin('support@sola.local');
    const finance = await adminLogin('finance@sola.local');
    const maleMod = await adminLogin('mod.male@sola.local');
    const femaleMod = await adminLogin('mod.female@sola.local');

    const ownerUser = await registerUser({
      gender: 'male',
      firstName: 'يوسف',
      countryCode: CountryCode.EG,
    });
    const intruderUser = await registerUser({
      gender: 'male',
      firstName: 'دخيل',
      countryCode: CountryCode.EG,
    });
    const femaleUser = await registerUser({
      gender: 'female',
      firstName: 'نورة',
      countryCode: CountryCode.QA,
      cityCode: CityCode.doha,
    });

    const attachmentBuf = await createJpegWithExif(40, 180, 120);

    // A. Owner opens technical ticket with EXIF-injected attachment
    const techTicketRes = await request(app.getHttpServer())
      .post('/api/v1/support/tickets')
      .set('Authorization', `Bearer ${ownerUser.token}`)
      .field('category', 'technical_issue')
      .field('subject', 'مشكلة في تحميل الإشعارات')
      .field('message', 'تظهر شاشة بيضاء عند فتح الإشعارات.')
      .attach('attachment', attachmentBuf, {
        filename: 'screenshot.jpg',
        contentType: 'image/jpeg',
      })
      .expect(201);

    const techTicketId: string = techTicketRes.body.id;
    expect(techTicketRes.body.ticketNumber).toMatch(/^SOLA-\d+$/);
    expect(techTicketRes.body.firstMessage.attachmentUrl).toBeTruthy();

    // Verify EXIF stripped on attachment
    const attResp = await fetch(techTicketRes.body.firstMessage.attachmentUrl as string);
    expect(attResp.status).toBe(200);
    const attMeta = await sharp(Buffer.from(await attResp.arrayBuffer())).metadata();
    expect(attMeta.exif).toBeUndefined();

    // B. IDOR check: Intruder cannot read or reply to ownerUser's ticket
    await request(app.getHttpServer())
      .get(`/api/v1/support/tickets/${techTicketId}`)
      .set('Authorization', `Bearer ${intruderUser.token}`)
      .expect(403);

    await request(app.getHttpServer())
      .post(`/api/v1/support/tickets/${techTicketId}/messages`)
      .set('Authorization', `Bearer ${intruderUser.token}`)
      .send({ content: 'محاولة اختراق تذكرة' })
      .expect(403);

    // C. Finance manager CANNOT access technical_issue ticket (403 FINANCE_CATEGORY_ONLY)
    const finTechDeny = await request(app.getHttpServer())
      .get(`/api/v1/admin/support/tickets/${techTicketId}`)
      .set('Authorization', `Bearer ${finance.token}`)
      .expect(403);
    expect(finTechDeny.body.error).toBe('FINANCE_CATEGORY_ONLY');

    // Finance list returns ONLY billing_activation tickets
    const finList = await request(app.getHttpServer())
      .get('/api/v1/admin/support/tickets')
      .set('Authorization', `Bearer ${finance.token}`)
      .expect(200);
    for (const item of finList.body.items) {
      expect(item.category).toBe('billing_activation');
    }

    // D. Support agent views ticket (zero phone PII exposed) & replies -> live Socket.IO event
    const supportDetails = await request(app.getHttpServer())
      .get(`/api/v1/admin/support/tickets/${techTicketId}`)
      .set('Authorization', `Bearer ${supportAgent.token}`)
      .expect(200);

    expect(supportDetails.body.userContext.id).toBe(ownerUser.id);
    expect(JSON.stringify(supportDetails.body)).not.toContain(ownerUser.phone);
    expect(supportDetails.body.userContext.phone).toBeUndefined();
    expect(supportDetails.body.userContext.phoneEncrypted).toBeUndefined();

    const ownerSocket = connectSocket(ownerUser.token);
    await waitForConnected(ownerSocket);
    const replyEventPromise = waitForSocketEvent<{
      ticketId: string;
      senderType: string;
      content: string;
    }>(ownerSocket, 'support:message.new');

    await request(app.getHttpServer())
      .post(`/api/v1/admin/support/tickets/${techTicketId}/messages`)
      .set('Authorization', `Bearer ${supportAgent.token}`)
      .send({ content: 'أهلاً يوسف، نعمل على حل مشكلة الإشعارات فوراً.' })
      .expect(201);

    const replyEvent = await replyEventPromise;
    expect(replyEvent.ticketId).toBe(techTicketId);
    expect(replyEvent.senderType).toBe('admin');

    // Support agent CANNOT trigger activate-subscription (403)
    await request(app.getHttpServer())
      .post(`/api/v1/admin/support/tickets/${techTicketId}/activate-subscription`)
      .set('Authorization', `Bearer ${supportAgent.token}`)
      .send({ tier: 'gold', durationDays: 30, reason: 'محاولة غير مصرحة' })
      .expect(403);

    // E. Gender isolation on female safety_privacy tickets
    const femaleSafetyTicket = await request(app.getHttpServer())
      .post('/api/v1/support/tickets')
      .set('Authorization', `Bearer ${femaleUser.token}`)
      .send({
        category: 'safety_privacy',
        subject: 'استفسار عن حماية صوري',
        message: 'أحتاج مساعدة من مشرفة نسائية بخصوص خصوصية حسابي.',
      })
      .expect(201);

    const femaleTicketId: string = femaleSafetyTicket.body.id;

    // Male moderator MUST be blocked with 403 FEMALE_MODERATOR_REQUIRED
    const maleModDeny = await request(app.getHttpServer())
      .get(`/api/v1/admin/support/tickets/${femaleTicketId}`)
      .set('Authorization', `Bearer ${maleMod.token}`)
      .expect(403);
    expect(maleModDeny.body.error).toBe('FEMALE_MODERATOR_REQUIRED');

    await request(app.getHttpServer())
      .post(`/api/v1/admin/support/tickets/${femaleTicketId}/messages`)
      .set('Authorization', `Bearer ${maleMod.token}`)
      .send({ content: 'محاولة رد غير مصرحة' })
      .expect(403);

    const maleModList = await request(app.getHttpServer())
      .get('/api/v1/admin/support/tickets')
      .set('Authorization', `Bearer ${maleMod.token}`)
      .expect(200);
    expect(
      maleModList.body.items.some((t: { id: string }) => t.id === femaleTicketId)
    ).toBe(false);

    // Female moderator accesses and replies cleanly
    await request(app.getHttpServer())
      .get(`/api/v1/admin/support/tickets/${femaleTicketId}`)
      .set('Authorization', `Bearer ${femaleMod.token}`)
      .expect(200);

    await request(app.getHttpServer())
      .post(`/api/v1/admin/support/tickets/${femaleTicketId}/messages`)
      .set('Authorization', `Bearer ${femaleMod.token}`)
      .send({ content: 'أهلاً بكِ نورة، أنا معكِ لمراجعة إعدادات الخصوصية بالكامل.' })
      .expect(201);

    // F. Closing ticket blocks subsequent user replies with 409 TICKET_CLOSED
    await request(app.getHttpServer())
      .patch(`/api/v1/admin/support/tickets/${techTicketId}/status`)
      .set('Authorization', `Bearer ${supportAgent.token}`)
      .send({ status: 'closed' })
      .expect(200);

    const closedReply = await request(app.getHttpServer())
      .post(`/api/v1/support/tickets/${techTicketId}/messages`)
      .set('Authorization', `Bearer ${ownerUser.token}`)
      .send({ content: 'رد بعد الإغلاق' })
      .expect(409);
    expect(closedReply.body.error).toBe('TICKET_CLOSED');

    // G. Dashboard overview exposes pendingManualTransfers & openSupportTickets per role
    const [superDash, finDash, supportDash] = await Promise.all([
      request(app.getHttpServer())
        .get('/api/v1/admin/dashboard/overview')
        .set('Authorization', `Bearer ${superAdmin.token}`)
        .expect(200),
      request(app.getHttpServer())
        .get('/api/v1/admin/dashboard/overview')
        .set('Authorization', `Bearer ${finance.token}`)
        .expect(200),
      request(app.getHttpServer())
        .get('/api/v1/admin/dashboard/overview')
        .set('Authorization', `Bearer ${supportAgent.token}`)
        .expect(200),
    ]);

    expect(typeof superDash.body.finance.pendingManualTransfers).toBe('number');
    expect(typeof superDash.body.safety.openSupportTickets).toBe('number');
    expect(typeof superDash.body.support.openSupportTickets).toBe('number');
    expect(typeof finDash.body.finance.pendingManualTransfers).toBe('number');
    expect(supportDash.body.finance).toBeNull();
    expect(supportDash.body.support.openSupportTickets).toBeGreaterThanOrEqual(1);

    // H. Swagger OpenAPI document contains all Phase 8A routes
    const swaggerRes = await request(app.getHttpServer()).get('/api/docs-json').expect(200);
    const paths = Object.keys(swaggerRes.body.paths ?? {});
    const expectedPaths = [
      '/api/v1/config/countries-plans',
      '/api/v1/billing/manual-transfers',
      '/api/v1/billing/manual-transfers/me',
      '/api/v1/admin/payment-channels',
      '/api/v1/admin/payment-channels/{id}',
      '/api/v1/admin/manual-transfers',
      '/api/v1/admin/manual-transfers/{requestId}/decision',
      '/api/v1/admin/users/{userId}/subscription/grant',
      '/api/v1/admin/users/{userId}/subscription/revoke',
      '/api/v1/support/tickets',
      '/api/v1/support/tickets/{ticketId}',
      '/api/v1/support/tickets/{ticketId}/messages',
      '/api/v1/admin/support/tickets',
      '/api/v1/admin/support/tickets/{ticketId}',
      '/api/v1/admin/support/tickets/{ticketId}/messages',
      '/api/v1/admin/support/tickets/{ticketId}/status',
      '/api/v1/admin/support/tickets/{ticketId}/activate-subscription',
    ];
    for (const p of expectedPaths) {
      expect(paths).toContain(p);
    }
  });
});
