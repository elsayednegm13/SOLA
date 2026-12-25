import {
  CAMPAIGN_CTA_ACTIONS,
  CAMPAIGN_FREQUENCIES,
  CAMPAIGN_INTERACTION_ACTIONS,
  CAMPAIGN_STATUSES,
  CAMPAIGN_THEME_CODES,
  CAMPAIGN_TYPES,
  COUNTRY_CODES,
  GENDERS,
  PLAN_TIERS,
  type CampaignCtaAction,
  type CampaignFrequency,
  type CampaignInteractionAction,
  type CampaignStatus,
  type CampaignThemeCode,
  type CampaignType,
  type CountryCode,
  type Gender,
  type PlanTier,
} from '@sola/shared';
import { Transform } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

function parseStringArrayField(value: unknown, emptyMeansUndefined: boolean): string[] | undefined {
  if (value === undefined) return undefined;
  if (value === null) return [];

  if (Array.isArray(value)) {
    return value
      .map((item) => String(item).trim())
      .filter((item) => item.length > 0);
  }

  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) {
      return emptyMeansUndefined ? undefined : [];
    }
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          return parsed
            .map((item) => String(item).trim())
            .filter((item) => item.length > 0);
        }
      } catch {
        // Fall through to comma-separated parsing
      }
    }
    return trimmed
      .split(',')
      .map((item) => item.trim())
      .filter((item) => item.length > 0);
  }

  return undefined;
}

function parseOptionalInt(value: unknown): number | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  const num = Number(value);
  return Number.isNaN(num) ? (value as number) : num;
}

function parseOptionalBool(value: unknown): boolean | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  if (typeof value === 'boolean') return value;
  if (typeof value === 'string') {
    const lowered = value.trim().toLowerCase();
    if (lowered === 'true' || lowered === '1') return true;
    if (lowered === 'false' || lowered === '0') return false;
  }
  return Boolean(value);
}

function normalizeOptionalText(value: unknown): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (typeof value === 'string') return value.trim();
  return String(value).trim();
}

export class CampaignInteractDto {
  @IsIn(CAMPAIGN_INTERACTION_ACTIONS)
  action!: CampaignInteractionAction;
}

export class AdminCampaignsQueryDto {
  @IsOptional()
  @IsIn(CAMPAIGN_STATUSES)
  status?: CampaignStatus;

  @IsOptional()
  @IsIn(CAMPAIGN_TYPES)
  type?: CampaignType;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  q?: string;
}

export class AdminCreateCampaignDto {
  @IsIn(CAMPAIGN_TYPES)
  type!: CampaignType;

  @IsIn(CAMPAIGN_THEME_CODES)
  themeCode!: CampaignThemeCode;

  @IsOptional()
  @IsIn(CAMPAIGN_STATUSES)
  status?: CampaignStatus;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(2)
  @MaxLength(140)
  titleAr!: string;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(2)
  @MaxLength(140)
  titleEn!: string;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(2)
  @MaxLength(1000)
  bodyAr!: string;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(2)
  @MaxLength(1000)
  bodyEn!: string;

  @IsOptional()
  @Transform(({ value }) => normalizeOptionalText(value))
  @IsString()
  @MaxLength(60)
  badgeAr?: string | null;

  @IsOptional()
  @Transform(({ value }) => normalizeOptionalText(value))
  @IsString()
  @MaxLength(60)
  badgeEn?: string | null;

  @IsOptional()
  @Transform(({ value }) => normalizeOptionalText(value))
  @IsString()
  @MaxLength(60)
  ctaLabelAr?: string | null;

  @IsOptional()
  @Transform(({ value }) => normalizeOptionalText(value))
  @IsString()
  @MaxLength(60)
  ctaLabelEn?: string | null;

  @IsOptional()
  @IsIn(CAMPAIGN_CTA_ACTIONS)
  ctaAction?: CampaignCtaAction;

  @IsOptional()
  @Transform(({ value }) => normalizeOptionalText(value))
  @IsString()
  @MaxLength(500)
  ctaExternalUrl?: string | null;

  @IsOptional()
  @Transform(({ value }) => normalizeOptionalText(value))
  @IsString()
  @MaxLength(40)
  dismissLabelAr?: string | null;

