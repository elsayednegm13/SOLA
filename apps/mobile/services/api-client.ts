import type { Language } from '@sola/shared';
import { Platform } from 'react-native';
import { getApiV1Url } from './env';
import { TokenStorage } from './token-storage';

export class ApiError extends Error {
  readonly status: number;
  readonly code?: string;
  readonly details?: unknown;

  constructor(status: number, message: string, code?: string, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

const ERROR_MESSAGES: Record<string, { ar: string; en: string }> = {
  CONTENT_POLICY_VIOLATION: {
    ar: 'يحتوي النص على محتوى غير مسموح به (أرقام تواصل، تطبيقات خارجية، أو عبارات غير لائقة).',
    en: 'This text contains restricted content (contact numbers, external apps, or inappropriate language).',
  },
  UPGRADE_REQUIRED: {
    ar: 'هذه الميزة متاحة للباقة الذهبية أو الماسية (ومجاناً للفتيات الموثّقات).',
    en: 'This feature requires Gold or Diamond tier (free for verified women).',
  },
  DAILY_LIMIT_REACHED: {
    ar: 'بلغت الحد اليومي للمقترحات في الباقة المجانية. يمكنك الترقية أو العودة غداً.',
    en: 'You reached your daily proposal limit on the Free tier. Upgrade or return tomorrow.',
  },
  SELFIE_VERIFICATION_REQUIRED: {
    ar: 'يرجى إتمام التوثيق بالصورة الحيّة أولاً قبل إرسال الرسائل.',
    en: 'Please complete Live Selfie verification before sending messages.',
  },
  COOLDOWN_ACTIVE: {
    ar: 'لا يمكن إعادة التسجيل خلال فترة التهدئة (7 أيام) بعد حذف الحساب.',
    en: 'Re-registration is temporarily paused during the 7-day post-deletion cooldown.',
  },
  ACCOUNT_PERMANENTLY_BANNED: {
    ar: 'تعذّر التسجيل بهذا الرقم أو الجهاز بسبب حظر دائم.',
    en: 'Registration is blocked for this phone number or device.',
  },
  ACTIVE_CHAT_CAP_REACHED: {
    ar: 'لديك الحد الأقصى من المحادثات الجادة النشطة. أغلق إحداها أولاً.',
    en: 'You reached the active serious conversations cap. Close one before accepting a new match.',
  },
  RECEIVER_DAILY_CAP_REACHED: {
    ar: 'وصل هذا العضو للحد اليومي للطلبات الواردة اليوم. يمكنك المحاولة غداً.',
    en: 'This member reached their daily incoming request cap for today.',
  },
  ALREADY_FREE_FOR_VERIFIED_FEMALE: {
    ar: 'جميع مزايا الباقة الماسية مجانية لكِ كفتاة موثّقة؛ لا حاجة للدفع.',
    en: 'Diamond privileges are permanently free for verified women; no payment is needed.',
  },
  INVALID_OTP: {
    ar: 'رمز التحقق غير صحيح. يرجى التأكد والمحاولة مجدداً.',
    en: 'Incorrect verification code. Please check and try again.',
  },
  OTP_INVALID: {
    ar: 'رمز التحقق غير صحيح. يرجى التأكد والمحاولة مجدداً.',
    en: 'Incorrect verification code. Please check and try again.',
  },
  OTP_EXPIRED_OR_INVALID: {
    ar: 'انتهت صلاحية رمز التحقق. يرجى طلب رمز جديد.',
    en: 'Verification code expired or invalid. Please request a new one.',
  },
  OTP_MAX_ATTEMPTS_EXCEEDED: {
    ar: 'تجاوزت الحد الأقصى للمحاولات الخاطئة (5). يرجى طلب رمز جديد.',
    en: 'Maximum wrong attempts exceeded (5). Please request a new code.',
  },
  OTP_PHONE_RATE_LIMITED: {
    ar: 'تجاوزت عدد طلبات الرمز المسموح بها. يرجى الانتظار 10 دقائق.',
    en: 'Too many OTP requests for this number. Please wait 10 minutes.',
  },
  TOO_MANY_REQUESTS: {
    ar: 'عدد محاولات كبير جداً. يرجى الانتظار قليلاً ثم إعادة المحاولة.',
    en: 'Too many requests. Please wait a moment and try again.',
  },
  KYC_ALREADY_PENDING: {
    ar: 'لديك طلب توثيق هوية قيد المراجعة بالفعل.',
    en: 'You already have an ID verification request under review.',
  },
  WALI_DETAILS_REQUIRED: {
    ar: 'يرجى إدخال اسم ورقم جوال ولي الأمر لتفعيل وضع ولي الأمر.',
    en: 'Please enter guardian name and phone number to enable Wali mode.',
  },
  INVALID_OR_EXPIRED_SELFIE_SESSION: {
    ar: 'انتهت جلسة السيلفي الحي. يرجى بدء جلسة جديدة.',
    en: 'Live selfie session expired. Please start a new check.',
  },
  NO_RECENT_PASS: {
    ar: 'لا يوجد تمرير حديث خلال آخر 24 ساعة لاسترجاعه.',
    en: 'No recent pass found within the last 24 hours to undo.',
  },
  ALREADY_ANSWERED: {
    ar: 'لقد أرسلت إجابتك مسبقاً؛ بانتظار إجابة الطرف الآخر.',
    en: 'You have already submitted your answer; awaiting partner response.',
  },
  STAGE_NOT_ICEBREAKER: {
    ar: 'تجاوزت هذه المحادثة مرحلة سؤال البداية بالفعل.',
    en: 'This conversation is no longer in the icebreaker stage.',
  },
  ICEBREAKER_NOT_COMPLETED: {
    ar: 'يجب إتمام إجابات سؤال البداية من الطرفين قبل بدء المحادثة.',
    en: 'Both parties must complete the shared icebreaker before chatting.',
  },
  CONVERSATION_CLOSED: {
    ar: 'تم إغلاق هذه المحادثة ولا يمكن إرسال رسائل جديدة.',
    en: 'This conversation is closed and no new messages can be sent.',
  },
  WALI_NOT_CONFIGURED: {
    ar: 'يرجى تفعيل وضع ولي الأمر وإدخال بياناته في إعدادات الخصوصية أولاً.',
    en: 'Please enable Wali Mode and enter guardian details in Privacy settings first.',
  },
  SERIOUSNESS_NOT_CONFIRMED: {
    ar: 'يجب تأكيد الجدية من الطرفين أولاً قبل فتح خطوة الأهل.',
    en: 'Both parties must confirm seriousness before unlocking Family Step.',
  },
  ALREADY_RATED: {
    ar: 'تم إرسال تقييم السلوك لهذه المحادثة مسبقاً.',
    en: 'You have already submitted a behavior rating for this conversation.',
  },
  INVALID_RECEIPT: {
    ar: 'إيصال الشراء غير صالح أو تعذّر التحقق منه من المتجر.',
    en: 'Invalid or unverifiable in-app purchase receipt.',
  },
  INVALID_PROMO_CODE: {
    ar: 'كود الخصم غير صالح أو منتهي الصلاحية.',
    en: 'Promo code is invalid, expired, or has reached its limit.',
  },
  UNSUPPORTED_GATEWAY: {
    ar: 'بوابة الدفع المختارة غير مفعّلة لهذه الدولة حالياً.',
    en: 'The selected payment gateway is not currently enabled for this country.',
  },
  NO_ACTIVE_SUBSCRIPTION: {
    ar: 'لا يوجد اشتراك فعّال حالياً لإلغائه.',
    en: 'No active subscription found to cancel.',
  },
  MATCH_REQUEST_ALREADY_EXISTS: {
    ar: 'أرسلت طلب تواصل لهذا العضو مسبقاً.',
    en: 'You have already sent a match request to this member.',
  },
  INCOMING_REQUEST_EXISTS: {
    ar: 'أرسل لك هذا العضو طلب تواصل بالفعل — راجع صندوق الطلبات.',
    en: 'This member already sent you a request — check your Inbox.',
  },
  TARGET_PAUSED_MATCHMAKING: {
    ar: 'أوقف هذا العضو الترشيحات مؤقتاً في الوقت الحالي.',
    en: 'This member has temporarily paused matchmaking.',
  },
  REQUEST_EXPIRED_OR_HANDLED: {
    ar: 'انتهت صلاحية هذا الطلب أو تمت معالجته مسبقاً.',
    en: 'This match request has expired or was already handled.',
  },
  DUPLICATE_PAYMENT_REFERENCE: {
    ar: 'رقم عملية التحويل هذا مستخدم مسبقاً. يرجى التحقق منه أو التواصل مع الدعم الفني.',
    en: 'This transfer reference number has already been submitted. Please verify it or contact support.',
  },
  RECEIPT_IMAGE_REQUIRED: {
    ar: 'يرجى إرفاق صورة إيصال التحويل لهذه القناة.',
    en: 'Please attach a receipt screenshot for this transfer channel.',
  },
  REFERENCE_NUMBER_REQUIRED: {
    ar: 'يرجى إدخال رقم عملية أو مرجع تحويل صالح.',
    en: 'Please enter a valid transfer reference number.',
  },
  INVALID_MANUAL_CHANNEL: {
    ar: 'قناة التحويل اليدوي المختارة غير متاحة حالياً.',
    en: 'The selected manual transfer channel is currently unavailable.',
  },
  INVALID_PAYMENT_CHANNEL: {
    ar: 'قناة الدفع المختارة غير مفعّلة لهذه الدولة حالياً.',
    en: 'The selected payment channel is currently inactive for this country.',
  },
  TICKET_CLOSED: {
    ar: 'هذه التذكرة مغلقة ولا يمكن إرسال ردود جديدة عليها.',
    en: 'This support ticket is closed and can no longer receive replies.',
  },
  NOT_TICKET_OWNER: {
    ar: 'لا تملك صلاحية الوصول لهذه التذكرة.',
    en: 'You do not have permission to access this support ticket.',
  },
  SUPER_LIKE_LIMIT_REACHED: {
    ar: 'استنفدت حصتك الأسبوعية من الإعجاب المميز (Super Like). تتجدد الحصة بداية الأسبوع القادم.',
    en: 'You reached your weekly Super Like limit. Your quota resets next week.',
  },
  BOOST_ALREADY_ACTIVE: {
    ar: 'تعزيز الظهور (Boost) نشط بالفعل على ملفك حالياً.',
    en: 'Profile Boost is already active on your account right now.',
  },
  BOOST_LIMIT_REACHED: {
    ar: 'استنفدت حصتك الشهرية من تعزيز الظهور. تتجدد الحصة بداية الشهر القادم.',
    en: 'You reached your monthly Profile Boost quota. It resets next month.',
  },
  DUPLICATE_PROMPT_CODE: {
    ar: 'لا يمكن اختيار نفس السؤال التعريفي أكثر من مرة.',
    en: 'Each profile prompt template can only be chosen once.',
  },
};

// Generous timeouts: Render Free cold start can take tens of seconds,
// and image/KYC uploads on mobile networks need a longer window.
const REQUEST_TIMEOUT_MS = 60_000;
const UPLOAD_TIMEOUT_MS = 180_000;

interface HttpResponseLike {
  status: number;
  ok: boolean;
  text(): Promise<string>;
}

/**
 * Native (Android/iOS) multipart/form-data uploader using XMLHttpRequest.
 *
 * Expo SDK 58 replaces globalThis.fetch with expo/fetch, which rejects React
 * Native's `{ uri, name, type }` FormData file parts in JS before any network
 * request is sent. XMLHttpRequest routes through RCTNetworking -> OkHttp
 * MultipartBody (Android) / NSURLSession (iOS), streaming file:// and
 * content:// URIs natively and generating the multipart boundary automatically.
 */
function uploadFormDataNative(
  url: string,
  method: string,
  headers: Record<string, string>,
  formData: FormData,
  timeoutMs: number
): Promise<HttpResponseLike> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(method, url, true);
    xhr.timeout = timeoutMs;

    let hasAccept = false;
    for (const [key, value] of Object.entries(headers)) {
      const lower = key.toLowerCase();
      // Never set Content-Type manually for multipart/form-data; native OkHttp /
      // NSURLSession must compute it along with the boundary parameter.
      if (lower === 'content-type') continue;
      if (lower === 'accept') hasAccept = true;
      xhr.setRequestHeader(key, value);
    }
    if (!hasAccept) {
      xhr.setRequestHeader('Accept', 'application/json');
    }

    xhr.onload = () => {
      if (xhr.status === 0) {
        reject(new Error('XHR network error'));
        return;
      }
      const responseText = typeof xhr.responseText === 'string' ? xhr.responseText : '';
      resolve({
        status: xhr.status,
        ok: xhr.status >= 200 && xhr.status < 300,
        text: async () => responseText,
      });
    };

    xhr.onerror = () => {
      const nativeReason =
        typeof xhr.responseText === 'string' && xhr.responseText.trim().length > 0
          ? xhr.responseText.trim()
          : '';
      reject(
        new Error(
          nativeReason ? `XHR network error: ${nativeReason}` : 'XHR network error'
        )
      );
    };

    xhr.ontimeout = () => {
      reject(new Error(`Upload timed out after ${Math.round(timeoutMs / 1000)}s`));
    };

    xhr.onabort = () => {
      reject(new Error('Upload aborted'));
    };

    try {
      xhr.send(formData as unknown as Parameters<XMLHttpRequest['send']>[0]);
    } catch (err) {
      reject(err instanceof Error ? err : new Error(String(err)));
    }
  });
}

