import { BadRequestException, Injectable } from '@nestjs/common';
import { MEDIA_CONSTRAINTS, PROFILE_LIMITS } from '@sola/shared';
import sharp from 'sharp';

export interface ProcessedProfilePhoto {
  originalBuffer: Buffer;
  blurredBuffer: Buffer;
  contentType: 'image/webp';
  ext: 'webp';
}

export interface ProcessedKycImage {
  buffer: Buffer;
  contentType: 'image/jpeg';
  ext: 'jpg';
}

const MAX_IMAGE_BYTES = MEDIA_CONSTRAINTS.MAX_PROFILE_PHOTO_BYTES; // 5MB
const MAX_FAVICON_BYTES = 512 * 1024; // 512KB
const MAX_VOICE_BYTES = MEDIA_CONSTRAINTS.MAX_VOICE_BIO_BYTES; // 3MB

const ALLOWED_IMAGE_FORMATS = new Set(['jpeg', 'png', 'webp']);

const ALLOWED_VOICE_MIMES: Record<string, string> = {
  'audio/mp4': 'm4a',
  'audio/m4a': 'm4a',
  'audio/x-m4a': 'm4a',
  'audio/mpeg': 'mp3',
  'audio/aac': 'aac',
  'audio/ogg': 'ogg',
  'audio/wav': 'wav',
  'audio/x-wav': 'wav',
};

@Injectable()
export class MediaProcessorService {
  /**
   * Inspects raw magic bytes before passing to sharp so SVG/HTML/text/script files
   * disguised with .jpg/.png extensions are rejected immediately.
   */
  private hasValidImageMagicBytes(buffer: Buffer): boolean {
    if (buffer.length < 12) return false;

    // JPEG: FF D8 FF
    if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
      return true;
    }

    // PNG: 89 50 4E 47 0D 0A 1A 0A
    if (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47 &&
      buffer[4] === 0x0d &&
      buffer[5] === 0x0a &&
      buffer[6] === 0x1a &&
      buffer[7] === 0x0a
    ) {
      return true;
    }

    // WebP: RIFF....WEBP
    if (
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    ) {
      return true;
    }

