import { Prisma } from '@prisma/client';
import * as crypto from 'node:crypto';

const ARABIC_INDIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
const ZERO_WIDTH_RE = /[\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/g;

/**
 * Normalizes a manual transfer reference number so duplicate-reference detection defeats:
 * - case variations ("insta" vs "INSTA")
 * - Arabic-Indic / Persian numerals ("٩٩٨٨٧٧" -> "998877")
 * - spaces, hyphens, slashes, underscores, dots, and zero-width characters
 */
export function normalizePaymentReference(raw: string): string {
  const cleaned = raw.replace(ZERO_WIDTH_RE, '').trim();
  let ascii = '';
  for (const ch of cleaned) {
    const arIdx = ARABIC_INDIC_DIGITS.indexOf(ch);
    if (arIdx !== -1) {
      ascii += String(arIdx);
      continue;
    }
    const faIdx = PERSIAN_DIGITS.indexOf(ch);
    if (faIdx !== -1) {
      ascii += String(faIdx);
      continue;
    }
    ascii += ch;
  }

  return ascii.replace(/[\s\-_./\\#]+/g, '').toUpperCase();
}

/**
 * Generates a readable unique support ticket number such as SOLA-10001.
 * Uses current count + collision-safe random suffix fallback if needed.
 */
export async function generateUniqueTicketNumber(
  tx: Prisma.TransactionClient
): Promise<string> {
  const count = await tx.supportTicket.count();
  const base = 10001 + count;

  for (let offset = 0; offset < 10; offset += 1) {
    const candidate = `SOLA-${base + offset}`;
    const exists = await tx.supportTicket.findUnique({
      where: { ticketNumber: candidate },
      select: { id: true },
    });
    if (!exists) return candidate;
  }

  return `SOLA-${Date.now().toString().slice(-6)}${crypto.randomInt(10, 99)}`;
}