async function fetchWithTimeout(url: string, init: RequestInit): Promise<HttpResponseLike> {
  if (init.body instanceof FormData) {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      return await Promise.race([
        fetch(url, init),
        new Promise<never>((_, reject) => {
          timer = setTimeout(
            () =>
              reject(
                new Error(`Upload timed out after ${Math.round(UPLOAD_TIMEOUT_MS / 1000)}s`)
              ),
            UPLOAD_TIMEOUT_MS
          );
        }),
      ]);
    } finally {
      if (timer !== undefined) {
        clearTimeout(timer);
      }
    }
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function formatNetworkErrorDetail(err: unknown): string {
  if (err instanceof Error) {
    const name = err.name && err.name !== 'Error' ? err.name : '';
    const msg = err.message?.trim() ?? '';
    if (name && msg) return `${name}: ${msg}`;
    return msg || name || 'Unknown error';
  }
  return String(err);
}

function toNetworkApiError(err: unknown): ApiError {
  const detail = formatNetworkErrorDetail(err);
  return new ApiError(
    0,
    currentLanguage === 'ar'
      ? `تعذّر الاتصال بخادم سولا. تأكد من تشغيل الباك-إند أو اتصال الإنترنت. (${detail})`
      : `Could not connect to Sola server. Check your network connection. (${detail})`,
    'NETWORK_ERROR'
  );
}

let currentLanguage: Language = 'ar';
let unauthorizedListener: (() => void) | null = null;
let singleFlightRefresh: Promise<string | null> | null = null;

export function setApiLanguage(lang: Language): void {
  currentLanguage = lang;
}

export function setUnauthorizedHandler(handler: (() => void) | null): void {
  unauthorizedListener = handler;
}

export function translateApiError(
  error: unknown,
  lang: Language = currentLanguage
): string {
  if (error instanceof ApiError) {
    if (error.code && ERROR_MESSAGES[error.code]) {
      return ERROR_MESSAGES[error.code][lang];
    }
    return error.message;
  }
  if (error instanceof Error) {
    return error.message;
  }
  return lang === 'ar'
    ? 'تعذّر الاتصال بخادم سولا. تأكد من اتصال الإنترنت.'
    : 'Unable to reach Sola server. Please check your connection.';
}

function parseErrorBody(body: unknown, status: number, lang: Language): ApiError {
  let code: string | undefined;
  let message: string | undefined;

  if (body && typeof body === 'object') {
    const obj = body as Record<string, unknown>;
    if (typeof obj.error === 'string') {
      code = obj.error;
    }

    if (obj.message && typeof obj.message === 'object' && !Array.isArray(obj.message)) {
      const bilingual = obj.message as { ar?: string; en?: string };
      message = lang === 'ar' ? bilingual.ar || bilingual.en : bilingual.en || bilingual.ar;
    } else if (typeof obj.message === 'string') {
      message = obj.message;
    } else if (Array.isArray(obj.message)) {
      message = obj.message.join(' • ');
    }
  }

  if (status === 429 && !code) {
    code = 'TOO_MANY_REQUESTS';
  }

  if (code && ERROR_MESSAGES[code]) {
    message = ERROR_MESSAGES[code][lang];
  }

  if (!message) {
    message =
      lang === 'ar'
        ? `حدث خطأ غير متوقع (HTTP ${status}).`
        : `Unexpected server error (HTTP ${status}).`;
  }

  return new ApiError(status, message, code, body);
}

async function performSingleFlightRefresh(): Promise<string | null> {
  if (singleFlightRefresh) {
    return singleFlightRefresh;
  }

  singleFlightRefresh = (async () => {
    try {
      const refreshToken = await TokenStorage.getRefreshToken();
      if (!refreshToken) return null;

      const deviceId = await TokenStorage.getOrCreateDeviceId();
      const res = await fetch(`${getApiV1Url()}/auth/refresh`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept-Language': currentLanguage,
        },
        body: JSON.stringify({ refreshToken, deviceId }),
      });

      if (!res.ok) {
        await TokenStorage.clearTokens();
        return null;
      }

      const data = (await res.json()) as {
        accessToken?: string;
        refreshToken?: string;
      };

      if (!data.accessToken || !data.refreshToken) {
        await TokenStorage.clearTokens();
        return null;
      }

      await TokenStorage.setTokens(data.accessToken, data.refreshToken);
      return data.accessToken;
    } catch {
      return null;
    } finally {
      singleFlightRefresh = null;
    }
  })();

  return singleFlightRefresh;
}

