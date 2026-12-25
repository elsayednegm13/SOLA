import type {
  InterestCode,
  MarriageTimelineCode,
  PrayerLevelCode,
  PromptTemplateCode,
  SkinToneCode,
} from '@sola/shared';
import sharp from 'sharp';

const MALE_PALETTES = [
  { bg1: '#1E293B', bg2: '#334155', accent: '#64748B', light: '#CBD5E1' },
  { bg1: '#1E3A5F', bg2: '#2B537F', accent: '#60A5FA', light: '#DBEAFE' },
  { bg1: '#1F3A3D', bg2: '#2C5357', accent: '#5EEAD4', light: '#CCFBF1' },
  { bg1: '#2D2A4A', bg2: '#433E6B', accent: '#A5B4FC', light: '#E0E7FF' },
  { bg1: '#3B2F2F', bg2: '#5C4742', accent: '#D6B8A8', light: '#F5EAE4' },
];

const FEMALE_PALETTES = [
  { bg1: '#4A2545', bg2: '#6D3B66', accent: '#F4A6C1', light: '#FCE7F3' },
  { bg1: '#3D2C4D', bg2: '#5A4270', accent: '#C4B5FD', light: '#EDE9FE' },
  { bg1: '#4A2E2B', bg2: '#724640', accent: '#F7B7A3', light: '#FFEDD5' },
  { bg1: '#1E3A4C', bg2: '#2F5870', accent: '#93C5FD', light: '#E0F2FE' },
  { bg1: '#23423A', bg2: '#336154', accent: '#86EFAC', light: '#DCFCE7' },
];

/**
 * Generates a clean, crisp PNG portrait placeholder using sharp so every demo
 * profile has a genuine image processed through MediaProcessorService into both
 * sola-private-media and sola-public-blurred.
 */
