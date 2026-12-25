export const GENDERS = ['male', 'female'] as const;
export type Gender = (typeof GENDERS)[number];

export const LANGUAGES = ['ar', 'en'] as const;
export type Language = (typeof LANGUAGES)[number];

export const COUNTRY_CODES = ['QA', 'SA', 'AE', 'KW', 'JO', 'EG'] as const;
export type CountryCode = (typeof COUNTRY_CODES)[number];

export const PLAN_TIERS = ['free', 'gold', 'diamond'] as const;
export type PlanTier = (typeof PLAN_TIERS)[number];

export const BILLING_CYCLES = ['monthly', 'six_months'] as const;
export type BillingCycle = (typeof BILLING_CYCLES)[number];

export const SKIN_TONE_CODES = ['fair', 'wheatish', 'olive', 'tan', 'deep'] as const;
export type SkinToneCode = (typeof SKIN_TONE_CODES)[number];

export const PRAYER_LEVEL_CODES = [
  'five_daily',
  'most_prayers',
  'striving',
  'occasionally',
] as const;
export type PrayerLevelCode = (typeof PRAYER_LEVEL_CODES)[number];

export const MARRIAGE_TIMELINE_CODES = [
  'within_6_months',
  'six_to_twelve_months',
  'within_2_years',
  'when_right_match',
] as const;
export type MarriageTimelineCode = (typeof MARRIAGE_TIMELINE_CODES)[number];

export const GOVERNORATE_CODES = [
  // Egypt (27 governorates)
  'eg_cairo',
  'eg_giza',
  'eg_alexandria',
  'eg_sharqia',
  'eg_dakahlia',
  'eg_qalyubia',
  'eg_gharbia',
  'eg_monufia',
  'eg_beheira',
  'eg_kafr_el_sheikh',
  'eg_damietta',
  'eg_port_said',
  'eg_ismailia',
  'eg_suez',
  'eg_fayoum',
  'eg_beni_suef',
  'eg_minya',
  'eg_asyut',
  'eg_sohag',
  'eg_qena',
  'eg_luxor',
  'eg_aswan',
  'eg_red_sea',
  'eg_matrouh',
  'eg_new_valley',
  'eg_north_sinai',
  'eg_south_sinai',
  // Saudi Arabia (13 administrative regions)
  'sa_riyadh',
  'sa_makkah',
  'sa_madinah',
  'sa_eastern',
  'sa_qassim',
  'sa_asir',
  'sa_tabuk',
  'sa_hail',
  'sa_northern_borders',
  'sa_jazan',
  'sa_najran',
  'sa_al_baha',
  'sa_al_jouf',
  // UAE (7 emirates)
  'ae_dubai',
  'ae_abu_dhabi',
  'ae_sharjah',
  'ae_ajman',
  'ae_ras_al_khaimah',
  'ae_fujairah',
  'ae_umm_al_quwain',
  // Kuwait (6 governorates)
  'kw_capital',
  'kw_hawalli',
  'kw_farwaniya',
  'kw_ahmadi',
  'kw_jahra',
  'kw_mubarak_al_kabeer',
  // Qatar (8 municipalities)
  'qa_doha',
  'qa_al_rayyan',
  'qa_al_daayen',
  'qa_al_wakrah',
  'qa_al_khor',
  'qa_umm_salal',
  'qa_al_shamal',
  'qa_al_shahaniya',
  // Jordan (12 governorates)
  'jo_amman',
  'jo_irbid',
  'jo_zarqa',
  'jo_aqaba',
  'jo_balqa',
  'jo_madaba',
  'jo_karak',
  'jo_jerash',
  'jo_ajloun',
  'jo_mafraq',
  'jo_tafilah',
  'jo_maan',
] as const;
export type GovernorateCode = (typeof GOVERNORATE_CODES)[number];

