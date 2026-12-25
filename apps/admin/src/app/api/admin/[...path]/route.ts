import { NextRequest, NextResponse } from 'next/server';
import {
  ADMIN_ACCESS_COOKIE,
  ADMIN_REFRESH_COOKIE,
  clearAdminAuthCookies,
  rotateAdminTokens,
  setAdminAuthCookies,
} from '@/lib/auth-cookies';
import { getApiV1Base } from '@/lib/env';

// Render Free cold start can exceed the default function timeout.
export const maxDuration = 60;

type RouteContext = { params: Promise<{ path: string[] }> };

async function proxyAdminRequest(req: NextRequest, context: RouteContext) {
  const { path } = await context.params;

  // Prevent path traversal or unintended auth-route tunneling
  if (!path || path.length === 0 || path.some((seg) => seg === '..' || seg.includes('\\'))) {
    return NextResponse.json({ error: 'INVALID_PATH', message: 'Invalid admin API path.' }, { status: 400 });
  }

  let accessToken = req.cookies.get(ADMIN_ACCESS_COOKIE)?.value;
  const refreshToken = req.cookies.get(ADMIN_REFRESH_COOKIE)?.value;

  if (!accessToken && !refreshToken) {
    return NextResponse.json(
      { error: 'UNAUTHORIZED', message: 'يرجى تسجيل الدخول للوصول إلى لوحة التحكم.' },
      { status: 401 }
    );
  }

  const upstreamUrl = `${getApiV1Base()}/admin/${path.map(encodeURIComponent).join('/')}${req.nextUrl.search}`;
  const method = req.method.toUpperCase();
  const hasBody = !['GET', 'HEAD'].includes(method);
  const bodyBuffer = hasBody ? await req.arrayBuffer() : undefined;
  const contentType = req.headers.get('content-type');
  const forwardedFor = req.headers.get('x-forwarded-for');

  const executeUpstream = (token: string) =>
    fetch(upstreamUrl, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(contentType ? { 'Content-Type': contentType } : {}),
        ...(forwardedFor ? { 'x-forwarded-for': forwardedFor } : {}),
      },
      body: hasBody && bodyBuffer && bodyBuffer.byteLength > 0 ? bodyBuffer : undefined,
      cache: 'no-store',
    });

  try {
    let rotatedTokens = null as Awaited<ReturnType<typeof rotateAdminTokens>>;

    if (!accessToken && refreshToken) {
      rotatedTokens = await rotateAdminTokens(refreshToken);
      if (rotatedTokens) {
        accessToken = rotatedTokens.adminAccessToken;
      }
    }

    if (!accessToken) {
      const res = NextResponse.json({ error: 'UNAUTHORIZED', message: 'Session expired.' }, { status: 401 });
      clearAdminAuthCookies(res);
      return res;
    }

    let upstreamRes = await executeUpstream(accessToken);

    if (upstreamRes.status === 401 && refreshToken && !rotatedTokens) {
      rotatedTokens = await rotateAdminTokens(refreshToken);
      if (rotatedTokens) {
        upstreamRes = await executeUpstream(rotatedTokens.adminAccessToken);
      }
    }

    const responseText = await upstreamRes.text();
    let responsePayload: unknown = null;
    if (responseText) {
      try {
        responsePayload = JSON.parse(responseText);
      } catch {
        responsePayload = { message: responseText };
      }
    }

    const nextRes =
      upstreamRes.status === 204
        ? new NextResponse(null, { status: 204 })
        : NextResponse.json(responsePayload ?? {}, { status: upstreamRes.status });

    if (upstreamRes.status === 401) {
      clearAdminAuthCookies(nextRes);
    } else if (rotatedTokens) {
      setAdminAuthCookies(nextRes, rotatedTokens);
    }

    return nextRes;
  } catch (error) {
    return NextResponse.json(
      {
        error: 'UPSTREAM_UNAVAILABLE',
        message: 'تعذّر الاتصال بخادم سولا الخلفي.',
        detail: error instanceof Error ? error.message : String(error),
      },
      { status: 502 }
    );
  }
}

export const GET = proxyAdminRequest;
export const POST = proxyAdminRequest;
export const PATCH = proxyAdminRequest;
export const PUT = proxyAdminRequest;
export const DELETE = proxyAdminRequest;