export async function generateDemoPortraitPng(params: {
  gender: 'male' | 'female';
  seedIndex: number;
}): Promise<Buffer> {
  const palettes = params.gender === 'female' ? FEMALE_PALETTES : MALE_PALETTES;
  const p = palettes[Math.abs(params.seedIndex) % palettes.length];

  const silhouette =
    params.gender === 'female'
      ? `
        <ellipse cx="360" cy="315" rx="115" ry="128" fill="${p.accent}" fill-opacity="0.34" />
        <circle cx="360" cy="300" r="88" fill="${p.light}" fill-opacity="0.82" />
        <path d="M180 780 C180 570, 250 475, 360 475 C470 475, 540 570, 540 780 Z" fill="${p.light}" fill-opacity="0.72" />
        <path d="M235 425 C255 340, 295 205, 360 205 C425 205, 465 340, 485 425 C460 490, 420 535, 360 535 C300 535, 260 490, 235 425 Z" fill="${p.accent}" fill-opacity="0.24" />
      `
      : `
        <circle cx="360" cy="295" r="92" fill="${p.light}" fill-opacity="0.84" />
        <path d="M165 780 C165 565, 240 465, 360 465 C480 465, 555 565, 555 780 Z" fill="${p.light}" fill-opacity="0.72" />
        <path d="M295 470 L360 545 L425 470" fill="none" stroke="${p.bg1}" stroke-width="14" stroke-opacity="0.35" stroke-linecap="round" stroke-linejoin="round" />
      `;

  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="720" height="900" viewBox="0 0 720 900">
      <defs>
        <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="${p.bg1}" />
          <stop offset="100%" stop-color="${p.bg2}" />
        </linearGradient>
        <radialGradient id="glow" cx="50%" cy="32%" r="55%">
          <stop offset="0%" stop-color="${p.accent}" stop-opacity="0.35" />
          <stop offset="100%" stop-color="${p.bg2}" stop-opacity="0" />
        </radialGradient>
      </defs>
      <rect width="720" height="900" fill="url(#bg)" />
      <rect width="720" height="900" fill="url(#glow)" />
      <circle cx="140" cy="150" r="110" fill="${p.accent}" fill-opacity="0.09" />
      <circle cx="600" cy="720" r="150" fill="${p.light}" fill-opacity="0.07" />
      ${silhouette}
    </svg>
  `;

  return sharp(Buffer.from(svg)).png({ compressionLevel: 6 }).toBuffer();
}

export interface DemoSeedTemplate {
  firstName: string;
  age: number;
  heightCm: number;
  weightKg: number;
  skinTone: SkinToneCode;
  prayerLevel: PrayerLevelCode;
  marriageTimeline: MarriageTimelineCode;
  education: string;
  occupation: string;
  maritalStatus: string;
  bio: string;
  interests: InterestCode[];
  prompts: Array<{ promptCode: PromptTemplateCode; answer: string }>;
}

export const DEMO_MALE_TEMPLATES: readonly DemoSeedTemplate[] = [
  {
    firstName: 'أحمد',
    age: 29,
    heightCm: 179,
    weightKg: 78,
    skinTone: 'wheatish',
    prayerLevel: 'five_daily',
    marriageTimeline: 'within_6_months',
    education: 'بكالوريوس هندسة برمجيات',
    occupation: 'مهندس برمجيات أول',
    maritalStatus: 'أعزب',
    bio: 'أبحث عن زواج هادئ قائم على المودة والاحترام المتبادل وبناء بيت مستقر يجمع بين القيم والطموح.',
    interests: ['coffee', 'technology', 'reading', 'family_time'],
    prompts: [
      { promptCode: 'ideal_weekend', answer: 'صلاة الجمعة مع الأهل، قهوة هادئة، وقراءة كتاب ممتع.' },
      { promptCode: 'non_negotiable_value', answer: 'الصدق والسكينة والاحترام المتبادل في كل الظروف.' },
    ],
  },
  {
    firstName: 'عمر',
    age: 31,
    heightCm: 182,
    weightKg: 82,
    skinTone: 'olive',
    prayerLevel: 'five_daily',
    marriageTimeline: 'six_to_twelve_months',
    education: 'ماجستير إدارة أعمال',
    occupation: 'مدير مشاريع',
    maritalStatus: 'أعزب',
    bio: 'شخص عملي وهادئ، أقدّر الأسرة والالتزام الديني وأتطلع لشريكة حياة متفهمة وجادة.',
    interests: ['fitness', 'travel', 'entrepreneurship', 'quran_learning'],
    prompts: [
      { promptCode: 'life_goal_5y', answer: 'أسرة سعيدة مستقرة وبيت عامر بالخير والبركة بإذن الله.' },
      { promptCode: 'green_flag', answer: 'حسن الخلق والوضوح واللطف في التعامل مع الآخرين.' },
    ],
  },
  {
    firstName: 'يوسف',
    age: 27,
    heightCm: 176,
    weightKg: 74,
    skinTone: 'wheatish',
    prayerLevel: 'most_prayers',
    marriageTimeline: 'within_6_months',
    education: 'بكالوريوس طب بشري',
    occupation: 'طبيب مقيم',
    maritalStatus: 'أعزب',
    bio: 'طبيب شاب أحب الهدوء والقراءة والعمل الخيري، وأرغب في تأسيس أسرة سوية يسودها التفاهم.',
    interests: ['reading', 'volunteering', 'coffee', 'podcasts'],
    prompts: [
      { promptCode: 'family_means', answer: 'السكن والرحمة والملاذ الآمن بعد تعب اليوم.' },
    ],
  },
  {
    firstName: 'كريم',
    age: 30,
    heightCm: 180,
    weightKg: 80,
    skinTone: 'tan',
    prayerLevel: 'five_daily',
    marriageTimeline: 'six_to_twelve_months',
    education: 'بكالوريوس هندسة مدنية',
    occupation: 'مهندس إنشائي',
    maritalStatus: 'أعزب',
    bio: 'ملتزم بفضل الله، أحب السفر المنظم والرياضة، وأبحث عن شريكة جادة لبداية زواج مبارك.',
    interests: ['football', 'travel', 'nature', 'family_time'],
    prompts: [
      { promptCode: 'simple_joy', answer: 'جلسة شاي دافئة مع الأهل وحديث صادق بلا تكلف.' },
    ],
  },
  {
    firstName: 'عبدالله',
    age: 33,
    heightCm: 177,
    weightKg: 76,
    skinTone: 'olive',
    prayerLevel: 'five_daily',
    marriageTimeline: 'within_6_months',
    education: 'بكالوريوس محاسبة ومالية',
    occupation: 'محلل مالي',
    maritalStatus: 'أعزب',
    bio: 'جاد ومستعد للزواج القريب بإذن الله، أقدّر البساطة والوضوح والتفاهم الأسري.',
    interests: ['finance', 'reading', 'minimalism', 'quran_learning'],
    prompts: [
      { promptCode: 'best_advice', answer: 'الكلمة الطيبة والتغافل عن الصغائر يحفظان المودة.' },
    ],
  },
  {
    firstName: 'طارق',
    age: 28,
    heightCm: 184,
    weightKg: 84,
    skinTone: 'wheatish',
    prayerLevel: 'most_prayers',
    marriageTimeline: 'six_to_twelve_months',
    education: 'بكالوريوس صيدلة',
    occupation: 'صيدلي إكلينيكي',
    maritalStatus: 'أعزب',
    bio: 'أحب التوازن بين الطموح المهني والحياة العائلية، وأتطلع للتعارف الشرعي الجاد.',
    interests: ['swimming', 'coffee', 'podcasts', 'languages'],
    prompts: [
      { promptCode: 'morning_or_night', answer: 'شخص صباحي، أبدأ يومي بصلاة الفجر وفنجان قهوة.' },
    ],
  },
  {
    firstName: 'مصطفى',
    age: 32,
    heightCm: 175,
    weightKg: 73,
    skinTone: 'fair',
    prayerLevel: 'five_daily',
    marriageTimeline: 'within_6_months',
    education: 'ماجستير هندسة معمارية',
    occupation: 'مهندس معماري',
    maritalStatus: 'أعزب',
    bio: 'أحب الفن المعماري والبساطة، وأبحث عن رفيقة درب تشاركني نفس القيم والاهتمامات.',
    interests: ['art_design', 'photography', 'travel', 'reading'],
    prompts: [
      { promptCode: 'dream_travel', answer: 'العمرة أولاً ثم جولة هادئة في الأندلس أو سويسرا.' },
    ],
  },
  {
    firstName: 'خالد',
    age: 29,
    heightCm: 181,
    weightKg: 79,
    skinTone: 'olive',
    prayerLevel: 'five_daily',
    marriageTimeline: 'within_2_years',
    education: 'بكالوريوس تجارة وإدارة',
    occupation: 'رائد أعمال',
    maritalStatus: 'أعزب',
    bio: 'شغوف ببناء مشاريع نافعة، وأضع الأسرة والالتزام الديني في مقدمة أولوياتي.',
    interests: ['entrepreneurship', 'horses', 'coffee', 'family_time'],
    prompts: [
      { promptCode: 'my_superpower', answer: 'الهدوء وقت الضغوط وحسن الاستماع.' },
    ],
  },
  {
    firstName: 'محمود',
    age: 26,
    heightCm: 178,
    weightKg: 75,
    skinTone: 'wheatish',
    prayerLevel: 'five_daily',
    marriageTimeline: 'six_to_twelve_months',
    education: 'بكالوريوس علوم حاسب',
    occupation: 'مصمم منتجات رقمية',
    maritalStatus: 'أعزب',
    bio: 'إنسان هادئ ومحترم، أبحث عن شريكة حياة متدينة ومرحة نبني معاً بيتاً سعيداً.',
    interests: ['technology', 'board_games', 'nature', 'coffee'],
    prompts: [
      { promptCode: 'green_flag', answer: 'الرحمة والتفاهم والقدرة على الحوار الهادئ.' },
    ],
  },
  {
    firstName: 'إبراهيم',
    age: 34,
    heightCm: 180,
    weightKg: 81,
    skinTone: 'tan',
    prayerLevel: 'five_daily',
    marriageTimeline: 'within_6_months',
    education: 'دكتوراه في القانون',
    occupation: 'مستشار قانوني',
    maritalStatus: 'أعزب',
    bio: 'مستقر مهنياً وعائلياً وأبحث عن الزواج الشرعي القائم على السكينة والمودة والوضوح.',
    interests: ['reading', 'writing', 'quran_learning', 'volunteering'],
    prompts: [
      { promptCode: 'non_negotiable_value', answer: 'الأمانة وحفظ العهد واحترام الأهل.' },
    ],
  },
];

export const DEMO_FEMALE_TEMPLATES: readonly DemoSeedTemplate[] = [
  {
    firstName: 'مريم',
    age: 25,
    heightCm: 164,
    weightKg: 58,
    skinTone: 'wheatish',
    prayerLevel: 'five_daily',
    marriageTimeline: 'within_6_months',
    education: 'بكالوريوس هندسة معمارية',
    occupation: 'مصممة ديكور داخلي',
    maritalStatus: 'عزباء',
    bio: 'هادئة ومحافظة بفضل الله، أحب القراءة والتصميم والجو العائلي الدافئ، وأبحث عن زوج جاد وخلوق.',
    interests: ['art_design', 'reading', 'coffee', 'family_time'],
    prompts: [
      { promptCode: 'family_means', answer: 'المودة والرحمة والبيت الدافئ المطمئن.' },
      { promptCode: 'green_flag', answer: 'الالتزام بالصلاة وحسن الخلق واللطف في الحديث.' },
    ],
  },
  {
    firstName: 'سارة',
    age: 26,
    heightCm: 162,
    weightKg: 56,
    skinTone: 'fair',
    prayerLevel: 'five_daily',
    marriageTimeline: 'six_to_twelve_months',
    education: 'بكالوريوس صيدلة',
    occupation: 'صيدلانية',
    maritalStatus: 'عزباء',
    bio: 'أقدّر القيم الأسرية والبساطة، وأتطلع لبناء بيت قائم على التفاهم والاحترام المتبادل.',
    interests: ['cooking', 'reading', 'quran_learning', 'minimalism'],
    prompts: [
      { promptCode: 'ideal_weekend', answer: 'جلسة عائلية جميلة مع القهوة وتحضير وصفة جديدة.' },
    ],
  },
  {
    firstName: 'نور',
    age: 24,
    heightCm: 166,
    weightKg: 60,
    skinTone: 'wheatish',
    prayerLevel: 'most_prayers',
    marriageTimeline: 'six_to_twelve_months',
    education: 'بكالوريوس لغات وترجمة',
    occupation: 'مترجمة ومحررة',
    maritalStatus: 'عزباء',
    bio: 'محبة للعلم واللغات والسفر الهادئ، وأبحث عن شريك حياة متزن وطموح يحترم الأسرة.',
    interests: ['languages', 'writing', 'travel', 'coffee'],
    prompts: [
      { promptCode: 'dream_travel', answer: 'رحلة عمرة ثم زيارة مدينة هادئة بين الطبيعة.' },
    ],
  },
  {
    firstName: 'سلمى',
    age: 27,
    heightCm: 163,
    weightKg: 57,
    skinTone: 'olive',
    prayerLevel: 'five_daily',
    marriageTimeline: 'within_6_months',
    education: 'ماجستير طب أسنان',
    occupation: 'طبيبة أسنان',
    maritalStatus: 'عزباء',
    bio: 'طبيبة شابة محافظة، أؤمن بأن الزواج مشاركة ومودة ورحمة، وأرغب في تعارف جاد بإشراف الأهل.',
    interests: ['volunteering', 'podcasts', 'fitness', 'family_time'],
    prompts: [
      { promptCode: 'non_negotiable_value', answer: 'الاحترام المتبادل والوضوح منذ اليوم الأول.' },
    ],
  },
  {
    firstName: 'فاطمة',
    age: 28,
    heightCm: 160,
    weightKg: 55,
    skinTone: 'wheatish',
    prayerLevel: 'five_daily',
    marriageTimeline: 'within_6_months',
    education: 'بكالوريوس تربية وعلوم نفسية',
    occupation: 'معلمة ومستشارة تربوية',
    maritalStatus: 'عزباء',
    bio: 'أحب الهدوء والطبيعة والعمل التطوعي، وأسعى لتكوين أسرة متماسكة على طاعة الله.',
    interests: ['quran_learning', 'nature', 'volunteering', 'cooking'],
    prompts: [
      { promptCode: 'simple_joy', answer: 'هدوء الصباح مع الأذكار وكوب شاي دافئ.' },
    ],
  },
  {
    firstName: 'ندى',
    age: 25,
    heightCm: 165,
    weightKg: 59,
    skinTone: 'fair',
    prayerLevel: 'five_daily',
    marriageTimeline: 'six_to_twelve_months',
    education: 'بكالوريوس حاسبات ومعلومات',
    occupation: 'مهندسة جودة برمجيات',
    maritalStatus: 'عزباء',
    bio: 'إنسانة بسيطة وواضحة، أحب التنظيم والتعلم المستمر وأبحث عن شريك جاد ومتفهم.',
    interests: ['technology', 'reading', 'coffee', 'board_games'],
    prompts: [
      { promptCode: 'life_goal_5y', answer: 'بيت سعيد مستقر وأبناء صالحون بإذن الله.' },
    ],
  },
  {
    firstName: 'آية',
    age: 23,
    heightCm: 161,
    weightKg: 54,
    skinTone: 'wheatish',
    prayerLevel: 'five_daily',
    marriageTimeline: 'within_2_years',
    education: 'بكالوريوس إعلام وتصميم',
    occupation: 'مصممة جرافيك',
    maritalStatus: 'عزباء',
    bio: 'أحب الفن الهادئ والتصوير والقراءة، وأتطلع لزواج سعيد يجمعنا فيه التفاهم والسكينة.',
    interests: ['photography', 'art_design', 'reading', 'minimalism'],
    prompts: [
      { promptCode: 'my_superpower', answer: 'القدرة على نشر الهدوء والإيجابية في المكان.' },
    ],
  },
  {
    firstName: 'حنين',
    age: 27,
    heightCm: 167,
    weightKg: 61,
    skinTone: 'olive',
    prayerLevel: 'most_prayers',
    marriageTimeline: 'six_to_twelve_months',
    education: 'بكالوريوس إدارة أعمال',
    occupation: 'أخصائية موارد بشرية',
    maritalStatus: 'عزباء',
    bio: 'أقدّر الحوار الصادق والاحترام، وأبحث عن شريك مسؤول يقدّر قيمة الأسرة.',
    interests: ['podcasts', 'travel', 'family_time', 'coffee'],
    prompts: [
      { promptCode: 'best_advice', answer: 'اختر من يطمئن معه قلبك وتستقيم به حياتك.' },
    ],
  },
  {
    firstName: 'ريم',
    age: 26,
    heightCm: 164,
    weightKg: 57,
    skinTone: 'wheatish',
    prayerLevel: 'five_daily',
    marriageTimeline: 'within_6_months',
    education: 'ماجستير تغذية علاجية',
    occupation: 'أخصائية تغذية',
    maritalStatus: 'عزباء',
    bio: 'مهتمة بأسلوب الحياة الصحي والأسرة السعيدة، وجادة في التعارف الشرعي للزواج.',
    interests: ['cooking', 'fitness', 'nature', 'quran_learning'],
    prompts: [
      { promptCode: 'morning_or_night', answer: 'صباحية وأحب استغلال ساعات الصباح الباكر.' },
    ],
  },
  {
    firstName: 'ياسمين',
    age: 29,
    heightCm: 165,
    weightKg: 60,
    skinTone: 'fair',
    prayerLevel: 'five_daily',
    marriageTimeline: 'within_6_months',
    education: 'بكالوريوس اقتصاد وعلوم سياسية',
    occupation: 'باحثة اقتصادية',
    maritalStatus: 'عزباء',
    bio: 'هادئة ومثقفة وأحب القراءة والسفر العائلي، وأتطلع لزوج صالح متزن وجاد.',
    interests: ['reading', 'finance', 'travel', 'family_time'],
    prompts: [
      { promptCode: 'green_flag', answer: 'الصدق وتحمل المسؤولية واللطف مع الأهل.' },
    ],
  },
];