export interface ApiRequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  json?: unknown;
  formData?: FormData;
  headers?: Record<string, string>;
  skipAuth?: boolean;
}

export async function apiRequest<T>(
  path: string,
  options: ApiRequestOptions = {}
): Promise<T> {
  const { method = 'GET', json, formData, headers = {}, skipAuth = false } = options;
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const url = `${getApiV1Url()}${normalizedPath}`;

  const execute = async (overrideToken?: string): Promise<HttpResponseLike> => {
    const reqHeaders: Record<string, string> = {
      'Accept-Language': currentLanguage,
      ...headers,
    };

    if (!skipAuth) {
      const token = overrideToken ?? (await TokenStorage.getAccessToken());
      if (token) {
        reqHeaders.Authorization = `Bearer ${token}`;
      }
    }

    if (formData !== undefined) {
      if (Platform.OS !== 'web') {
        return uploadFormDataNative(url, method, reqHeaders, formData, UPLOAD_TIMEOUT_MS);
      }

      // Web uses standard fetch + Blob/File FormData without manual Content-Type.
      return fetchWithTimeout(url, {
        method,
        headers: reqHeaders,
        body: cloneFormData(formData),
      });
    }

    let body: BodyInit | undefined;
    if (json !== undefined) {
      reqHeaders['Content-Type'] = 'application/json';
      body = JSON.stringify(json);
    }

    return fetchWithTimeout(url, {
      method,
      headers: reqHeaders,
      body,
    });
  };

  const executeSafe = async (overrideToken?: string): Promise<HttpResponseLike> => {
    try {
      return await execute(overrideToken);
    } catch (err) {
      throw toNetworkApiError(err);
    }
  };

  let res = await executeSafe();

  // Single-flight token rotation on 401 for authenticated calls
  if (res.status === 401 && !skipAuth && !normalizedPath.startsWith('/auth/')) {
    const nextToken = await performSingleFlightRefresh();
    if (nextToken) {
      res = await executeSafe(nextToken);
    } else {
      unauthorizedListener?.();
    }
  }

  const rawText = await res.text();
  let parsed: unknown = null;
  if (rawText) {
    try {
      parsed = JSON.parse(rawText);
    } catch {
      parsed = { message: rawText };
    }
  }

  if (!res.ok) {
    throw parseErrorBody(parsed, res.status, currentLanguage);
  }

  return parsed as T;
}

