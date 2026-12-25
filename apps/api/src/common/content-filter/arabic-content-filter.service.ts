import { Injectable, UnprocessableEntityException } from '@nestjs/common';
import {
  ContentFilterCategory,
  ContentFilterMatchType,
  ContentFilterRule,
  ContentFilterSeverity,
  FlaggedContentSource,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

export interface ContentFilterMatch {
  category: ContentFilterCategory | 'contact_leak';
  matchedRule: string;
}

const ARABIC_DIACRITICS_RE = /[\u064B-\u065F\u0670]/g;
const TATWEEL_RE = /\u0640/g;
const ZERO_WIDTH_RE = /[\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/g;
const ARABIC_INDIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹';

// Detects phone numbers separated by spaces, dashes, dots, parentheses, or slashes (7+ digits)
const PHONE_CANDIDATE_RE = /(?:\+?\d[\d\s\-._()/]{6,}\d)/g;
const EMAIL_RE = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i;
const URL_RE = /(?:https?:\/\/|www\.|(?:wa\.me|t\.me|snapchat\.com|instagram\.com|bit\.ly)\/)/i;
const SOCIAL_HANDLE_RE = /(?:^|\s)@[a-z0-9._]{3,}/i;
const ARABIC_DIGIT_WORDS = new Set([
  'صفر',
  'واحد',
  'اثنين',
  'اتنين',
  'ثلاثه',
  'تلاته',
  'اربعه',
  'خمسه',
  'سته',
  'سبعه',
  'ثمانيه',
  'تمانيه',
  'تسعه',
]);

@Injectable()
export class ArabicContentFilterService {
  private cachedRules: ContentFilterRule[] = [];
  private rulesCachedAt = 0;
  private readonly cacheTtlMs = 60_000;

  constructor(private readonly prisma: PrismaService) {}

  /** Normalizes Arabic & Latin text to defeat diacritics, tatweel, zero-width & numeral evasion */
  normalizeText(raw: string): string {
    let text = raw
      .replace(ZERO_WIDTH_RE, '')
      .replace(ARABIC_DIACRITICS_RE, '')
      .replace(TATWEEL_RE, '')
      .replace(/[أإآٱ]/g, 'ا')
      .replace(/ة/g, 'ه')
      .replace(/ى/g, 'ي')
      .toLowerCase();

    // Convert Arabic-Indic (٠-٩) & Persian (۰-۹) digits to ASCII 0-9
    let asciiDigits = '';
    for (const ch of text) {
      const arIdx = ARABIC_INDIC_DIGITS.indexOf(ch);
      if (arIdx !== -1) {
        asciiDigits += String(arIdx);
        continue;
      }
      const faIdx = PERSIAN_DIGITS.indexOf(ch);
      if (faIdx !== -1) {
        asciiDigits += String(faIdx);
        continue;
      }
      asciiDigits += ch;
    }

    return asciiDigits.replace(/\s+/g, ' ').trim();
  }

  /** Collapses repeated letters (e.g. "واتسسساب" -> "واتساب") and spaces between single letters */
  private collapseObfuscation(normalized: string): string {
    // Collapse 3+ consecutive identical characters to 1, and remove separator punctuation between letters
    const deSeparated = normalized.replace(/([a-z\u0621-\u064A])[.\-_*•~]+(?=[a-z\u0621-\u064A])/g, '$1');
    return deSeparated.replace(/(.)\1{2,}/g, '$1');
  }

  /** Removes spaces between single isolated Arabic/Latin characters (e.g. "و ا ت س ا ب" -> "واتساب") */
  private compactSpacedLetters(normalized: string): string {
    return normalized.replace(
      /(?:^|\s)([a-z\u0621-\u064A](?:\s+[a-z\u0621-\u064A]){2,})(?=\s|$)/g,
      (match) => ` ${match.replace(/\s+/g, '')}`
    );
  }

  invalidateCache(): void {
    this.rulesCachedAt = 0;
  }

  private async getActiveRules(): Promise<ContentFilterRule[]> {
    const now = Date.now();
    if (now - this.rulesCachedAt < this.cacheTtlMs && this.cachedRules.length > 0) {
      return this.cachedRules;
    }
    this.cachedRules = await this.prisma.contentFilterRule.findMany({
      where: { isActive: true },
    });
    this.rulesCachedAt = now;
    return this.cachedRules;
  }

  /** Inspects text and returns first blocking violation, or null if clean */
  async checkText(rawText: string): Promise<ContentFilterMatch | null> {
    if (!rawText || !rawText.trim()) return null;

    const normalized = this.normalizeText(rawText);
    const deObfuscated = this.collapseObfuscation(normalized);
    const compacted = this.compactSpacedLetters(deObfuscated);

    // 1. Phone number detection (ASCII, Arabic-Indic, spaced, dashed, regional)
    const phoneMatches = normalized.match(PHONE_CANDIDATE_RE);
    if (phoneMatches) {
      for (const candidate of phoneMatches) {
        const digitsOnly = candidate.replace(/\D/g, '');
        if (digitsOnly.length >= 7) {
          return { category: 'contact_leak', matchedRule: 'builtin:phone_number' };
        }
      }
    }

    // Detect 5+ consecutive spelled-out Arabic digit words (e.g. "صفر خمسة خمسة واحد اثنين")
    const tokens = normalized.split(/[\s،,.;:!?]+/).filter(Boolean);
    let digitWordStreak = 0;
    for (const token of tokens) {
      if (ARABIC_DIGIT_WORDS.has(token)) {
        digitWordStreak += 1;
        if (digitWordStreak >= 5) {
          return { category: 'contact_leak', matchedRule: 'builtin:spelled_phone_number' };
        }
      } else {
        digitWordStreak = 0;
      }
    }

    // 2. Email, URL, and @social handles
    if (EMAIL_RE.test(normalized)) {
      return { category: 'contact_leak', matchedRule: 'builtin:email' };
    }
    if (URL_RE.test(normalized)) {
      return { category: 'contact_leak', matchedRule: 'builtin:url' };
    }
    if (SOCIAL_HANDLE_RE.test(normalized)) {
      return { category: 'contact_leak', matchedRule: 'builtin:social_handle' };
    }

    // 3. Dynamic DB ContentFilterRules
    const rules = await this.getActiveRules();
    const candidates = [normalized, deObfuscated, compacted];

    for (const rule of rules) {
      if (rule.severity !== ContentFilterSeverity.block) continue;

      if (rule.matchType === ContentFilterMatchType.regex) {
        try {
          const re = new RegExp(rule.pattern, 'i');
          if (candidates.some((c) => re.test(c))) {
            return { category: rule.category, matchedRule: `db_regex:${rule.pattern}` };
          }
        } catch {
          // Ignore malformed DB regex gracefully
        }
      } else {
        const normPattern = this.normalizeText(rule.pattern);
        if (!normPattern) continue;

        const isLatin = /^[a-z0-9\s]+$/.test(normPattern);
        if (isLatin) {
          const escaped = normPattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          const wordRe = new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, 'i');
          if (candidates.some((c) => wordRe.test(c))) {
            return { category: rule.category, matchedRule: `db_word:${rule.pattern}` };
          }
        } else {
          // Arabic words can attach common prefixes (و، ب، ف، ل، ال) so check token or substring safely
          if (candidates.some((c) => c.includes(normPattern))) {
            return { category: rule.category, matchedRule: `db_word:${rule.pattern}` };
          }
        }
      }
    }

    return null;
  }

  /**
   * Validates text; logs any violation into FlaggedContentLog and throws HTTP 422
   * with a respectful bilingual error message.
   */
  async assertClean(
    userId: string,
    source: FlaggedContentSource,
    text: string | undefined | null
  ): Promise<void> {
    if (!text || !text.trim()) return;

    const violation = await this.checkText(text);
    if (!violation) return;

    await this.prisma.flaggedContentLog.create({
      data: {
        userId,
        source,
        originalText: text.slice(0, 1000),
        matchedRule: violation.matchedRule,
      },
    });

    throw new UnprocessableEntityException({
      statusCode: 422,
      error: 'CONTENT_POLICY_VIOLATION',
      category: violation.category,
      message: {
        ar: 'عذراً، يحتوي النص على محتوى غير مسموح به (مثل أرقام تواصل، تطبيقات خارجية، أو عبارات غير لائقة). نحافظ في سولا على حوار محترم وآمن.',
        en: 'Sorry, this text contains restricted content (such as contact numbers, external apps, or inappropriate language). Sola maintains a respectful and safe environment.',
      },
    });
  }
}
