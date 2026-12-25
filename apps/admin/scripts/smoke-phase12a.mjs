/**
 * Live end-to-end smoke verification script for Sola Phase 12A (In-App Campaigns Studio).
 * Verifies:
 *  1. Unauthenticated redirect on /campaigns -> /login
 *  2. Super Admin login (includes campaigns.manage) + /campaigns renders 200 OK dir="rtl" zero neon
 *  3. Live BFF proxy CRUD on /api/admin/campaigns (GET -> POST -> PATCH -> DELETE)
 *  4. RBAC 403 isolation on /api/admin/campaigns for support@sola.local & finance@sola.local
 *  5. Logout clears HttpOnly cookies cleanly
 */
import assert from 'node:assert/strict';

const ADMIN_URL = (process.env.ADMIN_BASE_URL || 'http://localhost:3000').replace(/\/+$/, '');
const ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD || 'SolaAdminDev!2026';

class CookieJar {
  #cookies = new Map();

  absorb(response) {
    const raw =
      typeof response.headers.getSetCookie === 'function'
        ? response.headers.getSetCookie()
        : [];
    for (const entry of raw) {
      const firstPart = entry.split(';')[0] || '';
      const eq = firstPart.indexOf('=');
      if (eq <= 0) continue;
      const name = firstPart.slice(0, eq).trim();
      const value = firstPart.slice(eq + 1).trim();
      if (!value || /max-age=0/i.test(entry)) {
        this.#cookies.delete(name);
      } else {
        this.#cookies.set(name, { value, raw: entry });
      }
    }
    return raw;
  }

