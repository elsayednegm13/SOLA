import {
  COUNTRY_CODES,
  COUNTRY_LOOKUPS,
  MARRIAGE_TIMELINE_CODES,
  MARRIAGE_TIMELINE_LOOKUPS,
  PRAYER_LEVEL_CODES,
  PRAYER_LEVEL_LOOKUPS,
  SKIN_TONE_CODES,
  SKIN_TONE_LOOKUPS,
  type CityCode,
  type CountryCode,
  type Gender,
  type GovernorateCode,
  type MarriageTimelineCode,
  type PrayerLevelCode,
  type SkinToneCode,
} from '@sola/shared';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  Crown,
  Phone,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react-native';
import React, { ComponentRef, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import Animated, { FadeInRight } from 'react-native-reanimated';
import { AppText } from '@/components/AppText';
import { GradientButton } from '@/components/GradientButton';
import { KeyboardSafeScrollView } from '@/components/KeyboardSafeView';
import { LocationCascadePicker } from '@/components/LocationCascadePicker';
import { ScreenShell } from '@/components/ScreenShell';
import { SolaLogo } from '@/components/SolaLogo';
import { Strings, tText } from '@/constants/i18n';
import { Fonts, RADIUS } from '@/constants/theme';
import { useAuth } from '@/providers/AuthProvider';
import { useLanguage } from '@/providers/LanguageProvider';
import { useTheme } from '@/providers/ThemeProvider';
import { useToast } from '@/providers/ToastProvider';
import { AuthApi } from '@/services/api/auth.api';
import { ConfigApi } from '@/services/api/config.api';
import { translateApiError } from '@/services/api-client';
import { shouldShowDevOtp } from '@/services/env';
import { QueryKeys } from '@/services/query-keys';

export default function OnboardingScreen() {
  const { language, isRTL } = useLanguage();
  const { colors } = useTheme();
  const { isAuthenticated, me, setSessionTokens, refreshMe } = useAuth();
  const toast = useToast();
  const otpInputRef = useRef<ComponentRef<typeof TextInput>>(null);

  const bootstrapQuery = useQuery({
    queryKey: QueryKeys.bootstrap,
    queryFn: () => ConfigApi.getBootstrap(),
    staleTime: 60_000,
  });

  const activeCountries = useMemo(() => {
    const serverCountries = bootstrapQuery.data?.countries;
    if (serverCountries && serverCountries.length > 0) {
      return serverCountries.map((c) => ({
        code: c.countryCode,
        flag: c.flag,
        dialCode: c.dialCode,
        name: c.name,
        defaultCity: c.defaultCity,
      }));
    }
    return COUNTRY_CODES.map((code) => ({
      code,
      flag: COUNTRY_LOOKUPS[code].flag,
      dialCode: COUNTRY_LOOKUPS[code].dialCode,
      name: COUNTRY_LOOKUPS[code].name,
      defaultCity: COUNTRY_LOOKUPS[code].defaultCity,
    }));
  }, [bootstrapQuery.data]);

  const needsProfileStep = Boolean(isAuthenticated && me && !me.user.onboardingCompleted);

  const [localStep, setStep] = useState<1 | 2 | 3>(1);
  const step: 1 | 2 | 3 = needsProfileStep ? 3 : localStep;
  const [countryCodeOverride, setCountryCode] = useState<CountryCode | null>(null);
  const countryCode: CountryCode =
    countryCodeOverride ?? (needsProfileStep && me ? me.user.countryCode : 'QA');
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [devOtpHint, setDevOtpHint] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);

  const [gender, setGender] = useState<Gender>('male');
  const [marriageTimeline, setMarriageTimeline] = useState<MarriageTimelineCode>(
    'six_to_twelve_months'
  );
  const [firstName, setFirstName] = useState('');
  const [age, setAge] = useState('');
  const [governorateCode, setGovernorateCode] = useState<GovernorateCode | null>(null);
  const [cityCode, setCityCode] = useState<CityCode | null>(null);
  const [heightCm, setHeightCm] = useState('');
  const [weightKg, setWeightKg] = useState('');
  const [skinTone, setSkinTone] = useState<SkinToneCode | undefined>(undefined);
  const [neighborhood, setNeighborhood] = useState('');
  const [prayerLevel, setPrayerLevel] = useState<PrayerLevelCode | undefined>(undefined);
  const [showMoreDetails, setShowMoreDetails] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{
    firstName?: string;
    age?: string;
    governorate?: string;
    city?: string;
    heightCm?: string;
    weightKg?: string;
    prayerLevel?: string;
  }>({});

  const clearFieldError = (key: keyof typeof fieldErrors) => {
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setInterval(() => {
      setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendCooldown]);

  const selectedCountry =
    activeCountries.find((c) => c.code === countryCode) ?? activeCountries[0];

  const handleSelectCountry = (code: CountryCode) => {
    setCountryCode(code);
    setGovernorateCode(null);
    setCityCode(null);
    clearFieldError('governorate');
    clearFieldError('city');
  };

  const progressPct = step === 1 ? 33 : step === 2 ? 66 : 100;

  const reportError = (msg: string) => {
    setErrorMsg(msg);
    toast.error(msg);
  };

  const handleRequestOtp = async () => {
    const cleanedPhone = phone.replace(/\s+/g, '').trim();
    if (cleanedPhone.length < 7) {
      reportError(
        language === 'ar'
          ? 'يرجى إدخال رقم جوال صالح (7 أرقام على الأقل).'
          : 'Please enter a valid mobile number (at least 7 digits).'
      );
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await AuthApi.requestOtp(countryCode, cleanedPhone);
      setDevOtpHint(shouldShowDevOtp() && res.devOtp ? res.devOtp : null);
      setResendCooldown(60);
      setOtp('');
      setStep(2);
    } catch (err) {
      reportError(translateApiError(err, language));
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyOtp = async () => {
    if (otp.length !== 6) {
      reportError(
        language === 'ar'
          ? 'يرجى إدخال رمز التحقق المكوّن من 6 أرقام.'
          : 'Please enter the 6-digit verification code.'
      );
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    try {
      const cleanedPhone = phone.replace(/\s+/g, '').trim();
      const res = await AuthApi.verifyOtp({
        countryCode,
        phone: cleanedPhone,
        otp,
      });

      await setSessionTokens(res.accessToken, res.refreshToken);

      if (res.user.onboardingCompleted) {
        router.replace('/(tabs)');
        return;
      }

      setGovernorateCode(null);
      setCityCode(null);
      setStep(3);
    } catch (err) {
      reportError(translateApiError(err, language));
    } finally {
      setSubmitting(false);
    }
  };

  const handleCompleteOnboarding = async () => {
    const trimmedName = firstName.trim();
    const parsedAge = parseInt(age, 10);
    const parsedHeight = parseInt(heightCm, 10);
    const parsedWeight = parseInt(weightKg, 10);

    const nextErrors: typeof fieldErrors = {};
    if (trimmedName.length < 2) {
      nextErrors.firstName =
        language === 'ar'
          ? 'يرجى إدخال اسمك الأول (حرفان على الأقل).'
          : 'Enter your first name (at least 2 characters).';
    }
    if (!Number.isInteger(parsedAge) || parsedAge < 18 || parsedAge > 80) {
      nextErrors.age =
        language === 'ar'
          ? 'العمر يجب أن يكون بين 18 و 80 عاماً.'
          : 'Age must be between 18 and 80.';
    }
    if (!governorateCode) {
      nextErrors.governorate =
        language === 'ar'
          ? 'يرجى اختيار المحافظة أو المنطقة.'
          : 'Please select your governorate or region.';
    }
    if (!cityCode) {
      nextErrors.city =
        language === 'ar' ? 'يرجى اختيار المدينة.' : 'Please select your city.';
    }
    if (!Number.isInteger(parsedHeight) || parsedHeight < 130 || parsedHeight > 230) {
      nextErrors.heightCm =
        language === 'ar'
          ? 'الطول مطلوب بين 130 و 230 سم.'
          : 'Height is required (130–230 cm).';
    }
    if (!Number.isInteger(parsedWeight) || parsedWeight < 35 || parsedWeight > 220) {
      nextErrors.weightKg =
        language === 'ar'
          ? 'الوزن مطلوب بين 35 و 220 كجم.'
          : 'Weight is required (35–220 kg).';
    }
    if (!prayerLevel) {
      nextErrors.prayerLevel =
        language === 'ar'
          ? 'يرجى اختيار مستوى المحافظة على الصلاة.'
          : 'Please select your prayer commitment level.';
    }

    if (Object.keys(nextErrors).length > 0 || !governorateCode || !cityCode || !prayerLevel) {
      setFieldErrors(nextErrors);
      reportError(
        language === 'ar'
          ? 'يرجى استكمال الحقول الإلزامية المعلّمة بـ (*) قبل المتابعة.'
          : 'Please complete all required (*) fields before continuing.'
      );
      return;
    }

    setFieldErrors({});
    setSubmitting(true);
    setErrorMsg(null);
    try {
      await AuthApi.completeOnboarding({
        gender,
        marriageTimeline,
        firstName: trimmedName,
        age: parsedAge,
        countryCode,
        governorateCode,
        cityCode,
        heightCm: parsedHeight,
        weightKg: parsedWeight,
        prayerLevel,
        language,
        ...(neighborhood.trim() ? { neighborhood: neighborhood.trim() } : {}),
        ...(skinTone ? { skinTone } : {}),
      });

      await refreshMe();
      router.replace('/(tabs)');
    } catch (err) {
      reportError(translateApiError(err, language));
    } finally {
      setSubmitting(false);
    }
  };

  const handleNext = () => {
    if (submitting) return;
    if (step === 1) void handleRequestOtp();
    else if (step === 2) void handleVerifyOtp();
    else void handleCompleteOnboarding();
  };

  const handleBack = () => {
    setErrorMsg(null);
    if (step === 1) router.back();
    else if (step === 2) setStep(1);
    else if (!isAuthenticated) setStep(2);
    else router.replace('/welcome');
  };

  return (
    <ScreenShell edges={['top', 'bottom']}>
      {/* Ultra-clean Tinder thin progress bar header */}
      <View style={[styles.progressTrack, { backgroundColor: colors.surface }]}>
        <View
          style={[
            styles.progressFill,
            { width: `${progressPct}%`, backgroundColor: colors.brand },
          ]}
        />
      </View>

      <View style={[styles.headerRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
        <Pressable
          onPress={handleBack}
          style={[
            styles.iconBtn,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          {isRTL ? (
            <ArrowRight size={19} color={colors.text} />
          ) : (
            <ArrowLeft size={19} color={colors.text} />
          )}
        </Pressable>
        <SolaLogo size={26} showWordmark wordmarkSize={19} />
        <View style={[styles.stepPill, { backgroundColor: colors.surface }]}>
          <AppText latin weight="bold" size={12} color={colors.textSecondary}>
            {step}/3
          </AppText>
        </View>
      </View>

      <KeyboardSafeScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        footer={
          <View
            style={[
              styles.footer,
              { backgroundColor: colors.bg, borderTopColor: colors.divider },
            ]}
          >
            <GradientButton
              title={
                submitting
                  ? language === 'ar'
                    ? 'جاري التنفيذ...'
                    : 'Please wait...'
                  : step === 1
                  ? tText(Strings.onboarding.sendCode, language)
                  : step === 2
                  ? tText(Strings.onboarding.verifyContinue, language)
                  : tText(Strings.onboarding.enterApp, language)
              }
              onPress={handleNext}
              disabled={submitting || (step === 2 && otp.length !== 6)}
              variant="primary"
              icon={
                submitting ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : isRTL ? (
                  <ArrowLeft size={18} color="#FFFFFF" />
                ) : (
                  <ArrowRight size={18} color="#FFFFFF" />
                )
              }
            />
          </View>
        }
      >
          {errorMsg ? (
            <View
              style={[
                styles.errorBanner,
                {
                  backgroundColor: colors.dangerSoft,
                  borderColor: colors.dangerBorder,
                  flexDirection: isRTL ? 'row-reverse' : 'row',
                },
              ]}
            >
              <AlertCircle size={18} color={colors.danger} />
              <AppText size={12.5} color={colors.danger} weight="semibold" style={{ flex: 1 }}>
                {errorMsg}
              </AppText>
            </View>
          ) : null}

          {step === 1 && (
            <Animated.View
              key="s1"
              entering={Platform.OS === 'web' ? undefined : FadeInRight.duration(240)}
              style={styles.stepWrap}
            >
              <View
                style={[
                  styles.stepIconBadge,
                  {
                    alignSelf: isRTL ? 'flex-end' : 'flex-start',
                    backgroundColor: colors.brandSoft,
                    borderColor: colors.brandBorder,
                  },
                ]}
              >
                <Phone size={22} color={colors.brand} />
              </View>
              <AppText weight="bold" size={27} color={colors.text}>
                {tText(Strings.onboarding.stepPhone, language)}
              </AppText>
              <AppText size={14} color={colors.textSecondary}>
                {tText(Strings.onboarding.stepPhoneSub, language)}
              </AppText>

              <AppText weight="semibold" size={13} color={colors.textMuted} style={styles.label}>
                {language === 'ar' ? 'اختر دولتك' : 'Select country'}
              </AppText>

              {bootstrapQuery.isLoading ? (
                <ActivityIndicator color={colors.brand} />
              ) : (
                <View style={[styles.countriesGrid, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                  {activeCountries.map((c) => {
                    const active = c.code === countryCode;
                    return (
                      <Pressable
                        key={c.code}
                        onPress={() => handleSelectCountry(c.code)}
                        style={[
                          styles.countryChip,
                          {
                            backgroundColor: active ? colors.brandSoft : colors.card,
                            borderColor: active ? colors.brand : colors.border,
                            flexDirection: isRTL ? 'row-reverse' : 'row',
                          },
                        ]}
                      >
                        <AppText size={15}>{c.flag}</AppText>
                        <AppText
                          size={12.5}
                          weight={active ? 'bold' : 'medium'}
                          color={active ? colors.brand : colors.textSecondary}
                        >
                          {tText(c.name, language)}
                        </AppText>
                      </Pressable>
                    );
                  })}
                </View>
              )}

              <View style={styles.phoneRow}>
                <View
                  style={[
                    styles.dialBox,
                    { backgroundColor: colors.surface, borderColor: colors.borderStrong },
                  ]}
                >
                  <AppText latin weight="bold" size={14.5} color={colors.text}>
                    {selectedCountry.flag} {selectedCountry.dialCode}
                  </AppText>
                </View>
                <TextInput
                  value={phone}
                  onChangeText={(v) => setPhone(v.replace(/[^0-9\s]/g, '').slice(0, 15))}
                  keyboardType="phone-pad"
                  placeholder={language === 'ar' ? 'أدخل رقم الجوال' : 'Enter mobile number'}
                  placeholderTextColor={colors.textMuted}
                  style={[
                    styles.phoneInput,
                    {
                      backgroundColor: colors.inputBg,
                      borderColor: colors.borderStrong,
                      color: colors.text,
                    },
                  ]}
                />
              </View>

              <View
                style={[
                  styles.noteCard,
                  {
                    backgroundColor: colors.likeSoft,
                    borderColor: colors.likeBorder,
                    flexDirection: isRTL ? 'row-reverse' : 'row',
                  },
                ]}
              >
                <ShieldCheck size={18} color={colors.like} />
                <AppText size={12.5} color={colors.textSecondary} style={{ flex: 1 }}>
                  {language === 'ar'
                    ? 'رقمك لا يظهر لأي مستخدم مطلقاً ويُحفظ مشفّراً على الخادم لحماية الحسابات ومنع التكرار.'
                    : 'Your phone number is encrypted server-side and never shown to other members.'}
                </AppText>
              </View>
            </Animated.View>
          )}

          {step === 2 && (
            <Animated.View
              key="s2"
              entering={Platform.OS === 'web' ? undefined : FadeInRight.duration(240)}
              style={styles.stepWrap}
            >
              <View
                style={[
                  styles.stepIconBadge,
                  {
                    alignSelf: isRTL ? 'flex-end' : 'flex-start',
                    backgroundColor: colors.verifiedSoft,
                    borderColor: colors.verifiedBorder,
                  },
                ]}
              >
                <ShieldCheck size={22} color={colors.verified} />
              </View>
              <AppText weight="bold" size={27} color={colors.text}>
                {tText(Strings.onboarding.stepOtp, language)}
              </AppText>
              <AppText size={14} color={colors.textSecondary}>
                {language === 'ar'
                  ? `أدخل الرمز المكوّن من 6 أرقام المرسل إلى ${selectedCountry.dialCode} ${phone}`
                  : `Enter the 6-digit code sent to ${selectedCountry.dialCode} ${phone}`}
              </AppText>

              <Pressable onPress={() => otpInputRef.current?.focus()}>
                <View style={styles.otpBoxesRow}>
                  {[0, 1, 2, 3, 4, 5].map((idx) => {
                    const char = otp[idx] ?? '';
                    const focused = otp.length === idx;
                    return (
                      <View
                        key={idx}
                        style={[
                          styles.otpBox,
                          {
                            backgroundColor: char ? colors.brandSoft : colors.inputBg,
                            borderColor: focused
                              ? colors.brand
                              : char
                              ? colors.brandBorder
                              : colors.borderStrong,
                          },
                        ]}
                      >
                        <AppText
                          latin
                          weight="bold"
                          size={22}
                          color={char ? colors.text : colors.textMuted}
                          align="center"
                        >
                          {char || '•'}
                        </AppText>
                      </View>
                    );
                  })}
                </View>
              </Pressable>

              <TextInput
                ref={otpInputRef}
                value={otp}
                onChangeText={(v) => setOtp(v.replace(/[^0-9]/g, '').slice(0, 6))}
                keyboardType="number-pad"
                maxLength={6}
                placeholder="123456"
                placeholderTextColor={colors.textMuted}
                style={[
                  styles.otpHiddenInput,
                  {
                    backgroundColor: colors.inputBg,
                    borderColor: colors.border,
                    color: colors.text,
                  },
                ]}
                autoFocus
              />

              {devOtpHint ? (
                <View
                  style={[
                    styles.devHintCard,
                    {
                      backgroundColor: colors.goldSoft,
                      borderColor: colors.goldBorder,
                      flexDirection: isRTL ? 'row-reverse' : 'row',
                    },
                  ]}
                >
                  <Sparkles size={16} color={colors.goldDeep} />
                  <AppText size={12.5} color={colors.goldDeep} weight="semibold" style={{ flex: 1 }}>
                    {language === 'ar'
                      ? `بيئة التطوير المحلية — رمز التحقق: ${devOtpHint}`
                      : `Local dev mode — verification code: ${devOtpHint}`}
                  </AppText>
                </View>
              ) : null}

              <Pressable
                disabled={resendCooldown > 0 || submitting}
                onPress={() => void handleRequestOtp()}
                style={[
                  styles.resendRow,
                  { flexDirection: isRTL ? 'row-reverse' : 'row' },
                  resendCooldown > 0 && { opacity: 0.5 },
                ]}
              >
                <RefreshCw size={14} color={colors.brand} />
                <AppText size={13} weight="bold" color={colors.brand}>
                  {resendCooldown > 0
                    ? language === 'ar'
                      ? `إعادة إرسال الرمز بعد ${resendCooldown} ثانية`
                      : `Resend code in ${resendCooldown}s`
                    : language === 'ar'
                    ? 'إعادة إرسال رمز التحقق'
                    : 'Resend verification code'}
                </AppText>
              </Pressable>
            </Animated.View>
          )}

          {step === 3 && (
            <Animated.View
              key="s3"
              entering={Platform.OS === 'web' ? undefined : FadeInRight.duration(240)}
              style={styles.stepWrap}
            >
              <AppText weight="bold" size={27} color={colors.text}>
                {tText(Strings.onboarding.stepQuestions, language)}
              </AppText>
              <AppText size={14} color={colors.textSecondary}>
                {tText(Strings.onboarding.stepQuestionsSub, language)}
              </AppText>

              {/* Q1 Gender */}
              <AppText weight="bold" size={14} color={colors.text} style={styles.qLabel}>
                1. {tText(Strings.onboarding.q1Title, language)}
              </AppText>
              <View style={[styles.genderRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                {(['male', 'female'] as Gender[]).map((g) => {
                  const active = gender === g;
                  return (
                    <Pressable
                      key={g}
                      onPress={() => setGender(g)}
                      style={[
                        styles.genderCard,
                        {
                          backgroundColor: active ? colors.brandSoft : colors.card,
                          borderColor: active ? colors.brand : colors.border,
                        },
                      ]}
                    >
                      <View
                        style={[
                          styles.checkCircle,
                          {
                            borderColor: active ? colors.brand : colors.borderStrong,
                            backgroundColor: active ? colors.brand : 'transparent',
                          },
                        ]}
                      >
                        {active && <Check size={13} color="#FFFFFF" />}
                      </View>
                      <AppText
                        weight="bold"
                        size={14}
                        color={active ? colors.brand : colors.text}
                        align="center"
                      >
                        {g === 'male'
                          ? tText(Strings.onboarding.brother, language)
                          : tText(Strings.onboarding.sister, language)}
                      </AppText>
                    </Pressable>
                  );
                })}
              </View>

              {gender === 'female' && (
                <View
                  style={[
                    styles.perkBanner,
                    {
                      backgroundColor: colors.goldSoft,
                      borderColor: colors.goldBorder,
                      flexDirection: isRTL ? 'row-reverse' : 'row',
                    },
                  ]}
                >
                  <Crown size={18} color={colors.goldDeep} />
                  <AppText size={12.5} color={colors.goldDeep} weight="semibold" style={{ flex: 1 }}>
                    {language === 'ar'
                      ? 'بعد إتمام توثيق السيلفي الحي بالكاميرا، تُفتح لكِ الباقة الماسية مجاناً مدى الحياة.'
                      : 'Once you complete Live Selfie verification, Diamond tier unlocks free forever.'}
                  </AppText>
                </View>
              )}

              {/* Q2 Marriage Timeline */}
              <AppText weight="bold" size={14} color={colors.text} style={styles.qLabel}>
                2. {tText(Strings.onboarding.q2Title, language)}
              </AppText>
              <View style={[styles.timelineWrap, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                {MARRIAGE_TIMELINE_CODES.map((code) => {
                  const active = code === marriageTimeline;
                  return (
                    <Pressable
                      key={code}
                      onPress={() => setMarriageTimeline(code)}
                      style={[
                        styles.timelinePill,
                        {
                          backgroundColor: active ? colors.brandSoft : colors.card,
                          borderColor: active ? colors.brand : colors.border,
                        },
                      ]}
                    >
                      <AppText
                        size={12.5}
                        weight={active ? 'bold' : 'medium'}
                        color={active ? colors.brand : colors.textSecondary}
                      >
                        {tText(MARRIAGE_TIMELINE_LOOKUPS[code], language)}
                      </AppText>
                    </Pressable>
                  );
                })}
              </View>

              {/* Q3 Basic Info */}
              <AppText weight="bold" size={14} color={colors.text} style={styles.qLabel}>
                3. {language === 'ar' ? 'الاسم الأول والعمر:' : 'First name & age:'}{' '}
                <AppText weight="bold" size={14} color={colors.danger}>
                  *
                </AppText>
              </AppText>
              <View style={[styles.nameAgeRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                  <TextInput
                    value={firstName}
                    onChangeText={(v) => {
                      setFirstName(v);
                      clearFieldError('firstName');
                    }}
                    placeholder={tText(Strings.onboarding.namePlaceholder, language)}
                    placeholderTextColor={colors.textMuted}
                    style={[
                      styles.input,
                      {
                        backgroundColor: colors.inputBg,
                        borderColor: fieldErrors.firstName ? colors.danger : colors.borderStrong,
                        color: colors.text,
                        textAlign: isRTL ? 'right' : 'left',
                        fontFamily: language === 'ar' ? Fonts.ar.medium : Fonts.en.medium,
                      },
                    ]}
                  />
                  {fieldErrors.firstName ? (
                    <AppText size={11.5} weight="semibold" color={colors.danger}>
                      {fieldErrors.firstName}
                    </AppText>
                  ) : null}
                </View>
                <View style={{ width: 96, minWidth: 0, gap: 4 }}>
                  <TextInput
                    value={age}
                    onChangeText={(v) => {
                      setAge(v.replace(/[^0-9]/g, '').slice(0, 2));
                      clearFieldError('age');
                    }}
                    keyboardType="number-pad"
                    placeholder={tText(Strings.onboarding.agePlaceholder, language)}
                    placeholderTextColor={colors.textMuted}
                    style={[
                      styles.input,
                      {
                        backgroundColor: colors.inputBg,
                        borderColor: fieldErrors.age ? colors.danger : colors.borderStrong,
                        color: colors.text,
                        textAlign: 'center',
                        fontFamily: Fonts.en.semibold,
                      },
                    ]}
                  />
                  {fieldErrors.age ? (
                    <AppText size={11} weight="semibold" color={colors.danger}>
                      {fieldErrors.age}
                    </AppText>
                  ) : null}
                </View>
              </View>

              {/* Q4 Hierarchical Governorate + City Picker */}
              <AppText weight="bold" size={14} color={colors.text} style={styles.qLabel}>
                4. {language === 'ar' ? 'المحافظة والمدينة:' : 'Governorate & city:'}{' '}
                <AppText weight="bold" size={14} color={colors.danger}>
                  *
                </AppText>
              </AppText>
              <LocationCascadePicker
                countryCode={countryCode}
                governorateCode={governorateCode}
                cityCode={cityCode}
                required
                errors={{
                  governorate: fieldErrors.governorate,
                  city: fieldErrors.city,
                }}
                onChange={({ governorateCode: nextGov, cityCode: nextCity }) => {
                  setGovernorateCode(nextGov);
                  setCityCode(nextCity);
                  if (nextGov) clearFieldError('governorate');
                  if (nextCity) clearFieldError('city');
                }}
              />

              {/* Q5 Mandatory Height, Weight & Prayer */}
              <AppText weight="bold" size={14} color={colors.text} style={styles.qLabel}>
                5.{' '}
                {language === 'ar'
                  ? 'المواصفات الأساسية والمحافظة على الصلاة:'
                  : 'Essential details & prayer commitment:'}{' '}
                <AppText weight="bold" size={14} color={colors.danger}>
                  *
                </AppText>
              </AppText>

              <View style={[styles.metricsRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                <View style={styles.metricCol}>
                  <AppText size={12} color={colors.textSecondary} weight="semibold">
                    {language === 'ar' ? 'الطول (سم)' : 'Height (cm)'}{' '}
                    <AppText size={12} weight="bold" color={colors.danger}>
                      *
                    </AppText>
                  </AppText>
                  <TextInput
                    value={heightCm}
                    onChangeText={(v) => {
                      setHeightCm(v.replace(/[^0-9]/g, '').slice(0, 3));
                      clearFieldError('heightCm');
                    }}
                    keyboardType="number-pad"
                    placeholder="175"
                    placeholderTextColor={colors.textMuted}
                    style={[
                      styles.input,
                      {
                        backgroundColor: colors.inputBg,
                        borderColor: fieldErrors.heightCm ? colors.danger : colors.borderStrong,
                        color: colors.text,
                        textAlign: 'center',
                        fontFamily: Fonts.en.semibold,
                      },
                    ]}
                  />
                  {fieldErrors.heightCm ? (
                    <AppText size={11} weight="semibold" color={colors.danger}>
                      {fieldErrors.heightCm}
                    </AppText>
                  ) : null}
                </View>

                <View style={styles.metricCol}>
                  <AppText size={12} color={colors.textSecondary} weight="semibold">
                    {language === 'ar' ? 'الوزن (كجم)' : 'Weight (kg)'}{' '}
                    <AppText size={12} weight="bold" color={colors.danger}>
                      *
                    </AppText>
                  </AppText>
                  <TextInput
                    value={weightKg}
                    onChangeText={(v) => {
                      setWeightKg(v.replace(/[^0-9]/g, '').slice(0, 3));
                      clearFieldError('weightKg');
                    }}
                    keyboardType="number-pad"
                    placeholder="72"
                    placeholderTextColor={colors.textMuted}
                    style={[
                      styles.input,
                      {
                        backgroundColor: colors.inputBg,
                        borderColor: fieldErrors.weightKg ? colors.danger : colors.borderStrong,
                        color: colors.text,
                        textAlign: 'center',
                        fontFamily: Fonts.en.semibold,
                      },
                    ]}
                  />
                  {fieldErrors.weightKg ? (
                    <AppText size={11} weight="semibold" color={colors.danger}>
                      {fieldErrors.weightKg}
                    </AppText>
                  ) : null}
                </View>
              </View>

              <View style={{ gap: 7 }}>
                <AppText size={12.5} color={colors.textSecondary} weight="semibold">
                  {language === 'ar' ? 'المحافظة على الصلاة' : 'Prayer Commitment'}{' '}
                  <AppText size={12.5} weight="bold" color={colors.danger}>
                    *
                  </AppText>
                </AppText>
                <View style={[styles.timelineWrap, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                  {PRAYER_LEVEL_CODES.map((code) => {
                    const active = prayerLevel === code;
                    return (
                      <Pressable
                        key={code}
                        onPress={() => {
                          setPrayerLevel(code);
                          clearFieldError('prayerLevel');
                        }}
                        style={[
                          styles.timelinePill,
                          {
                            backgroundColor: active ? colors.likeSoft : colors.card,
                            borderColor: active
                              ? colors.like
                              : fieldErrors.prayerLevel
                              ? colors.danger
                              : colors.border,
                          },
                        ]}
                      >
                        <AppText
                          size={12}
                          weight={active ? 'bold' : 'medium'}
                          color={active ? colors.like : colors.textSecondary}
                        >
                          {tText(PRAYER_LEVEL_LOOKUPS[code], language)}
                        </AppText>
                      </Pressable>
                    );
                  })}
                </View>
                {fieldErrors.prayerLevel ? (
                  <AppText size={11.5} weight="semibold" color={colors.danger}>
                    {fieldErrors.prayerLevel}
                  </AppText>
                ) : null}
              </View>

              <Pressable
                onPress={() => setShowMoreDetails((v) => !v)}
                style={[
                  styles.moreToggle,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                    flexDirection: isRTL ? 'row-reverse' : 'row',
                  },
                ]}
              >
                <Sparkles size={15} color={colors.brand} />
                <AppText size={12.5} weight="bold" color={colors.text} style={{ flex: 1 }}>
                  {showMoreDetails
                    ? language === 'ar'
                      ? 'إخفاء التفاصيل الاختيارية'
                      : 'Hide optional details'
                    : language === 'ar'
                    ? 'إضافة لون البشرة والحي السكني (اختياري)'
                    : 'Add skin tone & neighborhood (optional)'}
                </AppText>
              </Pressable>

              {showMoreDetails && (
                <View style={{ gap: 12 }}>
                  <AppText size={12} color={colors.textSecondary} weight="semibold">
                    {language === 'ar' ? 'لون البشرة' : 'Skin Tone'}
                  </AppText>
                  <View style={[styles.timelineWrap, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                    {SKIN_TONE_CODES.map((code) => {
                      const info = SKIN_TONE_LOOKUPS[code];
                      const active = skinTone === code;
                      return (
                        <Pressable
                          key={code}
                          onPress={() => setSkinTone(code)}
                          style={[
                            styles.tonePill,
                            {
                              backgroundColor: active ? colors.brandSoft : colors.card,
                              borderColor: active ? colors.brand : colors.border,
                              flexDirection: isRTL ? 'row-reverse' : 'row',
                            },
                          ]}
                        >
                          <View style={[styles.toneDot, { backgroundColor: info.hex }]} />
                          <AppText
                            size={12}
                            weight={active ? 'bold' : 'medium'}
                            color={active ? colors.brand : colors.textSecondary}
                          >
                            {tText(info.label, language)}
                          </AppText>
                        </Pressable>
                      );
                    })}
                  </View>

                  <AppText size={12} color={colors.textSecondary} weight="semibold">
                    {language === 'ar' ? 'الحي / المنطقة' : 'Neighborhood / District'}
                  </AppText>
                  <TextInput
                    value={neighborhood}
                    onChangeText={setNeighborhood}
                    placeholder={language === 'ar' ? 'مثال: الخليج الغربي' : 'e.g. West Bay'}
                    placeholderTextColor={colors.textMuted}
                    style={[
                      styles.input,
                      {
                        backgroundColor: colors.inputBg,
                        borderColor: colors.borderStrong,
                        color: colors.text,
                        textAlign: isRTL ? 'right' : 'left',
                        fontFamily: language === 'ar' ? Fonts.ar.medium : Fonts.en.medium,
                      },
                    ]}
                  />
                </View>
              )}
            </Animated.View>
          )}
      </KeyboardSafeScrollView>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  progressTrack: {
    height: 3.5,
    width: '100%',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 2,
  },
  headerRow: {
    paddingTop: 14,
    paddingHorizontal: 18,
    paddingBottom: 10,
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  stepPill: {
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
  },
  scroll: {
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 28,
    gap: 14,
  },
  errorBanner: {
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    padding: 12,
  },
  stepWrap: {
    gap: 12,
  },
  stepIconBadge: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  label: {
    marginTop: 4,
  },
  countriesGrid: {
    flexWrap: 'wrap',
    gap: 8,
  },
  countryChip: {
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADIUS.pill,
    borderWidth: 1.2,
  },
  phoneRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 4,
  },
  dialBox: {
    height: 52,
    paddingHorizontal: 14,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  phoneInput: {
    flex: 1,
    height: 52,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    paddingHorizontal: 14,
    fontSize: 16,
    fontFamily: Fonts.en.semibold,
  },
  noteCard: {
    alignItems: 'center',
    gap: 10,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: 12,
    marginTop: 4,
  },
  otpBoxesRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
    marginTop: 8,
  },
  otpBox: {
    flex: 1,
    height: 58,
    borderRadius: RADIUS.md,
    borderWidth: 1.5,
    justifyContent: 'center',
    alignItems: 'center',
  },
  otpHiddenInput: {
    height: 44,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    paddingHorizontal: 14,
    fontSize: 16,
    letterSpacing: 6,
    textAlign: 'center',
    fontFamily: Fonts.en.bold,
  },
  devHintCard: {
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    padding: 12,
  },
  resendRow: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 6,
  },
  qLabel: {
    marginTop: 6,
  },
  genderRow: {
    gap: 10,
  },
  genderCard: {
    flex: 1,
    borderRadius: RADIUS.lg,
    borderWidth: 1.5,
    paddingVertical: 16,
    paddingHorizontal: 12,
    alignItems: 'center',
    gap: 8,
  },
  checkCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1.5,
    justifyContent: 'center',
    alignItems: 'center',
  },
  perkBanner: {
    alignItems: 'center',
    gap: 9,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: 12,
  },
  timelineWrap: {
    flexWrap: 'wrap',
    gap: 8,
  },
  timelinePill: {
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: RADIUS.pill,
    borderWidth: 1.2,
  },
  nameAgeRow: {
    gap: 10,
  },
  input: {
    height: 48,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    paddingHorizontal: 13,
    fontSize: 14.5,
  },
  cityDisplay: {
    alignItems: 'center',
    gap: 5,
    marginTop: 2,
  },
  moreToggle: {
    alignItems: 'center',
    gap: 8,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    paddingHorizontal: 13,
    paddingVertical: 11,
    marginTop: 4,
  },
  metricsRow: {
    gap: 10,
  },
  metricCol: {
    flex: 1,
    gap: 5,
  },
  tonePill: {
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADIUS.pill,
    borderWidth: 1.2,
  },
  toneDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: 'rgba(15, 23, 42, 0.14)',
  },
  footer: {
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 18,
    borderTopWidth: 1,
  },
});
