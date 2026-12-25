import type { CityCode, CountryCode, GovernorateCode } from './enums';
import {
  CITIES_BY_COUNTRY,
  CITIES_BY_GOVERNORATE,
  CITY_LOOKUPS,
  GOVERNORATES_BY_COUNTRY,
  GOVERNORATE_LOOKUPS,
  type CityLookup,
  type GovernorateLookup,
} from './lookups';

/**
 * Normalizes Arabic & Latin text for accent/hamza/tashkeel-insensitive matching:
 * - Strips Arabic diacritics (tashkeel) and tatweel (\u0640)
 * - Unifies أ / إ / آ / ٱ -> ا
 * - Unifies ة -> ه
 * - Unifies ى -> ي
 * - Trims, collapses whitespace, and lowercases
 */
export function normalizeArabicText(input: string): string {
  return input
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export function getGovernoratesByCountry(countryCode: CountryCode): GovernorateLookup[] {
  return GOVERNORATES_BY_COUNTRY[countryCode] ?? [];
}

export function getGovernorateByCode(governorateCode: string): GovernorateLookup | undefined {
  return GOVERNORATE_LOOKUPS[governorateCode as GovernorateCode];
}

export function getCitiesByGovernorate(governorateCode: string): CityLookup[] {
  return CITIES_BY_GOVERNORATE[governorateCode as GovernorateCode] ?? [];
}

export function findGovernorateByCityCode(cityCode: string): GovernorateLookup | undefined {
  const city = CITY_LOOKUPS[cityCode as CityCode];
  if (!city) return undefined;
  return GOVERNORATE_LOOKUPS[city.governorateCode];
}

export function isCityInGovernorate(cityCode: string, governorateCode: string): boolean {
  const city = CITY_LOOKUPS[cityCode as CityCode];
  if (!city) return false;
  return city.governorateCode === governorateCode;
}

export interface CitySearchResult {
  city: CityLookup;
  governorate: GovernorateLookup;
}

function matchRank(normalizedText: string, normalizedQuery: string): number {
  if (normalizedText.startsWith(normalizedQuery)) return 0;
  // Also prioritize matching the start of any word (e.g. "نصر" in "مدينة نصر", or skipping "ال" prefix)
  const strippedAl = normalizedText.startsWith('ال') ? normalizedText.slice(2) : normalizedText;
  if (strippedAl.startsWith(normalizedQuery)) return 1;
  const words = normalizedText.split(' ');
  if (words.some((w) => w.startsWith(normalizedQuery))) return 2;
  if (normalizedText.includes(normalizedQuery)) return 3;
  return -1;
}

/**
 * Searches governorates inside a country using normalized Arabic or English names.
 * Ranked by match priority (startsWith -> word/al-stripped startsWith -> includes).
 */
export function searchGovernoratesInCountry(
  countryCode: CountryCode,
  query: string
): GovernorateLookup[] {
  const all = getGovernoratesByCountry(countryCode);
  const q = normalizeArabicText(query);
  if (!q) return all;

  const scored: Array<{ item: GovernorateLookup; rank: number }> = [];
  for (const gov of all) {
    const arRank = matchRank(normalizeArabicText(gov.nameAr), q);
    const enRank = matchRank(normalizeArabicText(gov.nameEn), q);
    const codeRank = matchRank(normalizeArabicText(gov.code.replace(/_/g, ' ')), q);
    const best = [arRank, enRank, codeRank].filter((r) => r >= 0);
    if (best.length > 0) {
      scored.push({ item: gov, rank: Math.min(...best) });
    }
  }

  scored.sort((a, b) => a.rank - b.rank || a.item.nameAr.localeCompare(b.item.nameAr, 'ar'));
  return scored.map((s) => s.item);
}

/**
 * Searches cities inside a country (optionally scoped to a specific governorate)
 * using normalized Arabic or English names.
 * Returns `{ city, governorate }[]` ranked by match priority (startsWith then includes).
 */
export function searchCitiesInCountry(
  countryCode: CountryCode,
  query: string,
  governorateCode?: string
): CitySearchResult[] {
  const pool = governorateCode
    ? getCitiesByGovernorate(governorateCode).filter((c) => c.countryCode === countryCode)
    : (CITIES_BY_COUNTRY[countryCode] ?? []);

  const q = normalizeArabicText(query);
  if (!q) {
    return pool
      .map((c) => {
        const governorate = GOVERNORATE_LOOKUPS[c.governorateCode];
        return governorate ? { city: c, governorate } : null;
      })
      .filter((item): item is CitySearchResult => item !== null);
  }

  const scored: Array<{ result: CitySearchResult; rank: number }> = [];

  for (const c of pool) {
    const governorate = GOVERNORATE_LOOKUPS[c.governorateCode];
    if (!governorate) continue;

    const cityArRank = matchRank(normalizeArabicText(c.nameAr), q);
    const cityEnRank = matchRank(normalizeArabicText(c.nameEn), q);
    const cityCodeRank = matchRank(normalizeArabicText(c.code.replace(/_/g, ' ')), q);
    const govArRank = matchRank(normalizeArabicText(governorate.nameAr), q);
    const govEnRank = matchRank(normalizeArabicText(governorate.nameEn), q);

    // Direct city matches take priority (0..3); governorate matches come after (+4)
    const ranks: number[] = [];
    if (cityArRank >= 0) ranks.push(cityArRank);
    if (cityEnRank >= 0) ranks.push(cityEnRank);
    if (cityCodeRank >= 0) ranks.push(cityCodeRank);
    if (govArRank >= 0) ranks.push(govArRank + 4);
    if (govEnRank >= 0) ranks.push(govEnRank + 4);

    if (ranks.length > 0) {
      scored.push({
        result: { city: c, governorate },
        rank: Math.min(...ranks),
      });
    }
  }

  scored.sort(
    (a, b) => a.rank - b.rank || a.result.city.nameAr.localeCompare(b.result.city.nameAr, 'ar')
  );
  return scored.map((s) => s.result);
}
