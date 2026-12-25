import { NextRequest, NextResponse } from 'next/server';
import {
  ADMIN_ACCESS_COOKIE,
  ADMIN_REFRESH_COOKIE,
  clearAdminAuthCookies,
  rotateAdminTokens,
  setAdminAuthCookies,
} from '@/lib/auth-cookies';
import { getApiV1Base } from '@/lib/env';

export const maxDuration = 60;

export async function PATCH(req: NextRequest) {
  let accessToken = req.cookies.get(ADMIN_ACCESS_COOKIE)?.value;
  const refreshToken = req.cookies.get(ADMIN_REFRESH_COOKIE)?.value;

  if (!accessToken && !refreshToken) {
    return NextResponse.json(
      { error: 'UNAUTHORIZED', message: 'يرجى تسجيل الدخول أولاً.' },
      { status: 401 }
    );
  }

  try {
    const body = (await req.json()) as {
      currentPassword?: string;
      newPassword?: string;
    };
    const forwardedFor = req.headers.get('x-forwarded-for');

    let rotatedBefore = null as Awaited<ReturnType<typeof rotateAdminTokens>>;
    if (!accessToken && refreshToken) {
      rotatedBefore = await rotateAdminTokens(refreshToken);
      if (rotatedBefore) {
        accessToken = rotatedBefore.adminAccessToken;
      }
    }

    if (!accessToken) {
      const unauth = NextResponse.json(
        { error: 'UNAUTHORIZED', message: 'Session expired.' },
        { status: 401 }
      );
      clearAdminAuthCookies(unauth);
      return unauth;
    }

    const callUpstream = (token: string) =>
      fetch(`${getApiV1Base()}/admin/profile/password`, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
          ...(forwardedFor ? { 'x-forwarded-for': forwardedFor } : {}),
        },
        body: JSON.stringify({
          currentPassword: body.currentPassword ?? '',
          newPassword: body.newPassword ?? '',
        }),
        cache: 'no-store',
      });

    let upstream = await callUpstream(accessToken);
    if (upstream.status === 401 && refreshToken && !rotatedBefore) {
      rotatedBefore = await rotateAdminTokens(refreshToken);
      if (rotatedBefore) {
        upstream = await callUpstream(rotatedBefore.adminAccessToken);
      }
    }

    const rawText = await upstream.text();
    let parsed: Record<string, unknown> = {};
    if (rawText) {
      try {
        parsed = JSON.parse(rawText) as Record<string, unknown>;
      } catch {
        parsed = { message: rawText };
      }
    }

    if (!upstream.ok) {
      const failRes = NextResponse.json(parsed, { status: upstream.status });
      if (upstream.status === 401) {
        clearAdminAuthCookies(failRes);
      } else if (rotatedBefore) {
        setAdminAuthCookies(failRes, rotatedBefore);
      }
      return failRes;
    }

    const nextAccess =
      typeof parsed.adminAccessToken === 'string' ? parsed.adminAccessToken : '';
    const nextRefresh =
      typeof parsed.adminRefreshToken === 'string' ? parsed.adminRefreshToken : '';

    // Security invariant: NEVER forward raw JWTs to browser JS; store strictly in HttpOnly cookies
    if (nextAccess && nextRefresh && parsed.reauthRequired !== true) {
      const okRes = NextResponse.json(
        {
          ok: true,
          reauthRequired: false,
          passwordChangedAt:
            typeof parsed.passwordChangedAt === 'string' ? parsed.passwordChangedAt : null,
        },
        { status: 200 }
      );
      setAdminAuthCookies(okRes, {
        adminAccessToken: nextAccess,
        adminRefreshToken: nextRefresh,
        expiresInSeconds:
          typeof parsed.expiresInSeconds === 'number' ? parsed.expiresInSeconds : undefined,
      });
      return okRes;
    }

    const reauthRes = NextResponse.json(
      {
        ok: true,
        reauthRequired: true,
        passwordChangedAt:
          typeof parsed.passwordChangedAt === 'string' ? parsed.passwordChangedAt : null,
      },
      { status: 200 }
    );
    clearAdminAuthCookies(reauthRes);
    return reauthRes;
  } catch (error) {
    return NextResponse.json(
      {
        error: 'UPSTREAM_UNAVAILABLE',
        message: 'تعذّر الاتصال بخادم سولا لتغيير كلمة المرور.',
        detail: error instanceof Error ? error.message : String(error),
      },
      { status: 502 }
    );
  }
}