interface FormDataPart {
  fieldName: string;
  string?: string;
  uri?: string;
  name?: string;
  type?: string;
}

function cloneFormData(source: FormData): FormData {
  const parts = (source as unknown as { getParts?: () => FormDataPart[] }).getParts?.();
  if (!parts) return source;
  const clone = new FormData();
  for (const part of parts) {
    if (part.uri) {
      clone.append(part.fieldName, {
        uri: part.uri,
        name: part.name ?? 'file.jpg',
        type: part.type ?? 'image/jpeg',
      } as unknown as Blob);
    } else if (typeof part.string === 'string') {
      clone.append(part.fieldName, part.string);
    } else {
      // Unrecognized part shape (e.g. Blob); keep original FormData intact.
      return source;
    }
  }
  return clone;
}

/**
 * Cross-platform FormData file appender (iOS, Android, and Expo Web).
 */
export async function appendFileToFormData(
  formData: FormData,
  fieldName: string,
  uri: string,
  filename: string,
  mimeType: string
): Promise<void> {
  if (Platform.OS === 'web') {
    const response = await fetch(uri);
    const blob = await response.blob();
    const file = new File([blob], filename, { type: blob.type || mimeType });
    formData.append(fieldName, file);
    return;
  }

  formData.append(fieldName, {
    uri,
    name: filename,
    type: mimeType,
  } as unknown as Blob);
}
