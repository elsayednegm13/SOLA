import {
  ADMIN_PERMISSION_CODES,
  type AdminNotificationCategory,
  type AdminPermissionCode,
  type AdminPermissionGroup,
  type AdminRole,
  type BillingCycle,
  type CampaignCtaAction,
  type CampaignFrequency,
  type CampaignInteractionAction,
  type CampaignStatus,
  type CampaignThemeCode,
  type CampaignType,
  type ChatStage,
  type CityCode,
  type CountryCode,
  type ExploreCategoryCode,
  type Gender,
  type GovernorateCode,
  type IdDocType,
  type IdVerificationStatus,
  type IntegrationMode,
  type IntegrationProviderCode,
  type InterestCode,
  type Language,
  type LikesFilterCode,
  type ManualPaymentStatus,
  type MarriageTimelineCode,
  type MatchRequestStatus,
  type PaymentChannelType,
  type PaymentProviderCode,
  type PlanTier,
  type PrayerLevelCode,
  type PromptTemplateCode,
  type ReportReasonCode,
  type SkinToneCode,
  type SupportTicketCategory,
  type SupportTicketPriority,
  type SupportTicketStatus,
} from './enums';

export interface LocalizedText {
  ar: string;
  en: string;
}

export function localizeText(text: LocalizedText, lang: Language): string {
  return lang === 'ar' ? text.ar : text.en;
}

export interface CountryLookup {
  code: CountryCode;
  dialCode: string;
  flag: string;
  name: LocalizedText;
  defaultCity: CityCode;
  defaultGovernorate: GovernorateCode;
  currency: string;
  currencyLabel: LocalizedText;
  suggestedPricing: {
    goldMonthly: number;
    goldSixMonths: number;
    diamondMonthly: number;
  };
}

export const COUNTRY_LOOKUPS: Record<CountryCode, CountryLookup> = {
  QA: {
    code: 'QA',
    dialCode: '+974',
    flag: '🇶🇦',
    name: { ar: 'قطر', en: 'Qatar' },
    defaultCity: 'doha',
    defaultGovernorate: 'qa_doha',
    currency: 'QAR',
    currencyLabel: { ar: 'ر.ق', en: 'QAR' },
    suggestedPricing: { goldMonthly: 49, goldSixMonths: 249, diamondMonthly: 199 },
  },
  SA: {
    code: 'SA',
    dialCode: '+966',
    flag: '🇸🇦',
    name: { ar: 'السعودية', en: 'Saudi Arabia' },
    defaultCity: 'riyadh',
    defaultGovernorate: 'sa_riyadh',
    currency: 'SAR',
    currencyLabel: { ar: 'ر.س', en: 'SAR' },
    suggestedPricing: { goldMonthly: 49, goldSixMonths: 249, diamondMonthly: 199 },
  },
  AE: {
    code: 'AE',
    dialCode: '+971',
    flag: '🇦🇪',
    name: { ar: 'الإمارات', en: 'UAE' },
    defaultCity: 'dubai',
    defaultGovernorate: 'ae_dubai',
    currency: 'AED',
    currencyLabel: { ar: 'د.إ', en: 'AED' },
    suggestedPricing: { goldMonthly: 49, goldSixMonths: 249, diamondMonthly: 199 },
  },
  KW: {
    code: 'KW',
    dialCode: '+965',
    flag: '🇰🇼',
    name: { ar: 'الكويت', en: 'Kuwait' },
    defaultCity: 'kuwait_city',
    defaultGovernorate: 'kw_capital',
    currency: 'KWD',
    currencyLabel: { ar: 'د.ك', en: 'KWD' },
    suggestedPricing: { goldMonthly: 4, goldSixMonths: 21, diamondMonthly: 17 },
  },
  JO: {
    code: 'JO',
    dialCode: '+962',
    flag: '🇯🇴',
    name: { ar: 'الأردن', en: 'Jordan' },
    defaultCity: 'amman',
    defaultGovernorate: 'jo_amman',
    currency: 'JOD',
    currencyLabel: { ar: 'د.أ', en: 'JOD' },
    suggestedPricing: { goldMonthly: 8, goldSixMonths: 39, diamondMonthly: 29 },
  },
  EG: {
    code: 'EG',
    dialCode: '+20',
    flag: '🇪🇬',
    name: { ar: 'مصر', en: 'Egypt' },
    defaultCity: 'cairo',
    defaultGovernorate: 'eg_cairo',
    currency: 'EGP',
    currencyLabel: { ar: 'ج.م', en: 'EGP' },
    suggestedPricing: { goldMonthly: 299, goldSixMonths: 1490, diamondMonthly: 990 },
  },
};

export interface GovernorateLookup {
  code: GovernorateCode;
  countryCode: CountryCode;
  nameAr: string;
  nameEn: string;
  label: LocalizedText;
}

export interface CityLookup {
  code: CityCode;
  countryCode: CountryCode;
  governorateCode: GovernorateCode;
  nameAr: string;
  nameEn: string;
  label: LocalizedText;
}

function gov(
  code: GovernorateCode,
  countryCode: CountryCode,
  nameAr: string,
  nameEn: string
): GovernorateLookup {
  return { code, countryCode, nameAr, nameEn, label: { ar: nameAr, en: nameEn } };
}

function city(
  code: CityCode,
  countryCode: CountryCode,
  governorateCode: GovernorateCode,
  nameAr: string,
  nameEn: string
): CityLookup {
  return {
    code,
    countryCode,
    governorateCode,
    nameAr,
    nameEn,
    label: { ar: nameAr, en: nameEn },
  };
}

const ALL_GOVERNORATES: readonly GovernorateLookup[] = [
  // =========================================================================
  // EGYPT (27 Governorates)
  // =========================================================================
  gov('eg_cairo', 'EG', 'القاهرة', 'Cairo'),
  gov('eg_giza', 'EG', 'الجيزة', 'Giza'),
  gov('eg_alexandria', 'EG', 'الإسكندرية', 'Alexandria'),
  gov('eg_sharqia', 'EG', 'الشرقية', 'Sharqia'),
  gov('eg_dakahlia', 'EG', 'الدقهلية', 'Dakahlia'),
  gov('eg_qalyubia', 'EG', 'القليوبية', 'Qalyubia'),
  gov('eg_gharbia', 'EG', 'الغربية', 'Gharbia'),
  gov('eg_monufia', 'EG', 'المنوفية', 'Monufia'),
  gov('eg_beheira', 'EG', 'البحيرة', 'Beheira'),
  gov('eg_kafr_el_sheikh', 'EG', 'كفر الشيخ', 'Kafr El Sheikh'),
  gov('eg_damietta', 'EG', 'دمياط', 'Damietta'),
  gov('eg_port_said', 'EG', 'بورسعيد', 'Port Said'),
  gov('eg_ismailia', 'EG', 'الإسماعيلية', 'Ismailia'),
  gov('eg_suez', 'EG', 'السويس', 'Suez'),
  gov('eg_fayoum', 'EG', 'الفيوم', 'Fayoum'),
  gov('eg_beni_suef', 'EG', 'بني سويف', 'Beni Suef'),
  gov('eg_minya', 'EG', 'المنيا', 'Minya'),
  gov('eg_asyut', 'EG', 'أسيوط', 'Asyut'),
  gov('eg_sohag', 'EG', 'سوهاج', 'Sohag'),
  gov('eg_qena', 'EG', 'قنا', 'Qena'),
  gov('eg_luxor', 'EG', 'الأقصر', 'Luxor'),
  gov('eg_aswan', 'EG', 'أسوان', 'Aswan'),
  gov('eg_red_sea', 'EG', 'البحر الأحمر', 'Red Sea'),
  gov('eg_matrouh', 'EG', 'مطروح', 'Matrouh'),
  gov('eg_new_valley', 'EG', 'الوادي الجديد', 'New Valley'),
  gov('eg_north_sinai', 'EG', 'شمال سيناء', 'North Sinai'),
  gov('eg_south_sinai', 'EG', 'جنوب سيناء', 'South Sinai'),

  // =========================================================================
  // SAUDI ARABIA (13 Administrative Regions)
  // =========================================================================
  gov('sa_riyadh', 'SA', 'منطقة الرياض', 'Riyadh Region'),
  gov('sa_makkah', 'SA', 'منطقة مكة المكرمة', 'Makkah Region'),
  gov('sa_madinah', 'SA', 'منطقة المدينة المنورة', 'Madinah Region'),
  gov('sa_eastern', 'SA', 'المنطقة الشرقية', 'Eastern Province'),
  gov('sa_qassim', 'SA', 'منطقة القصيم', 'Qassim Region'),
  gov('sa_asir', 'SA', 'منطقة عسير', 'Asir Region'),
  gov('sa_tabuk', 'SA', 'منطقة تبوك', 'Tabuk Region'),
  gov('sa_hail', 'SA', 'منطقة حائل', 'Hail Region'),
  gov('sa_northern_borders', 'SA', 'منطقة الحدود الشمالية', 'Northern Borders'),
  gov('sa_jazan', 'SA', 'منطقة جازان', 'Jazan Region'),
  gov('sa_najran', 'SA', 'منطقة نجران', 'Najran Region'),
  gov('sa_al_baha', 'SA', 'منطقة الباحة', 'Al-Baha Region'),
  gov('sa_al_jouf', 'SA', 'منطقة الجوف', 'Al-Jouf Region'),

  // =========================================================================
  // UAE (7 Emirates)
  // =========================================================================
  gov('ae_dubai', 'AE', 'إمارة دبي', 'Dubai'),
  gov('ae_abu_dhabi', 'AE', 'إمارة أبوظبي', 'Abu Dhabi'),
  gov('ae_sharjah', 'AE', 'إمارة الشارقة', 'Sharjah'),
  gov('ae_ajman', 'AE', 'إمارة عجمان', 'Ajman'),
  gov('ae_ras_al_khaimah', 'AE', 'إمارة رأس الخيمة', 'Ras Al Khaimah'),
  gov('ae_fujairah', 'AE', 'إمارة الفجيرة', 'Fujairah'),
  gov('ae_umm_al_quwain', 'AE', 'إمارة أم القيوين', 'Umm Al Quwain'),

  // =========================================================================
  // KUWAIT (6 Governorates)
  // =========================================================================
  gov('kw_capital', 'KW', 'محافظة العاصمة', 'Al Asimah (Capital)'),
  gov('kw_hawalli', 'KW', 'محافظة حولي', 'Hawalli'),
  gov('kw_farwaniya', 'KW', 'محافظة الفروانية', 'Al Farwaniyah'),
  gov('kw_ahmadi', 'KW', 'محافظة الأحمدي', 'Al Ahmadi'),
  gov('kw_jahra', 'KW', 'محافظة الجهراء', 'Al Jahra'),
  gov('kw_mubarak_al_kabeer', 'KW', 'محافظة مبارك الكبير', 'Mubarak Al-Kabeer'),

  // =========================================================================
  // QATAR (8 Municipalities)
  // =========================================================================
  gov('qa_doha', 'QA', 'بلدية الدوحة', 'Doha Municipality'),
  gov('qa_al_rayyan', 'QA', 'بلدية الريان', 'Al Rayyan Municipality'),
  gov('qa_al_daayen', 'QA', 'بلدية الضعاين', 'Al Daayen Municipality'),
  gov('qa_al_wakrah', 'QA', 'بلدية الوكرة', 'Al Wakrah Municipality'),
  gov('qa_al_khor', 'QA', 'بلدية الخور والذخيرة', 'Al Khor & Al Thakhira'),
  gov('qa_umm_salal', 'QA', 'بلدية أم صلال', 'Umm Salal Municipality'),
  gov('qa_al_shamal', 'QA', 'بلدية الشمال', 'Al Shamal Municipality'),
  gov('qa_al_shahaniya', 'QA', 'بلدية الشيحانية', 'Al Shahaniya Municipality'),

  // =========================================================================
  // JORDAN (12 Governorates)
  // =========================================================================
  gov('jo_amman', 'JO', 'محافظة العاصمة (عمّان)', 'Amman Governorate'),
  gov('jo_irbid', 'JO', 'محافظة إربد', 'Irbid Governorate'),
  gov('jo_zarqa', 'JO', 'محافظة الزرقاء', 'Zarqa Governorate'),
  gov('jo_aqaba', 'JO', 'محافظة العقبة', 'Aqaba Governorate'),
  gov('jo_balqa', 'JO', 'محافظة البلقاء', 'Balqa Governorate'),
  gov('jo_madaba', 'JO', 'محافظة مادبا', 'Madaba Governorate'),
  gov('jo_karak', 'JO', 'محافظة الكرك', 'Karak Governorate'),
  gov('jo_jerash', 'JO', 'محافظة جرش', 'Jerash Governorate'),
  gov('jo_ajloun', 'JO', 'محافظة عجلون', 'Ajloun Governorate'),
  gov('jo_mafraq', 'JO', 'محافظة المفرق', 'Mafraq Governorate'),
  gov('jo_tafilah', 'JO', 'محافظة الطفيلة', 'Tafilah Governorate'),
  gov('jo_maan', 'JO', 'محافظة معان', 'Ma\'an Governorate'),
];

