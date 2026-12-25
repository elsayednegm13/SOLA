import { NextResponse } from 'next/server';
import { getApiV1Base } from '@/lib/env';

export const dynamic = 'force-dynamic';

const DEFAULT_SOLA_FAVICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">
  <defs>
    <linearGradient id="solaGrad" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#F43F5E"/>
      <stop offset="100%" stop-color="#E11D48"/>
    </linearGradient>
  </defs>
  <rect x="2" y="2" width="60" height="60" rx="16" fill="url(#solaGrad)"/>
  <path d="M19 36.5c0 4.6 3.5 7.5 8.5 7.5 4.2 0 7.1-2.1 8.2-5.2 1.1 2.2 3.2 3.5 5.8 3.5 4.1 0 7-2.9 7-7.2v-9.6c0-1.6-1.3-2.9-2.9-2.9s-2.9 1.3-2.9 2.9v9.1c0 1.4-.9 2.3-2.1 2.3-1.2 0-2.1-.9-2.1-2.3v-7.2c0-1.6-1.3-2.9-2.9-2.9s-2.9 1.3-2.9 2.9v7.2c0 1.4-.9 2.3-2.1 2.3-1.2 0-2.1-.9-2.1-2.3v-7.2c0-1.6-1.3-2.9-2.9-2.9s-2.9 1.3-2.9 2.9v9.4c0 1.8-.9 3-2.4 3s-2.5-1.1-2.5-2.8v-2.4c0-1.6-1.3-2.9-2.9-2.9s-2.9 1.3-2.9 2.9v3.2Z" fill="#FFFFFF" opacity="0.96"/>
  <circle cx="46" cy="17" r="3.4" fill="#FFE4E6"/>
</svg>`;

const CACHE_HEADERS = {
  'Cache-Control': 'public, max-age=60, stale-while-revalidate=300',
};

function defaultSvgResponse() {
  return new NextResponse(DEFAULT_SOLA_FAVICON_SVG, {
    status: 200,
    headers: {
      'Content-Type': 'image/svg+xml; charset=utf-8',
      ...CACHE_HEADERS,
    },
  });
}

export async function GET() {
  try {
    const brandingRes = await fetch(`${getApiV1Base()}/public/admin-branding`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(2500),
    });

    if (!brandingRes.ok) {
      return defaultSvgResponse();
    }

    const data = (await brandingRes.json()) as { faviconUrl?: string | null };
    const faviconUrl =
      typeof data.faviconUrl === 'string' && data.faviconUrl.trim().length > 0
        ? data.faviconUrl.trim()
        : null;

    if (!faviconUrl) {
      return defaultSvgResponse();
    }

    const iconRes = await fetch(faviconUrl, {
      cache: 'no-store',
      signal: AbortSignal.timeout(3500),
    });

    if (!iconRes.ok) {
      return defaultSvgResponse();
    }

    const contentType = iconRes.headers.get('content-type') || 'image/png';
    if (!contentType.startsWith('image/')) {
      return defaultSvgResponse();
    }

    const bytes = await iconRes.arrayBuffer();
    if (bytes.byteLength === 0) {
      return defaultSvgResponse();
    }

    return new NextResponse(bytes, {
      status: 200,
      headers: {
        'Content-Type': contentType,
        ...CACHE_HEADERS,
      },
    });
  } catch {
    return defaultSvgResponse();
  }
}
