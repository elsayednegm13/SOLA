import { NextRequest, NextResponse } from 'next/server';
import {
  ADMIN_ACCESS_COOKIE,
  ADMIN_REFRESH_COOKIE,
  rotateAdminTokens,
  setAdminAuthCookies,
} from '@/lib/auth-cookies';

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;

  if (
    pathname.startsWith('/api/') ||
    pathname.startsWith('/_next/') ||
    pathname === '/favicon.ico'
  ) {
    return NextResponse.next();
  }

  const accessToken = req.cookies.get(ADMIN_ACCESS_COOKIE)?.value;
  const refreshToken = req.cookies.get(ADMIN_REFRESH_COOKIE)?.value;

  // Access cookie expired but refresh cookie remains: rotate here, where the
  // new pair can be persisted to response cookies (and forwarded on the
  // request so Server Components see the fresh access token). Rotating in a
  // Server Component would discard the new pair while the API revokes the old.
  if (!accessToken && refreshToken) {
    const rotated = await rotateAdminTokens(refreshToken);
    if (rotated) {
      req.cookies.set(ADMIN_ACCESS_COOKIE, rotated.adminAccessToken);
      req.cookies.set(ADMIN_REFRESH_COOKIE, rotated.adminRefreshToken);
      const res = NextResponse.next({ request: { headers: req.headers } });
      setAdminAuthCookies(res, rotated);
      return res;
    }
  }

  const hasAnySessionCookie = Boolean(accessToken) || Boolean(refreshToken);

  if (pathname === '/login' || pathname === '/forgot-password') {
    return NextResponse.next();
  }

  if (!hasAnySessionCookie) {
    const loginUrl = req.nextUrl.clone();
    loginUrl.pathname = '/login';
    if (pathname !== '/') {
      loginUrl.searchParams.set('next', pathname);
    }
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!api|_next/static|_next/image|favicon.ico).*)'],
};