const ALL_CITIES: readonly CityLookup[] = [
  // =========================================================================
  // EGYPT — 27 Governorates
  // =========================================================================
  // Cairo
  city('cairo', 'EG', 'eg_cairo', 'القاهرة', 'Cairo'),
  city('nasr_city', 'EG', 'eg_cairo', 'مدينة نصر', 'Nasr City'),
  city('maadi', 'EG', 'eg_cairo', 'المعادي', 'Maadi'),
  city('new_cairo', 'EG', 'eg_cairo', 'التجمع الخامس', 'Fifth Settlement (New Cairo)'),
  city('heliopolis', 'EG', 'eg_cairo', 'مصر الجديدة', 'Heliopolis'),
  city('helwan', 'EG', 'eg_cairo', 'حلوان', 'Helwan'),
  city('shorouk', 'EG', 'eg_cairo', 'الشروق', 'El Shorouk'),
  city('rehab', 'EG', 'eg_cairo', 'الرحاب', 'El Rehab'),
  city('shubra', 'EG', 'eg_cairo', 'شبرا', 'Shubra'),
  // Giza
  city('dokki', 'EG', 'eg_giza', 'الدقي', 'Dokki'),
  city('agouza', 'EG', 'eg_giza', 'العجوزة', 'Agouza'),
  city('sixth_of_october', 'EG', 'eg_giza', '6 أكتوبر', '6th of October'),
  city('sheikh_zayed', 'EG', 'eg_giza', 'الشيخ زايد', 'Sheikh Zayed'),
  city('haram', 'EG', 'eg_giza', 'الهرم', 'Al Haram'),
  city('faisal', 'EG', 'eg_giza', 'فيصل', 'Faisal'),
  city('mohandessin', 'EG', 'eg_giza', 'المهندسين', 'Mohandessin'),
  // Alexandria
  city('alexandria', 'EG', 'eg_alexandria', 'الإسكندرية', 'Alexandria'),
  city('smouha', 'EG', 'eg_alexandria', 'سموحة', 'Smouha'),
  city('sidi_gaber', 'EG', 'eg_alexandria', 'سيدي جابر', 'Sidi Gaber'),
  city('montaza', 'EG', 'eg_alexandria', 'المنتزه', 'Montaza'),
  city('miami', 'EG', 'eg_alexandria', 'ميامي', 'Miami'),
  city('agami', 'EG', 'eg_alexandria', 'العجمي', 'Agami'),
  city('borg_el_arab', 'EG', 'eg_alexandria', 'برج العرب', 'Borg El Arab'),
  // Sharqia
  city('zagazig', 'EG', 'eg_sharqia', 'الزقازيق', 'Zagazig'),
  city('tenth_of_ramadan', 'EG', 'eg_sharqia', 'العاشر من رمضان', '10th of Ramadan'),
  city('bilbeis', 'EG', 'eg_sharqia', 'بلبيس', 'Belbeis'),
  city('minya_el_qamh', 'EG', 'eg_sharqia', 'منيا القمح', 'Minya El Qamh'),
  city('faqous', 'EG', 'eg_sharqia', 'فاقوس', 'Faqous'),
  city('abu_hammad', 'EG', 'eg_sharqia', 'أبو حماد', 'Abu Hammad'),
  // Dakahlia
  city('mansoura', 'EG', 'eg_dakahlia', 'المنصورة', 'Mansoura'),
  city('talkha', 'EG', 'eg_dakahlia', 'طلخا', 'Talkha'),
  city('mit_ghamr', 'EG', 'eg_dakahlia', 'ميت غمر', 'Mit Ghamr'),
  city('sinbillawin', 'EG', 'eg_dakahlia', 'السنبلاوين', 'El Senbellawein'),
  // Qalyubia
  city('banha', 'EG', 'eg_qalyubia', 'بنها', 'Banha'),
  city('obour', 'EG', 'eg_qalyubia', 'العبور', 'El Obour'),
  city('shubra_el_kheima', 'EG', 'eg_qalyubia', 'شبرا الخيمة', 'Shubra El Kheima'),
  city('qalyub', 'EG', 'eg_qalyubia', 'قليوب', 'Qalyub'),
  // Gharbia
  city('tanta', 'EG', 'eg_gharbia', 'طنطا', 'Tanta'),
  city('mahalla_el_kubra', 'EG', 'eg_gharbia', 'المحلة الكبرى', 'El Mahalla El Kubra'),
  city('kafr_el_zayat', 'EG', 'eg_gharbia', 'كفر الزيات', 'Kafr El Zayat'),
  city('zefta', 'EG', 'eg_gharbia', 'زفتى', 'Zefta'),
  // Monufia
  city('shibin_el_kom', 'EG', 'eg_monufia', 'شبين الكوم', 'Shibin El Kom'),
  city('sadat_city', 'EG', 'eg_monufia', 'مدينة السادات', 'Sadat City'),
  city('menouf', 'EG', 'eg_monufia', 'منوف', 'Menouf'),
  city('ashmoun', 'EG', 'eg_monufia', 'أشمون', 'Ashmoun'),
  // Beheira
  city('damanhour', 'EG', 'eg_beheira', 'دمنهور', 'Damanhour'),
  city('kafr_el_dawwar', 'EG', 'eg_beheira', 'كفر الدوار', 'Kafr El Dawwar'),
  city('rashid', 'EG', 'eg_beheira', 'رشيد', 'Rosetta (Rashid)'),
  // Kafr El Sheikh
  city('kafr_el_sheikh_city', 'EG', 'eg_kafr_el_sheikh', 'كفر الشيخ', 'Kafr El Sheikh'),
  city('desouk', 'EG', 'eg_kafr_el_sheikh', 'دسوق', 'Desouk'),
  city('baltim', 'EG', 'eg_kafr_el_sheikh', 'بلطيم', 'Baltim'),
  // Damietta
  city('damietta_city', 'EG', 'eg_damietta', 'دمياط', 'Damietta'),
  city('new_damietta', 'EG', 'eg_damietta', 'دمياط الجديدة', 'New Damietta'),
  city('ras_el_bar', 'EG', 'eg_damietta', 'رأس البر', 'Ras El Bar'),
  // Port Said
  city('port_said_city', 'EG', 'eg_port_said', 'بورسعيد', 'Port Said'),
  city('port_fouad', 'EG', 'eg_port_said', 'بورفؤاد', 'Port Fouad'),
  // Ismailia
  city('ismailia_city', 'EG', 'eg_ismailia', 'الإسماعيلية', 'Ismailia'),
  city('fayed', 'EG', 'eg_ismailia', 'فايد', 'Fayed'),
  city('qantara', 'EG', 'eg_ismailia', 'القنطرة', 'El Qantara'),
  // Suez
  city('suez_city', 'EG', 'eg_suez', 'السويس', 'Suez'),
  city('ain_sokhna', 'EG', 'eg_suez', 'العين السخنة', 'Ain Sokhna'),
  // Fayoum
  city('fayoum_city', 'EG', 'eg_fayoum', 'الفيوم', 'Fayoum'),
  city('sinnuris', 'EG', 'eg_fayoum', 'سنورس', 'Sinnuris'),
  city('ibshaway', 'EG', 'eg_fayoum', 'إبشواي', 'Ibshaway'),
  // Beni Suef
  city('beni_suef_city', 'EG', 'eg_beni_suef', 'بني سويف', 'Beni Suef'),
  city('new_beni_suef', 'EG', 'eg_beni_suef', 'بني سويف الجديدة', 'New Beni Suef'),
  city('al_wasta', 'EG', 'eg_beni_suef', 'الواسطى', 'El Wasta'),
  // Minya
  city('minya_city', 'EG', 'eg_minya', 'المنيا', 'Minya'),
  city('mallawi', 'EG', 'eg_minya', 'ملوي', 'Mallawi'),
  city('samalut', 'EG', 'eg_minya', 'سمالوط', 'Samalut'),
  // Asyut
  city('asyut_city', 'EG', 'eg_asyut', 'أسيوط', 'Asyut'),
  city('new_asyut', 'EG', 'eg_asyut', 'أسيوط الجديدة', 'New Asyut'),
  city('dayrout', 'EG', 'eg_asyut', 'ديروط', 'Dayrout'),
  // Sohag
  city('sohag_city', 'EG', 'eg_sohag', 'سوهاج', 'Sohag'),
  city('akhmim', 'EG', 'eg_sohag', 'أخميم', 'Akhmim'),
  city('girga', 'EG', 'eg_sohag', 'جرجا', 'Girga'),
  // Qena
  city('qena_city', 'EG', 'eg_qena', 'قنا', 'Qena'),
  city('nag_hammadi', 'EG', 'eg_qena', 'نجع حمادي', 'Nag Hammadi'),
  city('qus', 'EG', 'eg_qena', 'قوص', 'Qus'),
  // Luxor
  city('luxor_city', 'EG', 'eg_luxor', 'الأقصر', 'Luxor'),
  city('esna', 'EG', 'eg_luxor', 'إسنا', 'Esna'),
  city('armant', 'EG', 'eg_luxor', 'أرمنت', 'Armant'),
  // Aswan
  city('aswan_city', 'EG', 'eg_aswan', 'أسوان', 'Aswan'),
  city('kom_ombo', 'EG', 'eg_aswan', 'كوم أمبو', 'Kom Ombo'),
  city('edfu', 'EG', 'eg_aswan', 'إدفو', 'Edfu'),
  // Red Sea
  city('hurghada', 'EG', 'eg_red_sea', 'الغردقة', 'Hurghada'),
  city('safaga', 'EG', 'eg_red_sea', 'سفاجا', 'Safaga'),
  city('marsa_alam', 'EG', 'eg_red_sea', 'مرسى علم', 'Marsa Alam'),
  // Matrouh
  city('marsa_matrouh', 'EG', 'eg_matrouh', 'مرسى مطروح', 'Marsa Matrouh'),
  city('el_alamein', 'EG', 'eg_matrouh', 'العلمين الجديدة', 'New Alamein'),
  city('siwa', 'EG', 'eg_matrouh', 'سيوة', 'Siwa'),
  // New Valley
  city('kharga', 'EG', 'eg_new_valley', 'الخارجة', 'El Kharga'),
  city('dakhla', 'EG', 'eg_new_valley', 'الداخلة', 'El Dakhla'),
  city('farafra', 'EG', 'eg_new_valley', 'الفرافرة', 'Farafra'),
  // North Sinai
  city('arish', 'EG', 'eg_north_sinai', 'العريش', 'El Arish'),
  city('bir_al_abd', 'EG', 'eg_north_sinai', 'بئر العبد', 'Bir Al-Abd'),
  city('sheikh_zuweid', 'EG', 'eg_north_sinai', 'الشيخ زويد', 'Sheikh Zuweid'),
  // South Sinai
  city('sharm_el_sheikh', 'EG', 'eg_south_sinai', 'شرم الشيخ', 'Sharm El Sheikh'),
  city('dahab', 'EG', 'eg_south_sinai', 'دهب', 'Dahab'),
  city('el_tor', 'EG', 'eg_south_sinai', 'الطور', 'El Tor'),

  // =========================================================================
  // SAUDI ARABIA — 13 Regions
  // =========================================================================
  // Riyadh
  city('riyadh', 'SA', 'sa_riyadh', 'الرياض', 'Riyadh'),
  city('al_kharj', 'SA', 'sa_riyadh', 'الخرج', 'Al Kharj'),
  city('diriyah', 'SA', 'sa_riyadh', 'الدرعية', 'Diriyah'),
  city('al_majmaah', 'SA', 'sa_riyadh', 'المجمعة', 'Al Majma\'ah'),
  // Makkah
  city('jeddah', 'SA', 'sa_makkah', 'جدة', 'Jeddah'),
  city('makkah', 'SA', 'sa_makkah', 'مكة المكرمة', 'Makkah'),
  city('taif', 'SA', 'sa_makkah', 'الطائف', 'Taif'),
  city('rabigh', 'SA', 'sa_makkah', 'رابغ', 'Rabigh'),
  // Madinah
  city('madinah', 'SA', 'sa_madinah', 'المدينة المنورة', 'Madinah'),
  city('yanbu', 'SA', 'sa_madinah', 'ينبع', 'Yanbu'),
  city('al_ula', 'SA', 'sa_madinah', 'العلا', 'AlUla'),
  // Eastern Province
  city('dammam', 'SA', 'sa_eastern', 'الدمام', 'Dammam'),
  city('khobar', 'SA', 'sa_eastern', 'الخبر', 'Al Khobar'),
  city('dhahran', 'SA', 'sa_eastern', 'الظهران', 'Dhahran'),
  city('al_ahsa', 'SA', 'sa_eastern', 'الأحساء', 'Al-Ahsa'),
  city('jubail', 'SA', 'sa_eastern', 'الجبيل', 'Jubail'),
  // Qassim
  city('buraidah', 'SA', 'sa_qassim', 'بريدة', 'Buraidah'),
  city('unaizah', 'SA', 'sa_qassim', 'عنيزة', 'Unaizah'),
  city('ar_rass', 'SA', 'sa_qassim', 'الرس', 'Ar Rass'),
  // Asir
  city('abha', 'SA', 'sa_asir', 'أبها', 'Abha'),
  city('khamis_mushait', 'SA', 'sa_asir', 'خميس مشيط', 'Khamis Mushait'),
  city('bisha', 'SA', 'sa_asir', 'بيشة', 'Bisha'),
  // Tabuk
  city('tabuk', 'SA', 'sa_tabuk', 'تبوك', 'Tabuk'),
  city('neom', 'SA', 'sa_tabuk', 'نيوم', 'NEOM'),
  city('umluj', 'SA', 'sa_tabuk', 'أملج', 'Umluj'),
  // Hail
  city('hail', 'SA', 'sa_hail', 'حائل', 'Hail'),
  city('baqaa', 'SA', 'sa_hail', 'بقعاء', 'Baqaa'),
  // Northern Borders
  city('arar', 'SA', 'sa_northern_borders', 'عرعر', 'Arar'),
  city('rafha', 'SA', 'sa_northern_borders', 'رفحاء', 'Rafha'),
  city('turaif', 'SA', 'sa_northern_borders', 'طريف', 'Turaif'),
  // Jazan
  city('jazan', 'SA', 'sa_jazan', 'جازان', 'Jazan'),
  city('sabya', 'SA', 'sa_jazan', 'صبيا', 'Sabya'),
  city('abu_arish', 'SA', 'sa_jazan', 'أبو عريش', 'Abu Arish'),
  // Najran
  city('najran', 'SA', 'sa_najran', 'نجران', 'Najran'),
  city('sharurah', 'SA', 'sa_najran', 'شرورة', 'Sharurah'),
  // Al-Baha
  city('al_baha', 'SA', 'sa_al_baha', 'الباحة', 'Al-Baha'),
  city('baljurashi', 'SA', 'sa_al_baha', 'بلجرشي', 'Baljurashi'),
  // Al-Jouf
  city('sakaka', 'SA', 'sa_al_jouf', 'سكاكا', 'Sakaka'),
  city('qurayyat', 'SA', 'sa_al_jouf', 'القريات', 'Qurayyat'),
  city('dumat_al_jandal', 'SA', 'sa_al_jouf', 'دومة الجندل', 'Dumat Al-Jandal'),

  // =========================================================================
  // UAE — 7 Emirates
  // =========================================================================
  // Dubai
  city('dubai', 'AE', 'ae_dubai', 'دبي', 'Dubai'),
  city('jumeirah', 'AE', 'ae_dubai', 'جميرا', 'Jumeirah'),
  city('dubai_marina', 'AE', 'ae_dubai', 'دبي مارينا', 'Dubai Marina'),
  city('mirdif', 'AE', 'ae_dubai', 'مردف', 'Mirdif'),
  // Abu Dhabi
  city('abu_dhabi', 'AE', 'ae_abu_dhabi', 'أبوظبي', 'Abu Dhabi'),
  city('al_ain', 'AE', 'ae_abu_dhabi', 'العين', 'Al Ain'),
  city('khalifa_city', 'AE', 'ae_abu_dhabi', 'مدينة خليفة', 'Khalifa City'),
  city('al_dhafra', 'AE', 'ae_abu_dhabi', 'الظفرة', 'Al Dhafra'),
  // Sharjah
  city('sharjah', 'AE', 'ae_sharjah', 'الشارقة', 'Sharjah'),
  city('khor_fakkan', 'AE', 'ae_sharjah', 'خورفكان', 'Khor Fakkan'),
  city('kalba', 'AE', 'ae_sharjah', 'كلباء', 'Kalba'),
  // Ajman
  city('ajman', 'AE', 'ae_ajman', 'عجمان', 'Ajman'),
  city('masfout', 'AE', 'ae_ajman', 'مصفوت', 'Masfout'),
  // Ras Al Khaimah
  city('ras_al_khaimah', 'AE', 'ae_ras_al_khaimah', 'رأس الخيمة', 'Ras Al Khaimah'),
  city('al_jazirah_al_hamra', 'AE', 'ae_ras_al_khaimah', 'الجزيرة الحمراء', 'Al Jazirah Al Hamra'),
  // Fujairah
  city('fujairah', 'AE', 'ae_fujairah', 'الفجيرة', 'Fujairah'),
  city('dibba_al_fujairah', 'AE', 'ae_fujairah', 'دبا الفجيرة', 'Dibba Al-Fujairah'),
  // Umm Al Quwain
  city('umm_al_quwain', 'AE', 'ae_umm_al_quwain', 'أم القيوين', 'Umm Al Quwain'),
  city('falaj_al_mualla', 'AE', 'ae_umm_al_quwain', 'فلج المعلا', 'Falaj Al Mualla'),

  // =========================================================================
  // KUWAIT — 6 Governorates
  // =========================================================================
  // Capital
  city('kuwait_city', 'KW', 'kw_capital', 'الكويت', 'Kuwait City'),
  city('kaifan', 'KW', 'kw_capital', 'كيفان', 'Kaifan'),
  city('shamiya', 'KW', 'kw_capital', 'الشامية', 'Shamiya'),
  city('qadsiya', 'KW', 'kw_capital', 'القادسية', 'Qadsiya'),
  // Hawalli
  city('hawalli', 'KW', 'kw_hawalli', 'حولي', 'Hawalli'),
  city('salmiya', 'KW', 'kw_hawalli', 'السالمية', 'Salmiya'),
  city('jabriya', 'KW', 'kw_hawalli', 'الجابرية', 'Jabriya'),
  city('mishref', 'KW', 'kw_hawalli', 'مشرف', 'Mishref'),
  // Farwaniya
  city('farwaniya', 'KW', 'kw_farwaniya', 'الفروانية', 'Farwaniya'),
  city('khaitan', 'KW', 'kw_farwaniya', 'خيطان', 'Khaitan'),
  city('ardhiya', 'KW', 'kw_farwaniya', 'العارضية', 'Ardhiya'),
  // Ahmadi
  city('ahmadi', 'KW', 'kw_ahmadi', 'الأحمدي', 'Ahmadi'),
  city('fahaheel', 'KW', 'kw_ahmadi', 'الفحيحيل', 'Fahaheel'),
  city('mangaf', 'KW', 'kw_ahmadi', 'المنقف', 'Mangaf'),
  city('mahboula', 'KW', 'kw_ahmadi', 'المهبولة', 'Mahboula'),
  // Jahra
  city('jahra', 'KW', 'kw_jahra', 'الجهراء', 'Jahra'),
  city('saad_al_abdullah', 'KW', 'kw_jahra', 'سعد العبدالله', 'Saad Al-Abdullah'),
  // Mubarak Al-Kabeer
  city('mubarak_al_kabeer', 'KW', 'kw_mubarak_al_kabeer', 'مبارك الكبير', 'Mubarak Al-Kabeer'),
  city('sabah_al_salem', 'KW', 'kw_mubarak_al_kabeer', 'صباح السالم', 'Sabah Al-Salem'),
  city('qurain', 'KW', 'kw_mubarak_al_kabeer', 'القرين', 'Al-Qurain'),

  // =========================================================================
  // QATAR — 8 Municipalities
  // =========================================================================
  // Doha
  city('doha', 'QA', 'qa_doha', 'الدوحة', 'Doha'),
  city('west_bay', 'QA', 'qa_doha', 'الخليج الغربي', 'West Bay'),
  city('the_pearl', 'QA', 'qa_doha', 'اللؤلؤة', 'The Pearl'),
  city('al_sadd', 'QA', 'qa_doha', 'السد', 'Al Sadd'),
  // Al Rayyan
  city('al_rayyan', 'QA', 'qa_al_rayyan', 'الريان', 'Al Rayyan'),
  city('muaither', 'QA', 'qa_al_rayyan', 'معيذر', 'Muaither'),
  city('education_city', 'QA', 'qa_al_rayyan', 'المدينة التعليمية', 'Education City'),
  city('al_waab', 'QA', 'qa_al_rayyan', 'الوعب', 'Al Waab'),
  // Al Daayen
  city('lusail', 'QA', 'qa_al_daayen', 'لوسيل', 'Lusail'),
  city('al_kheesa', 'QA', 'qa_al_daayen', 'الخيسة', 'Al Kheesa'),
  city('leabaib', 'QA', 'qa_al_daayen', 'لعبيب', 'Leabaib'),
  // Al Wakrah
  city('al_wakrah', 'QA', 'qa_al_wakrah', 'الوكرة', 'Al Wakrah'),
  city('al_wukair', 'QA', 'qa_al_wakrah', 'الوكير', 'Al Wukair'),
  city('mesaieed', 'QA', 'qa_al_wakrah', 'مسيعيد', 'Mesaieed'),
  // Al Khor
  city('al_khor', 'QA', 'qa_al_khor', 'الخور', 'Al Khor'),
  city('al_thakhira', 'QA', 'qa_al_khor', 'الذخيرة', 'Al Thakhira'),
  // Umm Salal
  city('umm_salal', 'QA', 'qa_umm_salal', 'أم صلال', 'Umm Salal'),
  city('al_kharaitiyat', 'QA', 'qa_umm_salal', 'الخريطيات', 'Al Kharaitiyat'),
  // Al Shamal
  city('madinat_ash_shamal', 'QA', 'qa_al_shamal', 'مدينة الشمال', 'Madinat ash Shamal'),
  city('al_ruwais', 'QA', 'qa_al_shamal', 'الرويس', 'Al Ruwais'),
  // Al Shahaniya
  city('al_shahaniya', 'QA', 'qa_al_shahaniya', 'الشيحانية', 'Al Shahaniya'),
  city('dukhan', 'QA', 'qa_al_shahaniya', 'دخان', 'Dukhan'),

  // =========================================================================
  // JORDAN — 12 Governorates
  // =========================================================================
  // Amman
  city('amman', 'JO', 'jo_amman', 'عمّان', 'Amman'),
  city('abdoun', 'JO', 'jo_amman', 'عبدون', 'Abdoun'),
  city('khalda', 'JO', 'jo_amman', 'خلدا', 'Khalda'),
  city('sweifieh', 'JO', 'jo_amman', 'الصويفية', 'Sweifieh'),
  city('marj_al_hamam', 'JO', 'jo_amman', 'مرج الحمام', 'Marj Al-Hamam'),
  // Irbid
  city('irbid', 'JO', 'jo_irbid', 'إربد', 'Irbid'),
  city('ramtha', 'JO', 'jo_irbid', 'الرمثا', 'Ar Ramtha'),
  city('kufr_yuba', 'JO', 'jo_irbid', 'كفر يوبا', 'Kufr Yuba'),
  // Zarqa
  city('zarqa', 'JO', 'jo_zarqa', 'الزرقاء', 'Zarqa'),
  city('russeifa', 'JO', 'jo_zarqa', 'الرصيفة', 'Russeifa'),
  city('hashemiyah', 'JO', 'jo_zarqa', 'الهاشمية', 'Hashemiyah'),
  // Aqaba
  city('aqaba', 'JO', 'jo_aqaba', 'العقبة', 'Aqaba'),
  city('wadi_rum', 'JO', 'jo_aqaba', 'وادي رم', 'Wadi Rum'),
  // Balqa
  city('salt', 'JO', 'jo_balqa', 'السلط', 'Al-Salt'),
  city('fuheis', 'JO', 'jo_balqa', 'الفحيص', 'Fuheis'),
  city('ain_al_basha', 'JO', 'jo_balqa', 'عين الباشا', 'Ain Al-Basha'),
  // Madaba
  city('madaba', 'JO', 'jo_madaba', 'مادبا', 'Madaba'),
  city('dhiban', 'JO', 'jo_madaba', 'ذيبان', 'Dhiban'),
  // Karak
  city('karak', 'JO', 'jo_karak', 'الكرك', 'Al-Karak'),
  city('mutah', 'JO', 'jo_karak', 'مؤتة', 'Mutah'),
  // Jerash
  city('jerash', 'JO', 'jo_jerash', 'جرش', 'Jerash'),
  city('sakib', 'JO', 'jo_jerash', 'ساكب', 'Sakib'),
  // Ajloun
  city('ajloun', 'JO', 'jo_ajloun', 'عجلون', 'Ajloun'),
  city('anjara', 'JO', 'jo_ajloun', 'عنجرة', 'Anjara'),
  // Mafraq
  city('mafraq', 'JO', 'jo_mafraq', 'المفرق', 'Mafraq'),
  city('ruwaishid', 'JO', 'jo_mafraq', 'الرويشد', 'Ruwaishid'),
  // Tafilah
  city('tafilah', 'JO', 'jo_tafilah', 'الطفيلة', 'Tafilah'),
  city('buseira', 'JO', 'jo_tafilah', 'بصيرا', 'Buseira'),
  // Ma'an
  city('maan', 'JO', 'jo_maan', 'معان', 'Ma\'an'),
  city('petra_wadi_musa', 'JO', 'jo_maan', 'البتراء (وادي موسى)', 'Petra (Wadi Musa)'),
];

