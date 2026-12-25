import { NextRequest, NextResponse } from 'next/server';
import {
  clearAdminAuthCookies,
  normalizeAdminUser,
  setAdminAuthCookies,
} from '@/lib/auth-cookies';
import { getApiV1Base } from '@/lib/env';

// Render Free cold start can exceed the default function timeout.
export const maxDuration = 60;

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { email?: string; password?: string };
    const forwardedFor = req.headers.get('x-forwarded-for');

    const upstream = await fetch(`${getApiV1Base()}/admin/auth/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(forwardedFor ? { 'x-forwarded-for': forwardedFor } : {}),
      },
      body: JSON.stringify({
        email: body.email ?? '',
        password: body.password ?? '',
      }),
      cache: 'no-store',
    });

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
      clearAdminAuthCookies(failRes);
      return failRes;
    }

    const adminAccessToken = String(parsed.adminAccessToken ?? '');
    const adminRefreshToken = String(parsed.adminRefreshToken ?? '');
    const rawAdmin = (parsed.admin ?? {}) as Record<string, unknown>;

    if (!adminAccessToken || !adminRefreshToken) {
      return NextResponse.json(
        { message: 'استجابة مصادقة غير مكتملة من الخادم.' },
        { status: 502 }
      );
    }

    // Security invariant: NEVER return JWTs in the response JSON — store strictly in HttpOnly cookies
    const response = NextResponse.json(
      { admin: normalizeAdminUser(rawAdmin) },
      { status: 200 }
    );

    setAdminAuthCookies(response, {
      adminAccessToken,
      adminRefreshToken,
      expiresInSeconds:
        typeof parsed.expiresInSeconds === 'number' ? parsed.expiresInSeconds : undefined,
    });

    return response;
  } catch (error) {
    return NextResponse.json(
      {
        error: 'UPSTREAM_UNAVAILABLE',
        message: 'تعذّر الاتصال بخادم سولا حالياً. تأكد من تشغيل الـ API.',
        detail: error instanceof Error ? error.message : String(error),
      },
      { status: 502 }
    );
  }
}