export const CITY_CODES = [
  // Legacy 9 launch city codes preserved verbatim for 100% backwards compatibility
  'doha',
  'riyadh',
  'jeddah',
  'dubai',
  'abu_dhabi',
  'kuwait_city',
  'amman',
  'cairo',
  'alexandria',
  // Egypt cities & districts
  'nasr_city',
  'maadi',
  'new_cairo',
  'heliopolis',
  'helwan',
  'shorouk',
  'rehab',
  'shubra',
  'dokki',
  'agouza',
  'sixth_of_october',
  'sheikh_zayed',
  'haram',
  'faisal',
  'mohandessin',
  'smouha',
  'sidi_gaber',
  'montaza',
  'miami',
  'agami',
  'borg_el_arab',
  'zagazig',
  'tenth_of_ramadan',
  'bilbeis',
  'minya_el_qamh',
  'faqous',
  'abu_hammad',
  'mansoura',
  'talkha',
  'mit_ghamr',
  'sinbillawin',
  'banha',
  'obour',
  'shubra_el_kheima',
  'qalyub',
  'tanta',
  'mahalla_el_kubra',
  'kafr_el_zayat',
  'zefta',
  'shibin_el_kom',
  'sadat_city',
  'menouf',
  'ashmoun',
  'damanhour',
  'kafr_el_dawwar',
  'rashid',
  'kafr_el_sheikh_city',
  'desouk',
  'baltim',
  'damietta_city',
  'new_damietta',
  'ras_el_bar',
  'port_said_city',
  'port_fouad',
  'ismailia_city',
  'fayed',
  'qantara',
  'suez_city',
  'ain_sokhna',
  'fayoum_city',
  'sinnuris',
  'ibshaway',
  'beni_suef_city',
  'new_beni_suef',
  'al_wasta',
  'minya_city',
  'mallawi',
  'samalut',
  'asyut_city',
  'new_asyut',
  'dayrout',
  'sohag_city',
  'akhmim',
  'girga',
  'qena_city',
  'nag_hammadi',
  'qus',
  'luxor_city',
  'esna',
  'armant',
  'aswan_city',
  'kom_ombo',
  'edfu',
  'hurghada',
  'safaga',
  'marsa_alam',
  'marsa_matrouh',
  'el_alamein',
  'siwa',
  'kharga',
  'dakhla',
  'farafra',
  'arish',
  'bir_al_abd',
  'sheikh_zuweid',
  'sharm_el_sheikh',
  'dahab',
  'el_tor',
  // Saudi Arabia cities
  'al_kharj',
  'diriyah',
  'al_majmaah',
  'makkah',
  'taif',
  'rabigh',
  'madinah',
  'yanbu',
  'al_ula',
  'dammam',
  'khobar',
  'dhahran',
  'al_ahsa',
  'jubail',
  'buraidah',
  'unaizah',
  'ar_rass',
  'abha',
  'khamis_mushait',
  'bisha',
  'tabuk',
  'neom',
  'umluj',
  'hail',
  'baqaa',
  'arar',
  'rafha',
  'turaif',
  'jazan',
  'sabya',
  'abu_arish',
  'najran',
  'sharurah',
  'al_baha',
  'baljurashi',
  'sakaka',
  'qurayyat',
  'dumat_al_jandal',
  // UAE cities & areas
  'jumeirah',
  'dubai_marina',
  'mirdif',
  'al_ain',
  'khalifa_city',
  'al_dhafra',
  'sharjah',
  'khor_fakkan',
  'kalba',
  'ajman',
  'masfout',
  'ras_al_khaimah',
  'al_jazirah_al_hamra',
  'fujairah',
  'dibba_al_fujairah',
  'umm_al_quwain',
  'falaj_al_mualla',
  // Kuwait areas
  'kaifan',
  'shamiya',
  'qadsiya',
  'hawalli',
  'salmiya',
  'jabriya',
  'mishref',
  'farwaniya',
  'khaitan',
  'ardhiya',
  'ahmadi',
  'fahaheel',
  'mangaf',
  'mahboula',
  'jahra',
  'saad_al_abdullah',
  'mubarak_al_kabeer',
  'sabah_al_salem',
  'qurain',
  // Qatar cities & areas
  'west_bay',
  'the_pearl',
  'al_sadd',
  'al_rayyan',
  'muaither',
  'education_city',
  'al_waab',
  'lusail',
  'al_kheesa',
  'leabaib',
  'al_wakrah',
  'al_wukair',
  'mesaieed',
  'al_khor',
  'al_thakhira',
  'umm_salal',
  'al_kharaitiyat',
  'madinat_ash_shamal',
  'al_ruwais',
  'al_shahaniya',
  'dukhan',
  // Jordan cities & districts
  'abdoun',
  'khalda',
  'sweifieh',
  'marj_al_hamam',
  'irbid',
  'ramtha',
  'kufr_yuba',
  'zarqa',
  'russeifa',
  'hashemiyah',
  'aqaba',
  'wadi_rum',
  'salt',
  'fuheis',
  'ain_al_basha',
  'madaba',
  'dhiban',
  'karak',
  'mutah',
  'jerash',
  'sakib',
  'ajloun',
  'anjara',
  'mafraq',
  'ruwaishid',
  'tafilah',
  'buseira',
  'maan',
  'petra_wadi_musa',
] as const;
export type CityCode = (typeof CITY_CODES)[number];

