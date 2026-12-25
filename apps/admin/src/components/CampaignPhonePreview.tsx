'use client';

import {
  CAMPAIGN_CTA_ACTION_LOOKUPS,
  CAMPAIGN_FREQUENCY_LOOKUPS,
  CAMPAIGN_THEME_LOOKUPS,
  CAMPAIGN_TYPE_LOOKUPS,
  COUNTRY_LOOKUPS,
  GENDER_LOOKUPS,
  PLAN_TIER_LOOKUPS,
  type CampaignCtaAction,
  type CampaignFrequency,
  type CampaignThemeCode,
  type CampaignType,
  type CountryCode,
  type Gender,
  type PlanTier,
} from '@sola/shared';
import { useState } from 'react';
import { CloseIcon } from './Icons';

export interface CampaignPreviewDraft {
  type: CampaignType;
  themeCode: CampaignThemeCode;
  titleAr: string;
  titleEn: string;
  bodyAr: string;
  bodyEn: string;
  badgeAr?: string | null;
  badgeEn?: string | null;
  imageUrl?: string | null;
  ctaLabelAr?: string | null;
  ctaLabelEn?: string | null;
  ctaAction: CampaignCtaAction;
  ctaExternalUrl?: string | null;
  dismissLabelAr?: string | null;
  dismissLabelEn?: string | null;
  frequency: CampaignFrequency;
  priority: number;
  targetCountries: CountryCode[];
  targetGenders: Gender[];
  targetTiers: PlanTier[];
}

function DecorativeMotifSvg({
  motif,
  secondaryHex,
}: {
  motif: (typeof CAMPAIGN_THEME_LOOKUPS)[CampaignThemeCode]['decorativeMotif'];
  secondaryHex: string;
}) {
  switch (motif) {
    case 'crescent_lantern':
    case 'ramadan_stars':
      return (
        <svg
          viewBox="0 0 280 96"
          className="h-24 w-full"
          fill="none"
          aria-hidden="true"
        >
          {/* Hanging strings */}
          <path d="M52 0v22M228 0v28M140 0v14" stroke="rgba(255,255,255,0.45)" strokeWidth="1.4" />
          {/* Left Lantern */}
          <rect x="44" y="22" width="16" height="22" rx="6" fill={secondaryHex} fillOpacity="0.92" />
          <path d="M48 28h8M48 34h8" stroke="#fff" strokeOpacity="0.7" strokeWidth="1.2" strokeLinecap="round" />
          {/* Right Lantern */}
          <rect x="220" y="28" width="16" height="22" rx="6" fill={secondaryHex} fillOpacity="0.92" />
          <path d="M224 34h8M224 40h8" stroke="#fff" strokeOpacity="0.7" strokeWidth="1.2" strokeLinecap="round" />
          {/* Center Crescent */}
          <path
            d="M148 22a19 19 0 1 0 16 28 15 15 0 1 1-16-28Z"
            fill="#FDE68A"
          />
          {/* Subtle Stars */}
          <circle cx="96" cy="24" r="2.2" fill="#FEF3C7" fillOpacity="0.85" />
          <circle cx="186" cy="22" r="2.5" fill="#FEF3C7" fillOpacity="0.85" />
          <circle cx="110" cy="54" r="1.6" fill="#FFFFFF" fillOpacity="0.65" />
          <circle cx="176" cy="56" r="1.8" fill="#FFFFFF" fillOpacity="0.65" />
          <circle cx="74" cy="60" r="1.4" fill="#FDE68A" fillOpacity="0.75" />
          <circle cx="204" cy="62" r="1.5" fill="#FDE68A" fillOpacity="0.75" />
        </svg>
      );
    case 'gold_ribbon':
      return (
        <svg viewBox="0 0 280 96" className="h-24 w-full" fill="none" aria-hidden="true">
          <circle cx="140" cy="48" r="32" fill="rgba(255,255,255,0.14)" />
          <path
            d="m118 56 6-22 16 12 16-12 6 22H118Z"
            fill="#FEF3C7"
            stroke="#FFFBEB"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <rect x="120" y="60" width="40" height="5" rx="2.5" fill="#FDE68A" />
          <circle cx="82" cy="30" r="3" fill="#FEF3C7" fillOpacity="0.75" />
          <circle cx="200" cy="34" r="2.5" fill="#FEF3C7" fillOpacity="0.75" />
          <circle cx="94" cy="68" r="2" fill="#FFFFFF" fillOpacity="0.6" />
          <circle cx="190" cy="64" r="2" fill="#FFFFFF" fillOpacity="0.6" />
        </svg>
      );
    case 'national_emblem':
      return (
        <svg viewBox="0 0 280 96" className="h-24 w-full" fill="none" aria-hidden="true">
          <circle cx="140" cy="48" r="30" fill="rgba(255,255,255,0.14)" />
          <path
            d="M140 24v44M140 44c-10-12-22-12-26-8M140 44c10-12 22-12 26-8M140 52c-9-7-18-6-22-2M140 52c9-7 18-6 22-2"
            stroke="#FFFFFF"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <circle cx="84" cy="34" r="2.4" fill="#BBF7D0" fillOpacity="0.8" />
          <circle cx="196" cy="34" r="2.4" fill="#BBF7D0" fillOpacity="0.8" />
        </svg>
      );
    case 'emerald_seal':
      return (
        <svg viewBox="0 0 280 96" className="h-24 w-full" fill="none" aria-hidden="true">
          <circle cx="140" cy="48" r="30" fill="rgba(255,255,255,0.14)" />
          <path
            d="M140 24 118 33v16c0 13 9.2 22.5 22 26 12.8-3.5 22-13 22-26V33l-22-9Z"
            fill="rgba(255,255,255,0.22)"
            stroke="#FFFFFF"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path
            d="m131 48 6.5 6.5L150 42"
            stroke="#FFFFFF"
            strokeWidth="2.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 280 96" className="h-24 w-full" fill="none" aria-hidden="true">
          <circle cx="140" cy="48" r="30" fill="rgba(255,255,255,0.16)" />
          <path
            d="m140 24 5.5 16.5L162 46l-16.5 5.5L140 68l-5.5-16.5L118 46l16.5-5.5L140 24Z"
            fill="#FFFFFF"
            fillOpacity="0.95"
          />
          <circle cx="86" cy="32" r="2.6" fill="#FFFFFF" fillOpacity="0.65" />
          <circle cx="196" cy="60" r="2.6" fill="#FFFFFF" fillOpacity="0.65" />
        </svg>
      );
  }
}