export const GOVERNORATE_LOOKUPS: Record<GovernorateCode, GovernorateLookup> =
  ALL_GOVERNORATES.reduce(
    (acc, item) => {
      acc[item.code] = item;
      return acc;
    },
    {} as Record<GovernorateCode, GovernorateLookup>
  );

export const GOVERNORATES_BY_COUNTRY: Record<CountryCode, GovernorateLookup[]> = {
  QA: ALL_GOVERNORATES.filter((g) => g.countryCode === 'QA'),
  SA: ALL_GOVERNORATES.filter((g) => g.countryCode === 'SA'),
  AE: ALL_GOVERNORATES.filter((g) => g.countryCode === 'AE'),
  KW: ALL_GOVERNORATES.filter((g) => g.countryCode === 'KW'),
  JO: ALL_GOVERNORATES.filter((g) => g.countryCode === 'JO'),
  EG: ALL_GOVERNORATES.filter((g) => g.countryCode === 'EG'),
};

export const CITY_LOOKUPS: Record<CityCode, CityLookup> = ALL_CITIES.reduce(
  (acc, item) => {
    acc[item.code] = item;
    return acc;
  },
  {} as Record<CityCode, CityLookup>
);

export const CITIES_BY_GOVERNORATE: Record<GovernorateCode, CityLookup[]> =
  ALL_GOVERNORATES.reduce(
    (acc, g) => {
      acc[g.code] = ALL_CITIES.filter((c) => c.governorateCode === g.code);
      return acc;
    },
    {} as Record<GovernorateCode, CityLookup[]>
  );

