import 'dotenv/config';
import {
  AdminRole,
  ContentFilterCategory,
  ContentFilterMatchType,
  ContentFilterSeverity,
  CountryCode,
  Gender,
  PaymentChannelType,
  PaymentProviderCode,
  PrismaClient,
  QuestionKind,
} from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main(): Promise<void> {
  console.log('Seeding Sola PostgreSQL database (idempotent)...');

  // 1. Countries & Pricing (6 launch countries matching Sola mobile app)
  const countries: Array<{
    countryCode: CountryCode;
    currencyCode: string;
    currencySymbolAr: string;
    currencySymbolEn: string;
    goldMonthlyPrice: number;
    goldSixMonthsPrice: number;
    diamondMonthlyPrice: number;
    enabledWebGateways: string[];
  }> = [
    {
      countryCode: CountryCode.QA,
      currencyCode: 'QAR',
      currencySymbolAr: 'ر.ق',
      currencySymbolEn: 'QAR',
      goldMonthlyPrice: 49,
      goldSixMonthsPrice: 249,
      diamondMonthlyPrice: 199,
      enabledWebGateways: ['qpay', 'myfatoorah', 'card'],
    },
    {
      countryCode: CountryCode.SA,
      currencyCode: 'SAR',
      currencySymbolAr: 'ر.س',
      currencySymbolEn: 'SAR',
      goldMonthlyPrice: 49,
      goldSixMonthsPrice: 249,
      diamondMonthlyPrice: 199,
      enabledWebGateways: ['mada', 'stc_pay', 'myfatoorah', 'card'],
    },
    {
      countryCode: CountryCode.AE,
      currencyCode: 'AED',
      currencySymbolAr: 'د.إ',
      currencySymbolEn: 'AED',
      goldMonthlyPrice: 49,
      goldSixMonthsPrice: 249,
      diamondMonthlyPrice: 199,
      enabledWebGateways: ['myfatoorah', 'card'],
    },
    {
      countryCode: CountryCode.KW,
      currencyCode: 'KWD',
      currencySymbolAr: 'د.ك',
      currencySymbolEn: 'KWD',
      goldMonthlyPrice: 4,
      goldSixMonthsPrice: 21,
      diamondMonthlyPrice: 17,
      enabledWebGateways: ['knet', 'myfatoorah', 'card'],
    },
    {
      countryCode: CountryCode.JO,
      currencyCode: 'JOD',
      currencySymbolAr: 'د.أ',
      currencySymbolEn: 'JOD',
      goldMonthlyPrice: 8,
      goldSixMonthsPrice: 39,
      diamondMonthlyPrice: 29,
      enabledWebGateways: ['cliq', 'card'],
    },
    {
      countryCode: CountryCode.EG,
      currencyCode: 'EGP',
      currencySymbolAr: 'ج.م',
      currencySymbolEn: 'EGP',
      goldMonthlyPrice: 299,
      goldSixMonthsPrice: 1490,
      diamondMonthlyPrice: 990,
      enabledWebGateways: ['paymob', 'meeza', 'fawry', 'card'],
    },
  ];

  for (const c of countries) {
    await prisma.countryPricing.upsert({
      where: { countryCode: c.countryCode },
      update: {
        currencyCode: c.currencyCode,
        currencySymbolAr: c.currencySymbolAr,
        currencySymbolEn: c.currencySymbolEn,
        goldMonthlyPrice: c.goldMonthlyPrice,
        goldSixMonthsPrice: c.goldSixMonthsPrice,
        diamondMonthlyPrice: c.diamondMonthlyPrice,
        enabledWebGateways: c.enabledWebGateways,
        isActive: true,
      },
      create: {
        countryCode: c.countryCode,
        currencyCode: c.currencyCode,
        currencySymbolAr: c.currencySymbolAr,
        currencySymbolEn: c.currencySymbolEn,
        goldMonthlyPrice: c.goldMonthlyPrice,
        goldSixMonthsPrice: c.goldSixMonthsPrice,
        diamondMonthlyPrice: c.diamondMonthlyPrice,
        appleGoldMonthlyProductId: `com.sola.gold.monthly.${c.countryCode.toLowerCase()}`,
        appleGoldSixMonthsProductId: `com.sola.gold.6m.${c.countryCode.toLowerCase()}`,
        appleDiamondMonthlyProductId: `com.sola.diamond.monthly.${c.countryCode.toLowerCase()}`,
        googleGoldMonthlyProductId: `sola_gold_monthly_${c.countryCode.toLowerCase()}`,
        googleGoldSixMonthsProductId: `sola_gold_6m_${c.countryCode.toLowerCase()}`,
        googleDiamondMonthlyProductId: `sola_diamond_monthly_${c.countryCode.toLowerCase()}`,
        enabledWebGateways: c.enabledWebGateways,
        isActive: true,
      },
    });
  }

  // 2. Promo Code: SOLA10 (10% discount)
  await prisma.promoCode.upsert({
    where: { code: 'SOLA10' },
    update: { discountPercent: 10, isActive: true },
    create: {
      code: 'SOLA10',
      discountPercent: 10,
      maxUses: null,
      isActive: true,
    },
  });

  // 3. Question Bank: 5 Icebreaker + 3 Daily Questions
  const questions: Array<{
    code: string;
    kind: QuestionKind;
    categoryAr: string;
    categoryEn: string;
    textAr: string;
    textEn: string;
    sortOrder: number;
  }> = [
    {
      code: 'icebreaker_q1',
      kind: QuestionKind.icebreaker,
      categoryAr: 'القيم والأسرة',
      categoryEn: 'Values & Family',
      textAr: 'ما الصفة الأهم التي تجعلك تشعر بالسكينة والطمأنينة في بيتك المستقبلي؟',
      textEn: 'What single quality brings you the deepest peace in a future home?',
      sortOrder: 1,
    },
    {
      code: 'icebreaker_q2',
      kind: QuestionKind.icebreaker,
      categoryAr: 'الحوار والتفاهم',
      categoryEn: 'Communication',
      textAr: 'عندما يحدث اختلاف بسيط في الرأي، ما طريقتك المفضلة للوصول لحل مريح؟',
      textEn: 'During a mild disagreement, how do you prefer to reach a calm resolution?',
      sortOrder: 2,
    },
    {
      code: 'icebreaker_q3',
      kind: QuestionKind.icebreaker,
      categoryAr: 'الدين والأسلوب',
      categoryEn: 'Faith & Lifestyle',
      textAr: 'كيف ترى التوازن بين الالتزام الديني والطموح المهني والحياة الأسرية؟',
      textEn: 'How do you balance faith, career ambition, and family life?',
      sortOrder: 3,
    },
    {
      code: 'icebreaker_q4',
      kind: QuestionKind.icebreaker,
      categoryAr: 'المستقبل',
      categoryEn: 'Future Vision',
      textAr: 'ما شكل اليوم المثالي في السنة الأولى من الزواج برأيك؟',
      textEn: 'What does an ideal weekend look like in your first year of marriage?',
      sortOrder: 4,
    },
    {
      code: 'icebreaker_q5',
      kind: QuestionKind.icebreaker,
      categoryAr: 'الخطوط الحمراء',
      categoryEn: 'Boundaries',
      textAr: 'ما الأمر الذي لا تتنازل عنه أبداً في شريك حياتك؟',
      textEn: 'What is one non-negotiable value you seek in a spouse?',
      sortOrder: 5,
    },
    {
      code: 'daily_q1',
      kind: QuestionKind.daily,
      categoryAr: 'الأسرة والتربية',
      categoryEn: 'Family Wisdom',
      textAr: 'ما أجمل درس تعلّمته من والديك وتحب أن تنقله إلى بيتك القادم؟',
      textEn: 'What is the best lesson you learned from your parents that you want in your home?',
      sortOrder: 1,
    },
    {
      code: 'daily_q2',
      kind: QuestionKind.daily,
      categoryAr: 'السكن والخصوصية',
      categoryEn: 'Living & Balance',
      textAr: 'هل تفضّل السكن قريباً من العائلة، وما المساحة الخاصة التي تناسبكما؟',
      textEn: 'Do you prefer living close to family, and what balance feels healthy?',
      sortOrder: 2,
    },
    {
      code: 'daily_q3',
      kind: QuestionKind.daily,
      categoryAr: 'المودة والدعم',
      categoryEn: 'Appreciation',
      textAr: 'ما أكثر طريقة تحب أن يعبّر بها شريك حياتك عن تقديره ودعمه؟',
      textEn: 'How do you most feel appreciated and supported by your spouse?',
      sortOrder: 3,
    },
  ];

  for (const q of questions) {
    await prisma.questionBank.upsert({
      where: { code: q.code },
      update: {
        kind: q.kind,
        categoryAr: q.categoryAr,
        categoryEn: q.categoryEn,
        textAr: q.textAr,
        textEn: q.textEn,
        sortOrder: q.sortOrder,
        isActive: true,
      },
      create: {
        code: q.code,
        kind: q.kind,
        categoryAr: q.categoryAr,
        categoryEn: q.categoryEn,
        textAr: q.textAr,
        textEn: q.textEn,
        sortOrder: q.sortOrder,
        isActive: true,
      },
    });
  }

  // 4. Compatibility Quiz Questions (3 quick questions)
  const quizQuestions = [
    {
      code: 'quiz_living_setup',
      questionAr: 'ما أولوية السكن بعد الزواج؟',
      questionEn: 'Preferred living setup after marriage?',
      optionsJson: [
        { key: 'independent_near_family', ar: 'منزل مستقل قريب من الأهل', en: 'Independent home near family' },
        { key: 'independent_other_city', ar: 'منزل مستقل في مدينة أخرى', en: 'Independent in another city' },
      ],
      weight: 3,
      sortOrder: 1,
    },
    {
      code: 'quiz_conflict_style',
      questionAr: 'كيف تفضّل حل الخلافات البسيطة؟',
      questionEn: 'How do you handle mild disagreements?',
      optionsJson: [
        { key: 'same_day_dialogue', ar: 'الحوار الهادئ بنفس اليوم', en: 'Calm dialogue the same day' },
        { key: 'short_pause_then_talk', ar: 'أخذ استراحة ثم نقاش متزن', en: 'Short pause then calm talk' },
      ],
      weight: 4,
      sortOrder: 2,
    },
    {
      code: 'quiz_family_involvement',
      questionAr: 'ما نظرتك لدور الأسرة في مرحلة التعارف؟',
      questionEn: 'Family involvement during courtship?',
      optionsJson: [
        { key: 'early_blessing', ar: 'مباركة الأهل من البداية', en: 'Family aware from early on' },
        { key: 'after_mutual_seriousness', ar: 'بعد تأكيد الجدية المتبادل', en: 'Right after mutual confirmation' },
      ],
      weight: 4,
      sortOrder: 3,
    },
  ];

  for (const qq of quizQuestions) {
    await prisma.compatibilityQuizQuestion.upsert({
      where: { code: qq.code },
      update: {
        questionAr: qq.questionAr,
        questionEn: qq.questionEn,
        optionsJson: qq.optionsJson,
        weight: qq.weight,
        sortOrder: qq.sortOrder,
        isActive: true,
      },
      create: {
        code: qq.code,
        questionAr: qq.questionAr,
        questionEn: qq.questionEn,
        optionsJson: qq.optionsJson,
        weight: qq.weight,
        sortOrder: qq.sortOrder,
        isActive: true,
      },
    });
  }

  // 5. Initial Content Filter Rules (Arabic normalized words & external apps)
  const filterRules: Array<{
    pattern: string;
    matchType: ContentFilterMatchType;
    category: ContentFilterCategory;
    severity: ContentFilterSeverity;
  }> = [
    // Profanity & inappropriate terms
    { pattern: 'شتيمه', matchType: ContentFilterMatchType.word, category: ContentFilterCategory.profanity, severity: ContentFilterSeverity.block },
    { pattern: 'قذر', matchType: ContentFilterMatchType.word, category: ContentFilterCategory.profanity, severity: ContentFilterSeverity.block },
    { pattern: 'غبي', matchType: ContentFilterMatchType.word, category: ContentFilterCategory.profanity, severity: ContentFilterSeverity.block },
    { pattern: 'وقح', matchType: ContentFilterMatchType.word, category: ContentFilterCategory.profanity, severity: ContentFilterSeverity.block },
    { pattern: 'حقير', matchType: ContentFilterMatchType.word, category: ContentFilterCategory.profanity, severity: ContentFilterSeverity.block },
    { pattern: 'عاري', matchType: ContentFilterMatchType.word, category: ContentFilterCategory.profanity, severity: ContentFilterSeverity.block },
    { pattern: 'سكس', matchType: ContentFilterMatchType.word, category: ContentFilterCategory.profanity, severity: ContentFilterSeverity.block },
    { pattern: 'nude', matchType: ContentFilterMatchType.word, category: ContentFilterCategory.profanity, severity: ContentFilterSeverity.block },
    { pattern: 'sex', matchType: ContentFilterMatchType.word, category: ContentFilterCategory.profanity, severity: ContentFilterSeverity.block },
    { pattern: 'fuck', matchType: ContentFilterMatchType.word, category: ContentFilterCategory.profanity, severity: ContentFilterSeverity.block },
    { pattern: 'shit', matchType: ContentFilterMatchType.word, category: ContentFilterCategory.profanity, severity: ContentFilterSeverity.block },
    { pattern: 'bitch', matchType: ContentFilterMatchType.word, category: ContentFilterCategory.profanity, severity: ContentFilterSeverity.block },
    // Solicitation / non-serious dating
    { pattern: 'مواعده', matchType: ContentFilterMatchType.word, category: ContentFilterCategory.solicitation, severity: ContentFilterSeverity.block },
    { pattern: 'مغازله', matchType: ContentFilterMatchType.word, category: ContentFilterCategory.solicitation, severity: ContentFilterSeverity.block },
    { pattern: 'ارسل رقمك', matchType: ContentFilterMatchType.word, category: ContentFilterCategory.contact_leak, severity: ContentFilterSeverity.block },
    { pattern: 'رقمك بسرعه', matchType: ContentFilterMatchType.word, category: ContentFilterCategory.contact_leak, severity: ContentFilterSeverity.block },
    // External apps (Arabic & English)
    { pattern: 'واتساب', matchType: ContentFilterMatchType.word, category: ContentFilterCategory.external_app, severity: ContentFilterSeverity.block },
    { pattern: 'واتس', matchType: ContentFilterMatchType.word, category: ContentFilterCategory.external_app, severity: ContentFilterSeverity.block },
    { pattern: 'whatsapp', matchType: ContentFilterMatchType.word, category: ContentFilterCategory.external_app, severity: ContentFilterSeverity.block },
    { pattern: 'سناب', matchType: ContentFilterMatchType.word, category: ContentFilterCategory.external_app, severity: ContentFilterSeverity.block },
    { pattern: 'snapchat', matchType: ContentFilterMatchType.word, category: ContentFilterCategory.external_app, severity: ContentFilterSeverity.block },
    { pattern: 'انستا', matchType: ContentFilterMatchType.word, category: ContentFilterCategory.external_app, severity: ContentFilterSeverity.block },
    { pattern: 'انستغرام', matchType: ContentFilterMatchType.word, category: ContentFilterCategory.external_app, severity: ContentFilterSeverity.block },
    { pattern: 'انستجرام', matchType: ContentFilterMatchType.word, category: ContentFilterCategory.external_app, severity: ContentFilterSeverity.block },
    { pattern: 'instagram', matchType: ContentFilterMatchType.word, category: ContentFilterCategory.external_app, severity: ContentFilterSeverity.block },
    { pattern: 'تليجرام', matchType: ContentFilterMatchType.word, category: ContentFilterCategory.external_app, severity: ContentFilterSeverity.block },
    { pattern: 'تلغرام', matchType: ContentFilterMatchType.word, category: ContentFilterCategory.external_app, severity: ContentFilterSeverity.block },
    { pattern: 'telegram', matchType: ContentFilterMatchType.word, category: ContentFilterCategory.external_app, severity: ContentFilterSeverity.block },
  ];

  for (const rule of filterRules) {
    await prisma.contentFilterRule.upsert({
      where: { pattern: rule.pattern },
      update: {
        matchType: rule.matchType,
        category: rule.category,
        severity: rule.severity,
        isActive: true,
      },
      create: rule,
    });
  }

  // 6. App Remote Config defaults
  const remoteConfigs: Array<{ key: string; valueJson: object | boolean | number | string | string[]; description: string }> = [
    {
      key: 'maintenance_mode',
      valueJson: false,
      description: 'Global maintenance switch for mobile clients',
    },
    {
      key: 'free_daily_likes_limit',
      valueJson: 5,
      description: 'Daily proposal/like quota for Free tier male accounts',
    },
    {
      key: 'active_chat_cap',
      valueJson: 3,
      description: 'Maximum concurrent active serious conversations per user',
    },
    {
      key: 'enabled_countries',
      valueJson: ['QA', 'SA', 'AE', 'KW', 'JO', 'EG'],
      description: 'List of enabled CountryCode values',
    },
    {
      key: 'min_ios_version',
      valueJson: '1.0.0',
      description: 'Minimum supported iOS client version',
    },
    {
      key: 'min_android_version',
      valueJson: '1.0.0',
      description: 'Minimum supported Android client version',
    },
    {
      key: 'play_store_review_safe_mode',
      valueJson: true,
      description:
        'When true, hides external gateways & manual transfer channels on Android/iOS (showing only Google Play / Apple IAP) to guarantee store review compliance',
    },
    {
      key: 'require_icebreaker_before_chat',
      valueJson: true,
      description:
        'When true, mutual matches start in stage=icebreaker (Starter Vault); when false, mutual matches open directly in stage=chat',
    },
  ];

  for (const cfg of remoteConfigs) {
    await prisma.appRemoteConfig.upsert({
      where: { key: cfg.key },
      update: {
        valueJson: cfg.valueJson,
        description: cfg.description,
      },
      create: {
        key: cfg.key,
        valueJson: cfg.valueJson,
        description: cfg.description,
      },
    });
  }

  // 7. Local Development Admin Accounts (5 accounts with explicit gender & RBAC isolation)
  const devAdminPassword = process.env.SEED_ADMIN_PASSWORD || 'SolaAdminDev!2026';
  const passwordHash = await bcrypt.hash(devAdminPassword, 12);

  const admins: Array<{
    email: string;
    fullName: string;
    role: AdminRole;
    gender: Gender;
  }> = [
    {
      email: 'superadmin@sola.local',
      fullName: 'Sola Super Admin',
      role: AdminRole.super_admin,
      gender: Gender.male,
    },
    {
      email: 'mod.female@sola.local',
      fullName: 'مشرفة قسم الفتيات',
      role: AdminRole.female_moderator,
      gender: Gender.female,
    },
    {
      email: 'mod.male@sola.local',
      fullName: 'مشرف قسم الشباب',
      role: AdminRole.male_moderator,
      gender: Gender.male,
    },
    {
      email: 'kyc@sola.local',
      fullName: 'مسؤولة التوثيق',
      role: AdminRole.kyc_officer,
      gender: Gender.female,
    },
    {
      email: 'finance@sola.local',
      fullName: 'مدير المالية والاشتراكات',
      role: AdminRole.finance_manager,
      gender: Gender.male,
    },
    {
      email: 'support@sola.local',
      fullName: 'أخصائية الدعم الفني وخدمة العملاء',
      role: AdminRole.support_agent,
      gender: Gender.female,
    },
  ];

  for (const admin of admins) {
    await prisma.adminUser.upsert({
      where: { email: admin.email },
      update: {
        fullName: admin.fullName,
        role: admin.role,
        gender: admin.gender,
        isActive: true,
      },
      create: {
        email: admin.email,
        passwordHash,
        fullName: admin.fullName,
        role: admin.role,
        gender: admin.gender,
        isActive: true,
      },
    });
  }

  // 8. Default Hybrid Payment Channels per Country & Platform (Store IAP + Online Gateways + Instant Manual Transfers)
  const paymentChannels: Array<{
    countryCode: CountryCode;
    code: string;
    nameAr: string;
    nameEn: string;
    subtitleAr?: string;
    subtitleEn?: string;
    type: PaymentChannelType;
    provider: PaymentProviderCode;
    accountTitle?: string;
    accountIdentifier?: string;
    instructionsAr?: string;
    instructionsEn?: string;
    requiresReceipt: boolean;
    requiresReference: boolean;
    showOnWeb: boolean;
    showOnAndroid: boolean;
    showOnIos: boolean;
    sortOrder: number;
  }> = [
    // Store IAP channels for every launch country
    ...countries.flatMap((c) => [
      {
        countryCode: c.countryCode,
        code: `${c.countryCode.toLowerCase()}_google_play`,
        nameAr: 'الاشتراك عبر Google Play',
        nameEn: 'Google Play Billing',
        subtitleAr: 'دفع آمن وفوري عبر متجر Google Play',
        subtitleEn: 'Fast & secure subscription via Google Play Store',
        type: PaymentChannelType.store_iap,
        provider: PaymentProviderCode.google_play,
        requiresReceipt: false,
        requiresReference: false,
        showOnWeb: false,
        showOnAndroid: true,
        showOnIos: false,
        sortOrder: 10,
      },
      {
        countryCode: c.countryCode,
        code: `${c.countryCode.toLowerCase()}_apple_iap`,
        nameAr: 'الاشتراك عبر Apple App Store',
        nameEn: 'Apple App Store (StoreKit 2)',
        subtitleAr: 'دفع آمن وفوري عبر حساب Apple ID',
        subtitleEn: 'Fast & secure subscription via Apple App Store',
        type: PaymentChannelType.store_iap,
        provider: PaymentProviderCode.apple_iap,
        requiresReceipt: false,
        requiresReference: false,
        showOnWeb: false,
        showOnAndroid: false,
        showOnIos: true,
        sortOrder: 11,
      },
    ]),

    // Qatar (QA)
    {
      countryCode: CountryCode.QA,
      code: 'qa_myfatoorah',
      nameAr: 'QPAY / بطاقات الدفع (ماي فاتورة)',
      nameEn: 'QPAY & Cards (MyFatoorah)',
      subtitleAr: 'دفع إلكتروني فوري ببطاقات QPAY أو Visa / Mastercard',
      subtitleEn: 'Instant online payment via QPAY, Visa, or Mastercard',
      type: PaymentChannelType.online_gateway,
      provider: PaymentProviderCode.myfatoorah,
      requiresReceipt: false,
      requiresReference: false,
      showOnWeb: true,
      showOnAndroid: false,
      showOnIos: false,
      sortOrder: 20,
    },
    {
      countryCode: CountryCode.QA,
      code: 'qa_bank_transfer',
      nameAr: 'تحويل بنكي مباشر (قطر)',
      nameEn: 'Direct Bank Transfer (Qatar)',
      subtitleAr: 'تحويل فوري عبر فوران أو IBAN وتفعيل مباشر من الدعم',
      subtitleEn: 'Instant Fawran / IBAN transfer with fast team activation',
      type: PaymentChannelType.manual_transfer,
      provider: PaymentProviderCode.bank_transfer,
      accountTitle: 'Sola Marriage Platform QA',
      accountIdentifier: 'QA00QNBA000000000000000000001',
      instructionsAr: 'حوّل قيمة الباقة إلى رقم الآيبان أعلاه ثم أرفق صورة الإيصال ورقم العملية.',
      instructionsEn: 'Transfer the plan amount to the IBAN above, then upload the receipt and reference number.',
      requiresReceipt: true,
      requiresReference: true,
      showOnWeb: true,
      showOnAndroid: false,
      showOnIos: false,
      sortOrder: 30,
    },

    // Saudi Arabia (SA)
    {
      countryCode: CountryCode.SA,
      code: 'sa_myfatoorah',
      nameAr: 'مدى / STC Pay / بطاقات (ماي فاتورة)',
      nameEn: 'mada, STC Pay & Cards (MyFatoorah)',
      subtitleAr: 'دفع إلكتروني فوري ببطاقات مدى أو Visa / Mastercard',
      subtitleEn: 'Instant online payment via mada, STC Pay, Visa, or Mastercard',
      type: PaymentChannelType.online_gateway,
      provider: PaymentProviderCode.myfatoorah,
      requiresReceipt: false,
      requiresReference: false,
      showOnWeb: true,
      showOnAndroid: false,
      showOnIos: false,
      sortOrder: 20,
    },
    {
      countryCode: CountryCode.SA,
      code: 'sa_stc_pay',
      nameAr: 'تحويل STC Pay اللحظي',
      nameEn: 'STC Pay Instant Transfer',
      subtitleAr: 'تحويل فوري عبر محفظة STC Pay مع إرفاق الإيصال',
      subtitleEn: 'Instant transfer via STC Pay wallet with receipt upload',
      type: PaymentChannelType.manual_transfer,
      provider: PaymentProviderCode.stc_pay,
      accountTitle: 'Sola Platform KSA',
      accountIdentifier: '+966500000101',
      instructionsAr: 'حوّل المبلغ عبر تطبيق STC Pay ثم أدخل رقم العملية وأرفق لقطة شاشة الإيصال.',
      instructionsEn: 'Transfer via STC Pay app, then submit the transaction reference and receipt screenshot.',
      requiresReceipt: true,
      requiresReference: true,
      showOnWeb: true,
      showOnAndroid: false,
      showOnIos: false,
      sortOrder: 30,
    },
    {
      countryCode: CountryCode.SA,
      code: 'sa_bank_transfer',
      nameAr: 'تحويل بنكي محلي (السعودية)',
      nameEn: 'Local Bank Transfer (Saudi Arabia)',
      subtitleAr: 'تحويل سريع (سريع / IBAN) وتفعيل فوري بعد المراجعة',
      subtitleEn: 'Sarie / IBAN bank transfer with quick manual activation',
      type: PaymentChannelType.manual_transfer,
      provider: PaymentProviderCode.bank_transfer,
      accountTitle: 'Sola Platform KSA',
      accountIdentifier: 'SA0080000000000000000001',
      instructionsAr: 'حوّل قيمة الباقة عبر التحويل السريع ثم أرفق الإيصال ورقم المرجع.',
      instructionsEn: 'Transfer via Sarie / IBAN and attach your transfer receipt and reference.',
      requiresReceipt: true,
      requiresReference: true,
      showOnWeb: true,
      showOnAndroid: false,
      showOnIos: false,
      sortOrder: 31,
    },

    // UAE (AE)
    {
      countryCode: CountryCode.AE,
      code: 'ae_myfatoorah',
      nameAr: 'بطاقات الإمارات وفيزا / ماستركارد (ماي فاتورة)',
      nameEn: 'UAE Cards & Online Checkout (MyFatoorah)',
      subtitleAr: 'دفع إلكتروني فوري ومشفّر لبطاقات الإمارات',
      subtitleEn: 'Instant encrypted online card payment in UAE',
      type: PaymentChannelType.online_gateway,
      provider: PaymentProviderCode.myfatoorah,
      requiresReceipt: false,
      requiresReference: false,
      showOnWeb: true,
      showOnAndroid: false,
      showOnIos: false,
      sortOrder: 20,
    },
    {
      countryCode: CountryCode.AE,
      code: 'ae_bank_transfer',
      nameAr: 'تحويل بنكي محلي (الإمارات)',
      nameEn: 'Local Bank Transfer (UAE)',
      subtitleAr: 'تحويل فوري عبر Aani أو IBAN مع تفعيل مباشر',
      subtitleEn: 'Instant Aani / IBAN transfer with direct activation',
      type: PaymentChannelType.manual_transfer,
      provider: PaymentProviderCode.bank_transfer,
      accountTitle: 'Sola Platform UAE',
      accountIdentifier: 'AE000260000000000000001',
      instructionsAr: 'حوّل قيمة الباقة إلى رقم الآيبان أعلاه وأرفق الإيصال ورقم العملية.',
      instructionsEn: 'Transfer the plan amount to the IBAN above and upload the receipt.',
      requiresReceipt: true,
      requiresReference: true,
      showOnWeb: true,
      showOnAndroid: false,
      showOnIos: false,
      sortOrder: 30,
    },

    // Kuwait (KW)
    {
      countryCode: CountryCode.KW,
      code: 'kw_myfatoorah',
      nameAr: 'كي نت (KNET) وبطاقات الدفع (ماي فاتورة)',
      nameEn: 'KNET & Cards (MyFatoorah)',
      subtitleAr: 'بوابة KNET الرسمية والبطاقات البنكية بالكويت',
      subtitleEn: 'Official KNET debit network & bank cards in Kuwait',
      type: PaymentChannelType.online_gateway,
      provider: PaymentProviderCode.myfatoorah,
      requiresReceipt: false,
      requiresReference: false,
      showOnWeb: true,
      showOnAndroid: false,
      showOnIos: false,
      sortOrder: 20,
    },
    {
      countryCode: CountryCode.KW,
      code: 'kw_bank_transfer',
      nameAr: 'تحويل بنكي محلي (الكويت)',
      nameEn: 'Local Bank Transfer (Kuwait)',
      subtitleAr: 'تحويل ومض (WAMD) أو IBAN مع تفعيل فوري',
      subtitleEn: 'WAMD / IBAN transfer with rapid activation',
      type: PaymentChannelType.manual_transfer,
      provider: PaymentProviderCode.bank_transfer,
      accountTitle: 'Sola Platform Kuwait',
      accountIdentifier: 'KW00NBOK0000000000000000000001',
      instructionsAr: 'حوّل قيمة الباقة وأرفق لقطة شاشة الإيصال ورقم العملية.',
      instructionsEn: 'Transfer the amount and upload the receipt screenshot with reference ID.',
      requiresReceipt: true,
      requiresReference: true,
      showOnWeb: true,
      showOnAndroid: false,
      showOnIos: false,
      sortOrder: 30,
    },

    // Jordan (JO)
    {
      countryCode: CountryCode.JO,
      code: 'jo_myfatoorah',
      nameAr: 'بطاقات الدفع الإلكتروني (ماي فاتورة)',
      nameEn: 'Online Card Checkout (MyFatoorah)',
      subtitleAr: 'دفع إلكتروني فوري ببطاقات Visa / Mastercard',
      subtitleEn: 'Instant online Visa / Mastercard checkout',
      type: PaymentChannelType.online_gateway,
      provider: PaymentProviderCode.myfatoorah,
      requiresReceipt: false,
      requiresReference: false,
      showOnWeb: true,
      showOnAndroid: false,
      showOnIos: false,
      sortOrder: 20,
    },
    {
      countryCode: CountryCode.JO,
      code: 'jo_cliq',
      nameAr: 'تحويل كليك (CliQ) اللحظي',
      nameEn: 'CliQ Instant Transfer (Jordan)',
      subtitleAr: 'تحويل لحظي مجاني عبر Alias كليك وتفعيل فوري',
      subtitleEn: 'Instant transfer via Jordan CliQ alias with rapid activation',
      type: PaymentChannelType.manual_transfer,
      provider: PaymentProviderCode.cliq,
      accountTitle: 'Sola Platform Jordan',
      accountIdentifier: 'SOLAAPPJO',
      instructionsAr: 'حوّل عبر CliQ إلى الاسم المستعار SOLAAPPJO ثم أرفق الإيصال ورقم المرجع.',
      instructionsEn: 'Transfer via CliQ to alias SOLAAPPJO, then attach receipt & reference number.',
      requiresReceipt: true,
      requiresReference: true,
      showOnWeb: true,
      showOnAndroid: false,
      showOnIos: false,
      sortOrder: 30,
    },

    // Egypt (EG)
    {
      countryCode: CountryCode.EG,
      code: 'eg_paymob',
      nameAr: 'باي موب مصر (ميزة / فوري / بطاقات / محافظ)',
      nameEn: 'Paymob Egypt (Meeza / Fawry / Cards / Wallets)',
      subtitleAr: 'دفع إلكتروني فوري ببطاقات ميزة والبطاقات البنكية والمحافظ',
      subtitleEn: 'Instant online checkout via Meeza, Fawry, Cards & Mobile Wallets',
      type: PaymentChannelType.online_gateway,
      provider: PaymentProviderCode.paymob,
      requiresReceipt: false,
      requiresReference: false,
      showOnWeb: true,
      showOnAndroid: false,
      showOnIos: false,
      sortOrder: 20,
    },
    {
      countryCode: CountryCode.EG,
      code: 'eg_instapay',
      nameAr: 'إنستاباي مصر (InstaPay)',
      nameEn: 'InstaPay Egypt (Instant Transfer)',
      subtitleAr: 'تحويل لحظي مباشر عبر تطبيق إنستاباي وتفعيل فوري للباقة',
      subtitleEn: 'Instant transfer via InstaPay Egypt with fast activation',
      type: PaymentChannelType.manual_transfer,
      provider: PaymentProviderCode.instapay,
      accountTitle: 'Sola Platform Egypt',
      accountIdentifier: 'sola.egypt@instapay',
      instructionsAr: 'حوّل قيمة الباقة إلى عنوان إنستاباي أعلاه ثم أدخل رقم العملية وأرفق صورة الإيصال.',
      instructionsEn: 'Transfer the plan amount to the InstaPay address above, then submit reference & receipt.',
      requiresReceipt: true,
      requiresReference: true,
      showOnWeb: true,
      showOnAndroid: false,
      showOnIos: false,
      sortOrder: 30,
    },
    {
      countryCode: CountryCode.EG,
      code: 'eg_vodafone_cash',
      nameAr: 'فودافون كاش / المحافظ الإلكترونية',
      nameEn: 'Vodafone Cash & Mobile Wallets',
      subtitleAr: 'تحويل فوري عبر فودافون كاش أو أورنج/اتصالات كاش',
      subtitleEn: 'Instant mobile wallet transfer (Vodafone / Orange / Etisalat Cash)',
      type: PaymentChannelType.manual_transfer,
      provider: PaymentProviderCode.vodafone_cash,
      accountTitle: 'Sola Platform Egypt',
      accountIdentifier: '01000000101',
      instructionsAr: 'حوّل قيمة الباقة إلى رقم المحفظة أعلاه ثم أدخل رقم العملية وأرفق لقطة رسالة التأكيد.',
      instructionsEn: 'Send the plan amount to the wallet number above, then submit reference & receipt screenshot.',
      requiresReceipt: true,
      requiresReference: true,
      showOnWeb: true,
      showOnAndroid: false,
      showOnIos: false,
      sortOrder: 31,
    },
  ];

  for (const ch of paymentChannels) {
    await prisma.paymentChannel.upsert({
      where: { code: ch.code },
      update: {
        countryCode: ch.countryCode,
        nameAr: ch.nameAr,
        nameEn: ch.nameEn,
        subtitleAr: ch.subtitleAr ?? null,
        subtitleEn: ch.subtitleEn ?? null,
        type: ch.type,
        provider: ch.provider,
        accountTitle: ch.accountTitle ?? null,
        accountIdentifier: ch.accountIdentifier ?? null,
        instructionsAr: ch.instructionsAr ?? null,
        instructionsEn: ch.instructionsEn ?? null,
        requiresReceipt: ch.requiresReceipt,
        requiresReference: ch.requiresReference,
        sortOrder: ch.sortOrder,
      },
      create: {
        countryCode: ch.countryCode,
        code: ch.code,
        nameAr: ch.nameAr,
        nameEn: ch.nameEn,
        subtitleAr: ch.subtitleAr ?? null,
        subtitleEn: ch.subtitleEn ?? null,
        type: ch.type,
        provider: ch.provider,
        accountTitle: ch.accountTitle ?? null,
        accountIdentifier: ch.accountIdentifier ?? null,
        instructionsAr: ch.instructionsAr ?? null,
        instructionsEn: ch.instructionsEn ?? null,
        requiresReceipt: ch.requiresReceipt,
        requiresReference: ch.requiresReference,
        showOnWeb: ch.showOnWeb,
        showOnAndroid: ch.showOnAndroid,
        showOnIos: ch.showOnIos,
        sortOrder: ch.sortOrder,
        isActive: true,
      },
    });
  }

  console.log('Sola database seed completed successfully.');
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
