import { NextRequest, NextResponse } from 'next/server';
import {
  ADMIN_ACCESS_COOKIE,
  ADMIN_REFRESH_COOKIE,
  clearAdminAuthCookies,
  normalizeAdminUser,
  rotateAdminTokens,
  setAdminAuthCookies,
} from '@/lib/auth-cookies';
import { getApiV1Base } from '@/lib/env';

// Render Free cold start can exceed the default function timeout.
export const maxDuration = 60;

async function callUpstreamMe(token: string) {
  return fetch(`${getApiV1Base()}/admin/auth/me`, {
    method: 'GET',
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  });
}

export async function GET(req: NextRequest) {
  const accessToken = req.cookies.get(ADMIN_ACCESS_COOKIE)?.value;
  const refreshToken = req.cookies.get(ADMIN_REFRESH_COOKIE)?.value;

  if (!accessToken && !refreshToken) {
    return NextResponse.json({ error: 'UNAUTHORIZED', message: 'Not authenticated.' }, { status: 401 });
  }

  try {
    let activeToken = accessToken ?? '';
    let rotatedTokens = null as Awaited<ReturnType<typeof rotateAdminTokens>>;

    let upstreamRes = activeToken ? await callUpstreamMe(activeToken) : null;

    if ((!upstreamRes || upstreamRes.status === 401) && refreshToken) {
      rotatedTokens = await rotateAdminTokens(refreshToken);
      if (rotatedTokens) {
        activeToken = rotatedTokens.adminAccessToken;
        upstreamRes = await callUpstreamMe(activeToken);
      }
    }

    if (!upstreamRes || !upstreamRes.ok) {
      const failRes = NextResponse.json(
        { error: 'UNAUTHORIZED', message: 'Admin session expired.' },
        { status: 401 }
      );
      clearAdminAuthCookies(failRes);
      return failRes;
    }

    const body = (await upstreamRes.json()) as { admin?: Record<string, unknown> };
    if (!body.admin) {
      const failRes = NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });
      clearAdminAuthCookies(failRes);
      return failRes;
    }

    const okRes = NextResponse.json(
      { admin: normalizeAdminUser(body.admin) },
      { status: 200 }
    );

    if (rotatedTokens) {
      setAdminAuthCookies(okRes, rotatedTokens);
    }

    return okRes;
  } catch {
    return NextResponse.json(
      { error: 'UPSTREAM_UNAVAILABLE', message: 'تعذّر التحقق من الجلسة أمام الخادم.' },
      { status: 502 }
    );
  }
}
