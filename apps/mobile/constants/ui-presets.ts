import type { LocalizedText } from './i18n';

/**
 * Pure UI visual presets & respectful message templates (zero mock user/domain data).
 */
export const INTRO_TEMPLATES: LocalizedText[] = [
  {
    ar: 'السلام عليكم، أعجبني توافقنا في القيم وأتطلع لتعارف جاد وواضح بإذن الله.',
    en: 'Peace be upon you, I valued our shared principles and seek a serious introduction.',
  },
  {
    ar: 'تحية طيبة، نيتي الزواج خلال الفترة القادمة ويسعدني البدء بسؤال البداية.',
    en: 'Warm greetings, my intent is marriage and I would be honored to start with the shared question.',
  },
];

export const CHAT_QUICK_REPLIES: { ar: string[]; en: string[] } = {
  ar: [
    'السلام عليكم ورحمة الله',
    'سعدت بتوافقنا في القيم',
    'هل نجيب سؤال اليوم؟',
  ],
  en: [
    'Peace be upon you',
    'Glad we share values',
    'Shall we answer today’s Q?',
  ],
};

export interface WebGatewayUiMeta {
  name: LocalizedText;
  subtitle: LocalizedText;
  accent: string;
  icon: 'landmark' | 'smartphone' | 'credit-card' | 'zap' | 'shield' | 'receipt';
}

export const WEB_GATEWAY_UI_META: Record<string, WebGatewayUiMeta> = {
  qpay: {
    name: { ar: 'QPAY / NAPS', en: 'QPAY / NAPS' },
    subtitle: { ar: 'بطاقات الخصم القطرية — الدوحة', en: 'Qatar local debit network' },
    accent: '#8A1538',
    icon: 'landmark',
  },
  mada: {
    name: { ar: 'مدى (mada)', en: 'mada Debit' },
    subtitle: { ar: 'بطاقات البنوك السعودية مباشرة', en: 'Direct Saudi debit cards' },
    accent: '#00A651',
    icon: 'landmark',
  },
  stc_pay: {
    name: { ar: 'STC Pay', en: 'STC Pay' },
    subtitle: { ar: 'المحفظة الرقمية عبر رقم الجوال', en: 'Mobile wallet checkout' },
    accent: '#4F008C',
    icon: 'smartphone',
  },
  knet: {
    name: { ar: 'كي نت (KNET)', en: 'KNET' },
    subtitle: { ar: 'بوابة الدفع الرسمية في الكويت', en: 'Official Kuwait debit network' },
    accent: '#0072CE',
    icon: 'landmark',
  },
  myfatoorah: {
    name: { ar: 'ماي فاتورة (MyFatoorah)', en: 'MyFatoorah' },
    subtitle: { ar: 'بوابة خليجية شاملة — رابط دفع فوري', en: 'GCC unified gateway & invoice' },
    accent: '#1D9BF0',
    icon: 'shield',
  },
  cliq: {
    name: { ar: 'CliQ / إي فواتيركم', en: 'CliQ / eFAWATEERcom' },
    subtitle: { ar: 'التحويل البنكي الفوري في الأردن', en: 'Instant bank transfer in Jordan' },
    accent: '#D97706',
    icon: 'zap',
  },
  meeza: {
    name: { ar: 'ميزة / إنستاباي', en: 'Meeza / InstaPay' },
    subtitle: { ar: 'بطاقات ميزة والتحويل الفوري في مصر', en: 'Egypt local cards & instant transfer' },
    accent: '#E03C31',
    icon: 'landmark',
  },
  fawry: {
    name: { ar: 'فوري (Fawry Pay)', en: 'Fawry Pay' },
    subtitle: { ar: 'رقم مرجعي للدفع عبر منافذ فوري', en: 'Pay via Fawry reference code' },
    accent: '#D4A017',
    icon: 'receipt',
  },
  tap: {
    name: { ar: 'Tap Payments', en: 'Tap Payments' },
    subtitle: { ar: 'بطاقات فيزا وماستركارد والشرق الأوسط', en: 'MENA cards & digital checkout' },
    accent: '#00C389',
    icon: 'credit-card',
  },
  card: {
    name: { ar: 'بطاقة فيزا / ماستركارد', en: 'Visa / Mastercard' },
    subtitle: { ar: 'بوابة دفع خارجية محمية 3D Secure', en: 'Hosted 3D Secure card checkout' },
    accent: '#1D9BF0',
    icon: 'credit-card',
  },
  web_sandbox: {
    name: { ar: 'بوابة التطوير (Web Sandbox)', en: 'Web Sandbox (Dev)' },
    subtitle: { ar: 'لاختبار جلسات الدفع محلياً في بيئة التطوير', en: 'Local development web session testing' },
    accent: '#FE3C72',
    icon: 'shield',
  },
};

export function getWebGatewayMeta(gatewayId: string): WebGatewayUiMeta {
  const key = gatewayId.toLowerCase();
  if (WEB_GATEWAY_UI_META[key]) {
    return WEB_GATEWAY_UI_META[key];
  }
  return {
    name: { ar: gatewayId.toUpperCase(), en: gatewayId.toUpperCase() },
    subtitle: { ar: 'بوابة دفع إلكترونية مفعّلة', en: 'Enabled regional web gateway' },
    accent: '#1D9BF0',
    icon: 'credit-card',
  };
}
