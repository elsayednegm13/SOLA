import 'dotenv/config';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { CityCode, FlaggedContentSource, PrayerLevelCode } from '@prisma/client';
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

function waitForSocketEvent<T = unknown>(
  socket: Socket,
  event: string,
  timeoutMs = 5000
): Promise<T> {
  if (!socket) {
    return Promise.reject(new Error(`Socket is not initialized when waiting for "${event}"`));
  }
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
  if (!socket) {
    return Promise.reject(new Error(`Socket is not initialized when emitting "${event}"`));
  }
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

describe('Sola Phase 4: Realtime Chat (Socket.IO), Blurred Media, Daily Question & Family Step (E2E)', () => {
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
  const activeSockets: Socket[] = [];

  async function createJpegWithExif(): Promise<Buffer> {
    return sharp({
      create: {
        width: 360,
        height: 360,
        channels: 3,
        background: { r: 42, g: 130, b: 195 },
      },
    })
      .jpeg({ quality: 90 })
      .withExif({
        IFD0: {
          Make: 'SolaTestCamera',
          Model: 'SecretPhone16',
          ImageDescription: 'SensitiveLocationMetadata',
        },
      })
      .toBuffer();
  }

  function connectSocket(token?: string): Socket {
    const socket = io(`${baseWsUrl}/ws`, {
      transports: ['websocket'],
      reconnection: false,
      ...(token ? { auth: { token } } : {}),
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
      socket.once('connect', onConnect);
      socket.once('connect_error', onError);
    });
  }

  async function waitForConnectError(socket: Socket, timeoutMs = 5000): Promise<Error> {
    return new Promise<Error>((resolve, reject) => {
      const timer = setTimeout(() => {
        cleanup();
        reject(new Error('Expected connect_error but timed out'));
      }, timeoutMs);
      const onConnect = () => {
        cleanup();
        reject(new Error('Expected connection rejection but socket connected'));
      };
      const onError = (err: Error) => {
        cleanup();
        resolve(err);
      };
      const cleanup = () => {
        clearTimeout(timer);
        socket.off('connect', onConnect);
        socket.off('connect_error', onError);
      };
      socket.once('connect', onConnect);
      socket.once('connect_error', onError);
    });
  }

  async function createUser(opts: {
    gender: 'male' | 'female';
    firstName: string;
    selfieVerified?: boolean;
    configureWali?: { name: string; phone: string };
    uploadPhoto?: boolean;
  }): Promise<TestUserHandle> {
    seq += 1;
    const phone = `8${String((baseNum + seq * 23) % 10000000).padStart(7, '0')}`;
    const deviceId = `e2e-p4-dev-${baseNum}-${seq}`;
    const ip = `10.40.${Math.floor(seq / 200)}.${(seq % 200) + 1}`;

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

      const selfieBuf = await createJpegWithExif();
      await request(app.getHttpServer())
        .post('/api/v1/verification/selfie/submit')
        .set('Authorization', `Bearer ${token}`)
        .field('sessionToken', sessionRes.body.sessionToken)
        .attach('selfieImage', selfieBuf, { filename: 'selfie.jpg', contentType: 'image/jpeg' })
        .expect(200);
    }

    if (opts.configureWali) {
      await request(app.getHttpServer())
        .patch('/api/v1/me/privacy')
        .set('Authorization', `Bearer ${token}`)
        .send({
          waliMode: true,
          waliName: opts.configureWali.name,
          waliPhone: opts.configureWali.phone,
        })
        .expect(200);
    }

    if (opts.uploadPhoto) {
      const photoBuf = await createJpegWithExif();
      await request(app.getHttpServer())
        .post('/api/v1/me/photos')
        .set('Authorization', `Bearer ${token}`)
        .attach('file', photoBuf, { filename: 'profile.jpg', contentType: 'image/jpeg' })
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

    // Bind real ephemeral loopback port so socket.io-client connects to live Socket.IO gateway
    await app.listen(0, '127.0.0.1');
    const addr = app.getHttpServer().address() as AddressInfo;
    baseWsUrl = `http://127.0.0.1:${addr.port}`;

    prisma = app.get(PrismaService);
    redis = app.get(RedisService);
    storage = app.get(StorageService);
    cryptoService = app.get(CryptoService);
  });

  afterAll(async () => {
    // 1. Disconnect every Socket.IO client before closing server
    for (const socket of activeSockets) {
      try {
        socket.removeAllListeners();
        socket.disconnect();
      } catch {
        // ignore
      }
    }

    // 2. Delete uploaded MinIO objects (user photos, KYC selfies, chat images)
    if (createdUserIds.length > 0) {
      const [photos, kycs, chatMediaMsgs] = await Promise.all([
        prisma.userPhoto.findMany({
          where: { userId: { in: createdUserIds } },
          select: { originalObjectKey: true, blurredObjectKey: true },
        }),
        prisma.verificationRequest.findMany({
          where: { userId: { in: createdUserIds } },
          select: { selfieObjectKey: true, frontObjectKey: true, backObjectKey: true },
        }),
        prisma.message.findMany({
          where: { senderId: { in: createdUserIds }, mediaOriginalKey: { not: null } },
          select: { mediaOriginalKey: true, mediaBlurredKey: true },
        }),
      ]);

      await Promise.all([
        ...photos.flatMap((p) => [
          storage.deleteObject(storage.bucketPrivateMedia, p.originalObjectKey),
          storage.deleteObject(storage.bucketPublicBlurred, p.blurredObjectKey),
        ]),
        ...kycs.flatMap((k) => [
          ...(k.selfieObjectKey
            ? [storage.deleteObject(storage.bucketKycEncrypted, k.selfieObjectKey)]
            : []),
          ...(k.frontObjectKey
            ? [storage.deleteObject(storage.bucketKycEncrypted, k.frontObjectKey)]
            : []),
          ...(k.backObjectKey
            ? [storage.deleteObject(storage.bucketKycEncrypted, k.backObjectKey)]
            : []),
        ]),
        ...chatMediaMsgs.flatMap((m) => [
          ...(m.mediaOriginalKey
            ? [storage.deleteObject(storage.bucketPrivateMedia, m.mediaOriginalKey)]
            : []),
          ...(m.mediaBlurredKey
            ? [storage.deleteObject(storage.bucketPublicBlurred, m.mediaBlurredKey)]
            : []),
        ]),
      ]);

      await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
    }

    // 3. Clean up Redis OTP rate-limit keys
    for (const phone of createdPhones) {
      const hash = cryptoService.hmacHash(`+974${phone}`);
      await redis.del(`otp:code:${hash}`);
      await redis.del(`otp:attempts:${hash}`);
      await redis.del(`rl:otp:phone:${hash}`);
    }

    await app.close();
  });

  // Shared state across ordered end-to-end lifecycle tests
  let male!: TestUserHandle;
  let female!: TestUserHandle;
  let intruder!: TestUserHandle;
  let conversationId = '';
  let maleSocket!: Socket;
  let femaleSocket!: Socket;
  let intruderSocket!: Socket;

  it('1. Enforces icebreaker stage gate (409) & live selfie gate (403) before messaging', async () => {
    male = await createUser({
      gender: 'male',
      firstName: 'عمر',
      selfieVerified: false,
      uploadPhoto: true,
    });
    female = await createUser({
      gender: 'female',
      firstName: 'سارة',
      selfieVerified: true,
      configureWali: { name: 'أبو سارة', phone: '+97455998877' },
      uploadPhoto: true,
    });
    intruder = await createUser({
      gender: 'male',
      firstName: 'دخيل',
      selfieVerified: true,
    });

    // Connect female early to verify live `request:incoming` & `icebreaker:revealed` events
    femaleSocket = connectSocket(female.token);
    await waitForConnected(femaleSocket);

    const incomingEventPromise = waitForSocketEvent<{ requestId: string; senderId: string }>(
      femaleSocket,
      'request:incoming'
    );

    const likeRes = await request(app.getHttpServer())
      .post('/api/v1/discovery/like')
      .set('Authorization', `Bearer ${male.token}`)
      .send({
        targetUserId: female.id,
        introSentence: 'السلام عليكم، أتمنى التعارف الجاد للزواج وفق القيم الإسلامية.',
      })
      .expect(201);

    const incomingEvent = await incomingEventPromise;
    expect(incomingEvent.requestId).toBe(likeRes.body.requestId);
    expect(incomingEvent.senderId).toBe(male.id);

    const qRes = await request(app.getHttpServer())
      .get('/api/v1/icebreaker/questions')
      .set('Authorization', `Bearer ${female.token}`)
      .expect(200);

    const acceptRes = await request(app.getHttpServer())
      .post(`/api/v1/requests/${likeRes.body.requestId}/accept`)
      .set('Authorization', `Bearer ${female.token}`)
      .send({ selectedQuestionId: qRes.body.questions[0].id })
      .expect(200);

    conversationId = acceptRes.body.conversationId;
    expect(acceptRes.body.stage).toBe('icebreaker');

    // Attempt to send message while still in icebreaker stage -> 409 ICEBREAKER_NOT_COMPLETED
    const earlyMsgRes = await request(app.getHttpServer())
      .post(`/api/v1/conversations/${conversationId}/messages`)
      .set('Authorization', `Bearer ${female.token}`)
      .send({ text: 'مرحباً قبل إكمال سؤال البداية' })
      .expect(409);

    expect(earlyMsgRes.body.error).toBe('ICEBREAKER_NOT_COMPLETED');

    // Both answer Starter Vault -> opens chat & emits icebreaker:revealed
    await request(app.getHttpServer())
      .post(`/api/v1/conversations/${conversationId}/icebreaker/answer`)
      .set('Authorization', `Bearer ${female.token}`)
      .send({ answer: 'أقدّر الاحترام والهدوء والتواصل الصادق في بناء الأسرة.' })
      .expect(200);

    const revealedPromise = waitForSocketEvent<{ conversationId: string; stage: string }>(
      femaleSocket,
      'icebreaker:revealed'
    );

    await request(app.getHttpServer())
      .post(`/api/v1/conversations/${conversationId}/icebreaker/answer`)
      .set('Authorization', `Bearer ${male.token}`)
      .send({ answer: 'السكينة والتفاهم المتبادل والمودة أساس البيت المستقر.' })
      .expect(200);

    const revealedEvent = await revealedPromise;
    expect(revealedEvent.conversationId).toBe(conversationId);
    expect(revealedEvent.stage).toBe('chat');

    // Now chat is open, but male is NOT selfie-verified -> 403 SELFIE_VERIFICATION_REQUIRED
    const unverifiedText = await request(app.getHttpServer())
      .post(`/api/v1/conversations/${conversationId}/messages`)
      .set('Authorization', `Bearer ${male.token}`)
      .send({ text: 'السلام عليكم ورحمة الله وبركاته' })
      .expect(403);
    expect(unverifiedText.body.error).toBe('SELFIE_VERIFICATION_REQUIRED');

    const unverifiedSerious = await request(app.getHttpServer())
      .post(`/api/v1/conversations/${conversationId}/seriousness/confirm`)
      .set('Authorization', `Bearer ${male.token}`)
      .expect(403);
    expect(unverifiedSerious.body.error).toBe('SELFIE_VERIFICATION_REQUIRED');

    // Verify male with live selfie now
    maleSocket = connectSocket(male.token);
    await waitForConnected(maleSocket);

    const verifEventPromise = waitForSocketEvent<{ type: string; selfieVerified: boolean }>(
      maleSocket,
      'verification:updated'
    );

    const sessionRes = await request(app.getHttpServer())
      .post('/api/v1/verification/selfie/session')
      .set('Authorization', `Bearer ${male.token}`)
      .expect(200);

    const selfieBuf = await createJpegWithExif();
    await request(app.getHttpServer())
      .post('/api/v1/verification/selfie/submit')
      .set('Authorization', `Bearer ${male.token}`)
      .field('sessionToken', sessionRes.body.sessionToken)
      .attach('selfieImage', selfieBuf, { filename: 'male-selfie.jpg', contentType: 'image/jpeg' })
      .expect(200);

    const verifEvent = await verifEventPromise;
    expect(verifEvent.type).toBe('live_selfie');
    expect(verifEvent.selfieVerified).toBe(true);
  });

  it('2. Enforces Socket.IO auth & room isolation, Arabic filter, live chat, daily question & read receipts', async () => {
    // Reject missing token
    const anonSocket = connectSocket();
    const anonErr = await waitForConnectError(anonSocket);
    expect(anonErr.message).toBe('UNAUTHORIZED');

    // Reject Admin JWT on user Socket.IO gateway
    const adminPassword = process.env.SEED_ADMIN_PASSWORD || 'SolaAdminDev!2026';
    const adminLogin = await request(app.getHttpServer())
      .post('/api/v1/admin/auth/login')
      .send({ email: 'superadmin@sola.local', password: adminPassword })
      .expect(200);

    const adminSocket = connectSocket(adminLogin.body.adminAccessToken);
    expect(adminLogin.body.adminAccessToken).toBeTruthy();
    const adminErr = await waitForConnectError(adminSocket);
    expect(adminErr.message).toBe('UNAUTHORIZED');

    // Third-party intruder connects with valid User JWT, but chat:join MUST return FORBIDDEN
    intruderSocket = connectSocket(intruder.token);
    await waitForConnected(intruderSocket);

    const intruderJoin = await emitWithAck<{ ok: boolean; error?: string }>(
      intruderSocket,
      'chat:join',
      { conversationId }
    );
    expect(intruderJoin.ok).toBe(false);
    expect(intruderJoin.error).toBe('FORBIDDEN');

    // Male and female join their authorized conversation room
    const maleJoin = await emitWithAck<{ ok: boolean }>(maleSocket, 'chat:join', { conversationId });
    const femaleJoin = await emitWithAck<{ ok: boolean }>(femaleSocket, 'chat:join', {
      conversationId,
    });
    expect(maleJoin.ok).toBe(true);
    expect(femaleJoin.ok).toBe(true);

    // Typing indicator reaches partner only
    const typingPromise = waitForSocketEvent<{
      conversationId: string;
      userId: string;
      isTyping: boolean;
    }>(femaleSocket, 'chat:typing');

    const typingAck = await emitWithAck<{ ok: boolean }>(maleSocket, 'chat:typing', {
      conversationId,
      isTyping: true,
    });
    expect(typingAck.ok).toBe(true);
    const typingEvt = await typingPromise;
    expect(typingEvt).toEqual({ conversationId, userId: male.id, isTyping: true });

    // Arabic content filter blocks phone numbers & external apps (Telegram) with 422
    const phoneBlocked = await request(app.getHttpServer())
      .post(`/api/v1/conversations/${conversationId}/messages`)
      .set('Authorization', `Bearer ${male.token}`)
      .send({ text: 'تواصلي معي على 0551234567' })
      .expect(422);
    expect(phoneBlocked.body.error).toBe('CONTENT_POLICY_VIOLATION');

    const telegramBlocked = await request(app.getHttpServer())
      .post(`/api/v1/conversations/${conversationId}/messages`)
      .set('Authorization', `Bearer ${male.token}`)
      .send({ text: 'أرسلي حسابك على تليجرام' })
      .expect(422);
    expect(telegramBlocked.body.error).toBe('CONTENT_POLICY_VIOLATION');

    // Intruder listener to confirm zero room leakage
    let intruderLeaked = false;
    intruderSocket.on('chat:message.new', () => {
      intruderLeaked = true;
    });

    // Male sends clean message -> female receives live chat:message.new
    const msg1EventPromise = waitForSocketEvent<{
      conversationId: string;
      message: { id: string; content: string; isDailyAnswer: boolean };
    }>(femaleSocket, 'chat:message.new');

    const msg1Res = await request(app.getHttpServer())
      .post(`/api/v1/conversations/${conversationId}/messages`)
      .set('Authorization', `Bearer ${male.token}`)
      .send({ text: 'السلام عليكم، سعيد جداً بهذا التوافق المميز.' })
      .expect(201);

    const msg1Evt = await msg1EventPromise;
    expect(msg1Evt.conversationId).toBe(conversationId);
    expect(msg1Evt.message.id).toBe(msg1Res.body.message.id);
    expect(msg1Evt.message.content).toBe('السلام عليكم، سعيد جداً بهذا التوافق المميز.');

    // Male also submits an answer to the active daily question
    const msg2EventPromise = waitForSocketEvent<{
      message: { id: string; isDailyAnswer: boolean };
    }>(femaleSocket, 'chat:message.new');

    await request(app.getHttpServer())
      .post(`/api/v1/conversations/${conversationId}/messages`)
      .set('Authorization', `Bearer ${male.token}`)
      .send({
        text: 'أحب التخطيط المالي المتوازن ومشاركة القرارات الأسرية بهدوء.',
        isDailyAnswer: true,
      })
      .expect(201);

    const msg2Evt = await msg2EventPromise;
    expect(msg2Evt.message.isDailyAnswer).toBe(true);
    expect(intruderLeaked).toBe(false);

    // Female lists conversations: unreadCount === 2, waliModeActive === true, blurred/clear via PhotoAccessService
    const convListBefore = await request(app.getHttpServer())
      .get('/api/v1/conversations?filter=chat')
      .set('Authorization', `Bearer ${female.token}`)
      .expect(200);

    const targetConv = convListBefore.body.conversations.find(
      (c: { conversationId: string }) => c.conversationId === conversationId
    );
    expect(targetConv).toBeDefined();
    expect(targetConv.unreadCount).toBe(2);
    expect(targetConv.waliModeActive).toBe(true);
    expect(targetConv.dailyQuestionPending).toBe(true);

    // Verify cursor pagination & daily question status
    const page1 = await request(app.getHttpServer())
      .get(`/api/v1/conversations/${conversationId}/messages?limit=2`)
      .set('Authorization', `Bearer ${female.token}`)
      .expect(200);

    expect(page1.body.messages.length).toBe(2);
    expect(page1.body.hasMore).toBe(true);
    expect(page1.body.nextCursor).toBeTruthy();
    expect(page1.body.dailyQuestion.index).toBe(0);
    expect(page1.body.dailyQuestion.partnerAnswered).toBe(true);
    expect(page1.body.dailyQuestion.myAnswered).toBe(false);

    const page2 = await request(app.getHttpServer())
      .get(
        `/api/v1/conversations/${conversationId}/messages?limit=2&cursor=${page1.body.nextCursor}`
      )
      .set('Authorization', `Bearer ${female.token}`)
      .expect(200);
    expect(page2.body.messages.length).toBeGreaterThan(0);

    // Female answers daily question -> rotates dailyQuestionIndex to 1
    const femaleDailyRes = await request(app.getHttpServer())
      .post(`/api/v1/conversations/${conversationId}/messages`)
      .set('Authorization', `Bearer ${female.token}`)
      .send({
        text: 'أتفق معك تماماً، الشورى والوضوح يصنعان طمأنينة في البيت.',
        isDailyAnswer: true,
      })
      .expect(201);
    expect(femaleDailyRes.body.dailyQuestionRotated).toBe(true);

    const afterDaily = await request(app.getHttpServer())
      .get(`/api/v1/conversations/${conversationId}/messages`)
      .set('Authorization', `Bearer ${female.token}`)
      .expect(200);
    expect(afterDaily.body.dailyQuestion.index).toBe(1);
    expect(afterDaily.body.dailyQuestion.myAnswered).toBe(false);
    expect(afterDaily.body.dailyQuestion.partnerAnswered).toBe(false);

    // Female marks conversation as read -> male receives live chat:message.read & unreadCount becomes 0
    const readEvtPromise = waitForSocketEvent<{
      conversationId: string;
      readerId: string;
      updatedCount: number;
    }>(maleSocket, 'chat:message.read');

    const readRes = await request(app.getHttpServer())
      .post(`/api/v1/conversations/${conversationId}/read`)
      .set('Authorization', `Bearer ${female.token}`)
      .expect(200);
    expect(readRes.body.updatedCount).toBe(2);

    const readEvt = await readEvtPromise;
    expect(readEvt.conversationId).toBe(conversationId);
    expect(readEvt.readerId).toBe(female.id);
    expect(readEvt.updatedCount).toBe(2);

    const convListAfter = await request(app.getHttpServer())
      .get('/api/v1/conversations')
      .set('Authorization', `Bearer ${female.token}`)
      .expect(200);
    const updatedConv = convListAfter.body.conversations.find(
      (c: { conversationId: string }) => c.conversationId === conversationId
    );
    expect(updatedConv.unreadCount).toBe(0);
  });

  it('3. Sends server-blurred EXIF-stripped chat image, masks original until receiver explicitly reveals', async () => {
    const exifJpeg = await createJpegWithExif();
    const rawMeta = await sharp(exifJpeg).metadata();
    expect(rawMeta.exif).toBeDefined();

    const wsImgPromise = waitForSocketEvent<{
      conversationId: string;
      message: {
        id: string;
        hasMedia: boolean;
        mediaRevealed: boolean;
        mediaBlurredUrl: string | null;
        mediaOriginalUrl: string | null;
        mediaOriginalKey?: string;
      };
    }>(femaleSocket, 'chat:message.new');

    const uploadRes = await request(app.getHttpServer())
      .post(`/api/v1/conversations/${conversationId}/messages/image`)
      .set('Authorization', `Bearer ${male.token}`)
      .attach('image', exifJpeg, { filename: 'exif-chat.jpg', contentType: 'image/jpeg' })
      .expect(201);

    const imageMsgId: string = uploadRes.body.message.id;
    expect(uploadRes.body.message.mediaBlurredUrl).toContain(storage.bucketPublicBlurred);

    // 1. WebSocket payload MUST NOT leak mediaOriginalUrl or mediaOriginalKey
    const wsImgEvt = await wsImgPromise;
    expect(wsImgEvt.message.id).toBe(imageMsgId);
    expect(wsImgEvt.message.hasMedia).toBe(true);
    expect(wsImgEvt.message.mediaRevealed).toBe(false);
    expect(wsImgEvt.message.mediaBlurredUrl).toContain(storage.bucketPublicBlurred);
    expect(wsImgEvt.message.mediaOriginalUrl).toBeNull();
    expect(wsImgEvt.message.mediaOriginalKey).toBeUndefined();

    // 2. Receiver GET /messages MUST return blurred URL only and mediaOriginalUrl: null
    const receiverMsgsBefore = await request(app.getHttpServer())
      .get(`/api/v1/conversations/${conversationId}/messages`)
      .set('Authorization', `Bearer ${female.token}`)
      .expect(200);

    const imgRowBefore = receiverMsgsBefore.body.messages.find(
      (m: { id: string }) => m.id === imageMsgId
    );
    expect(imgRowBefore).toBeDefined();
    expect(imgRowBefore.mediaBlurredUrl).toContain(storage.bucketPublicBlurred);
    expect(imgRowBefore.mediaOriginalUrl).toBeNull();
    expect(imgRowBefore.mediaOriginalKey).toBeUndefined();

    // Verify public blurred URL is downloadable (200)
    const blurredResp = await fetch(imgRowBefore.mediaBlurredUrl);
    expect(blurredResp.status).toBe(200);

    // 3. Sender cannot self-reveal their own sent photo
    const selfReveal = await request(app.getHttpServer())
      .post(`/api/v1/conversations/${conversationId}/messages/${imageMsgId}/reveal`)
      .set('Authorization', `Bearer ${male.token}`)
      .expect(400);
    expect(selfReveal.body.error).toBe('ONLY_RECEIVER_CAN_REVEAL');

    // 4. Receiver explicitly reveals -> gets short-lived Signed URL & male gets chat:image.revealed
    const revealedEvtPromise = waitForSocketEvent<{
      conversationId: string;
      messageId: string;
      mediaRevealed: boolean;
      mediaOriginalUrl: string;
    }>(maleSocket, 'chat:image.revealed');

    const revealRes = await request(app.getHttpServer())
      .post(`/api/v1/conversations/${conversationId}/messages/${imageMsgId}/reveal`)
      .set('Authorization', `Bearer ${female.token}`)
      .expect(200);

    expect(revealRes.body.mediaRevealed).toBe(true);
    expect(revealRes.body.mediaOriginalUrl).toContain(storage.bucketPrivateMedia);

    const revealedEvt = await revealedEvtPromise;
    expect(revealedEvt.messageId).toBe(imageMsgId);
    expect(revealedEvt.mediaRevealed).toBe(true);

    // 5. Signed URL fetches 200 from MinIO and EXIF is completely stripped!
    const origResp = await fetch(revealRes.body.mediaOriginalUrl);
    expect(origResp.status).toBe(200);
    const origBuf = Buffer.from(await origResp.arrayBuffer());
    const cleanMeta = await sharp(origBuf).metadata();
    expect(cleanMeta.exif).toBeUndefined();
  });

  it('4. Handles concurrent seriousness confirmation (Promise.all) & enforces zero-leak Wali reveal', async () => {
    // Before confirmation: GET /family-step MUST reject with 409
    const earlyFamily = await request(app.getHttpServer())
      .get(`/api/v1/conversations/${conversationId}/family-step`)
      .set('Authorization', `Bearer ${male.token}`)
      .expect(409);
    expect(earlyFamily.body.error).toBe('SERIOUSNESS_NOT_CONFIRMED');

    // Simultaneous confirmation from male & female (FOR UPDATE row lock test)
    const [maleConfirm, femaleConfirm] = await Promise.all([
      request(app.getHttpServer())
        .post(`/api/v1/conversations/${conversationId}/seriousness/confirm`)
        .set('Authorization', `Bearer ${male.token}`)
        .expect(200),
      request(app.getHttpServer())
        .post(`/api/v1/conversations/${conversationId}/seriousness/confirm`)
        .set('Authorization', `Bearer ${female.token}`)
        .expect(200),
    ]);

    expect([maleConfirm.body.stage, femaleConfirm.body.stage]).toContain('serious_confirmed');

    const dbConv = await prisma.conversation.findUnique({ where: { id: conversationId } });
    expect(dbConv?.stage).toBe('serious_confirmed');
    expect(dbConv?.maleSeriousConfirmed).toBe(true);
    expect(dbConv?.femaleSeriousConfirmed).toBe(true);
    expect(dbConv?.seriousConfirmedAt).not.toBeNull();
    expect(dbConv?.familyStepUnlockedAt).not.toBeNull();

    // Confirm EXACTLY ONE system message was inserted for unlocking Family Step (zero concurrency duplicate)
    const unlockSystemMsgs = await prisma.message.findMany({
      where: {
        conversationId,
        senderType: 'system',
        content: { contains: 'خطوة الأهل' },
      },
    });
    expect(unlockSystemMsgs.length).toBe(1);

    // ZERO-LEAK WALI CHECK: Before female explicitly shares, male sees waliContact: null
    const maleFamilyBefore = await request(app.getHttpServer())
      .get(`/api/v1/conversations/${conversationId}/family-step`)
      .set('Authorization', `Bearer ${male.token}`)
      .expect(200);

    expect(maleFamilyBefore.body.familyStepUnlocked).toBe(true);
    expect(maleFamilyBefore.body.waliModeEnabled).toBe(true);
    expect(maleFamilyBefore.body.waliContactShared).toBe(false);
    expect(maleFamilyBefore.body.waliContact).toBeNull();
    expect(JSON.stringify(maleFamilyBefore.body)).not.toContain('55998877');
    expect(JSON.stringify(maleFamilyBefore.body)).not.toContain('أبو سارة');

    // Male attempting to share Wali contact -> 403 ONLY_FEMALE_CAN_SHARE_WALI
    const maleShareAttempt = await request(app.getHttpServer())
      .post(`/api/v1/conversations/${conversationId}/wali-contact/share`)
      .set('Authorization', `Bearer ${male.token}`)
      .expect(403);
    expect(maleShareAttempt.body.error).toBe('ONLY_FEMALE_CAN_SHARE_WALI');

    // Female previews her own Wali contact before sharing
    const femaleFamilyBefore = await request(app.getHttpServer())
      .get(`/api/v1/conversations/${conversationId}/family-step`)
      .set('Authorization', `Bearer ${female.token}`)
      .expect(200);
    expect(femaleFamilyBefore.body.waliContactShared).toBe(false);
    expect(femaleFamilyBefore.body.waliPreview).toEqual({
      name: 'أبو سارة',
      phone: '+97455998877',
    });

    // Female grants explicit consent -> male receives live family_step:unlocked (without raw phone in WS)
    const familyUnlockedPromise = waitForSocketEvent<{
      conversationId: string;
      waliContactShared: boolean;
    }>(maleSocket, 'family_step:unlocked');

    const shareRes = await request(app.getHttpServer())
      .post(`/api/v1/conversations/${conversationId}/wali-contact/share`)
      .set('Authorization', `Bearer ${female.token}`)
      .expect(200);
    expect(shareRes.body.waliContactShared).toBe(true);

    const familyUnlockedEvt = await familyUnlockedPromise;
    expect(familyUnlockedEvt.conversationId).toBe(conversationId);
    expect(familyUnlockedEvt.waliContactShared).toBe(true);
    expect(JSON.stringify(familyUnlockedEvt)).not.toContain('55998877');

    // Now male fetches GET /family-step over HTTPS and receives decrypted Wali details
    const maleFamilyAfter = await request(app.getHttpServer())
      .get(`/api/v1/conversations/${conversationId}/family-step`)
      .set('Authorization', `Bearer ${male.token}`)
      .expect(200);

    expect(maleFamilyAfter.body.waliContactShared).toBe(true);
    expect(maleFamilyAfter.body.waliContact).toEqual({
      name: 'أبو سارة',
      phone: '+97455998877',
    });
  });

  it('5. Enforces confidential behavior rating, screenshot alert + log & respectful conversation close', async () => {
    // Male cannot submit behavior rating -> 403 FEMALE_ONLY_RATING
    const maleRateAttempt = await request(app.getHttpServer())
      .post(`/api/v1/conversations/${conversationId}/behavior-rating`)
      .set('Authorization', `Bearer ${male.token}`)
      .send({ stars: 5 })
      .expect(403);
    expect(maleRateAttempt.body.error).toBe('FEMALE_ONLY_RATING');

    const maleBefore = await prisma.user.findUniqueOrThrow({
      where: { id: male.id },
      select: { seriousnessScore: true },
    });

    // Female submits 5-star confidential rating -> boosts male seriousnessScore by +3
    const rateRes = await request(app.getHttpServer())
      .post(`/api/v1/conversations/${conversationId}/behavior-rating`)
      .set('Authorization', `Bearer ${female.token}`)
      .send({ stars: 5 })
      .expect(200);
    expect(rateRes.body.rated).toBe(true);

    const maleAfterRate = await prisma.user.findUniqueOrThrow({
      where: { id: male.id },
      select: { seriousnessScore: true },
    });
    expect(maleAfterRate.seriousnessScore).toBe(Math.min(100, maleBefore.seriousnessScore + 3));

    // Duplicate rating rejected with 409 ALREADY_RATED
    const dupRate = await request(app.getHttpServer())
      .post(`/api/v1/conversations/${conversationId}/behavior-rating`)
      .set('Authorization', `Bearer ${female.token}`)
      .send({ stars: 4 })
      .expect(409);
    expect(dupRate.body.error).toBe('ALREADY_RATED');

    // Screenshot event -> logs in FlaggedContentLog, deducts -3, emits live safety:screenshot.alert to female
    const alertEvtPromise = waitForSocketEvent<{
      conversationId: string;
      detectedUserId: string;
    }>(femaleSocket, 'safety:screenshot.alert');

    const screenshotRes = await request(app.getHttpServer())
      .post(`/api/v1/conversations/${conversationId}/screenshot-event`)
      .set('Authorization', `Bearer ${male.token}`)
      .expect(200);

    expect(screenshotRes.body.recorded).toBe(true);
    expect(screenshotRes.body.seriousnessScore).toBe(
      Math.max(0, maleAfterRate.seriousnessScore - 3)
    );

    const alertEvt = await alertEvtPromise;
    expect(alertEvt.conversationId).toBe(conversationId);
    expect(alertEvt.detectedUserId).toBe(male.id);

    const flaggedLog = await prisma.flaggedContentLog.findFirst({
      where: {
        userId: male.id,
        source: FlaggedContentSource.chat,
        matchedRule: 'SCREENSHOT_ATTEMPT',
      },
    });
    expect(flaggedLog).not.toBeNull();

    // Respectfully close conversation -> emits chat:closed and blocks subsequent messages (409)
    const closedEvtPromise = waitForSocketEvent<{ conversationId: string; stage: string }>(
      maleSocket,
      'chat:closed'
    );

    const closeRes = await request(app.getHttpServer())
      .post(`/api/v1/conversations/${conversationId}/close`)
      .set('Authorization', `Bearer ${female.token}`)
      .expect(200);
    expect(closeRes.body.stage).toBe('closed');

    const closedEvt = await closedEvtPromise;
    expect(closedEvt.conversationId).toBe(conversationId);
    expect(closedEvt.stage).toBe('closed');

    const afterCloseMsg = await request(app.getHttpServer())
      .post(`/api/v1/conversations/${conversationId}/messages`)
      .set('Authorization', `Bearer ${male.token}`)
      .send({ text: 'محاولة إرسال بعد الإغلاق' })
      .expect(409);
    expect(afterCloseMsg.body.error).toBe('CONVERSATION_CLOSED');
  });
});
