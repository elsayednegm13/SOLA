export type Language = 'ar' | 'en';

export interface LocalizedText {
  ar: string;
  en: string;
}

export function tText(text: LocalizedText, lang: Language): string {
  return lang === 'ar' ? text.ar : text.en;
}

export const Strings = {
  appName: { ar: 'سولا', en: 'Sola' },
  tagline: {
    ar: 'تعارف محترم للزواج… بخطوات واضحة وآمنة',
    en: 'Respectful Islamic marriage… clear, safe steps',
  },
  tabs: {
    discover: { ar: 'اكتشف', en: 'Discover' },
    explore: { ar: 'استكشف', en: 'Explore' },
    requests: { ar: 'المعجبون', en: 'Likes' },
    chats: { ar: 'المحادثات', en: 'Chats' },
    plans: { ar: 'الباقات', en: 'Plans' },
    profile: { ar: 'حسابي', en: 'Profile' },
  },
  welcome: {
    pilotBadge: {
      ar: 'الإطلاق التجريبي في الدوحة',
      en: 'Pilot Launch in Doha',
    },
    freeWomenBadge: {
      ar: 'مجاني دائماً للفتيات الموثّقات',
      en: 'Always free for verified women',
    },
    slide1Title: {
      ar: 'سؤال مشترك يبدأ به الحوار',
      en: 'One shared question starts it all',
    },
    slide1Desc: {
      ar: 'بدل الرسالة الأولى المحرجة، يجيب الطرفان بمعزل عن الآخر ولا تظهر الإجابات إلا بعد مشاركتكما معاً.',
      en: 'Instead of awkward openers, both answer privately and answers reveal only when both respond.',
    },
    slide2Title: {
      ar: 'حماية وخصوصية كاملة للفتاة',
      en: 'Complete safety & control for women',
    },
    slide2Desc: {
      ar: 'صور مموّهة حتى موافقة صاحبتها، منع لقطات الشاشة، واختيار من يُسمح له ببدء المحادثة.',
      en: 'Blurred photos until approved, screenshot blocking, and full control over who reaches out.',
    },
    slide3Title: {
      ar: 'تدرّج جاد بموافقة الطرفين',
      en: 'Serious steps by mutual consent',
    },
    slide3Desc: {
      ar: 'عدد محدود من المقترحات اليومية المناسبة، وتأكيد جدية متبادل قبل الانتقال لخطوة الخطبة.',
      en: 'Curated daily proposals, mutual seriousness confirmation, then engagement offline.',
    },
    getStarted: { ar: 'ابدأ رحلتك الآن', en: 'Get Started' },
    principle: {
      ar: 'للزواج الجاد فقط • بلا إعلانات • خصوصية تامة',
      en: 'Serious marriage only • Ad-free • Private',
    },
  },
  onboarding: {
    stepPhone: { ar: 'الدخول برقم الجوال', en: 'Sign in with phone' },
    stepPhoneSub: {
      ar: 'في أقل من دقيقة… ثم تستكمل ملفك بالتدريج لاحقاً',
      en: 'Under one minute… complete details gradually later',
    },
    sendCode: { ar: 'إرسال رمز التحقق', en: 'Send Verification Code' },
    stepOtp: { ar: 'أدخل رمز التحقق', en: 'Enter verification code' },
    verifyContinue: { ar: 'تأكيد والمتابعة', en: 'Verify & Continue' },
    stepQuestions: { ar: 'ثلاثة أسئلة بسيطة', en: 'Three quick questions' },
    stepQuestionsSub: {
      ar: 'لنرشّح لك مقترحات مناسبة لنيّتك في الزواج فوراً',
      en: 'So we can curate marriage-focused matches right away',
    },
    q1Title: { ar: 'أنت:', en: 'I am a:' },
    brother: { ar: 'شاب (أبحث عن زوجة)', en: 'Brother (seeking wife)' },
    sister: { ar: 'فتاة (أبحث عن زوج)', en: 'Sister (seeking husband)' },
    sisterPerks: {
      ar: 'بصفتك فتاة، كل الباقات وميزات الحماية مجانية لكِ دائماً بعد التوثيق.',
      en: 'As a verified sister, all tiers & safety features are free forever.',
    },
    q2Title: { ar: 'المدة المتوقعة للزواج:', en: 'Expected marriage timeline:' },
    q3Title: { ar: 'الاسم والمدينة والعمر:', en: 'Name, city & age:' },
    namePlaceholder: { ar: 'الاسم الأول', en: 'First name' },
    agePlaceholder: { ar: 'العمر', en: 'Age' },
    enterApp: { ar: 'اكتشف المقترحات اليومية', en: 'Explore Daily Matches' },
  },
  common: {
    verified: { ar: 'موثّق', en: 'Verified' },
    selfieVerified: { ar: 'صورة حيّة', en: 'Live Selfie' },
    pendingVerify: { ar: 'غير موثّق', en: 'Unverified' },
    back: { ar: 'رجوع', en: 'Back' },
    close: { ar: 'إغلاق', en: 'Close' },
    cancel: { ar: 'إلغاء', en: 'Cancel' },
    save: { ar: 'حفظ', en: 'Save' },
    send: { ar: 'إرسال', en: 'Send' },
    accept: { ar: 'قبول', en: 'Accept' },
    decline: { ar: 'اعتذار', en: 'Pass' },
    report: { ar: 'إبلاغ وحظر', en: 'Report & Block' },
    freeForever: { ar: 'مجانية دائماً', en: 'Free Forever' },
    compatibility: { ar: 'توافق', en: 'Match' },
    seriousness: { ar: 'الجدية', en: 'Seriousness' },
    lockedPhoto: { ar: 'صورة مموّهة لحماية الخصوصية', en: 'Blurred for privacy protection' },
    lockedPhotoHint: {
      ar: 'لا تُكشف إلا بعد موافقة صاحبتها',
      en: 'Revealed only after owner approves',
    },
    requestReveal: { ar: 'طلب إظهار الصورة', en: 'Request Photo' },
    revealRequested: { ar: 'بانتظار موافقة صاحبتها', en: 'Awaiting approval' },
    screenshotBlocked: { ar: 'منع لقطات الشاشة مفعّل', en: 'Screenshot blocking active' },
    noAds: { ar: 'خالٍ من الإعلانات', en: '100% Ad-free' },
  },
} as const;