export const ID_DOC_TYPES = ['national_id', 'passport', 'driver_license'] as const;
export type IdDocType = (typeof ID_DOC_TYPES)[number];

export const ID_VERIFICATION_STATUSES = [
  'none',
  'pending',
  'verified',
  'rejected',
] as const;
export type IdVerificationStatus = (typeof ID_VERIFICATION_STATUSES)[number];

export const MATCH_REQUEST_STATUSES = [
  'pending',
  'accepted',
  'declined',
  'expired',
] as const;
export type MatchRequestStatus = (typeof MATCH_REQUEST_STATUSES)[number];

export const CHAT_STAGES = [
  'icebreaker',
  'chat',
  'serious_pending',
  'serious_confirmed',
  'closed',
] as const;
export type ChatStage = (typeof CHAT_STAGES)[number];

export const ADMIN_ROLES = [
  'super_admin',
  'female_moderator',
  'male_moderator',
  'kyc_officer',
  'finance_manager',
  'support_agent',
] as const;
export type AdminRole = (typeof ADMIN_ROLES)[number];

export const ADMIN_PERMISSION_CODES = [
  'dashboard.view',
  'users.view',
  'users.moderate',
  'users.delete',
  'users.demo',
  'kyc.review',
  'reports.review',
  'support.manage',
  'finance.view',
  'finance.manage',
  'content.manage',
  'campaigns.manage',
  'settings.manage',
  'staff.manage',
] as const;
export type AdminPermissionCode = (typeof ADMIN_PERMISSION_CODES)[number];

export const ADMIN_PERMISSION_GROUPS = [
  'dashboard',
  'users',
  'safety',
  'support',
  'finance',
  'content',
  'system',
] as const;
export type AdminPermissionGroup = (typeof ADMIN_PERMISSION_GROUPS)[number];

export const REPORT_REASON_CODES = [
  'inappropriate_language',
  'external_contact_solicitation',
  'fake_profile',
  'harassment',
  'other',
] as const;
export type ReportReasonCode = (typeof REPORT_REASON_CODES)[number];

export const PAYMENT_CHANNEL_TYPES = [
  'store_iap',
  'online_gateway',
  'manual_transfer',
] as const;
export type PaymentChannelType = (typeof PAYMENT_CHANNEL_TYPES)[number];

export const PAYMENT_PROVIDER_CODES = [
  'google_play',
  'apple_iap',
  'myfatoorah',
  'tap',
  'paymob',
  'fawry',
  'skipcash',
  'instapay',
  'vodafone_cash',
  'bank_transfer',
  'cliq',
  'stc_pay',
  'web_sandbox',
] as const;
export type PaymentProviderCode = (typeof PAYMENT_PROVIDER_CODES)[number];

export const MANUAL_PAYMENT_STATUSES = [
  'pending',
  'approved',
  'rejected',
  'cancelled',
] as const;
export type ManualPaymentStatus = (typeof MANUAL_PAYMENT_STATUSES)[number];

export const SUPPORT_TICKET_CATEGORIES = [
  'billing_activation',
  'technical_issue',
  'verification_help',
  'safety_privacy',
  'other',
] as const;
export type SupportTicketCategory = (typeof SUPPORT_TICKET_CATEGORIES)[number];

export const SUPPORT_TICKET_STATUSES = [
  'open',
  'in_progress',
  'waiting_user',
  'resolved',
  'closed',
] as const;
export type SupportTicketStatus = (typeof SUPPORT_TICKET_STATUSES)[number];

export const SUPPORT_TICKET_PRIORITIES = [
  'low',
  'normal',
  'high',
  'urgent',
] as const;
export type SupportTicketPriority = (typeof SUPPORT_TICKET_PRIORITIES)[number];

