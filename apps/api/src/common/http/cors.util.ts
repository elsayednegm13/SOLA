/**
 * Parses comma-separated allowed origins from CORS_ORIGIN / CORS_ORIGINS.
 * Never allows wildcard "*" when NODE_ENV === "production".
 */
export function parseAllowedCorsOrigins(): string[] {
  const raw = [process.env.CORS_ORIGIN ?? '', process.env.CORS_ORIGINS ?? '']
    .filter(Boolean)
    .join(',');

  const isProd = process.env.NODE_ENV === 'production';

  const origins = raw
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0 && (!isProd || origin !== '*'));

  return Array.from(new Set(origins));
}
