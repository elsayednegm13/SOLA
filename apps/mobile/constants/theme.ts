export type ThemeMode = 'light' | 'dark';

export interface ThemeColors {
  // Canvas & Surfaces
  bg: string;
  bgSubtle: string;
  surface: string;
  card: string;
  cardMuted: string;
  inputBg: string;
  overlay: string;
  scrimTop: string;
  scrimMid: string;
  scrimBottom: string;

  // Borders & Dividers
  border: string;
  borderStrong: string;
  divider: string;

  // Typography
  text: string;
  textSecondary: string;
  textMuted: string;
  textOnBrand: string;

  // Brand (Crisp Tinder Coral)
  brand: string;
  brandEnd: string;
  brandSoft: string;
  brandBorder: string;

  // Functional & Semantic
  like: string;
  likeSoft: string;
  likeBorder: string;
  nope: string;
  nopeSoft: string;
  superLike: string;
  verified: string;
  verifiedSoft: string;
  verifiedBorder: string;
  boost: string;
  boostSoft: string;
  boostBorder: string;
  gold: string;
  goldDeep: string;
  goldSoft: string;
  goldBorder: string;
  diamond: string;
  diamondSoft: string;
  diamondBorder: string;
  warning: string;
  warningSoft: string;
  warningBorder: string;
  danger: string;
  dangerSoft: string;
  dangerBorder: string;
  white: string;
  black: string;
}

/**
 * Default Theme — Crisp Light-First Editorial (Human, Warm, Clean, Zero Neon)
 */
export const LightColors: ThemeColors = {
  bg: '#FFFFFF',
  bgSubtle: '#F5F6F8',
  surface: '#F5F6F8',
  card: '#FFFFFF',
  cardMuted: '#F9FAFB',
  inputBg: '#F9FAFB',
  overlay: 'rgba(15, 23, 42, 0.48)',
  scrimTop: 'rgba(15, 23, 42, 0.08)',
  scrimMid: 'rgba(15, 23, 42, 0.42)',
  scrimBottom: 'rgba(15, 23, 42, 0.88)',

  border: '#E8ECF0',
  borderStrong: '#D6DCE3',
  divider: '#EEF1F4',

  text: '#111418',
  textSecondary: '#5B6574',
  textMuted: '#8C95A4',
  textOnBrand: '#FFFFFF',

  brand: '#FE3C72',
  brandEnd: '#FF5864',
  brandSoft: '#FFF0F4',
  brandBorder: '#FFD0DE',

  like: '#00C389',
  likeSoft: '#E8FBF4',
  likeBorder: '#B7F0DC',
  nope: '#F43F5E',
  nopeSoft: '#FFF1F3',
  superLike: '#1D9BF0',
  verified: '#1D9BF0',
  verifiedSoft: '#EBF6FF',
  verifiedBorder: '#BFE2FC',
  boost: '#7C3AED',
  boostSoft: '#F3EEFF',
  boostBorder: '#DDD1FE',
  gold: '#D4A017',
  goldDeep: '#B3830B',
  goldSoft: '#FDF8E7',
  goldBorder: '#F2DE9B',
  diamond: '#18181B',
  diamondSoft: '#F4F4F5',
  diamondBorder: '#D4D4D8',
  warning: '#D97706',
  warningSoft: '#FEF6E7',
  warningBorder: '#F9D89C',
  danger: '#DC2626',
  dangerSoft: '#FEF2F2',
  dangerBorder: '#FECACA',
  white: '#FFFFFF',
  black: '#000000',
};

/**
 * Optional Dark Mode — Pure Charcoal (Clean, Calm, Zero Purple Neon)
 */