export const EXPLORE_CATEGORY_CODES = [
  'ready_soon',
  'verified_id',
  'same_city',
  'active_now',
  'new_members',
  'family_oriented',
] as const;
export type ExploreCategoryCode = (typeof EXPLORE_CATEGORY_CODES)[number];

export const INTEREST_CODES = [
  'coffee',
  'travel',
  'reading',
  'fitness',
  'cooking',
  'photography',
  'technology',
  'entrepreneurship',
  'quran_learning',
  'volunteering',
  'podcasts',
  'movies',
  'football',
  'nature',
  'art_design',
  'family_time',
  'cars',
  'languages',
  'swimming',
  'writing',
  'finance',
  'horses',
  'board_games',
  'minimalism',
] as const;
export type InterestCode = (typeof INTEREST_CODES)[number];

export const PROMPT_TEMPLATE_CODES = [
  'ideal_weekend',
  'life_goal_5y',
  'non_negotiable_value',
  'simple_joy',
  'family_means',
  'dream_travel',
  'my_superpower',
  'best_advice',
  'morning_or_night',
  'green_flag',
] as const;
export type PromptTemplateCode = (typeof PROMPT_TEMPLATE_CODES)[number];

// =============================================================================
// PHASE 12A: IN-APP CAMPAIGNS, OCCASIONS & OFFERS
// =============================================================================

export const CAMPAIGN_TYPES = ['announcement', 'occasion', 'offer'] as const;
export type CampaignType = (typeof CAMPAIGN_TYPES)[number];

export const CAMPAIGN_THEME_CODES = [
  'brand_coral',
  'gold_offer',
  'eid_festive',
  'ramadan_nights',
  'national_day',
  'royal_emerald',
] as const;
export type CampaignThemeCode = (typeof CAMPAIGN_THEME_CODES)[number];

export const CAMPAIGN_STATUSES = ['draft', 'active', 'paused', 'archived'] as const;
export type CampaignStatus = (typeof CAMPAIGN_STATUSES)[number];

export const CAMPAIGN_FREQUENCIES = ['once_per_user', 'once_per_day', 'every_session'] as const;
export type CampaignFrequency = (typeof CAMPAIGN_FREQUENCIES)[number];

export const CAMPAIGN_CTA_ACTIONS = [
  'none',
  'open_plans',
  'open_explore',
  'open_verify',
  'open_profile_edit',
  'external_url',
] as const;
export type CampaignCtaAction = (typeof CAMPAIGN_CTA_ACTIONS)[number];

export const CAMPAIGN_INTERACTION_ACTIONS = ['viewed', 'clicked', 'dismissed'] as const;
export type CampaignInteractionAction = (typeof CAMPAIGN_INTERACTION_ACTIONS)[number];

// =============================================================================
// PHASE 13.2: INTEGRATIONS, GROUPED NOTIFICATIONS & PREMIUM MOBILE FEATURES
// =============================================================================

export const INTEGRATION_PROVIDER_CODES = ['whatsapp_cloud', 'resend_email'] as const;
export type IntegrationProviderCode = (typeof INTEGRATION_PROVIDER_CODES)[number];

export const INTEGRATION_MODES = ['sandbox', 'live'] as const;
export type IntegrationMode = (typeof INTEGRATION_MODES)[number];

export const ADMIN_NOTIFICATION_CATEGORIES = ['support', 'kyc', 'safety', 'finance'] as const;
export type AdminNotificationCategory = (typeof ADMIN_NOTIFICATION_CATEGORIES)[number];

export const LIKES_FILTER_CODES = [
  'all',
  'verified',
  'active_now',
  'same_governorate',
  'super_like',
] as const;
export type LikesFilterCode = (typeof LIKES_FILTER_CODES)[number];

export const MESSAGE_REACTION_EMOJIS = ['❤️', '👍', '😊', '🙏', '👏'] as const;
export type MessageReactionEmoji = (typeof MESSAGE_REACTION_EMOJIS)[number];

export interface CompatibilityBreakdownFactor {
  key: string;
  labelAr: string;
  labelEn: string;
  matched: boolean;
}

export interface CompatibilityBreakdown {
  score: number;
  factors: CompatibilityBreakdownFactor[];
}

export interface ProfileStrengthMissingStep {
  key: string;
  labelAr: string;
  labelEn: string;
  route: string;
}

export interface ProfileStrengthSummary {
  score: number;
  completedCount: number;
  totalCount: number;
  missingSteps: ProfileStrengthMissingStep[];
}
