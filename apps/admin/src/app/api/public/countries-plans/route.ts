import { NextRequest, NextResponse } from 'next/server';
import { getApiV1Base } from '@/lib/env';

// Render Free cold start can exceed the default function timeout.
export const maxDuration = 60;

export async function GET(req: NextRequest) {
  const platform = req.nextUrl.searchParams.get('platform') || 'android';
  try {
    const res = await fetch(
      `${getApiV1Base()}/config/countries-plans?platform=${encodeURIComponent(platform)}`,
      { cache: 'no-store' }
    );
    const data = await res.json();
    return NextResponse.json(data, { status: res.status });
  } catch {
    return NextResponse.json({ playStoreReviewSafeMode: true, countries: [] }, { status: 200 });
  }
}