export const CITIES_BY_COUNTRY: Record<CountryCode, CityLookup[]> = {
  QA: ALL_CITIES.filter((c) => c.countryCode === 'QA'),
  SA: ALL_CITIES.filter((c) => c.countryCode === 'SA'),
  AE: ALL_CITIES.filter((c) => c.countryCode === 'AE'),
  KW: ALL_CITIES.filter((c) => c.countryCode === 'KW'),
  JO: ALL_CITIES.filter((c) => c.countryCode === 'JO'),
  EG: ALL_CITIES.filter((c) => c.countryCode === 'EG'),
};

export interface SkinToneLookup {
  code: SkinToneCode;
  label: LocalizedText;
  hex: string;
}

export const SKIN_TONE_LOOKUPS: Record<SkinToneCode, SkinToneLookup> = {
  fair: { code: 'fair', label: { ar: 'فاتحة', en: 'Fair' }, hex: '#F6DFCE' },
  wheatish: { code: 'wheatish', label: { ar: 'قمحية', en: 'Wheatish' }, hex: '#E8C5A5' },
  olive: { code: 'olive', label: { ar: 'حنطية', en: 'Olive' }, hex: '#D2A67E' },
  tan: { code: 'tan', label: { ar: 'سمراء', en: 'Tan' }, hex: '#B37E56' },
  deep: { code: 'deep', label: { ar: 'داكنة', en: 'Deep' }, hex: '#7A4F33' },
};

