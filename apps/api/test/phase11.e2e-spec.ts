import 'dotenv/config';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { CityCode, CountryCode, MarriageTimelineCode, PrayerLevelCode } from '@prisma/client';
import { resolveEffectivePermissions } from '@sola/shared';
import helmet from 'helmet';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { CryptoService } from '../src/common/crypto/crypto.service';
import { PrismaService } from '../src/prisma/prisma.service';

describe('Sola Phase 11: Direct Permissions, User-to-Staff Promotion, Permanent Deletions, Analytics & Ctrl+K Search (E2E)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let cryptoService: CryptoService;

  const baseNum = Number(String(Date.now()).slice(-6));
  let seq = 0;
  const createdUserIds: string[] = [];
  const createdStaffIds: string[] = [];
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
        gender: string;
        directPermissions: string[];
        revokedPermissions: string[];
        effectivePermissions: string[];
        linkedUserId: string | null;
      },
    };
  }

  async function registerRealUser(firstName: string, gender: 'male' | 'female' = 'male') {
    seq += 1;
    const country = CountryCode.EG;
    const phone = `11${String((baseNum + seq * 73) % 100000000).padStart(8, '0')}`;
    const deviceId = `dev-p11-${baseNum}-${seq}`;
    const ip = `10.111.${Math.floor(seq / 200)}.${(seq % 200) + 1}`;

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
    createdUserIds.push(id);
    createdUsersMeta.push({ countryCode: country, phone, deviceId });

    await request(app.getHttpServer())
      .post('/api/v1/onboarding/complete')
      .set('Authorization', `Bearer ${token}`)
      .send({
        gender,
        marriageTimeline: MarriageTimelineCode.within_6_months,
        firstName,
        age: 28,
        countryCode: country,
        governorateCode: 'eg_cairo',
        cityCode: CityCode.nasr_city,
        prayerLevel: PrayerLevelCode.five_daily,
        heightCm: gender === 'female' ? 165 : 178,
        weightKg: gender === 'female' ? 60 : 76,
      })
      .expect(200);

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
    // Restore support@sola.local default permissions in case of mid-test failure
    await prisma.adminUser
      .updateMany({
        where: { email: 'support@sola.local' },
        data: { directPermissions: [], revokedPermissions: [] },
      })
      .catch(() => {});

    if (createdStaffIds.length > 0) {
      await prisma.adminUser
        .deleteMany({ where: { id: { in: createdStaffIds } } })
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

  it('1. Shared resolveEffectivePermissions computes super_admin, direct grants, and revocations cleanly', () => {
    expect(resolveEffectivePermissions('super_admin', [], ['users.delete'])).toContain(
      'users.delete'
    );
    const expanded = resolveEffectivePermissions('support_agent', ['content.manage'], []);
    expect(expanded).toContain('dashboard.view');
    expect(expanded).toContain('support.manage');
    expect(expanded).toContain('content.manage');

    const restricted = resolveEffectivePermissions('support_agent', [], ['support.manage']);
    expect(restricted).not.toContain('support.manage');
    expect(restricted).toContain('dashboard.view');
  });

  it('2. Granting direct permission content.manage to support_agent immediately unlocks /admin/questions, and revoking restores 403', async () => {
    const superAdmin = await adminLogin('superadmin@sola.local');
    const support = await adminLogin('support@sola.local');

    expect(support.admin.effectivePermissions).toContain('dashboard.view');
    expect(support.admin.effectivePermissions).toContain('support.manage');
    expect(support.admin.effectivePermissions).not.toContain('content.manage');

    // Before direct grant -> 403
    await request(app.getHttpServer())
      .get('/api/v1/admin/questions')
      .set('Authorization', `Bearer ${support.token}`)
      .expect(403);

    // Super admin grants content.manage directly to support_agent
    const grantRes = await request(app.getHttpServer())
      .patch(`/api/v1/admin/staff/${support.admin.id}/permissions`)
      .set('Authorization', `Bearer ${superAdmin.token}`)
      .send({
        directPermissions: ['content.manage'],
        revokedPermissions: [],
        reason: 'Temporary content support assignment during launch',
      })
      .expect(200);

    expect(grantRes.body.directPermissions).toContain('content.manage');
    expect(grantRes.body.effectivePermissions).toContain('content.manage');

    // /admin/auth/me reflects live direct permission immediately
    const meRes = await request(app.getHttpServer())
      .get('/api/v1/admin/auth/me')
      .set('Authorization', `Bearer ${support.token}`)
      .expect(200);
    expect(meRes.body.admin.effectivePermissions).toContain('content.manage');

    // Previously 403 endpoint now succeeds with 200
    await request(app.getHttpServer())
      .get('/api/v1/admin/questions')
      .set('Authorization', `Bearer ${support.token}`)
      .expect(200);

    // Revoke back to role defaults -> immediately returns 403 again
    await request(app.getHttpServer())
      .patch(`/api/v1/admin/staff/${support.admin.id}/permissions`)
      .set('Authorization', `Bearer ${superAdmin.token}`)
      .send({
        directPermissions: [],
        revokedPermissions: [],
        reason: 'Restoring support_agent default permissions',
      })
      .expect(200);

    await request(app.getHttpServer())
      .get('/api/v1/admin/questions')
      .set('Authorization', `Bearer ${support.token}`)
      .expect(403);

    const audit = await prisma.adminAuditLog.findFirst({
      where: {
        action: 'ADMIN_STAFF_PERMISSIONS_UPDATED',
        targetId: support.admin.id,
      },
      orderBy: { createdAt: 'desc' },
    });
    expect(audit).toBeTruthy();
  });

  it('3. Promote mobile user to dashboard staff, login with effectivePermissions, enforce self-delete guard & permanently delete staff preserving audit history', async () => {
    const superAdmin = await adminLogin('superadmin@sola.local');
    const modMale = await adminLogin('mod.male@sola.local');
    const candidate = await registerRealUser('كريم_ترقية', 'male');
    const staffEmail = `promoted.${baseNum}@sola.local`;
    const staffPassword = 'PromotedStaff!2026';

    // Non-super-admin cannot promote users to staff
    await request(app.getHttpServer())
      .post(`/api/v1/admin/users/${candidate.id}/promote-to-staff`)
      .set('Authorization', `Bearer ${modMale.token}`)
      .send({
        email: staffEmail,
        password: staffPassword,
        role: 'support_agent',
        gender: 'male',
        reason: 'Unauthorized attempt',
      })
      .expect(403);

    // Super admin promotes user with direct permissions
    const promoteRes = await request(app.getHttpServer())
      .post(`/api/v1/admin/users/${candidate.id}/promote-to-staff`)
      .set('Authorization', `Bearer ${superAdmin.token}`)
      .send({
        email: staffEmail,
        password: staffPassword,
        fullName: 'كريم مشرف الدعم',
        role: 'support_agent',
        genderScope: 'male',
        directPermissions: ['users.view', 'content.manage'],
        reason: 'Promoting trusted community lead to customer support & content',
      })
      .expect(201);

    const promotedStaffId = promoteRes.body.staff.id as string;
    createdStaffIds.push(promotedStaffId);
    expect(promoteRes.body.promoted).toBe(true);
    expect(promoteRes.body.staff.linkedUserId).toBe(candidate.id);
    expect(promoteRes.body.staff.effectivePermissions).toEqual(
      expect.arrayContaining(['dashboard.view', 'support.manage', 'users.view', 'content.manage'])
    );

    // Duplicate promotion blocked with 409 USER_ALREADY_STAFF
    const dupRes = await request(app.getHttpServer())
      .post(`/api/v1/admin/users/${candidate.id}/promote-to-staff`)
      .set('Authorization', `Bearer ${superAdmin.token}`)
      .send({
        email: `another.${baseNum}@sola.local`,
        password: staffPassword,
        role: 'support_agent',
        gender: 'male',
        reason: 'Duplicate attempt',
      })
      .expect(409);
    expect(dupRes.body.error).toBe('USER_ALREADY_STAFF');

    // User details show linkedStaff badge metadata
    const userDetailRes = await request(app.getHttpServer())
      .get(`/api/v1/admin/users/${candidate.id}`)
      .set('Authorization', `Bearer ${superAdmin.token}`)
      .expect(200);
    expect(userDetailRes.body.linkedStaff?.id).toBe(promotedStaffId);

    // Promoted staff logs in on /admin/auth/login and uses direct permissions
    const promotedSession = await adminLogin(staffEmail, staffPassword);
    expect(promotedSession.admin.effectivePermissions).toContain('content.manage');
    expect(promotedSession.admin.effectivePermissions).toContain('users.view');

    await request(app.getHttpServer())
      .get('/api/v1/admin/questions')
      .set('Authorization', `Bearer ${promotedSession.token}`)
      .expect(200);

    // Self-delete guard: super_admin cannot delete themselves
    const selfDelRes = await request(app.getHttpServer())
      .delete(`/api/v1/admin/staff/${superAdmin.admin.id}`)
      .set('Authorization', `Bearer ${superAdmin.token}`)
      .send({ reason: 'Testing self-delete protection' })
      .expect(400);
    expect(selfDelRes.body.error).toBe('CANNOT_DELETE_SELF');

    // Permanently delete the promoted staff member
    const delStaffRes = await request(app.getHttpServer())
      .delete(`/api/v1/admin/staff/${promotedStaffId}`)
      .set('Authorization', `Bearer ${superAdmin.token}`)
      .send({ reason: 'End of temporary assignment' })
      .expect(200);
    expect(delStaffRes.body.deleted).toBe(true);

    // Deleted staff token is immediately invalid (401)
    await request(app.getHttpServer())
      .get('/api/v1/admin/auth/me')
      .set('Authorization', `Bearer ${promotedSession.token}`)
      .expect(401);

    // Audit logs preserve both the deletion entry and historical entries authored by deleted staff
    const deleteAudit = await prisma.adminAuditLog.findFirst({
      where: { action: 'ADMIN_STAFF_DELETED', targetId: promotedStaffId },
    });
    expect(deleteAudit).toBeTruthy();

    const historicalLoginAudit = await prisma.adminAuditLog.findFirst({
      where: { action: 'ADMIN_LOGIN', targetId: promotedStaffId },
    });
    expect(historicalLoginAudit).toBeTruthy();
    expect(historicalLoginAudit?.adminUserId).toBeNull();
  });

  it('4. Permanent user deletion removes user atomically with storage cleanup & non-PII audit log', async () => {
    const superAdmin = await adminLogin('superadmin@sola.local');
    const modMale = await adminLogin('mod.male@sola.local');

    // Create a demo user (generates blurred + private photo in storage)
    const demoRes = await request(app.getHttpServer())
      .post('/api/v1/admin/users/demo')
      .set('Authorization', `Bearer ${superAdmin.token}`)
      .send({
        firstName: 'حساب_حذف_نهائي',
        gender: 'male',
        age: 29,
        countryCode: 'EG',
        governorateCode: 'eg_cairo',
        cityCode: 'maadi',
        heightCm: 179,
        weightKg: 77,
        prayerLevel: 'five_daily',
      })
      .expect(201);

    const demoUserId = demoRes.body.id as string;

    // Moderator without users.delete gets 403
    await request(app.getHttpServer())
      .delete(`/api/v1/admin/users/${demoUserId}`)
      .set('Authorization', `Bearer ${modMale.token}`)
      .send({ reason: 'Moderator cannot delete permanently' })
      .expect(403);

    // Super admin permanently deletes user
    const delRes = await request(app.getHttpServer())
      .delete(`/api/v1/admin/users/${demoUserId}`)
      .set('Authorization', `Bearer ${superAdmin.token}`)
      .send({ reason: 'Confirmed permanent removal request in Phase 11 test' })
      .expect(200);

    expect(delRes.body.deleted).toBe(true);
    expect(delRes.body.userId).toBe(demoUserId);
    expect(delRes.body.cleanedStorageObjects).toBeGreaterThanOrEqual(2);

    // User no longer exists (404)
    await request(app.getHttpServer())
      .get(`/api/v1/admin/users/${demoUserId}`)
      .set('Authorization', `Bearer ${superAdmin.token}`)
      .expect(404);

    // Audit log recorded cleanly without sensitive PII
    const audit = await prisma.adminAuditLog.findFirst({
      where: { action: 'ADMIN_USER_PERMANENTLY_DELETED', targetId: demoUserId },
    });
    expect(audit).toBeTruthy();
    const meta = (audit?.metadataJson ?? {}) as Record<string, unknown>;
    expect(meta.targetUserId).toBe(demoUserId);
    expect(meta.phone).toBeUndefined();
    expect(meta.phoneEncrypted).toBeUndefined();
  });

  it('5. Dashboard analytics (?range=7d|30d|90d), queues-summary & Ctrl+K global search enforce strict RBAC', async () => {
    const superAdmin = await adminLogin('superadmin@sola.local');
    const support = await adminLogin('support@sola.local');
    const searchableUser = await registerRealUser(`نورالبحث${baseNum}`, 'female');

    // Analytics 30d for super_admin includes revenue series
    const analyticsSuper = await request(app.getHttpServer())
      .get('/api/v1/admin/dashboard/analytics?range=30d')
      .set('Authorization', `Bearer ${superAdmin.token}`)
      .expect(200);

    expect(analyticsSuper.body.range).toBe('30d');
    expect(analyticsSuper.body.days).toBe(30);
    expect(analyticsSuper.body.canViewFinance).toBe(true);
    expect(analyticsSuper.body.dailySignups).toHaveLength(30);
    expect(analyticsSuper.body.dailyMatches).toHaveLength(30);
    expect(analyticsSuper.body.dailyVerifiedKyc).toHaveLength(30);
    expect(analyticsSuper.body.dailyRevenue).toHaveLength(30);
    expect(typeof analyticsSuper.body.growthPct.signups).toBe('number');

    // Analytics 7d for support_agent hides financial revenue series
    const analyticsSupport = await request(app.getHttpServer())
      .get('/api/v1/admin/dashboard/analytics?range=7d')
      .set('Authorization', `Bearer ${support.token}`)
      .expect(200);

    expect(analyticsSupport.body.range).toBe('7d');
    expect(analyticsSupport.body.days).toBe(7);
    expect(analyticsSupport.body.canViewFinance).toBe(false);
    expect(analyticsSupport.body.dailyRevenue).toBeNull();
    expect(analyticsSupport.body.growthPct.revenue).toBeNull();

    // Queues summary strictly isolates restricted categories for support_agent
    const queuesSuper = await request(app.getHttpServer())
      .get('/api/v1/admin/dashboard/queues-summary')
      .set('Authorization', `Bearer ${superAdmin.token}`)
      .expect(200);
    expect(typeof queuesSuper.body.pendingKyc).toBe('number');
    expect(typeof queuesSuper.body.openReports).toBe('number');
    expect(typeof queuesSuper.body.openSupportTickets).toBe('number');
    expect(typeof queuesSuper.body.pendingTransfers).toBe('number');

    const queuesSupport = await request(app.getHttpServer())
      .get('/api/v1/admin/dashboard/queues-summary')
      .set('Authorization', `Bearer ${support.token}`)
      .expect(200);
    expect(queuesSupport.body.pendingKyc).toBe(0);
    expect(queuesSupport.body.openReports).toBe(0);
    expect(queuesSupport.body.pendingTransfers).toBe(0);

    // Ctrl+K global search finds user for super_admin, but hides users/transfers for support_agent
    const searchSuper = await request(app.getHttpServer())
      .get(`/api/v1/admin/search?q=${encodeURIComponent(`نورالبحث${baseNum}`)}`)
      .set('Authorization', `Bearer ${superAdmin.token}`)
      .expect(200);
    expect(searchSuper.body.users.some((u: { id: string }) => u.id === searchableUser.id)).toBe(
      true
    );

    const searchSupport = await request(app.getHttpServer())
      .get(`/api/v1/admin/search?q=${encodeURIComponent(`نورالبحث${baseNum}`)}`)
      .set('Authorization', `Bearer ${support.token}`)
      .expect(200);
    expect(searchSupport.body.users).toEqual([]);
    expect(searchSupport.body.manualTransfers).toEqual([]);
  });
});
