import {
  isValidAdminPermission,
  resolveEffectivePermissions,
  type AdminPermissionCode,
  type AdminRole,
} from '@sola/shared';
import { cookies } from 'next/headers';
import type { NextResponse } from 'next/server';
import { getApiV1Base } from './env';
import type { AdminSessionUser } from './types';

export const ADMIN_ACCESS_COOKIE = 'sola_admin_access';
export const ADMIN_REFRESH_COOKIE = 'sola_admin_refresh';

const ACCESS_MAX_AGE_SECONDS = 15 * 60; // 15 minutes
const REFRESH_MAX_AGE_SECONDS = 7 * 24 * 60 * 60; // 7 days

export interface AdminTokenPair {
  adminAccessToken: string;
  adminRefreshToken: string;
  expiresInSeconds?: number;
}

export function normalizeAdminUser(raw: Record<string, unknown>): AdminSessionUser {
  const role = raw.role as AdminRole;
  const directPermissions: AdminPermissionCode[] = Array.isArray(raw.directPermissions)
    ? raw.directPermissions.filter((x): x is AdminPermissionCode => typeof x === 'string' && isValidAdminPermission(x))
    : [];
  const revokedPermissions: AdminPermissionCode[] = Array.isArray(raw.revokedPermissions)
    ? raw.revokedPermissions.filter((x): x is AdminPermissionCode => typeof x === 'string' && isValidAdminPermission(x))
    : [];
  const effectivePermissions: AdminPermissionCode[] = Array.isArray(raw.effectivePermissions)
    ? raw.effectivePermissions.filter((x): x is AdminPermissionCode => typeof x === 'string' && isValidAdminPermission(x))
    : resolveEffectivePermissions(role, directPermissions, revokedPermissions);

  return {
    id: String(raw.id ?? raw.adminId ?? ''),
    email: String(raw.email ?? ''),
    fullName: String(raw.fullName ?? ''),
    role,
    gender: raw.gender as AdminSessionUser['gender'],
    avatarUrl: typeof raw.avatarUrl === 'string' && raw.avatarUrl.trim() ? raw.avatarUrl : null,
    kycDigestEnabled:
      typeof raw.kycDigestEnabled === 'boolean' ? raw.kycDigestEnabled : true,
    directPermissions,
    revokedPermissions,
    effectivePermissions,
    linkedUserId: typeof raw.linkedUserId === 'string' ? raw.linkedUserId : null,
  };
}

function baseCookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: process.env.NODE_ENV === 'production',
    path: '/',
  };
}

export function setAdminAuthCookies(res: NextResponse, tokens: AdminTokenPair): void {
  const base = baseCookieOptions();
  res.cookies.set(ADMIN_ACCESS_COOKIE, tokens.adminAccessToken, {
    ...base,
    maxAge: tokens.expiresInSeconds ?? ACCESS_MAX_AGE_SECONDS,
  });
  res.cookies.set(ADMIN_REFRESH_COOKIE, tokens.adminRefreshToken, {
    ...base,
    maxAge: REFRESH_MAX_AGE_SECONDS,
  });
}

export function clearAdminAuthCookies(res: NextResponse): void {
  const base = baseCookieOptions();
  res.cookies.set(ADMIN_ACCESS_COOKIE, '', { ...base, maxAge: 0 });
  res.cookies.set(ADMIN_REFRESH_COOKIE, '', { ...base, maxAge: 0 });
}

export async function rotateAdminTokens(refreshToken: string): Promise<AdminTokenPair | null> {
  try {
    const res = await fetch(`${getApiV1Base()}/admin/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
      cache: 'no-store',
    });

    if (!res.ok) return null;
    const data = (await res.json()) as Partial<AdminTokenPair>;
    if (!data.adminAccessToken || !data.adminRefreshToken) return null;

    return {
      adminAccessToken: data.adminAccessToken,
      adminRefreshToken: data.adminRefreshToken,
      expiresInSeconds: data.expiresInSeconds,
    };
  } catch {
    return null;
  }
}

/**
 * Validates the current admin session in Server Components (Layouts / Login redirect).
 * Access-token only: rotation must NOT happen here, because Server Components
 * cannot set cookies and the API revokes the old refresh token on rotation —
 * rotating here would discard the new pair and log the admin out. Rotation
 * with cookie persistence happens in src/proxy.ts and the BFF route handlers.
 */
export async function getServerAdminSession(): Promise<AdminSessionUser | null> {
  const cookieStore = await cookies();
  const accessToken = cookieStore.get(ADMIN_ACCESS_COOKIE)?.value;

  if (!accessToken) {
    return null;
  }

  const fetchMe = async (token: string): Promise<AdminSessionUser | null> => {
    try {
      const res = await fetch(`${getApiV1Base()}/admin/auth/me`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      if (!res.ok) return null;
      const body = (await res.json()) as { admin?: Record<string, unknown> };
      if (!body.admin) return null;
      return normalizeAdminUser(body.admin);
    } catch {
      return null;
    }
  };

  return fetchMe(accessToken);
}