export const PRAYER_LEVEL_LOOKUPS: Record<PrayerLevelCode, LocalizedText> = {
  five_daily: { ar: 'محافظ على الصلوات الخمس', en: 'Always prays 5 times daily' },
  most_prayers: { ar: 'أصلّي أغلب الصلوات', en: 'Prays most daily prayers' },
  striving: { ar: 'أجتهد للانتظام', en: 'Striving to be consistent' },
  occasionally: { ar: 'أحياناً', en: 'Occasionally' },
};

export const MARRIAGE_TIMELINE_LOOKUPS: Record<MarriageTimelineCode, LocalizedText> = {
  within_6_months: { ar: 'خلال 6 أشهر', en: 'Within 6 months' },
  six_to_twelve_months: { ar: '6 - 12 شهراً', en: '6–12 months' },
  within_2_years: { ar: 'خلال سنتين', en: 'Within 2 years' },
  when_right_match: { ar: 'متى وجدت الشريك المناسب', en: 'When I meet the right match' },
};

export const GENDER_LOOKUPS: Record<Gender, LocalizedText> = {
  male: { ar: 'شاب', en: 'Brother' },
  female: { ar: 'فتاة', en: 'Sister' },
};

export const LANGUAGE_LOOKUPS: Record<Language, LocalizedText> = {
  ar: { ar: 'العربية', en: 'Arabic' },
  en: { ar: 'الإنجليزية', en: 'English' },
};

export const PLAN_TIER_LOOKUPS: Record<PlanTier, LocalizedText> = {
  free: { ar: 'الباقة المجانية', en: 'Free Tier' },
  gold: { ar: 'الباقة الذهبية', en: 'Gold Tier' },
  diamond: { ar: 'الباقة الماسية', en: 'Diamond Tier' },
};

export const BILLING_CYCLE_LOOKUPS: Record<BillingCycle, LocalizedText> = {
  monthly: { ar: 'شهري', en: 'Monthly' },
  six_months: { ar: '6 أشهر', en: '6 Months' },
};

export const ID_DOC_TYPE_LOOKUPS: Record<IdDocType, LocalizedText> = {
  national_id: { ar: 'بطاقة شخصية', en: 'National ID' },
  passport: { ar: 'جواز سفر', en: 'Passport' },
  driver_license: { ar: 'رخصة قيادة', en: 'Driver License' },
};

export const ID_VERIFICATION_STATUS_LOOKUPS: Record<IdVerificationStatus, LocalizedText> = {
  none: { ar: 'غير موثّق', en: 'Not Submitted' },
  pending: { ar: 'قيد المراجعة', en: 'Pending Review' },
  verified: { ar: 'موثّق', en: 'Verified' },
  rejected: { ar: 'مرفوض — مطلوب إعادة التصوير', en: 'Rejected — Retake Required' },
};

export const MATCH_REQUEST_STATUS_LOOKUPS: Record<MatchRequestStatus, LocalizedText> = {
  pending: { ar: 'قيد الانتظار', en: 'Pending' },
  accepted: { ar: 'مقبول', en: 'Accepted' },
  declined: { ar: 'معتذر عنه', en: 'Declined' },
  expired: { ar: 'منتهي الصلاحية', en: 'Expired' },
};

export const CHAT_STAGE_LOOKUPS: Record<ChatStage, LocalizedText> = {
  icebreaker: { ar: 'سؤال البداية', en: 'Icebreaker' },
  chat: { ar: 'محادثة مفتوحة', en: 'Open Chat' },
  serious_pending: { ar: 'بانتظار تأكيد الجدية', en: 'Seriousness Pending' },
  serious_confirmed: { ar: 'جدية مؤكدة', en: 'Seriousness Confirmed' },
  closed: { ar: 'مغلقة', en: 'Closed' },
};

export const ADMIN_ROLE_LOOKUPS: Record<AdminRole, LocalizedText> = {
  super_admin: { ar: 'مدير النظام العام', en: 'Super Admin' },
  female_moderator: { ar: 'مشرفة قسم الفتيات', en: 'Female Moderator' },
  male_moderator: { ar: 'مشرف قسم الشباب', en: 'Male Moderator' },
  kyc_officer: { ar: 'مسؤول توثيق الهوية', en: 'KYC Verification Officer' },
  finance_manager: { ar: 'مدير المالية والاشتراكات', en: 'Finance Manager' },
  support_agent: { ar: 'الدعم الفني وخدمة العملاء', en: 'Customer Support Agent' },
};

export const REPORT_REASON_LOOKUPS: Record<ReportReasonCode, LocalizedText> = {
  inappropriate_language: {
    ar: 'أسلوب غير محترم أو ألفاظ غير لائقة',
    en: 'Disrespectful or inappropriate language',
  },
  external_contact_solicitation: {
    ar: 'طلب التواصل خارج التطبيق مبكراً أو مشاركة أرقام',
    en: 'Asking to move off-app early or sharing contact numbers',
  },
  fake_profile: {
    ar: 'معلومات أو صور غير حقيقية',
    en: 'Inaccurate info or fake photos',
  },
  harassment: {
    ar: 'مضايقة أو إلحاح غير مقبول',
    en: 'Harassment or unwanted persistence',
  },
  other: {
    ar: 'سبب آخر',
    en: 'Other reason',
  },
};

export const PAYMENT_CHANNEL_TYPE_LOOKUPS: Record<PaymentChannelType, LocalizedText> = {
  store_iap: { ar: 'الدفع داخل المتجر', en: 'In-App Store Billing' },
  online_gateway: { ar: 'بوابة دفع إلكتروني', en: 'Online Payment Gateway' },
  manual_transfer: { ar: 'تحويل لحظي / يدوي', en: 'Instant / Manual Transfer' },
};

