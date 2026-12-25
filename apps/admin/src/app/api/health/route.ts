import { NextResponse } from 'next/server';
import { getApiV1Base } from '@/lib/env';

// Render Free cold start can exceed the default function timeout.
export const maxDuration = 60;

export async function GET() {
  try {
    const res = await fetch(`${getApiV1Base()}/health`, {
      method: 'GET',
      cache: 'no-store',
    });
    const text = await res.text();
    let body: unknown = { status: res.ok ? 'ok' : 'down' };
    if (text) {
      try {
        body = JSON.parse(text);
      } catch {
        body = { status: 'down', raw: text };
      }
    }
    return NextResponse.json(body, { status: res.status });
  } catch {
    return NextResponse.json(
      {
        status: 'down',
        dependencies: { database: 'down', redis: 'down', storage: 'down' },
      },
      { status: 503 }
    );
  }
}
