/**
 * Server-side API origin resolver.
 * Never hardcodes hostnames/ports: reads strictly from environment variables.
 * Accepts either an origin (https://host) or a full base (https://host/api/v1)
 * for every variable; the /api/v1 suffix is stripped here and re-added once
 * by getApiV1Base(), so it can never be duplicated.
 */
function normalizeOrigin(value: string): string {
  return value.replace(/\/api\/v1\/?$/i, '').replace(/\/+$/, '');
}

export function getApiOrigin(): string {
  const internal = process.env.API_INTERNAL_URL?.trim();
  if (internal) {
    return normalizeOrigin(internal);
  }

  const publicUrl = process.env.NEXT_PUBLIC_API_URL?.trim();
  if (publicUrl) {
    return normalizeOrigin(publicUrl);
  }

  const legacyBase = process.env.NEXT_PUBLIC_API_BASE_URL?.trim();
  if (legacyBase) {
    return normalizeOrigin(legacyBase);
  }

  throw new Error(
    'API_INTERNAL_URL (or NEXT_PUBLIC_API_URL) environment variable is required for @sola/admin.'
  );
}

export function getApiV1Base(): string {
  return `${getApiOrigin()}/api/v1`;
}
