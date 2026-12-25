import { NextRequest, NextResponse } from 'next/server';
import { getApiV1Base } from '@/lib/env';

export const maxDuration = 60;

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      email?: string;
      code?: string;
      newPassword?: string;
    };
    const forwardedFor = req.headers.get('x-forwarded-for');

    const upstream = await fetch(`${getApiV1Base()}/admin/auth/reset-password`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(forwardedFor ? { 'x-forwarded-for': forwardedFor } : {}),
      },
      body: JSON.stringify({
        email: body.email ?? '',
        code: body.code ?? '',
        newPassword: body.newPassword ?? '',
      }),
      cache: 'no-store',
    });

    const rawText = await upstream.text();
    let parsed: unknown = {};
    if (rawText) {
      try {
        parsed = JSON.parse(rawText);
      } catch {
        parsed = { message: rawText };
      }
    }

    return NextResponse.json(parsed, { status: upstream.status });
  } catch (error) {
    return NextResponse.json(
      {
        error: 'UPSTREAM_UNAVAILABLE',
        message: 'تعذّر الاتصال بخادم المصادقة حالياً. يرجى المحاولة لاحقاً.',
        detail: error instanceof Error ? error.message : String(error),
      },
      { status: 502 }
    );
  }
}