    return false;
  }

  private async assertRealImage(buffer: Buffer, maxBytes = MAX_IMAGE_BYTES): Promise<void> {
    if (!buffer || buffer.length === 0) {
      throw new BadRequestException({
        statusCode: 400,
        error: 'EMPTY_IMAGE_FILE',
        message: {
          ar: 'الملف المرفوع فارغ.',
          en: 'Uploaded file is empty.',
        },
      });
    }

    if (buffer.length > maxBytes) {
      throw new BadRequestException({
        statusCode: 400,
        error: 'IMAGE_TOO_LARGE',
        message: {
          ar: 'حجم الصورة يتجاوز الحد الأقصى المسموح به (5 ميجابايت).',
          en: 'Image size exceeds the 5MB maximum limit.',
        },
      });
    }

    if (!this.hasValidImageMagicBytes(buffer)) {
      throw new BadRequestException({
        statusCode: 400,
        error: 'INVALID_IMAGE_FILE',
        message: {
          ar: 'الملف المرفوع ليس صورة صالحة (المسموح فقط: JPEG, PNG, WebP).',
          en: 'Uploaded file is not a valid image (allowed: JPEG, PNG, WebP).',
        },
      });
    }

    try {
      const meta = await sharp(buffer, { failOn: 'error' }).metadata();
      if (!meta.format || !ALLOWED_IMAGE_FORMATS.has(meta.format) || !meta.width || !meta.height) {
        throw new Error('Unsupported format');
      }
    } catch {
      throw new BadRequestException({
        statusCode: 400,
        error: 'INVALID_IMAGE_FILE',
        message: {
          ar: 'تعذّر قراءة الصورة؛ يرجى رفع صورة حقيقية بصيغة JPEG أو PNG أو WebP.',
          en: 'Unable to decode image; please upload a genuine JPEG, PNG, or WebP file.',
        },
      });
    }
  }

  /**
   * Produces:
   * 1) Clean EXIF/GPS/ICC-stripped original (max 1200px WebP quality 82) -> sola-private-media
   * 2) Irreversible server-blurred thumbnail (max 320px + blur(28)) -> sola-public-blurred
   */
  async processProfilePhoto(buffer: Buffer): Promise<ProcessedProfilePhoto> {
    await this.assertRealImage(buffer, MAX_IMAGE_BYTES);

    // .rotate() applies EXIF orientation; omitting .withMetadata() strips ALL EXIF/GPS/ICC/XMP
    const [originalBuffer, blurredBuffer] = await Promise.all([
      sharp(buffer)
        .rotate()
        .resize({ width: 1200, height: 1200, fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 82 })
        .toBuffer(),
      sharp(buffer)
        .rotate()
        .resize({ width: 320, height: 320, fit: 'inside', withoutEnlargement: true })
        .blur(28)
        .webp({ quality: 72 })
        .toBuffer(),
    ]);

    return {
      originalBuffer,
      blurredBuffer,
      contentType: 'image/webp',
      ext: 'webp',
    };
  }

  /**
   * Validates, strips EXIF/GPS, and resizes KYC selfie/ID images to max 1600px JPEG
   * before saving into sola-kyc-encrypted.
   */
  async processKycImage(buffer: Buffer): Promise<ProcessedKycImage> {
    await this.assertRealImage(buffer, MAX_IMAGE_BYTES);

    const cleanBuffer = await sharp(buffer)
      .rotate()
      .resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 85, mozjpeg: true })
      .toBuffer();

    return {
      buffer: cleanBuffer,
      contentType: 'image/jpeg',
      ext: 'jpg',
    };
  }

  /**
   * Validates, strips EXIF/GPS, and resizes campaign banner images to max 1200px WebP
   * for public display inside in-app popups.
   */
  async processCampaignBanner(buffer: Buffer): Promise<{
    buffer: Buffer;
    contentType: 'image/webp';
    ext: 'webp';
  }> {
    await this.assertRealImage(buffer, MAX_IMAGE_BYTES);

    const cleanBuffer = await sharp(buffer)
      .rotate()
      .resize({ width: 1200, height: 1200, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 84 })
      .toBuffer();

    return {
      buffer: cleanBuffer,
      contentType: 'image/webp',
      ext: 'webp',
    };
  }

  /**
   * Validates, strips EXIF/GPS, and crops admin staff avatars to 256x256 WebP.
   */
  async processAdminAvatar(buffer: Buffer): Promise<{
    buffer: Buffer;
    contentType: 'image/webp';
    ext: 'webp';
  }> {
    await this.assertRealImage(buffer, MAX_IMAGE_BYTES);

    const cleanBuffer = await sharp(buffer)
      .rotate()
      .resize({ width: 256, height: 256, fit: 'cover', position: 'centre' })
      .webp({ quality: 84 })
      .toBuffer();

    return {
      buffer: cleanBuffer,
      contentType: 'image/webp',
      ext: 'webp',
    };
  }

  /**
   * Validates dashboard favicon uploads (max 512KB).
   * Strictly accepts PNG, WebP (normalized to 128x128 PNG via sharp), or genuine binary ICO.
   * Rejects SVG/HTML/XML/scripts immediately.
   */
  async processAdminFavicon(buffer: Buffer): Promise<{
    buffer: Buffer;
    contentType: 'image/png' | 'image/x-icon';
    ext: 'png' | 'ico';
  }> {
    if (!buffer || buffer.length === 0) {
      throw new BadRequestException({
        statusCode: 400,
        error: 'EMPTY_FAVICON_FILE',
        message: {
          ar: 'ملف الأيقونة فارغ.',
          en: 'Favicon file is empty.',
        },
      });
    }

    if (buffer.length > MAX_FAVICON_BYTES) {
      throw new BadRequestException({
        statusCode: 400,
        error: 'FAVICON_TOO_LARGE',
        message: {
          ar: 'حجم ملف الأيقونة يتجاوز الحد الأقصى المسموح به (512 كيلوبايت).',
          en: 'Favicon size exceeds the 512KB maximum limit.',
        },
      });
    }

    // Reject SVG/HTML/script signatures outright
    const headAscii = buffer.subarray(0, Math.min(256, buffer.length)).toString('utf8').toLowerCase();
    if (headAscii.includes('<svg') || headAscii.includes('<script') || headAscii.includes('<?xml')) {
      throw new BadRequestException({
        statusCode: 400,
        error: 'INVALID_FAVICON_FILE',
        message: {
          ar: 'ملفات SVG غير مسموحة لأسباب أمنية؛ يرجى رفع PNG أو WebP أو ICO فقط.',
          en: 'SVG files are not allowed for security reasons; upload PNG, WebP, or ICO only.',
        },
      });
    }

    // Genuine binary ICO: 00 00 01 00 header with >= 1 directory entry
    const isIco =
      buffer.length >= 22 &&
      buffer[0] === 0x00 &&
      buffer[1] === 0x00 &&
      buffer[2] === 0x01 &&
      buffer[3] === 0x00 &&
      (buffer[4] > 0 || buffer[5] > 0);
    if (isIco) {
      return {
        buffer,
        contentType: 'image/x-icon',
        ext: 'ico',
      };
    }

    // PNG or WebP magic bytes only
    const isPng =
      buffer.length >= 12 &&
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47 &&
      buffer[4] === 0x0d &&
      buffer[5] === 0x0a &&
      buffer[6] === 0x1a &&
      buffer[7] === 0x0a;
    const isWebp =
      buffer.length >= 12 &&
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP';

    if (!isPng && !isWebp) {
      throw new BadRequestException({
        statusCode: 400,
        error: 'INVALID_FAVICON_FILE',
        message: {
          ar: 'صيغة الأيقونة غير صالحة (المسموح فقط: PNG أو WebP أو ICO).',
          en: 'Invalid favicon format (allowed: PNG, WebP, or ICO only).',
        },
      });
    }

    try {
      const meta = await sharp(buffer, { failOn: 'error' }).metadata();
      if (!meta.format || !['png', 'webp'].includes(meta.format) || !meta.width || !meta.height) {
        throw new Error('Invalid raster format');
      }
      const pngBuffer = await sharp(buffer)
        .rotate()
        .resize({
          width: 128,
          height: 128,
          fit: 'contain',
          background: { r: 0, g: 0, b: 0, alpha: 0 },
        })
        .png({ compressionLevel: 9 })
        .toBuffer();

      return {
        buffer: pngBuffer,
        contentType: 'image/png',
        ext: 'png',
      };
    } catch {
      throw new BadRequestException({
        statusCode: 400,
        error: 'INVALID_FAVICON_FILE',
        message: {
          ar: 'تعذّر قراءة ملف الأيقونة؛ يرجى رفع صورة PNG أو WebP أو ICO صالحة.',
          en: 'Unable to decode favicon; please upload a valid PNG, WebP, or ICO file.',
        },
      });
    }
  }

  validateVoiceBio(
    file: { buffer: Buffer; mimetype: string; size: number },
    durationSeconds: number
  ): { ext: string; contentType: string } {
    if (!file || !file.buffer || file.size <= 0) {
      throw new BadRequestException({
        statusCode: 400,
        error: 'EMPTY_VOICE_FILE',
        message: {
          ar: 'الملف الصوتي فارغ.',
          en: 'Voice bio file is empty.',
        },
      });
    }

    if (file.size > MAX_VOICE_BYTES) {
      throw new BadRequestException({
        statusCode: 400,
        error: 'VOICE_TOO_LARGE',
        message: {
          ar: 'حجم النبذة الصوتية يتجاوز 3 ميجابايت.',
          en: 'Voice bio exceeds 3MB maximum size.',
        },
      });
    }

    const normalizedMime = file.mimetype.split(';')[0].trim().toLowerCase();
    const ext = ALLOWED_VOICE_MIMES[normalizedMime];
    if (!ext) {
      throw new BadRequestException({
        statusCode: 400,
        error: 'INVALID_VOICE_TYPE',
        message: {
          ar: 'صيغة الملف الصوتي غير مدعومة (المسموح: m4a, mp4, mp3, aac, ogg, wav).',
          en: 'Unsupported audio format (allowed: m4a, mp4, mp3, aac, ogg, wav).',
        },
      });
    }

    if (
      !Number.isInteger(durationSeconds) ||
      durationSeconds < 1 ||
      durationSeconds > PROFILE_LIMITS.MAX_VOICE_BIO_SECONDS
    ) {
      throw new BadRequestException({
        statusCode: 400,
        error: 'INVALID_VOICE_DURATION',
        message: {
          ar: `مدة النبذة الصوتية يجب أن تكون بين 1 و ${PROFILE_LIMITS.MAX_VOICE_BIO_SECONDS} ثانية.`,
          en: `Voice bio duration must be between 1 and ${PROFILE_LIMITS.MAX_VOICE_BIO_SECONDS} seconds.`,
        },
      });
    }

    return { ext, contentType: normalizedMime };
  }
}
