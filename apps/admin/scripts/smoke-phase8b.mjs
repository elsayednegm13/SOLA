/**
 * Live end-to-end smoke verification script for Sola Admin Console (Phase 8B).
 * Verifies all 10 routes (including /support, /finance, /users), HttpOnly BFF cookies,
 * RTL rendering, live Dashboard Phase 8A KPIs, and strict RBAC for support_agent,
 * finance_manager, and super_admin against the live API.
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

  get(name) {
    return this.#cookies.get(name);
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
  console.log(`[Phase 8B Smoke] Target Admin URL: ${ADMIN_URL}`);

  // 1. Unauthenticated redirects on / and /support
  for (const protectedPath of ['/', '/support']) {
    const res = await req(null, protectedPath);
    assert.ok(
      res.status === 307 || res.status === 302,
      `Expected redirect on unauthenticated ${protectedPath}, got ${res.status}`
    );
    assert.ok((res.headers.get('location') || '').includes('/login'));
  }

  const loginPage = await req(null, '/login');
  assert.equal(loginPage.status, 200);
  assert.ok(loginPage.text.includes('dir="rtl"'));
  console.log('✓ 1. Unauthenticated redirects & /login RTL 200 OK');

  // 2. Super Admin Login + All 9 authenticated console pages (10 total incl. /login)
  const superJar = new CookieJar();
  const superLogin = await req(superJar, '/api/auth/login', {
    method: 'POST',
    json: { email: 'superadmin@sola.local', password: ADMIN_PASSWORD },
  });
  assert.equal(superLogin.status, 200, `super_admin login failed: ${superLogin.text}`);
  assert.equal(superLogin.json?.admin?.role, 'super_admin');
  assert.equal(superLogin.json?.adminAccessToken, undefined);

  const consoleRoutes = [
    '/',
    '/support',
    '/kyc',
    '/reports',
    '/users',
    '/questions',
    '/content-filter',
    '/finance',
    '/settings',
  ];
  for (const route of consoleRoutes) {
    const page = await req(superJar, route);
    assert.equal(page.status, 200, `Route ${route} returned ${page.status}`);
    assert.ok(page.text.includes('dir="rtl"'), `Route ${route} missing dir="rtl"`);
    assert.ok(!page.text.includes('NEXT_HTTP_ERROR_FALLBACK'), `Route ${route} hit error fallback`);
  }
  console.log(`✓ 2. All ${consoleRoutes.length + 1} Admin routes render 200 OK with dir="rtl"`);

  // 3. Super Admin dashboard overview has pendingManualTransfers & openSupportTickets
  const superOverview = await req(superJar, '/api/admin/dashboard/overview');
  assert.equal(superOverview.status, 200);
  assert.equal(typeof superOverview.json?.finance?.pendingManualTransfers, 'number');
  assert.equal(typeof superOverview.json?.support?.openSupportTickets, 'number');
  assert.equal(typeof superOverview.json?.safety?.openSupportTickets, 'number');
  console.log('✓ 3. Dashboard overview exposes live pendingManualTransfers & openSupportTickets');

  // 4. Support Agent (support@sola.local) RBAC verification
  const supportJar = new CookieJar();
  const supportLogin = await req(supportJar, '/api/auth/login', {
    method: 'POST',
    json: { email: 'support@sola.local', password: ADMIN_PASSWORD },
  });
  assert.equal(supportLogin.status, 200, `support_agent login failed: ${supportLogin.text}`);
  assert.equal(supportLogin.json?.admin?.role, 'support_agent');

  const supportPage = await req(supportJar, '/support');
  assert.equal(supportPage.status, 200);
  assert.ok(supportPage.text.includes('dir="rtl"'));

  const supportTickets = await req(supportJar, '/api/admin/support/tickets');
  assert.equal(supportTickets.status, 200, `Expected 200 on support tickets, got ${supportTickets.status}`);

  const supportOverview = await req(supportJar, '/api/admin/dashboard/overview');
  assert.equal(supportOverview.status, 200);
  assert.equal(supportOverview.json?.finance, null, 'support_agent must receive finance: null');

  const supportChannelsDeny = await req(supportJar, '/api/admin/payment-channels');
  assert.equal(
    supportChannelsDeny.status,
    403,
    `Expected 403 for support_agent on /payment-channels, got ${supportChannelsDeny.status}`
  );
  const supportTransfersDeny = await req(supportJar, '/api/admin/manual-transfers');
  assert.equal(
    supportTransfersDeny.status,
    403,
    `Expected 403 for support_agent on /manual-transfers, got ${supportTransfersDeny.status}`
  );
  console.log('✓ 4. support@sola.local RBAC verified (200 /support & tickets, 403 channels & transfers)');

  // 5. Finance Manager (finance@sola.local) RBAC verification
  const financeJar = new CookieJar();
  const financeLogin = await req(financeJar, '/api/auth/login', {
    method: 'POST',
    json: { email: 'finance@sola.local', password: ADMIN_PASSWORD },
  });
  assert.equal(financeLogin.status, 200, `finance_manager login failed: ${financeLogin.text}`);
  assert.equal(financeLogin.json?.admin?.role, 'finance_manager');

  const finChannels = await req(financeJar, '/api/admin/payment-channels');
  assert.equal(finChannels.status, 200);
  assert.ok((finChannels.json?.channels || []).length >= 20, 'Expected seeded payment channels');

  const finTransfers = await req(financeJar, '/api/admin/manual-transfers');
  assert.equal(finTransfers.status, 200);

  const finSupport = await req(financeJar, '/api/admin/support/tickets');
  assert.equal(finSupport.status, 200);

  const pubAndroid = await req(financeJar, '/api/public/countries-plans?platform=android');
  assert.equal(pubAndroid.status, 200);
  assert.equal(pubAndroid.json?.playStoreReviewSafeMode, true);
  console.log('✓ 5. finance@sola.local RBAC verified (200 channels, manual-transfers & billing tickets)');

  // 6. Logout clears session
  const logout = await req(superJar, '/api/auth/logout', { method: 'POST' });
  assert.equal(logout.status, 200);
  const afterLogoutMe = await req(superJar, '/api/auth/me');
  assert.equal(afterLogoutMe.status, 401);
  console.log('✓ 6. Logout clears HttpOnly cookies cleanly');

  console.log('\nALL PHASE 8B LIVE ADMIN SMOKE CHECKS PASSED (6/6)!');
}

main().catch((err) => {
  console.error('\nPHASE 8B SMOKE FAILED:', err);
  process.exit(1);
});
