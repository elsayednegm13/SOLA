import { spawn, spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '../../..');
const API_DIR = path.join(REPO_ROOT, 'apps/api');
const ADMIN_DIR = path.join(REPO_ROOT, 'apps/admin');

const API_BASE = process.env.SMOKE_API_URL || 'http://127.0.0.1:8000';
const ADMIN_BASE = process.env.SMOKE_ADMIN_URL || 'http://127.0.0.1:3000';
const ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD || 'SolaAdminDev!2026';

function assert(condition, message) {
  if (!condition) {
    throw new Error(`SMOKE ASSERTION FAILED: ${message}`);
  }
}

async function isReachable(url) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(1500) });
    return res.ok;
  } catch {
    return false;
  }
}

async function waitForUrl(url, label, timeoutMs = 45000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (await isReachable(url)) return;
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`Timed out waiting for ${label} at ${url}`);
}

function killTree(child) {
  if (!child || !child.pid) return;
  try {
    if (process.platform === 'win32') {
      spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
    } else {
      child.kill('SIGTERM');
    }
  } catch {
    // ignore cleanup errors
  }
}

function extractCookieHeader(res) {
  const rawCookies =
    typeof res.headers.getSetCookie === 'function'
      ? res.headers.getSetCookie()
      : (res.headers.get('set-cookie') || '').split(/,(?=\s*[a-zA-Z0-9_-]+=)/);

  return rawCookies
    .map((c) => c.split(';')[0].trim())
    .filter(Boolean)
    .join('; ');
}