export const PAYMENT_PROVIDER_LOOKUPS: Record<PaymentProviderCode, LocalizedText> = {
  google_play: { ar: 'متجر Google Play', en: 'Google Play Billing' },
  apple_iap: { ar: 'متجر Apple App Store', en: 'Apple App Store' },
  myfatoorah: { ar: 'ماي فاتورة (MyFatoorah)', en: 'MyFatoorah' },
  tap: { ar: 'تاب للمدفوعات (Tap)', en: 'Tap Payments' },
  paymob: { ar: 'باي موب مصر (Paymob)', en: 'Paymob Egypt' },
  fawry: { ar: 'فوري (Fawry)', en: 'Fawry' },
  skipcash: { ar: 'سكيب كاش (SkipCash)', en: 'SkipCash' },
  instapay: { ar: 'إنستاباي مصر (InstaPay)', en: 'InstaPay Egypt' },
  vodafone_cash: { ar: 'فودافون كاش / المحافظ', en: 'Vodafone Cash / Wallets' },
  bank_transfer: { ar: 'تحويل بنكي مباشر', en: 'Direct Bank Transfer' },
  cliq: { ar: 'كليك الأردن (CliQ)', en: 'CliQ Jordan' },
  stc_pay: { ar: 'إس تي سي باي (STC Pay)', en: 'STC Pay' },
  web_sandbox: { ar: 'بوابة الاختبار المحلية', en: 'Local Web Sandbox' },
};

export const MANUAL_PAYMENT_STATUS_LOOKUPS: Record<ManualPaymentStatus, LocalizedText> = {
  pending: { ar: 'قيد المراجعة', en: 'Pending Review' },
  approved: { ar: 'مقبول ومفعّل', en: 'Approved & Activated' },
  rejected: { ar: 'مرفوض', en: 'Rejected' },
  cancelled: { ar: 'ملغي', en: 'Cancelled' },
};

export const SUPPORT_TICKET_CATEGORY_LOOKUPS: Record<SupportTicketCategory, LocalizedText> = {
  billing_activation: { ar: 'الدفع وتفعيل الباقات', en: 'Billing & Plan Activation' },
  technical_issue: { ar: 'مشكلة تقنية', en: 'Technical Issue' },
  verification_help: { ar: 'مساعدة التوثيق والهوية', en: 'Verification Help' },
  safety_privacy: { ar: 'الأمان والخصوصية', en: 'Safety & Privacy' },
  other: { ar: 'استفسار عام', en: 'General Inquiry' },
};

export const SUPPORT_TICKET_STATUS_LOOKUPS: Record<SupportTicketStatus, LocalizedText> = {
  open: { ar: 'مفتوحة', en: 'Open' },
  in_progress: { ar: 'قيد المتابعة', en: 'In Progress' },
  waiting_user: { ar: 'بانتظار رد العضو', en: 'Waiting for User' },
  resolved: { ar: 'تم الحل', en: 'Resolved' },
  closed: { ar: 'مغلقة', en: 'Closed' },
};

export const SUPPORT_TICKET_PRIORITY_LOOKUPS: Record<SupportTicketPriority, LocalizedText> = {
  low: { ar: 'منخفضة', en: 'Low' },
  normal: { ar: 'عادية', en: 'Normal' },
  high: { ar: 'عالية', en: 'High' },
  urgent: { ar: 'عاجلة', en: 'Urgent' },
};

export interface ExploreCategoryLookup {
  code: ExploreCategoryCode;
  title: LocalizedText;
  description: LocalizedText;
  icon: string;
}

export const EXPLORE_CATEGORY_LOOKUPS: Record<ExploreCategoryCode, ExploreCategoryLookup> = {
  ready_soon: {
    code: 'ready_soon',
    title: { ar: 'جاهزون للزواج قريباً', en: 'Ready to Marry Soon' },
    description: {
      ar: 'أعضاء جادون يخططون للزواج خلال 6 أشهر بإذن الله',
      en: 'Serious members planning to marry within 6 months',
    },
    icon: 'calendar-heart',
  },
  verified_id: {
    code: 'verified_id',
    title: { ar: 'موثّقو الهوية الرسمية', en: 'ID Verified Members' },
    description: {
      ar: 'حسابات مؤكدة بالهوية الرسمية والسيلفي الحي',
      en: 'Profiles verified with official ID and live selfie',
    },
    icon: 'badge-check',
  },
  same_city: {
    code: 'same_city',
    title: { ar: 'في مدينتك', en: 'In Your City' },
    description: {
      ar: 'مرشحون يقيمون حالياً في نفس مدينتك لتيسير التعارف العائلي',
      en: 'Matches located in your same city for easier family meetings',
    },
    icon: 'map-pin',
  },
  active_now: {
    code: 'active_now',
    title: { ar: 'نشطون مؤخراً', en: 'Recently Active' },
    description: {
      ar: 'أعضاء تفاعلوا خلال آخر 24 ساعة واستجابتهم سريعة',
      en: 'Members active within the last 24 hours',
    },
    icon: 'zap',
  },
  new_members: {
    code: 'new_members',
    title: { ar: 'انضمّوا حديثاً', en: 'New Members' },
    description: {
      ar: 'ملفات جديدة انضمت إلى سولا خلال آخر 14 يوماً',
      en: 'Fresh profiles who joined Sola in the last 14 days',
    },
    icon: 'sparkles',
  },
  family_oriented: {
    code: 'family_oriented',
    title: { ar: 'محورهم الأسرة والالتزام', en: 'Family & Faith Oriented' },
    description: {
      ar: 'أعضاء يولون الالتزام الديني وخطوة الأهل وولي الأمر أولوية',
      en: 'Members prioritizing faith, family values, and guardian involvement',
    },
    icon: 'shield-heart',
  },
};

export interface InterestLookup {
  code: InterestCode;
  label: LocalizedText;
  icon: string;
}

export const INTEREST_LOOKUPS: Record<InterestCode, InterestLookup> = {
  coffee: { code: 'coffee', label: { ar: 'القهوة المختصة', en: 'Specialty Coffee' }, icon: 'coffee' },
  travel: { code: 'travel', label: { ar: 'السفر والاستكشاف', en: 'Travel' }, icon: 'plane' },
  reading: { code: 'reading', label: { ar: 'القراءة والكتب', en: 'Reading' }, icon: 'book-open' },
  fitness: { code: 'fitness', label: { ar: 'الرياضة واللياقة', en: 'Fitness' }, icon: 'dumbbell' },
  cooking: { code: 'cooking', label: { ar: 'الطبخ والضيافة', en: 'Cooking' }, icon: 'chef-hat' },
  photography: { code: 'photography', label: { ar: 'التصوير', en: 'Photography' }, icon: 'camera' },
  technology: { code: 'technology', label: { ar: 'التقنية والبرمجة', en: 'Technology' }, icon: 'cpu' },
  entrepreneurship: {
    code: 'entrepreneurship',
    label: { ar: 'ريادة الأعمال', en: 'Entrepreneurship' },
    icon: 'briefcase',
  },
  quran_learning: {
    code: 'quran_learning',
    label: { ar: 'تلاوة وتدبر القرآن', en: 'Quran & Reflection' },
    icon: 'book-heart',
  },
  volunteering: {
    code: 'volunteering',
    label: { ar: 'العمل التطوعي والخيري', en: 'Volunteering' },
    icon: 'heart-handshake',
  },
  podcasts: { code: 'podcasts', label: { ar: 'البودكاست', en: 'Podcasts' }, icon: 'mic' },
  movies: { code: 'movies', label: { ar: 'الأفلام والوثائقيات', en: 'Movies & Docs' }, icon: 'film' },
  football: { code: 'football', label: { ar: 'كرة القدم', en: 'Football' }, icon: 'trophy' },
  nature: { code: 'nature', label: { ar: 'الطبيعة والبر', en: 'Nature & Outdoors' }, icon: 'trees' },
  art_design: { code: 'art_design', label: { ar: 'الفن والتصميم', en: 'Art & Design' }, icon: 'palette' },
  family_time: {
    code: 'family_time',
    label: { ar: 'الجلسات العائلية', en: 'Family Time' },
    icon: 'users',
  },
  cars: { code: 'cars', label: { ar: 'السيارات', en: 'Cars' }, icon: 'car' },
  languages: { code: 'languages', label: { ar: 'تعلّم اللغات', en: 'Languages' }, icon: 'languages' },
  swimming: { code: 'swimming', label: { ar: 'السباحة والبحر', en: 'Swimming' }, icon: 'waves' },
  writing: { code: 'writing', label: { ar: 'الكتابة والأدب', en: 'Writing' }, icon: 'pen-tool' },
  finance: { code: 'finance', label: { ar: 'الاستثمار والمال', en: 'Finance & Investing' }, icon: 'trending-up' },
  horses: { code: 'horses', label: { ar: 'الفروسية والخيل', en: 'Equestrian' }, icon: 'compass' },
  board_games: {
    code: 'board_games',
    label: { ar: 'ألعاب الذكاء والطاولة', en: 'Board Games' },
    icon: 'gamepad-2',
  },
  minimalism: { code: 'minimalism', label: { ar: 'البساطة والهدوء', en: 'Minimalism' }, icon: 'feather' },
};

export interface PromptTemplateLookup {
  code: PromptTemplateCode;
  prompt: LocalizedText;
}

