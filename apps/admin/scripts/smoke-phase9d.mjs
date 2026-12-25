/**
 * Live end-to-end smoke verification script for Sola Admin Console (Phase 9D).
 * Verifies all 10 routes render 200 OK with dir="rtl" and zero 500s,
 * HttpOnly BFF cookie auth, live Dashboard engagement & Phase 8/9 KPIs,
 * and strict RBAC isolation for support_agent, finance_manager, and super_admin.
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
  console.log(`[Phase 9D Smoke] Target Admin URL: ${ADMIN_URL}`);

  // 1. Unauthenticated redirects on / and /support + /login RTL 200 OK
  for (const protectedPath of ['/', '/support', '/settings']) {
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
  assert.ok(!loginPage.text.includes('#6C3BFF'));
  console.log('✓ 1. Unauthenticated redirects & /login Executive RTL 200 OK');

  // 2. Super Admin Login + All 10 routes (incl. /login) render 200 OK with dir="rtl"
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
    '/users',
    '/kyc',
    '/reports',
    '/support',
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

  // 3. Super Admin dashboard overview exposes live Phase 9D engagement + finance + support KPIs
  const superOverview = await req(superJar, '/api/admin/dashboard/overview');
  assert.equal(superOverview.status, 200);
  assert.equal(typeof superOverview.json?.engagement?.totalSuperLikes, 'number');
  assert.equal(typeof superOverview.json?.engagement?.activeBoosts, 'number');
  assert.equal(typeof superOverview.json?.engagement?.totalBoosts, 'number');
  assert.equal(typeof superOverview.json?.engagement?.onlineNowUsers, 'number');
  assert.equal(typeof superOverview.json?.finance?.pendingManualTransfers, 'number');
  assert.equal(typeof superOverview.json?.support?.openSupportTickets, 'number');

  // Remote config exposes require_icebreaker_before_chat & play_store_review_safe_mode
  const remoteCfg = await req(superJar, '/api/admin/remote-config');
  assert.equal(remoteCfg.status, 200);
  const rcKeys = new Set((remoteCfg.json?.configs || []).map((c) => c.key));
  assert.ok(rcKeys.has('require_icebreaker_before_chat'), 'Missing require_icebreaker_before_chat');
  assert.ok(rcKeys.has('play_store_review_safe_mode'), 'Missing play_store_review_safe_mode');
  console.log('✓ 3. Dashboard overview exposes live engagement KPIs & Remote Config keys');

  // 4. Support Agent (support@sola.local) strict RBAC verification
  const supportJar = new CookieJar();
  const supportLogin = await req(supportJar, '/api/auth/login', {
    method: 'POST',
    json: { email: 'support@sola.local', password: ADMIN_PASSWORD },
  });
  assert.equal(supportLogin.status, 200, `support_agent login failed: ${supportLogin.text}`);
  assert.equal(supportLogin.json?.admin?.role, 'support_agent');

  const supportTickets = await req(supportJar, '/api/admin/support/tickets');
  assert.equal(supportTickets.status, 200);

  const supportOverview = await req(supportJar, '/api/admin/dashboard/overview');
  assert.equal(supportOverview.status, 200);
  assert.equal(supportOverview.json?.finance, null, 'support_agent must receive finance: null');
  assert.equal(typeof supportOverview.json?.engagement?.onlineNowUsers, 'number');

  const supportChannelsDeny = await req(supportJar, '/api/admin/payment-channels');
  assert.equal(supportChannelsDeny.status, 403);

  const supportBoostDeny = await req(
    supportJar,
    '/api/admin/users/00000000-0000-4000-8000-000000000001/boost/grant',
    { method: 'POST', json: { durationMinutes: 30, reason: 'Unauthorized support attempt' } }
  );
  assert.equal(supportBoostDeny.status, 403, 'support_agent must get 403 on boost/grant');
  console.log('✓ 4. support@sola.local RBAC verified (200 tickets/overview, 403 channels & boost/grant)');

  // 5. Finance Manager (finance@sola.local) strict RBAC verification
  const financeJar = new CookieJar();
  const financeLogin = await req(financeJar, '/api/auth/login', {
    method: 'POST',
    json: { email: 'finance@sola.local', password: ADMIN_PASSWORD },
  });
  assert.equal(financeLogin.status, 200, `finance_manager login failed: ${financeLogin.text}`);
  assert.equal(financeLogin.json?.admin?.role, 'finance_manager');

  const finUsers = await req(financeJar, '/api/admin/users?limit=5');
  assert.equal(finUsers.status, 200);
  const finChannels = await req(financeJar, '/api/admin/payment-channels');
  assert.equal(finChannels.status, 200);
  const finTransfers = await req(financeJar, '/api/admin/manual-transfers');
  assert.equal(finTransfers.status, 200);
  const finSupport = await req(financeJar, '/api/admin/support/tickets');
  assert.equal(finSupport.status, 200);

  const finConfigDeny = await req(financeJar, '/api/admin/remote-config');
  assert.equal(finConfigDeny.status, 403, 'finance_manager must get 403 on remote-config');
  const finReportsDeny = await req(financeJar, '/api/admin/reports');
  assert.equal(finReportsDeny.status, 403, 'finance_manager must get 403 on reports');
  console.log('✓ 5. finance@sola.local RBAC verified (200 users/channels/transfers/support, 403 remote-config/reports)');

  // 6. Logout clears session
  const logout = await req(superJar, '/api/auth/logout', { method: 'POST' });
  assert.equal(logout.status, 200);
  const afterLogoutMe = await req(superJar, '/api/auth/me');
  assert.equal(afterLogoutMe.status, 401);
  console.log('✓ 6. Logout clears HttpOnly cookies cleanly');

  console.log('\nALL PHASE 9D LIVE ADMIN SMOKE CHECKS PASSED (6/6)!');
}

main().catch((err) => {
  console.error('\nPHASE 9D SMOKE FAILED:', err);
  process.exit(1);
});
