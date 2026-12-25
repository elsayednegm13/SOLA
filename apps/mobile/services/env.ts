/**
 * Mobile environment resolver — reads strictly from EXPO_PUBLIC_* variables.
 * Never hardcodes backend hostnames or URLs in source code.
 */
function stripTrailingSlashes(url: string): string {
  return url.replace(/\/+$/, '');
}

export function getApiOrigin(): string {
  const apiUrl = process.env.EXPO_PUBLIC_API_URL?.trim();
  if (apiUrl) {
    return stripTrailingSlashes(apiUrl.replace(/\/api\/v1\/?$/i, ''));
  }

  const legacyBase = process.env.EXPO_PUBLIC_API_BASE_URL?.trim();
  if (legacyBase) {
    return stripTrailingSlashes(legacyBase.replace(/\/api\/v1\/?$/i, ''));
  }

  throw new Error(
    'Missing EXPO_PUBLIC_API_URL in apps/mobile/.env. Copy apps/mobile/.env.example to apps/mobile/.env.'
  );
}

export function getApiV1Url(): string {
  return `${getApiOrigin()}/api/v1`;
}

export function getWsOrigin(): string {
  const wsUrl = process.env.EXPO_PUBLIC_WS_URL?.trim();
  if (wsUrl) {
    return stripTrailingSlashes(wsUrl);
  }
  return getApiOrigin();
}

export function isDevelopmentBuild(): boolean {
  return (
    (typeof __DEV__ !== 'undefined' && __DEV__) ||
    process.env.EXPO_PUBLIC_APP_ENV === 'development'
  );
}

/**
 * Dev OTP hint is shown in development and in the staging client-trial build
 * (preview profile sets EXPO_PUBLIC_APP_ENV=staging, no real SMS yet).
 * Never in production.
 */
export function shouldShowDevOtp(): boolean {
  return isDevelopmentBuild() || process.env.EXPO_PUBLIC_APP_ENV === 'staging';
}