export const PROMPT_TEMPLATE_LOOKUPS: Record<PromptTemplateCode, PromptTemplateLookup> = {
  ideal_weekend: {
    code: 'ideal_weekend',
    prompt: { ar: 'عطلة نهاية الأسبوع المثالية بالنسبة لي...', en: 'My ideal weekend looks like...' },
  },
  life_goal_5y: {
    code: 'life_goal_5y',
    prompt: { ar: 'أين أرى نفسي وأسرتي بعد 5 سنوات؟', en: 'Where I see myself and my family in 5 years' },
  },
  non_negotiable_value: {
    code: 'non_negotiable_value',
    prompt: { ar: 'قيمة أساسية لا أتنازل عنها في الزواج...', en: 'A non-negotiable value in marriage for me...' },
  },
  simple_joy: {
    code: 'simple_joy',
    prompt: { ar: 'تفصيل بسيط يسعد يومي...', en: 'A simple thing that makes my day...' },
  },
  family_means: {
    code: 'family_means',
    prompt: { ar: 'البيت الهادئ والأسرة يعنيان لي...', en: 'A peaceful home and family mean to me...' },
  },
  dream_travel: {
    code: 'dream_travel',
    prompt: { ar: 'وجهة أحلم بزيارتها مع شريك حياتي...', en: 'A destination I dream of visiting with my spouse...' },
  },
  my_superpower: {
    code: 'my_superpower',
    prompt: { ar: 'أكثر صفة يثني عليها من حولي...', en: 'The quality people around me appreciate most...' },
  },
  best_advice: {
    code: 'best_advice',
    prompt: { ar: 'أفضل نصيحة أؤمن بها في الحياة...', en: 'The best life advice I live by...' },
  },
  morning_or_night: {
    code: 'morning_or_night',
    prompt: { ar: 'شخص صباحي أم ليلي؟ وكيف يبدأ يومي...', en: 'Morning person or night owl? How my day starts...' },
  },
  green_flag: {
    code: 'green_flag',
    prompt: { ar: 'أجمل علامة إيجابية تلفتني في الشريك...', en: 'The biggest green flag I look for in a partner...' },
  },
};

// =============================================================================
// PHASE 11: DIRECT ADMIN PERMISSIONS MATRIX & RESOLUTION
// =============================================================================

export interface AdminPermissionLookup {
  code: AdminPermissionCode;
  group: AdminPermissionGroup;
  label: LocalizedText;
  description: LocalizedText;
}

export const ADMIN_PERMISSION_GROUP_LOOKUPS: Record<AdminPermissionGroup, LocalizedText> = {
  dashboard: { ar: 'القيادة والتحليلات', en: 'Dashboard & Analytics' },
  users: { ar: 'إدارة الأعضاء', en: 'Members Management' },
  safety: { ar: 'الأمان والتوثيق', en: 'Safety & Verification' },
  support: { ar: 'الدعم الفني', en: 'Customer Support' },
  finance: { ar: 'المالية والاشتراكات', en: 'Finance & Subscriptions' },
  content: { ar: 'المحتوى والحملات', en: 'Content & Campaigns' },
  system: { ar: 'الإعدادات والطاقم', en: 'System & Staff' },
};

export const ADMIN_PERMISSION_LOOKUPS: Record<AdminPermissionCode, AdminPermissionLookup> = {
  'dashboard.view': {
    code: 'dashboard.view',
    group: 'dashboard',
    label: { ar: 'عرض لوحة المؤشرات والتحليلات', en: 'View Dashboard & Analytics' },
    description: {
      ar: 'الوصول للوحة المؤشرات التنفيذية والسلاسل الزمنية والبحث السريع',
      en: 'Access executive KPIs, analytics timelines, and command search',
    },
  },
  'users.view': {
    code: 'users.view',
    group: 'users',
    label: { ar: 'استعراض الأعضاء وتفاصيلهم', en: 'View Members & Details' },
    description: {
      ar: 'تصفح قائمة الأعضاء ومعاينة الملفات والصور المموّهة دون كشف PII',
      en: 'Browse member directory and inspect summaries with blurred photos only',
    },
  },
  'users.moderate': {
    code: 'users.moderate',
    group: 'users',
    label: { ar: 'تعديل حالة الأعضاء (تفعيل/إيقاف/حظر)', en: 'Moderate Member Status' },
    description: {
      ar: 'تفعيل أو إيقاف أو حظر حسابات الأعضاء وفق نطاق الجنس والسياسات',
      en: 'Activate, suspend, or ban member accounts respecting gender policies',
    },
  },
  'users.delete': {
    code: 'users.delete',
    group: 'users',
    label: { ar: 'حذف مستخدم نهائياً', en: 'Permanently Delete Users' },
    description: {
      ar: 'حذف حساب المستخدم وبياناته وملفاته نهائياً من النظام والتخزين',
      en: 'Permanently erase a user account, records, and stored media',
    },
  },
  'users.demo': {
    code: 'users.demo',
    group: 'users',
    label: { ar: 'إدارة الحسابات التجريبية لـ اكتشف', en: 'Manage Discover Demo Accounts' },
    description: {
      ar: 'إنشاء وتوليد وتنظيف الحسابات التجريبية لملء شاشة اكتشف',
      en: 'Create, batch-seed, and purge demo accounts for Discover',
    },
  },
  'kyc.review': {
    code: 'kyc.review',
    group: 'safety',
    label: { ar: 'مراجعة واعتماد وثائق الهوية والسيلفي', en: 'Review KYC & Live Selfie' },
    description: {
      ar: 'فحص طلبات التوثيق واتخاذ قرار الاعتماد أو الرفض مع احترام عزل الجنس',
      en: 'Inspect ID & live selfie requests with strict female-only isolation',
    },
  },
  'reports.review': {
    code: 'reports.review',
    group: 'safety',
    label: { ar: 'مراجعة ومعالجة بلاغات الأمان', en: 'Review & Act on Safety Reports' },
    description: {
      ar: 'معاينة البلاغات واتخاذ إجراءات الإنذار أو الإيقاف أو الحظر مع عزل الجنس',
      en: 'Inspect safety reports and execute moderation actions with gender isolation',
    },
  },
  'support.manage': {
    code: 'support.manage',
    group: 'support',
    label: { ar: 'إدارة تذاكر ومحادثات الدعم الفني', en: 'Manage Support Tickets' },
    description: {
      ar: 'الرد على تذاكر الأعضاء وتحديث حالتها وأولويتها',
      en: 'Reply to customer support tickets and manage ticket status/priority',
    },
  },
  'finance.view': {
    code: 'finance.view',
    group: 'finance',
    label: { ar: 'عرض المعاملات والتقارير المالية', en: 'View Finance & Transactions' },
    description: {
      ar: 'استعراض الإيرادات وسجل المعاملات والأسعار وقنوات الدفع والتحويلات',
      en: 'View revenue charts, transactions, pricing, channels, and transfers',
    },
  },
  'finance.manage': {
    code: 'finance.manage',
    group: 'finance',
    label: { ar: 'إدارة المالية والتحويلات والباقات وBoost', en: 'Manage Finance, Plans & Boost' },
    description: {
      ar: 'اعتماد التحويلات، تعديل التسعير والقنوات والكوبونات، ومنح/سحب الباقات وBoost',
      en: 'Approve transfers, manage pricing/channels/promos, and grant/revoke plans & boosts',
    },
  },
  'content.manage': {
    code: 'content.manage',
    group: 'content',
    label: { ar: 'إدارة مكتبة الأسئلة وفلتر المحتوى العربي', en: 'Manage Questions & Content Filter' },
    description: {
      ar: 'إضافة وتعديل أسئلة البداية والتوافق وقواعد الفلتر العربي ومراجعة المخالفات',
      en: 'Manage icebreaker/daily/quiz questions, Arabic filter rules, and flagged logs',
    },
  },
  'campaigns.manage': {
    code: 'campaigns.manage',
    group: 'content',
    label: {
      ar: 'إدارة الإعلانات والمناسبات والعروض المنبثقة',
      en: 'Manage In-App Campaigns, Occasions & Offers',
    },
    description: {
      ar: 'إنشاء وجدولة واستهداف ونشر الإعلانات والمناسبات والأعياد والعروض داخل التطبيق',
      en: 'Create, schedule, target, and publish in-app announcements, occasions, and offers',
    },
  },
  'settings.manage': {
    code: 'settings.manage',
    group: 'system',
    label: { ar: 'مركز التحكم عن بُعد وسجل التدقيق', en: 'Remote Config & Audit Logs' },
    description: {
      ar: 'تعديل مفاتيح AppRemoteConfig الفورية ومراجعة سجل التدقيق غير القابل للتعديل',
      en: 'Modify live AppRemoteConfig keys and inspect immutable audit logs',
    },
  },
  'staff.manage': {
    code: 'staff.manage',
    group: 'system',
    label: { ar: 'إدارة المشرفين ومنح الصلاحيات المباشرة', en: 'Manage Staff & Direct Permissions' },
    description: {
      ar: 'إنشاء وترقية وتعديل وحذف مشرفي الداشبورد ومنح/سحب الصلاحيات المباشرة',
      en: 'Create, promote, update, delete admin staff, and grant/revoke direct permissions',
    },
  },
};

export const DEFAULT_ROLE_PERMISSIONS: Record<AdminRole, readonly AdminPermissionCode[]> = {
  super_admin: [...ADMIN_PERMISSION_CODES],
  female_moderator: [
    'dashboard.view',
    'users.view',
    'users.moderate',
    'reports.review',
    'support.manage',
    'content.manage',
  ],
  male_moderator: [
    'dashboard.view',
    'users.view',
    'users.moderate',
    'reports.review',
    'support.manage',
    'content.manage',
  ],
  kyc_officer: ['dashboard.view', 'users.view', 'kyc.review'],
  finance_manager: [
    'dashboard.view',
    'users.view',
    'support.manage',
    'finance.view',
    'finance.manage',
  ],
  support_agent: ['dashboard.view', 'support.manage'],
};

const VALID_ADMIN_PERMISSION_SET = new Set<string>(ADMIN_PERMISSION_CODES);

export function isValidAdminPermission(code: string): code is AdminPermissionCode {
  return VALID_ADMIN_PERMISSION_SET.has(code);
}

/**
 * Resolves the final effective permissions for an admin account:
 * - super_admin ALWAYS retains every permission.
 * - Other roles start from DEFAULT_ROLE_PERMISSIONS[role], add valid grantedPermissions,
 *   and remove valid revokedPermissions.
 */
