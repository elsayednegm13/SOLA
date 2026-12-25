/**
 * Live end-to-end smoke verification script for Sola Admin Console 2.0 (Phase 11).
 * Verifies:
 *  1. Unauthenticated redirects & /login RTL 200 OK with zero neon leftovers
 *  2. Super Admin login (HttpOnly cookies, 13 effectivePermissions) + all 10 routes render 200 OK dir="rtl"
 *  3. Phase 11 endpoints: /dashboard/overview (with trends), /dashboard/analytics?range=30d,
 *     /dashboard/queues-summary, /search?q=a, /staff (with effectivePermissions)
 *  4. RBAC permission scoping on support@sola.local & finance@sola.local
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
  console.log(`[Phase 11 Smoke] Target Admin URL: ${ADMIN_URL}`);

  // 1. Unauthenticated redirects & /login RTL 200 OK
  for (const protectedPath of ['/', '/users', '/support', '/settings']) {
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

  // 2. Super Admin Login + All 10 routes render 200 OK with dir="rtl"
  const superJar = new CookieJar();
  const superLogin = await req(superJar, '/api/auth/login', {
    method: 'POST',
    json: { email: 'superadmin@sola.local', password: ADMIN_PASSWORD },
  });
  assert.equal(superLogin.status, 200, `super_admin login failed: ${superLogin.text}`);
  assert.equal(superLogin.json?.admin?.role, 'super_admin');
  assert.equal(superLogin.json?.adminAccessToken, undefined);
  assert.ok(
    Array.isArray(superLogin.json?.admin?.effectivePermissions) &&
      superLogin.json.admin.effectivePermissions.length === 13,
    `Expected 13 effectivePermissions for super_admin, got ${JSON.stringify(superLogin.json?.admin?.effectivePermissions)}`
  );

  const meRes = await req(superJar, '/api/auth/me');
  assert.equal(meRes.status, 200);
  assert.equal(meRes.json?.admin?.effectivePermissions?.length, 13);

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
  console.log(`✓ 2. All ${consoleRoutes.length + 1} Admin routes render 200 OK with dir="rtl" & 13 super_admin permissions`);

  // 3. Phase 11 Dashboard Analytics, Queues Summary, Global Search (Ctrl+K), Staff Permissions
  const overview = await req(superJar, '/api/admin/dashboard/overview');
  assert.equal(overview.status, 200);
  assert.equal(typeof overview.json?.engagement?.onlineNowUsers, 'number');
  assert.equal(typeof overview.json?.finance?.pendingManualTransfers, 'number');

  const analytics30 = await req(superJar, '/api/admin/dashboard/analytics?range=30d');
  assert.equal(analytics30.status, 200, `analytics failed: ${analytics30.text}`);
  assert.equal(analytics30.json?.range, '30d');
  assert.equal(analytics30.json?.dailySignups?.length, 30);
  assert.equal(analytics30.json?.dailyMatches?.length, 30);
  assert.equal(analytics30.json?.dailyVerifiedKyc?.length, 30);
  assert.equal(analytics30.json?.series?.length, 30);
  assert.equal(analytics30.json?.canViewFinance, true);
  assert.equal(analytics30.json?.dailyRevenue?.length, 30);
  assert.equal(typeof analytics30.json?.growthPct?.signups, 'number');

  const queues = await req(superJar, '/api/admin/dashboard/queues-summary');
  assert.equal(queues.status, 200, `queues-summary failed: ${queues.text}`);
  assert.equal(typeof queues.json?.pendingKyc, 'number');
  assert.equal(typeof queues.json?.openReports, 'number');
  assert.equal(typeof queues.json?.openSupportTickets, 'number');
  assert.equal(typeof queues.json?.pendingTransfers, 'number');

  const searchRes = await req(superJar, '/api/admin/search?q=a');
  assert.equal(searchRes.status, 200, `global search failed: ${searchRes.text}`);
  assert.ok(Array.isArray(searchRes.json?.users));
  assert.ok(Array.isArray(searchRes.json?.supportTickets));
  assert.ok(Array.isArray(searchRes.json?.manualTransfers));

  const staffRes = await req(superJar, '/api/admin/staff');
  assert.equal(staffRes.status, 200, `staff list failed: ${staffRes.text}`);
  assert.ok(Array.isArray(staffRes.json?.staff) && staffRes.json.staff.length > 0);
  assert.ok(Array.isArray(staffRes.json.staff[0].effectivePermissions));
  console.log('✓ 3. Phase 11 analytics (30d), queues-summary, Ctrl+K search, and staff permissions verified');

  // 4. Support Agent (support@sola.local) RBAC & Finance Isolation
  const supportJar = new CookieJar();
  const supportLogin = await req(supportJar, '/api/auth/login', {
    method: 'POST',
    json: { email: 'support@sola.local', password: ADMIN_PASSWORD },
  });
  assert.equal(supportLogin.status, 200, `support_agent login failed: ${supportLogin.text}`);
  assert.equal(supportLogin.json?.admin?.role, 'support_agent');

  const supportAnalytics = await req(supportJar, '/api/admin/dashboard/analytics?range=7d');
  assert.equal(supportAnalytics.status, 200);
  assert.equal(supportAnalytics.json?.canViewFinance, false);
  assert.equal(supportAnalytics.json?.dailyRevenue, null);

  const supportSearch = await req(supportJar, '/api/admin/search?q=a');
  assert.equal(supportSearch.status, 200);
  assert.equal(supportSearch.json?.users?.length, 0, 'support_agent has no users.view permission');
  assert.equal(supportSearch.json?.manualTransfers?.length, 0, 'support_agent has no finance.view permission');

  const supportStaffDeny = await req(supportJar, '/api/admin/staff');
  assert.equal(supportStaffDeny.status, 403);
  console.log('✓ 4. support@sola.local RBAC & analytics/search scoping verified');

  // 5. Finance Manager (finance@sola.local) RBAC Verification
  const financeJar = new CookieJar();
  const financeLogin = await req(financeJar, '/api/auth/login', {
    method: 'POST',
    json: { email: 'finance@sola.local', password: ADMIN_PASSWORD },
  });
  assert.equal(financeLogin.status, 200);

  const financeAnalytics = await req(financeJar, '/api/admin/dashboard/analytics?range=7d');
  assert.equal(financeAnalytics.status, 200);
  assert.equal(financeAnalytics.json?.canViewFinance, true);
  assert.equal(financeAnalytics.json?.dailyRevenue?.length, 7);

  const financeStaffDeny = await req(financeJar, '/api/admin/staff');
  assert.equal(financeStaffDeny.status, 403);
  console.log('✓ 5. finance@sola.local RBAC & finance analytics verified');

  // 6. Logout clears session
  const logout = await req(superJar, '/api/auth/logout', { method: 'POST' });
  assert.equal(logout.status, 200);
  const afterLogoutMe = await req(superJar, '/api/auth/me');
  assert.equal(afterLogoutMe.status, 401);
  console.log('✓ 6. Logout clears HttpOnly cookies cleanly');

  console.log('\nALL PHASE 11 LIVE ADMIN SMOKE CHECKS PASSED (6/6)!');
}

main().catch((err) => {
  console.error('\nPHASE 11 SMOKE FAILED:', err);
  process.exit(1);
});