async function main() {
  let apiChild = null;
  let adminChild = null;

  try {
    const apiAlreadyUp = await isReachable(`${API_BASE}/api/v1/health`);
    if (!apiAlreadyUp) {
      console.log('[smoke] Starting apps/api on :8000...');
      apiChild = spawn(process.execPath, ['dist/main.js'], {
        cwd: API_DIR,
        env: { ...process.env, PORT: '8000' },
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      await waitForUrl(`${API_BASE}/api/v1/health`, 'apps/api', 45000);
    }

    const adminAlreadyUp = await isReachable(`${ADMIN_BASE}/login`);
    if (!adminAlreadyUp) {
      console.log('[smoke] Starting apps/admin (next start -p 3000)...');
      const nextBin = path.join(REPO_ROOT, 'node_modules/next/dist/bin/next');
      adminChild = spawn(process.execPath, [nextBin, 'start', '-p', '3000', '-H', '127.0.0.1'], {
        cwd: ADMIN_DIR,
        env: {
          ...process.env,
          API_INTERNAL_URL: API_BASE,
          NEXT_PUBLIC_API_URL: API_BASE,
        },
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      await waitForUrl(`${ADMIN_BASE}/login`, 'apps/admin', 45000);
    }

    // 1. Dynamic server-side Favicon
    const favRes = await fetch(`${ADMIN_BASE}/api/branding/favicon`);
    assert(favRes.status === 200, `Expected 200 for /api/branding/favicon, got ${favRes.status}`);
    const favType = favRes.headers.get('content-type') || '';
    assert(favType.startsWith('image/'), `Expected image/* content-type, got "${favType}"`);
    const favBytes = await favRes.arrayBuffer();
    assert(favBytes.byteLength > 50, 'Favicon payload must be non-empty');
    console.log(`[PASS] GET /api/branding/favicon -> 200 (${favType}, ${favBytes.byteLength} bytes)`);

    // 2. Public /login and /forgot-password pages
    const loginPage = await fetch(`${ADMIN_BASE}/login`, { redirect: 'manual' });
    assert(loginPage.status === 200, `Expected 200 for /login, got ${loginPage.status}`);
    const loginHtml = await loginPage.text();
    assert(loginHtml.includes('/forgot-password'), '/login must link to /forgot-password');
    console.log('[PASS] GET /login -> 200 (contains /forgot-password link)');

    const forgotPage = await fetch(`${ADMIN_BASE}/forgot-password`, { redirect: 'manual' });
    assert(forgotPage.status === 200, `Expected 200 for /forgot-password, got ${forgotPage.status}`);
    console.log('[PASS] GET /forgot-password -> 200');

    // 3. Super Admin Login via BFF HttpOnly Cookies
    const superLogin = await fetch(`${ADMIN_BASE}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'superadmin@sola.local', password: ADMIN_PASSWORD }),
    });
    assert(superLogin.status === 200, `Expected 200 for super_admin login, got ${superLogin.status}`);
    const superLoginBody = await superLogin.json();
    assert(superLoginBody.admin?.role === 'super_admin', 'Expected super_admin role');
    assert(!superLoginBody.adminAccessToken, 'BFF MUST NEVER leak adminAccessToken in JSON');
    const superCookies = extractCookieHeader(superLogin);
    assert(superCookies.includes('sola_admin_access='), 'Missing HttpOnly sola_admin_access cookie');
    console.log('[PASS] POST /api/auth/login (super_admin) -> 200 with HttpOnly cookies');

    // 4. Authenticated /profile SSR page
    const profilePage = await fetch(`${ADMIN_BASE}/profile`, {
      headers: { Cookie: superCookies },
      redirect: 'manual',
    });
    assert(profilePage.status === 200, `Expected 200 for /profile, got ${profilePage.status}`);
    console.log('[PASS] GET /profile -> 200');

    // 5. GET /api/auth/me exposes avatarUrl field
    const meRes = await fetch(`${ADMIN_BASE}/api/auth/me`, {
      headers: { Cookie: superCookies },
    });
    assert(meRes.status === 200, `Expected 200 for /api/auth/me, got ${meRes.status}`);
    const meBody = await meRes.json();
    assert(
      Object.prototype.hasOwnProperty.call(meBody.admin || {}, 'avatarUrl'),
      'GET /api/auth/me must include avatarUrl field'
    );
    console.log('[PASS] GET /api/auth/me -> 200 (avatarUrl present)');

    // 6. GET /api/admin/integrations returns masked configs with ZERO plaintext secrets
    const intRes = await fetch(`${ADMIN_BASE}/api/admin/integrations`, {
      headers: { Cookie: superCookies },
    });
    assert(intRes.status === 200, `Expected 200 for /api/admin/integrations, got ${intRes.status}`);
    const intBody = await intRes.json();
    assert(intBody.whatsapp && intBody.resend, 'Expected whatsapp & resend objects');
    const intJson = JSON.stringify(intBody);
    assert(!intJson.includes('encryptedSecrets'), 'encryptedSecrets must NEVER be exposed');
    assert(!intJson.includes('"accessToken"'), 'Plaintext accessToken must NEVER be exposed');
    assert(!intJson.includes('"apiKey"'), 'Plaintext apiKey must NEVER be exposed');
    console.log('[PASS] GET /api/admin/integrations -> 200 (secrets strictly masked)');

    // 7. GET /api/admin/notifications returns grouped payload
    const notifRes = await fetch(`${ADMIN_BASE}/api/admin/notifications`, {
      headers: { Cookie: superCookies },
    });
    assert(notifRes.status === 200, `Expected 200 for /api/admin/notifications, got ${notifRes.status}`);
    const notifBody = await notifRes.json();
    assert(typeof notifBody.unreadTotal === 'number', 'Expected numeric unreadTotal');
    assert(Array.isArray(notifBody.items), 'Expected items array');
    assert(notifBody.countsByCategory && typeof notifBody.countsByCategory.kyc === 'number', 'Expected countsByCategory');
    console.log(`[PASS] GET /api/admin/notifications -> 200 (unreadTotal=${notifBody.unreadTotal}, items=${notifBody.items.length})`);

    // 8. Public POST /api/auth/forgot-password anti-enumeration via BFF
    const forgotRes = await fetch(`${ADMIN_BASE}/api/auth/forgot-password`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-forwarded-for': `10.233.${Math.floor(Math.random() * 200)}.${Math.floor(Math.random() * 200) + 1}`,
      },
      body: JSON.stringify({ email: `nonexistent.${Date.now()}@sola.local` }),
    });
    assert(forgotRes.status === 200, `Expected 200 for /api/auth/forgot-password, got ${forgotRes.status}`);
    const forgotBody = await forgotRes.json();
    assert(forgotBody.ok === true, 'Expected ok=true on forgot-password');
    assert(!forgotBody.sandboxCode, 'Non-existent email must never return sandboxCode');
    console.log('[PASS] POST /api/auth/forgot-password -> 200 (anti-enumeration verified)');

    // 9. Non-super_admin (finance_manager) strictly isolated from /api/admin/integrations (403)
    const finLogin = await fetch(`${ADMIN_BASE}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'finance@sola.local', password: ADMIN_PASSWORD }),
    });
    assert(finLogin.status === 200, `Expected 200 for finance login, got ${finLogin.status}`);
    const finCookies = extractCookieHeader(finLogin);

    const finInt = await fetch(`${ADMIN_BASE}/api/admin/integrations`, {
      headers: { Cookie: finCookies },
    });
    assert(finInt.status === 403, `Expected 403 for finance on /api/admin/integrations, got ${finInt.status}`);
    console.log('[PASS] RBAC isolation: finance_manager on /api/admin/integrations -> 403');

    console.log('\nALL PHASE 13.3 LIVE SMOKE CHECKS PASSED!');
  } finally {
    killTree(adminChild);
    killTree(apiChild);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