export function resolveEffectivePermissions(
  role: AdminRole,
  grantedPermissions?: readonly string[] | null,
  revokedPermissions?: readonly string[] | null
): AdminPermissionCode[] {
  if (role === 'super_admin') {
    return [...ADMIN_PERMISSION_CODES];
  }

  const effective = new Set<AdminPermissionCode>(DEFAULT_ROLE_PERMISSIONS[role] ?? []);

  if (grantedPermissions) {
    for (const code of grantedPermissions) {
      if (isValidAdminPermission(code)) {
        effective.add(code);
      }
    }
  }

  if (revokedPermissions) {
    for (const code of revokedPermissions) {
      if (isValidAdminPermission(code)) {
        effective.delete(code);
      }
    }
  }

  return ADMIN_PERMISSION_CODES.filter((code) => effective.has(code));
}

// =============================================================================
// PHASE 12A: IN-APP CAMPAIGNS, OCCASIONS & OFFERS LOOKUPS
// =============================================================================

export const CAMPAIGN_TYPE_LOOKUPS: Record<CampaignType, LocalizedText> = {
  announcement: { ar: 'إعلان / تنبيه', en: 'Announcement / Alert' },
  occasion: { ar: 'مناسبة / عيد / احتفال', en: 'Occasion / Holiday' },
  offer: { ar: 'عرض خاص / باقة', en: 'Special Offer / Plan' },
};

export interface CampaignThemeLookup {
  code: CampaignThemeCode;
  label: LocalizedText;
  description: LocalizedText;
  accentHex: string;
  secondaryHex: string;
  gradientFrom: string;
  gradientTo: string;
  surfaceTint: string;
  badgeBg: string;
  badgeText: string;
  decorativeMotif:
    | 'spark'
    | 'gold_ribbon'
    | 'crescent_lantern'
    | 'ramadan_stars'
    | 'national_emblem'
    | 'emerald_seal';
}

export const CAMPAIGN_THEME_LOOKUPS: Record<CampaignThemeCode, CampaignThemeLookup> = {
  brand_coral: {
    code: 'brand_coral',
    label: { ar: 'هوية سولا المرجانية', en: 'Sola Coral Identity' },
    description: { ar: 'مثالي للإعلانات الرسمية وتحديثات التطبيق', en: 'Ideal for official announcements and app updates' },
    accentHex: '#FE3C72',
    secondaryHex: '#E11D48',
    gradientFrom: '#FE3C72',
    gradientTo: '#E11D48',
    surfaceTint: '#FFF1F4',
    badgeBg: '#FFE4EC',
    badgeText: '#BE123C',
    decorativeMotif: 'spark',
  },
  gold_offer: {
    code: 'gold_offer',
    label: { ar: 'عرض ذهبي فاخر', en: 'Luxury Gold Offer' },
    description: { ar: 'مثالي لخصومات الباقة الذهبية والماسية والعروض المحدودة', en: 'Ideal for Gold/Diamond discounts and limited offers' },
    accentHex: '#D97706',
    secondaryHex: '#B45309',
    gradientFrom: '#F59E0B',
    gradientTo: '#B45309',
    surfaceTint: '#FFFBEB',
    badgeBg: '#FEF3C7',
    badgeText: '#92400E',
    decorativeMotif: 'gold_ribbon',
  },
  eid_festive: {
    code: 'eid_festive',
    label: { ar: 'احتفالية الأعياد والمناسبات', en: 'Eid Festive Celebration' },
    description: { ar: 'مناسب لتهاني عيد الفطر وعيد الأضحى والمناسبات السعيدة', en: 'Perfect for Eid al-Fitr, Eid al-Adha & joyous occasions' },
    accentHex: '#0F766E',
    secondaryHex: '#D4A017',
    gradientFrom: '#0F766E',
    gradientTo: '#115E59',
    surfaceTint: '#F0FDFA',
    badgeBg: '#CCFBF1',
    badgeText: '#115E59',
    decorativeMotif: 'crescent_lantern',
  },
  ramadan_nights: {
    code: 'ramadan_nights',
    label: { ar: 'أجواء رمضان والليالي المباركة', en: 'Ramadan Nights' },
    description: { ar: 'أجواء رمضانية دافئة بالذهبي والكحلي الهادئ', en: 'Warm Ramadan ambience with classic navy and gold lanterns' },
    accentHex: '#1E3A5F',
    secondaryHex: '#C59A2B',
    gradientFrom: '#1E3A5F',
    gradientTo: '#152945',
    surfaceTint: '#F1F5F9',
    badgeBg: '#FEF3C7',
    badgeText: '#92400E',
    decorativeMotif: 'ramadan_stars',
  },
  national_day: {
    code: 'national_day',
    label: { ar: 'اليوم الوطني / احتفال أخضر', en: 'National Day Emerald' },
    description: { ar: 'للأيام الوطنية واحتفالات الدول الشقيقة', en: 'For National Days and regional celebrations' },
    accentHex: '#15803D',
    secondaryHex: '#166534',
    gradientFrom: '#16A34A',
    gradientTo: '#14532D',
    surfaceTint: '#F0FDF4',
    badgeBg: '#DCFCE7',
    badgeText: '#166534',
    decorativeMotif: 'national_emblem',
  },
  royal_emerald: {
    code: 'royal_emerald',
    label: { ar: 'زمردي راقٍ للتحديثات الرسمية', en: 'Royal Emerald Official' },
    description: { ar: 'لرسائل الثقة والأمان وتوثيق الهوية والتحديثات الهامة', en: 'For trust, safety, ID verification, and official notices' },
    accentHex: '#047857',
    secondaryHex: '#065F46',
    gradientFrom: '#059669',
    gradientTo: '#064E3B',
    surfaceTint: '#ECFDF5',
    badgeBg: '#D1FAE5',
    badgeText: '#065F46',
    decorativeMotif: 'emerald_seal',
  },
};

export const CAMPAIGN_STATUS_LOOKUPS: Record<CampaignStatus, LocalizedText> = {
  draft: { ar: 'مسودة', en: 'Draft' },
  active: { ar: 'نشطة', en: 'Active' },
  paused: { ar: 'متوقفة مؤقتاً', en: 'Paused' },
  archived: { ar: 'مؤرشفة', en: 'Archived' },
};

export const CAMPAIGN_FREQUENCY_LOOKUPS: Record<CampaignFrequency, LocalizedText> = {
  once_per_user: { ar: 'مرة واحدة لكل مستخدم', en: 'Once per user' },
  once_per_day: { ar: 'مرة واحدة يومياً', en: 'Once per day' },
  every_session: { ar: 'في كل جلسة فتح للتطبيق', en: 'Every app session' },
};

export const CAMPAIGN_CTA_ACTION_LOOKUPS: Record<CampaignCtaAction, LocalizedText> = {
  none: { ar: 'بدون زر إجراء (للعرض فقط)', en: 'No CTA button (display only)' },
  open_plans: { ar: 'فتح صفحة الباقات والاشتراك', en: 'Open Plans & Subscriptions' },
  open_explore: { ar: 'فتح شاشة استكشف', en: 'Open Explore Tab' },
  open_verify: { ar: 'فتح شاشة توثيق الهوية', en: 'Open Verification Screen' },
  open_profile_edit: { ar: 'فتح تعديل الملف الشخصي', en: 'Open Edit Profile' },
  external_url: { ar: 'فتح رابط خارجي (HTTPS)', en: 'Open External HTTPS URL' },
};

export const CAMPAIGN_INTERACTION_ACTION_LOOKUPS: Record<CampaignInteractionAction, LocalizedText> = {
  viewed: { ar: 'مشاهدة', en: 'Viewed' },
  clicked: { ar: 'نقر على الزر', en: 'Clicked CTA' },
  dismissed: { ar: 'تخطي / إغلاق', en: 'Dismissed' },
};

// =============================================================================
// PHASE 13.2: INTEGRATIONS, GROUPED NOTIFICATIONS & LIKES FILTERS LOOKUPS
// =============================================================================

export const INTEGRATION_PROVIDER_LOOKUPS: Record<IntegrationProviderCode, LocalizedText> = {
  whatsapp_cloud: { ar: 'واتساب كلاود (Meta Cloud API)', en: 'WhatsApp Cloud API (Meta)' },
  resend_email: { ar: 'البريد الإلكتروني (Resend)', en: 'Transactional Email (Resend)' },
};

export const INTEGRATION_MODE_LOOKUPS: Record<IntegrationMode, LocalizedText> = {
  sandbox: { ar: 'وضع التجربة (Sandbox)', en: 'Sandbox Mode' },
  live: { ar: 'وضع الإنتاج الفعلي (Live)', en: 'Live Production Mode' },
};

export const ADMIN_NOTIFICATION_CATEGORY_LOOKUPS: Record<AdminNotificationCategory, LocalizedText> = {
  support: { ar: 'الدعم الفني', en: 'Support' },
  kyc: { ar: 'توثيق الهوية', en: 'KYC Verification' },
  safety: { ar: 'بلاغات الأمان', en: 'Safety Reports' },
  finance: { ar: 'التحويلات المالية', en: 'Finance' },
};

export const LIKES_FILTER_LOOKUPS: Record<LikesFilterCode, LocalizedText> = {
  all: { ar: 'الكل', en: 'All' },
  verified: { ar: 'موثّقون بالهوية', en: 'ID Verified' },
  active_now: { ar: 'نشطون الآن', en: 'Active Now' },
  same_governorate: { ar: 'نفس المحافظة', en: 'Same Governorate' },
  super_like: { ar: 'Super Like', en: 'Super Like' },
};
