export const BUSINESS_RULES = {
  /** Daily discovery proposal/like quota for Free tier male accounts */
  FREE_DAILY_PROPOSALS_LIMIT: 5,
  /** Effectively unlimited daily proposals for Gold/Diamond & verified female accounts */
  PREMIUM_DAILY_PROPOSALS_LIMIT: 999,

  /** OTP verification security constraints */
  OTP_LENGTH: 6,
  OTP_TTL_SECONDS: 180,
  OTP_MAX_ATTEMPTS: 5,
  OTP_RESEND_COOLDOWN_SECONDS: 60,

  /** Automatic purge window for encrypted KYC documents after review decision */
  KYC_DOCUMENT_RETENTION_HOURS: 72,

  /** Default cap on simultaneous active serious conversations per user */
  DEFAULT_MAX_ACTIVE_SERIOUS_CHATS: 3,

  /** Women's protected inbox daily incoming request cap defaults */
  DEFAULT_DAILY_REQUEST_CAP: 10,
  ALLOWED_DAILY_REQUEST_CAPS: [5, 10, 15, 20] as const,

  /** Weekly curated Diamond shortlist count */
  DIAMOND_WEEKLY_SHORTLIST_SIZE: 3,

  /** Super Like weekly quotas per effective tier */
  SUPER_LIKE_WEEKLY_QUOTA: {
    free: 1,
    gold: 5,
    diamond: 10,
  },

  /** Profile Boost (30 min) monthly quotas per effective tier */
  BOOST_MONTHLY_QUOTA: {
    free: 0,
    gold: 1,
    diamond: 3,
  },
  BOOST_DURATION_MINUTES: 30,

  /** Activity presence & Explore windows */
  ONLINE_NOW_WINDOW_MINUTES: 10,
  RECENTLY_ACTIVE_WINDOW_HOURS: 24,
  NEW_MEMBER_WINDOW_DAYS: 14,
} as const;

export const PROFILE_LIMITS = {
  MIN_AGE: 18,
  MAX_AGE: 75,
  MIN_HEIGHT_CM: 120,
  MAX_HEIGHT_CM: 230,
  MIN_WEIGHT_KG: 35,
  MAX_WEIGHT_KG: 200,
  MIN_NAME_LENGTH: 2,
  MAX_NAME_LENGTH: 40,
  MIN_BIO_LENGTH: 15,
  MAX_BIO_LENGTH: 500,
  MIN_INTRO_NOTE_LENGTH: 6,
  MAX_INTRO_NOTE_LENGTH: 180,
  MIN_ICEBREAKER_ANSWER_LENGTH: 8,
  MAX_ICEBREAKER_ANSWER_LENGTH: 320,
  MAX_VOICE_BIO_SECONDS: 30,
  MAX_CHAT_MESSAGE_LENGTH: 2000,
  MAX_INTERESTS: 8,
  MAX_PROMPTS: 3,
  MIN_PROMPT_ANSWER_LENGTH: 4,
  MAX_PROMPT_ANSWER_LENGTH: 180,
} as const;

export const MEDIA_CONSTRAINTS = {
  /** Pre-signed URL expiration for private media & approved clear photos */
  SIGNED_URL_TTL_SECONDS: 300,
  /** Maximum upload file sizes in bytes */
  MAX_PROFILE_PHOTO_BYTES: 5 * 1024 * 1024,
  MAX_CHAT_PHOTO_BYTES: 5 * 1024 * 1024,
  MAX_KYC_DOCUMENT_BYTES: 10 * 1024 * 1024,
  MAX_VOICE_BIO_BYTES: 3 * 1024 * 1024,
  /** Canonical storage buckets (MinIO local / S3-compatible production) */
  BUCKETS: {
    PUBLIC_BLURRED: 'sola-public-blurred',
    PRIVATE_MEDIA: 'sola-private-media',
    KYC_ENCRYPTED: 'sola-kyc-encrypted',
  },
} as const;