  header() {
    return Array.from(this.#cookies.entries())
      .map(([k, v]) => `${k}=${v.value}`)
      .join('; ');
  }
}

async function req(jar, path, opts = {}) {
  const headers = new Headers(opts.headers || {});
  const cookieHeader = jar ? jar.header() : '';
  if (cookieHeader) headers.set('cookie', cookieHeader);
  if (opts.json !== undefined) {
    headers.set('content-type', 'application/json');
  }
  const res = await fetch(`${ADMIN_URL}${path}`, {
    method: opts.method || 'GET',
    headers,
    body: opts.json !== undefined ? JSON.stringify(opts.json) : opts.body,
    redirect: opts.redirect || 'manual',
  });
  const setCookies = jar ? jar.absorb(res) : [];
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  return { status: res.status, headers: res.headers, text, json, setCookies };
}

async function main() {
  console.log(`[Phase 12A Smoke] Target Admin URL: ${ADMIN_URL}`);

  // 1. Unauthenticated redirect on /campaigns
  const unauthCampaigns = await req(null, '/campaigns');
  assert.ok(
    unauthCampaigns.status === 307 || unauthCampaigns.status === 302,
    `Expected redirect on unauthenticated /campaigns, got ${unauthCampaigns.status}`
  );
  assert.ok((unauthCampaigns.headers.get('location') || '').includes('/login'));
  console.log('✓ 1. Unauthenticated /campaigns redirects to /login');

  // 2. Super Admin login + /campaigns renders 200 OK dir="rtl"
  const superJar = new CookieJar();
  const superLogin = await req(superJar, '/api/auth/login', {
    method: 'POST',
    json: { email: 'superadmin@sola.local', password: ADMIN_PASSWORD },
  });
  assert.equal(superLogin.status, 200, `super_admin login failed: ${superLogin.text}`);
  assert.ok(
    Array.isArray(superLogin.json?.admin?.effectivePermissions) &&
      superLogin.json.admin.effectivePermissions.includes('campaigns.manage'),
    'super_admin must have campaigns.manage permission'
  );

  const campaignsPage = await req(superJar, '/campaigns');
  assert.equal(campaignsPage.status, 200, `/campaigns returned ${campaignsPage.status}`);
  assert.ok(campaignsPage.text.includes('dir="rtl"'), '/campaigns missing dir="rtl"');
  assert.ok(!campaignsPage.text.includes('NEXT_HTTP_ERROR_FALLBACK'));
  assert.ok(!campaignsPage.text.includes('#6C3BFF'));
  console.log('✓ 2. /campaigns renders 200 OK with dir="rtl" and zero neon colors');

  // 3. Full live BFF CRUD cycle on /api/admin/campaigns (cleanly deletes test record afterwards)
  const listBefore = await req(superJar, '/api/admin/campaigns');
  assert.equal(listBefore.status, 200, `list campaigns failed: ${listBefore.text}`);
  assert.equal(typeof listBefore.json?.summary?.activeCount, 'number');
  assert.ok(Array.isArray(listBefore.json?.campaigns));

  const now = Date.now();
  const createRes = await req(superJar, '/api/admin/campaigns', {
    method: 'POST',
    json: {
      type: 'occasion',
      themeCode: 'eid_festive',
      status: 'draft',
      titleAr: 'حملة اختبار حي 12A',
      titleEn: 'Phase 12A Live Smoke Campaign',
      bodyAr: 'نص اختباري للتحقق من ربط الباك-إند ولوحة التحكم.',
      bodyEn: 'Live smoke test verification body.',
      badgeAr: 'اختبار حي',
      badgeEn: 'Live Smoke',
      ctaAction: 'open_plans',
      ctaLabelAr: 'عرض الباقات',
      ctaLabelEn: 'View Plans',
      dismissLabelAr: 'لاحقاً',
      dismissLabelEn: 'Later',
      priority: 15,
      frequency: 'once_per_user',
      startsAt: new Date(now).toISOString(),
      endsAt: new Date(now + 24 * 60 * 60 * 1000).toISOString(),
      targetCountries: ['EG', 'SA'],
    },
  });
  assert.equal(createRes.status, 201, `create campaign failed: ${createRes.text}`);
  const createdId = createRes.json?.id;
  assert.ok(createdId, 'Missing created campaign id');

  try {
    const patchRes = await req(superJar, `/api/admin/campaigns/${createdId}`, {
      method: 'PATCH',
      json: { status: 'paused', priority: 25 },
    });
    assert.equal(patchRes.status, 200, `patch campaign failed: ${patchRes.text}`);
    assert.equal(patchRes.json?.status, 'paused');
    assert.equal(patchRes.json?.priority, 25);
  } finally {
    const delRes = await req(superJar, `/api/admin/campaigns/${createdId}`, {
      method: 'DELETE',
    });
    assert.equal(delRes.status, 200, `delete campaign failed: ${delRes.text}`);
    assert.equal(delRes.json?.deleted, true);
  }
  console.log('✓ 3. Live BFF CRUD on /api/admin/campaigns (GET, POST, PATCH, DELETE) verified');

  // 4. RBAC 403 isolation on /api/admin/campaigns for support & finance roles
  for (const email of ['support@sola.local', 'finance@sola.local']) {
    const jar = new CookieJar();
    const login = await req(jar, '/api/auth/login', {
      method: 'POST',
      json: { email, password: ADMIN_PASSWORD },
    });
    assert.equal(login.status, 200, `${email} login failed`);
    const deny = await req(jar, '/api/admin/campaigns');
    assert.equal(deny.status, 403, `${email} must receive 403 on /api/admin/campaigns, got ${deny.status}`);
  }
  console.log('✓ 4. support@sola.local & finance@sola.local strictly receive 403 on /api/admin/campaigns');

  // 5. Logout clears session
  const logout = await req(superJar, '/api/auth/logout', { method: 'POST' });
  assert.equal(logout.status, 200);
  const afterMe = await req(superJar, '/api/auth/me');
  assert.equal(afterMe.status, 401);
  console.log('✓ 5. Logout clears HttpOnly cookies cleanly');

  console.log('\nALL PHASE 12A LIVE ADMIN SMOKE CHECKS PASSED (5/5)!');
}

main().catch((err) => {
  console.error('\nPHASE 12A SMOKE FAILED:', err);
  process.exit(1);
});
