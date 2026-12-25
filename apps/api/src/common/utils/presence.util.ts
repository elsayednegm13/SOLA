import { BUSINESS_RULES } from '@sola/shared';

export interface ProfilePromptItem {
  promptCode: string;
  answer: string;
}

export function computeActivityPresence(
  lastActiveAt: Date | null | undefined,
  now = new Date()
): { isOnlineNow: boolean; recentlyActive: boolean } {
  if (!lastActiveAt) {
    return { isOnlineNow: false, recentlyActive: false };
  }
  const ageMs = now.getTime() - lastActiveAt.getTime();
  return {
    isOnlineNow: ageMs <= BUSINESS_RULES.ONLINE_NOW_WINDOW_MINUTES * 60 * 1000,
    recentlyActive: ageMs <= BUSINESS_RULES.RECENTLY_ACTIVE_WINDOW_HOURS * 60 * 60 * 1000,
  };
}

export function isProfileBoosted(
  boostedUntil: Date | null | undefined,
  now = new Date()
): boolean {
  return Boolean(boostedUntil && boostedUntil.getTime() > now.getTime());
}

export function parseProfilePrompts(raw: unknown): ProfilePromptItem[] {
  if (!Array.isArray(raw)) return [];
  const items: ProfilePromptItem[] = [];
  for (const entry of raw) {
    if (
      entry &&
      typeof entry === 'object' &&
      typeof (entry as Record<string, unknown>).promptCode === 'string' &&
      typeof (entry as Record<string, unknown>).answer === 'string'
    ) {
      items.push({
        promptCode: (entry as Record<string, string>).promptCode,
        answer: (entry as Record<string, string>).answer,
      });
    }
  }
  return items;
}

export function getUtcIsoWeekStart(date = new Date()): Date {
  const dayOfWeek = date.getUTCDay(); // 0 = Sun, 1 = Mon, ...
  const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  return new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + diffToMonday)
  );
}

export function getUtcNextIsoWeekStart(date = new Date()): Date {
  const start = getUtcIsoWeekStart(date);
  return new Date(start.getTime() + 7 * 24 * 60 * 60 * 1000);
}

export function getUtcMonthStart(date = new Date()): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1));
}
