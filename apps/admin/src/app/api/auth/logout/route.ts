import { NextResponse } from 'next/server';
import { clearAdminAuthCookies } from '@/lib/auth-cookies';

export async function POST() {
  const res = NextResponse.json({ ok: true }, { status: 200 });
  clearAdminAuthCookies(res);
  return res;
}