  @IsOptional()
  @Transform(({ value }) => normalizeOptionalText(value))
  @IsString()
  @MaxLength(40)
  dismissLabelEn?: string | null;

  @IsOptional()
  @Transform(({ value }) => parseOptionalInt(value))
  @IsInt()
  @Min(0)
  @Max(1000)
  priority?: number;

  @IsOptional()
  @IsIn(CAMPAIGN_FREQUENCIES)
  frequency?: CampaignFrequency;

  @IsISO8601()
  startsAt!: string;

  @IsISO8601()
  endsAt!: string;

  @IsOptional()
  @Transform(({ value }) => parseStringArrayField(value, false))
  @IsArray()
  @IsIn(COUNTRY_CODES, { each: true })
  targetCountries?: CountryCode[];

  @IsOptional()
  @Transform(({ value }) => parseStringArrayField(value, false))
  @IsArray()
  @IsIn(GENDERS, { each: true })
  targetGenders?: Gender[];

  @IsOptional()
  @Transform(({ value }) => parseStringArrayField(value, false))
  @IsArray()
  @IsIn(PLAN_TIERS, { each: true })
  targetTiers?: PlanTier[];
}

export class AdminUpdateCampaignDto {
  @IsOptional()
  @IsIn(CAMPAIGN_TYPES)
  type?: CampaignType;

  @IsOptional()
  @IsIn(CAMPAIGN_THEME_CODES)
  themeCode?: CampaignThemeCode;

  @IsOptional()
  @IsIn(CAMPAIGN_STATUSES)
  status?: CampaignStatus;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(2)
  @MaxLength(140)
  titleAr?: string;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(2)
  @MaxLength(140)
  titleEn?: string;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(2)
  @MaxLength(1000)
  bodyAr?: string;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(2)
  @MaxLength(1000)
  bodyEn?: string;

  @IsOptional()
  @Transform(({ value }) => normalizeOptionalText(value))
  @IsString()
  @MaxLength(60)
  badgeAr?: string | null;

  @IsOptional()
  @Transform(({ value }) => normalizeOptionalText(value))
  @IsString()
  @MaxLength(60)
  badgeEn?: string | null;

  @IsOptional()
  @Transform(({ value }) => normalizeOptionalText(value))
  @IsString()
  @MaxLength(60)
  ctaLabelAr?: string | null;

  @IsOptional()
  @Transform(({ value }) => normalizeOptionalText(value))
  @IsString()
  @MaxLength(60)
  ctaLabelEn?: string | null;

  @IsOptional()
  @IsIn(CAMPAIGN_CTA_ACTIONS)
  ctaAction?: CampaignCtaAction;

  @IsOptional()
  @Transform(({ value }) => normalizeOptionalText(value))
  @IsString()
  @MaxLength(500)
  ctaExternalUrl?: string | null;

  @IsOptional()
  @Transform(({ value }) => normalizeOptionalText(value))
  @IsString()
  @MaxLength(40)
  dismissLabelAr?: string | null;

  @IsOptional()
  @Transform(({ value }) => normalizeOptionalText(value))
  @IsString()
  @MaxLength(40)
  dismissLabelEn?: string | null;

  @IsOptional()
  @Transform(({ value }) => parseOptionalInt(value))
  @IsInt()
  @Min(0)
  @Max(1000)
  priority?: number;

  @IsOptional()
  @IsIn(CAMPAIGN_FREQUENCIES)
  frequency?: CampaignFrequency;

  @IsOptional()
  @IsISO8601()
  startsAt?: string;

  @IsOptional()
  @IsISO8601()
  endsAt?: string;

  @IsOptional()
  @Transform(({ value }) => parseStringArrayField(value, false))
  @IsArray()
  @IsIn(COUNTRY_CODES, { each: true })
  targetCountries?: CountryCode[];

  @IsOptional()
  @Transform(({ value }) => parseStringArrayField(value, false))
  @IsArray()
  @IsIn(GENDERS, { each: true })
  targetGenders?: Gender[];

  @IsOptional()
  @Transform(({ value }) => parseStringArrayField(value, false))
  @IsArray()
  @IsIn(PLAN_TIERS, { each: true })
  targetTiers?: PlanTier[];

  @IsOptional()
  @Transform(({ value }) => parseOptionalBool(value))
  @IsBoolean()
  removeImage?: boolean;
}
