import { BadRequestException } from '@nestjs/common';
import { COUNTRY_LOOKUPS, CountryCode } from '@sola/shared';

const ARABIC_INDIC = '٠١٢٣٤٥٦٧٨٩';
const PERSIAN = '۰۱۲۳۴۵۶۷۸۹';

function toAsciiDigits(input: string): string {
  let out = '';
  for (const ch of input) {
    const ar = ARABIC_INDIC.indexOf(ch);
    if (ar !== -1) {
      out += String(ar);
      continue;
    }
    const fa = PERSIAN.indexOf(ch);
    if (fa !== -1) {
      out += String(fa);
      continue;
    }
    out += ch;
  }
  return out;
}

/**
 * Normalizes a local or international phone string to strict E.164 format
 * using the user's selected launch CountryCode.
 */
export function normalizePhoneToE164(countryCode: CountryCode, rawPhone: string): string {
  const lookup = COUNTRY_LOOKUPS[countryCode];
  if (!lookup) {
    throw new BadRequestException('Unsupported countryCode.');
  }

  const dialDigits = lookup.dialCode.replace(/\D/g, '');
  const cleaned = toAsciiDigits(rawPhone).trim();
  let digits = cleaned.replace(/\D/g, '');

  // Strip international prefix 00
  if (digits.startsWith('00')) {
    digits = digits.slice(2);
  }

  // Strip country dial code if caller included it
  if (digits.startsWith(dialDigits)) {
    digits = digits.slice(dialDigits.length);
  }

  // Strip local trunk leading zero(s) (e.g. 055..., 010..., 079...)
  digits = digits.replace(/^0+/, '');

  if (digits.length < 7 || digits.length > 11) {
    throw new BadRequestException({
      statusCode: 400,
      error: 'INVALID_PHONE_NUMBER',
      message: {
        ar: 'رقم الجوال غير صالح للدولة المختارة.',
        en: 'Invalid mobile phone number for the selected country.',
      },
    });
  }

  return `+${dialDigits}${digits}`;
}