export function CampaignPhonePreview({ draft }: { draft: CampaignPreviewDraft }) {
  const [lang, setLang] = useState<'ar' | 'en'>('ar');
  const [mode, setMode] = useState<'light' | 'dark'>('light');

  const theme = CAMPAIGN_THEME_LOOKUPS[draft.themeCode] ?? CAMPAIGN_THEME_LOOKUPS.brand_coral;
  const isAr = lang === 'ar';
  const isDark = mode === 'dark';

  const title = (isAr ? draft.titleAr : draft.titleEn).trim() || (isAr ? 'عنوان الحملة هنا' : 'Campaign Title Here');
  const body =
    (isAr ? draft.bodyAr : draft.bodyEn).trim() ||
    (isAr
      ? 'اكتب نص الإعلان أو التهنئة أو تفاصيل العرض ليظهر للمستخدمين بشكل أنيق وواضح.'
      : 'Write your announcement, occasion greeting, or special offer details here.');
  const badge = (isAr ? draft.badgeAr : draft.badgeEn)?.trim() || '';

  const showCta = draft.ctaAction !== 'none';
  const ctaFallback =
    draft.ctaAction === 'open_plans'
      ? isAr
        ? 'استكشف الباقات'
        : 'Explore Plans'
      : draft.ctaAction === 'open_explore'
        ? isAr
          ? 'افتح استكشف'
          : 'Open Explore'
        : draft.ctaAction === 'open_verify'
          ? isAr
            ? 'وثّق حسابك الآن'
            : 'Verify Account'
          : draft.ctaAction === 'open_profile_edit'
            ? isAr
              ? 'أكمل ملفك الآن'
              : 'Update Profile'
            : isAr
              ? 'اعرف المزيد'
              : 'Learn More';

  const ctaLabel = (isAr ? draft.ctaLabelAr : draft.ctaLabelEn)?.trim() || ctaFallback;
  const dismissLabel =
    (isAr ? draft.dismissLabelAr : draft.dismissLabelEn)?.trim() ||
    (isAr ? 'لاحقاً' : 'Maybe later');

  return (
    <div className="flex flex-col items-center">
      {/* Preview Controls */}
      <div className="mb-3 flex w-full max-w-[330px] items-center justify-between gap-2">
        <div className="inline-flex rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-0.5 text-[11px] font-semibold">
          <button
            type="button"
            onClick={() => setLang('ar')}
            className={`rounded-lg px-2.5 py-1 transition ${
              lang === 'ar'
                ? 'bg-[var(--surface)] text-[var(--brand-text)] shadow-xs'
                : 'text-[var(--text-muted)]'
            }`}
          >
            عربي
          </button>
          <button
            type="button"
            onClick={() => setLang('en')}
            className={`rounded-lg px-2.5 py-1 transition ${
              lang === 'en'
                ? 'bg-[var(--surface)] text-[var(--brand-text)] shadow-xs'
                : 'text-[var(--text-muted)]'
            }`}
          >
            EN
          </button>
        </div>

        <span className="text-[11px] font-bold text-[var(--text-muted)]">معاينة حيّة فورية</span>

        <div className="inline-flex rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-0.5 text-[11px] font-semibold">
          <button
            type="button"
            onClick={() => setMode('light')}
            className={`rounded-lg px-2.5 py-1 transition ${
              mode === 'light'
                ? 'bg-[var(--surface)] text-[var(--text)] shadow-xs'
                : 'text-[var(--text-muted)]'
            }`}
          >
            فاتح
          </button>
          <button
            type="button"
            onClick={() => setMode('dark')}
            className={`rounded-lg px-2.5 py-1 transition ${
              mode === 'dark'
                ? 'bg-[var(--surface)] text-[var(--text)] shadow-xs'
                : 'text-[var(--text-muted)]'
            }`}
          >
            داكن
          </button>
        </div>
      </div>

      {/* Realistic Phone Mockup */}
      <div className="relative w-full max-w-[330px] overflow-hidden rounded-[38px] border-[7px] border-slate-900 bg-slate-900 shadow-xl">
        {/* Screen Viewport */}
        <div
          dir={isAr ? 'rtl' : 'ltr'}
          className="relative flex min-h-[540px] flex-col justify-between overflow-hidden rounded-[31px]"
          style={{
            backgroundColor: isDark ? '#121417' : '#F8F9FB',
          }}
        >
          {/* Phone Status Bar */}
          <div
            className="relative z-10 flex items-center justify-between px-5 pb-1 pt-2.5 text-[10px] font-bold"
            style={{ color: isDark ? '#E2E8F0' : '#0F172A' }}
          >
            <span dir="ltr">9:41</span>
            <div className="h-4 w-20 rounded-full bg-slate-950" />
            <div className="flex items-center gap-1" dir="ltr">
              <span>5G</span>
              <span className="inline-block h-2.5 w-4 rounded-xs border border-current p-[1px]">
                <span className="block h-full w-3/4 bg-current" />
              </span>
            </div>
          </div>

          {/* Simulated Blurred Sola Background Screen */}
          <div className="pointer-events-none absolute inset-x-4 bottom-14 top-12 flex flex-col gap-3 opacity-35">
            <div className="flex items-center justify-between px-1">
              <div className="h-4 w-16 rounded-full bg-slate-400/50" />
              <div className="h-6 w-6 rounded-full bg-slate-400/50" />
            </div>
            <div className="flex-1 rounded-3xl bg-slate-400/35" />
            <div className="flex justify-center gap-4 pb-1">
              <div className="h-9 w-9 rounded-full bg-slate-400/45" />
              <div className="h-11 w-11 rounded-full bg-rose-400/55" />
              <div className="h-9 w-9 rounded-full bg-slate-400/45" />
            </div>
          </div>

          {/* Modal Backdrop + Actual In-App Popup */}
          <div className="relative z-20 flex flex-1 items-center justify-center bg-slate-950/55 px-4 py-6 backdrop-blur-[1.5px]">
            <div
              className="relative w-full overflow-hidden rounded-[24px] shadow-2xl"
              style={{
                backgroundColor: isDark ? '#181B22' : '#FFFFFF',
                border: isDark ? '1px solid #2A303C' : '1px solid rgba(15,23,42,0.08)',
              }}
            >
              {/* Mandatory Close X Button */}
              <button
                type="button"
                tabIndex={-1}
                aria-label={isAr ? 'إغلاق' : 'Close'}
                className={`absolute top-3 z-30 flex h-7 w-7 items-center justify-center rounded-full bg-black/40 text-white backdrop-blur-xs ${
                  isAr ? 'left-3' : 'right-3'
                }`}
              >
                <CloseIcon className="h-3.5 w-3.5" />
              </button>

              {/* Hero Image OR Themed Decorative Banner */}
              {draft.imageUrl ? (
                <div className="relative h-36 w-full overflow-hidden">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={draft.imageUrl}
                    alt={title}
                    className="h-full w-full object-cover"
                  />
                  <div
                    className="absolute inset-0"
                    style={{
                      background:
                        'linear-gradient(180deg, rgba(15,23,42,0.12) 0%, rgba(15,23,42,0.48) 100%)',
                    }}
                  />
                  {badge ? (
                    <span
                      className={`absolute bottom-2.5 rounded-full px-2.5 py-0.5 text-[10px] font-bold shadow-xs ${
                        isAr ? 'right-3' : 'left-3'
                      }`}
                      style={{
                        backgroundColor: theme.badgeBg,
                        color: theme.badgeText,
                      }}
                    >
                      {badge}
                    </span>
                  ) : null}
                </div>
              ) : (
                <div
                  className="relative flex flex-col items-center justify-center overflow-hidden px-4 pb-3 pt-4"
                  style={{
                    background: `linear-gradient(135deg, ${theme.gradientFrom} 0%, ${theme.gradientTo} 100%)`,
                  }}
                >
                  <DecorativeMotifSvg
                    motif={theme.decorativeMotif}
                    secondaryHex={theme.secondaryHex}
                  />
                </div>
              )}

              {/* Content Section */}
              <div className="px-4 pb-4 pt-3.5 text-center">
                {badge && !draft.imageUrl ? (
                  <div className="mb-2 flex justify-center">
                    <span
                      className="inline-flex items-center rounded-full px-2.5 py-0.5 text-[10px] font-bold"
                      style={{
                        backgroundColor: theme.badgeBg,
                        color: theme.badgeText,
                      }}
                    >
                      {badge}
                    </span>
                  </div>
                ) : null}

                <h4
                  className="text-[15px] font-bold leading-snug"
                  style={{ color: isDark ? '#F8FAFC' : '#0F172A' }}
                >
                  {title}
                </h4>

                <p
                  className="mt-2 whitespace-pre-line text-[11.5px] leading-relaxed"
                  style={{ color: isDark ? '#CBD5E1' : '#475569' }}
                >
                  {body}
                </p>

                {/* Primary CTA + Mandatory Skip Button */}
                <div className="mt-4 space-y-2">
                  {showCta ? (
                    <div
                      className="w-full rounded-xl px-4 py-2.5 text-center text-xs font-bold text-white shadow-sm"
                      style={{
                        background: `linear-gradient(135deg, ${theme.gradientFrom} 0%, ${theme.gradientTo} 100%)`,
                      }}
                    >
                      {ctaLabel}
                    </div>
                  ) : null}

                  <div
                    className="w-full rounded-xl px-4 py-2 text-center text-[11.5px] font-semibold"
                    style={{
                      color: isDark ? '#94A3B8' : '#64748B',
                      backgroundColor: isDark ? 'rgba(255,255,255,0.05)' : '#F1F5F9',
                    }}
                  >
                    {dismissLabel}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Bottom Home Indicator */}
          <div
            className="relative z-10 flex items-center justify-center py-2"
            style={{ backgroundColor: isDark ? '#121417' : '#FFFFFF' }}
          >
            <div
              className="h-1 w-24 rounded-full"
              style={{ backgroundColor: isDark ? '#334155' : '#CBD5E1' }}
            />
          </div>
        </div>
      </div>

      {/* Live Targeting & Delivery Summary Pill */}
      <div className="mt-3 w-full max-w-[330px] rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-3 text-[11px] leading-relaxed text-[var(--text-secondary)]">
        <div className="flex flex-wrap items-center justify-between gap-1 font-semibold text-[var(--text)]">
          <span>{CAMPAIGN_TYPE_LOOKUPS[draft.type].ar}</span>
          <span className="tabular-nums text-[var(--text-muted)]">أولوية #{draft.priority}</span>
        </div>
        <div className="mt-1.5 space-y-0.5 text-[10.5px]">
          <div>
            <strong>الوتيرة:</strong> {CAMPAIGN_FREQUENCY_LOOKUPS[draft.frequency].ar}
          </div>
          <div>
            <strong>الدول:</strong>{' '}
            {draft.targetCountries.length === 0
              ? 'جميع الدول الـ 6'
              : draft.targetCountries.map((c) => COUNTRY_LOOKUPS[c]?.name.ar ?? c).join('، ')}
          </div>
          <div>
            <strong>الفئة:</strong>{' '}
            {draft.targetGenders.length === 0
              ? 'الجنسين'
              : draft.targetGenders.map((g) => GENDER_LOOKUPS[g]?.ar ?? g).join('، ')}{' '}
            •{' '}
            {draft.targetTiers.length === 0
              ? 'كل الباقات'
              : draft.targetTiers.map((t) => PLAN_TIER_LOOKUPS[t]?.ar ?? t).join('، ')}
          </div>
          {draft.ctaAction !== 'none' ? (
            <div>
              <strong>الإجراء:</strong> {CAMPAIGN_CTA_ACTION_LOOKUPS[draft.ctaAction].ar}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
