import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const ACCESS_TOKEN_KEY = 'sola_access_token';
const REFRESH_TOKEN_KEY = 'sola_refresh_token';
const DEVICE_ID_KEY = 'sola_device_uuid';

// In-memory fallback for non-native preview environments (e.g. Expo Web)
const webMemoryStore = new Map<string, string>();

function generateDeviceUuid(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  if (typeof globalThis.crypto?.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 16; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

async function readSecureItem(key: string): Promise<string | null> {
  if (Platform.OS === 'web') {
    if (webMemoryStore.has(key)) {
      return webMemoryStore.get(key) ?? null;
    }
    try {
      const val = globalThis.sessionStorage?.getItem(key) ?? null;
      if (val) webMemoryStore.set(key, val);
      return val;
    } catch {
      return null;
    }
  }
  return SecureStore.getItemAsync(key);
}

async function writeSecureItem(key: string, value: string): Promise<void> {
  if (Platform.OS === 'web') {
    webMemoryStore.set(key, value);
    try {
      globalThis.sessionStorage?.setItem(key, value);
    } catch {
      // keep in-memory fallback
    }
    return;
  }
  await SecureStore.setItemAsync(key, value, {
    keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
  });
}

async function deleteSecureItem(key: string): Promise<void> {
  if (Platform.OS === 'web') {
    webMemoryStore.delete(key);
    try {
      globalThis.sessionStorage?.removeItem(key);
    } catch {
      // ignore
    }
    return;
  }
  await SecureStore.deleteItemAsync(key);
}

/**
 * Security Invariant:
 * Stores ONLY authentication tokens and a random device identifier in SecureStore.
 * NEVER stores phone numbers, ID full names, ID last4, Wali phone numbers, or ID document paths.
 */
export const TokenStorage = {
  async getAccessToken(): Promise<string | null> {
    return readSecureItem(ACCESS_TOKEN_KEY);
  },

  async getRefreshToken(): Promise<string | null> {
    return readSecureItem(REFRESH_TOKEN_KEY);
  },

  async setTokens(accessToken: string, refreshToken: string): Promise<void> {
    await Promise.all([
      writeSecureItem(ACCESS_TOKEN_KEY, accessToken),
      writeSecureItem(REFRESH_TOKEN_KEY, refreshToken),
    ]);
  },

  async clearTokens(): Promise<void> {
    await Promise.all([
      deleteSecureItem(ACCESS_TOKEN_KEY),
      deleteSecureItem(REFRESH_TOKEN_KEY),
    ]);
  },

  async getOrCreateDeviceId(): Promise<string> {
    const existing = await readSecureItem(DEVICE_ID_KEY);
    if (existing && existing.length >= 8) {
      return existing;
    }
    const created = `${Platform.OS}-${generateDeviceUuid()}`;
    await writeSecureItem(DEVICE_ID_KEY, created);
    return created;
  },
};