export const DarkColors: ThemeColors = {
  bg: '#0E1116',
  bgSubtle: '#0A0D12',
  surface: '#161B22',
  card: '#1C2128',
  cardMuted: '#222831',
  inputBg: '#161B22',
  overlay: 'rgba(6, 8, 12, 0.72)',
  scrimTop: 'rgba(14, 17, 22, 0.14)',
  scrimMid: 'rgba(14, 17, 22, 0.56)',
  scrimBottom: 'rgba(14, 17, 22, 0.94)',

  border: '#2B313B',
  borderStrong: '#373F4C',
  divider: '#232932',

  text: '#F4F6F8',
  textSecondary: '#9CA3AF',
  textMuted: '#788292',
  textOnBrand: '#FFFFFF',

  brand: '#FE3C72',
  brandEnd: '#FF5864',
  brandSoft: 'rgba(254, 60, 114, 0.16)',
  brandBorder: 'rgba(254, 60, 114, 0.34)',

  like: '#00C389',
  likeSoft: 'rgba(0, 195, 137, 0.15)',
  likeBorder: 'rgba(0, 195, 137, 0.34)',
  nope: '#F43F5E',
  nopeSoft: 'rgba(244, 63, 94, 0.16)',
  superLike: '#1D9BF0',
  verified: '#1D9BF0',
  verifiedSoft: 'rgba(29, 155, 240, 0.16)',
  verifiedBorder: 'rgba(29, 155, 240, 0.36)',
  boost: '#7C3AED',
  boostSoft: 'rgba(124, 58, 237, 0.18)',
  boostBorder: 'rgba(124, 58, 237, 0.38)',
  gold: '#E5B22B',
  goldDeep: '#C49212',
  goldSoft: 'rgba(212, 160, 23, 0.16)',
  goldBorder: 'rgba(212, 160, 23, 0.38)',
  diamond: '#E4E4E7',
  diamondSoft: 'rgba(228, 228, 231, 0.12)',
  diamondBorder: 'rgba(228, 228, 231, 0.28)',
  warning: '#F59E0B',
  warningSoft: 'rgba(217, 119, 6, 0.16)',
  warningBorder: 'rgba(217, 119, 6, 0.38)',
  danger: '#EF4444',
  dangerSoft: 'rgba(220, 38, 38, 0.16)',
  dangerBorder: 'rgba(220, 38, 38, 0.38)',
  white: '#FFFFFF',
  black: '#000000',
};

export const Fonts = {
  ar: {
    regular: 'IBMPlexSansArabic_400Regular',
    medium: 'IBMPlexSansArabic_500Medium',
    semibold: 'IBMPlexSansArabic_600SemiBold',
    bold: 'IBMPlexSansArabic_700Bold',
  },
  en: {
    regular: 'Poppins_400Regular',
    medium: 'Poppins_500Medium',
    semibold: 'Poppins_600SemiBold',
    bold: 'Poppins_700Bold',
  },
} as const;

export const SPACING = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
  huge: 44,
} as const;

export const RADIUS = {
  xs: 8,
  sm: 12,
  md: 16,
  lg: 20,
  xl: 24,
  pill: 999,
} as const;

export const TYPOGRAPHY = {
  display: { size: 30, lineHeight: 40 },
  title: { size: 24, lineHeight: 34 },
  heading: { size: 19, lineHeight: 28 },
  subheading: { size: 16, lineHeight: 24 },
  body: { size: 14.5, lineHeight: 22 },
  caption: { size: 12.5, lineHeight: 19 },
  micro: { size: 11, lineHeight: 16 },
} as const;

export const Gradients = {
  brand: ['#FE3C72', '#FF5864'] as const,
  gold: ['#E8BA3C', '#D4A017'] as const,
  diamond: ['#27272A', '#18181B'] as const,
  emerald: ['#00C389', '#059669'] as const,
  verified: ['#38BDF8', '#1D9BF0'] as const,
} as const;

export const Shadows = {
  soft: {
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.06,
    shadowRadius: 12,
    elevation: 4,
  },
  card: {
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.08,
    shadowRadius: 16,
    elevation: 5,
  },
  brandButton: {
    shadowColor: '#FE3C72',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.22,
    shadowRadius: 12,
    elevation: 6,
  },
} as const;
