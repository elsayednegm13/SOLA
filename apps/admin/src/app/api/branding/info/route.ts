import { NextResponse } from 'next/server';
import { getApiV1Base } from '@/lib/env';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const res = await fetch(`${getApiV1Base()}/public/admin-branding`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) {
      return NextResponse.json(
        { faviconUrl: null, consoleTitle: null, updatedAt: null },
        { status: 200 }
      );
    }
    const data = (await res.json()) as {
      faviconUrl?: string | null;
      consoleTitle?: string | null;
      updatedAt?: string | null;
    };
    return NextResponse.json(
      {
        faviconUrl: data.faviconUrl ?? null,
        consoleTitle: data.consoleTitle ?? null,
        updatedAt: data.updatedAt ?? null,
      },
      { status: 200 }
    );
  } catch {
    return NextResponse.json(
      { faviconUrl: null, consoleTitle: null, updatedAt: null },
      { status: 200 }
    );
  }
}
