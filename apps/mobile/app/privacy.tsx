import {
  BUSINESS_RULES,
  CITY_LOOKUPS,
  COUNTRY_CODES,
  COUNTRY_LOOKUPS,
  findGovernorateByCityCode,
  type CityCode,
  type CountryCode,
  type GovernorateCode,
} from '@sola/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Crown,
  EyeOff,
  Globe,
  Lock,
  MapPin,
  MapPinOff,
  PauseCircle,
  Plane,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Users,
  UserX,
  X,
} from 'lucide-react-native';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Switch,
  TextInput,
  View,
} from 'react-native';
import { AppConfirmModal } from '@/components/AppConfirmModal';
import { AppText } from '@/components/AppText';
import { GradientButton } from '@/components/GradientButton';
import { KeyboardSafeScrollView } from '@/components/KeyboardSafeView';
import { LocationCascadePicker } from '@/components/LocationCascadePicker';
import { ScreenShell } from '@/components/ScreenShell';
import { tText } from '@/constants/i18n';
import { Fonts, RADIUS, Shadows } from '@/constants/theme';
import { useAuth } from '@/providers/AuthProvider';
import { useLanguage } from '@/providers/LanguageProvider';
import { useTheme } from '@/providers/ThemeProvider';
import { useToast } from '@/providers/ToastProvider';
import { AuthApi } from '@/services/api/auth.api';
import { MediaApi } from '@/services/api/media.api';
import { PrivacyApi, type UpdatePrivacyPayload } from '@/services/api/privacy.api';
import { translateApiError } from '@/services/api-client';
import { QueryKeys } from '@/services/query-keys';

export default function PrivacyScreen() {
  const { language, isRTL } = useLanguage();
  const { colors } = useTheme();
  const { me, isAuthenticated, clearLocalSession } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();

  const privacyQuery = useQuery({
    queryKey: QueryKeys.myPrivacy,
    queryFn: () => PrivacyApi.getMyPrivacy(),
    enabled: isAuthenticated,
  });

  const revealsQuery = useQuery({
    queryKey: QueryKeys.revealPermissions,
    queryFn: () => MediaApi.listRevealPermissions(),
    enabled: isAuthenticated,
  });

  const blockedQuery = useQuery({
    queryKey: QueryKeys.blockedUsers,
    queryFn: () => PrivacyApi.listBlockedUsers(),
    enabled: isAuthenticated,
  });

  const [waliDraftNameOverride, setWaliDraftName] = useState<string | null>(null);
  const [waliDraftPhoneOverride, setWaliDraftPhone] = useState<string | null>(null);
  const [waliExpandedOverride, setWaliExpanded] = useState<boolean | null>(null);

  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Travel Mode cascading location state (derived cleanly from saved travelCityCode)
  const [travelCountryOverride, setTravelCountryOverride] = useState<CountryCode | null>(null);
  const [travelGovOverride, setTravelGovOverride] = useState<GovernorateCode | null | undefined>(
    undefined
  );
  const [travelCityOverride, setTravelCityOverride] = useState<CityCode | null | undefined>(
    undefined
  );

  // Blocked Cities cascading picker state
  const [blockPickerOpen, setBlockPickerOpen] = useState(false);
  const [blockCountry, setBlockCountry] = useState<CountryCode | null>(null);
  const [blockGov, setBlockGov] = useState<GovernorateCode | null>(null);
  const [blockCity, setBlockCity] = useState<CityCode | null>(null);

  const waliDraftName = waliDraftNameOverride ?? privacyQuery.data?.waliName ?? '';
  const waliDraftPhone = waliDraftPhoneOverride ?? privacyQuery.data?.waliPhone ?? '';
  const waliExpanded = waliExpandedOverride ?? privacyQuery.data?.waliMode ?? false;

  const effectiveTier = me?.entitlements.effectiveTier ?? 'free';
  const canUsePremium = effectiveTier !== 'free';

  const savedTravelCityCode = privacyQuery.data?.travelCityCode ?? null;
  const savedTravelCityMeta = savedTravelCityCode ? CITY_LOOKUPS[savedTravelCityCode] : null;
  const savedTravelGovMeta = savedTravelCityCode
    ? findGovernorateByCityCode(savedTravelCityCode)
    : null;
  const savedTravelCountry: CountryCode =
    savedTravelCityMeta?.countryCode ?? me?.user.countryCode ?? 'EG';

  const activeTravelCountry: CountryCode = travelCountryOverride ?? savedTravelCountry;
  const activeTravelGov: GovernorateCode | null =
    travelGovOverride !== undefined ? travelGovOverride : (savedTravelGovMeta?.code ?? null);
  const activeTravelCity: CityCode | null =
    travelCityOverride !== undefined ? travelCityOverride : savedTravelCityCode;

  const activeBlockCountry: CountryCode = blockCountry ?? me?.user.countryCode ?? 'EG';

  const updatePrivacyMutation = useMutation({
    mutationFn: (payload: UpdatePrivacyPayload) => PrivacyApi.updateMyPrivacy(payload),
    onSuccess: (updated) => {
      queryClient.setQueryData(QueryKeys.myPrivacy, updated);
      void queryClient.invalidateQueries({ queryKey: QueryKeys.me });
      toast.success(
        language === 'ar'
          ? 'تم حفظ إعدادات الخصوصية بأمان'
          : 'Privacy settings saved securely'
      );
    },
    onError: (err) => {
      toast.error(translateApiError(err, language));
    },
  });

  const approveRevealMutation = useMutation({
    mutationFn: (viewerUserId: string) => MediaApi.approvePhotoReveal(viewerUserId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: QueryKeys.revealPermissions });
      toast.success(
        language === 'ar' ? 'تمت الموافقة على إظهار صورك.' : 'Photo reveal approved.'
      );
    },
    onError: (err) => toast.error(translateApiError(err, language)),
  });

  const revokeRevealMutation = useMutation({
    mutationFn: (viewerUserId: string) => MediaApi.revokePhotoReveal(viewerUserId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: QueryKeys.revealPermissions });
      toast.success(
        language === 'ar'
          ? 'تم سحب صلاحية إظهار صورك فوراً.'
          : 'Photo reveal permission revoked immediately.'
      );
    },
    onError: (err) => toast.error(translateApiError(err, language)),
  });

  const unblockMutation = useMutation({
    mutationFn: (targetUserId: string) => PrivacyApi.unblockUser(targetUserId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: QueryKeys.blockedUsers });
      toast.success(language === 'ar' ? 'تم إلغاء الحظر بنجاح.' : 'User unblocked.');
    },
    onError: (err) => toast.error(translateApiError(err, language)),
  });

  const handleToggleWali = (nextVal: boolean) => {
    if (!nextVal) {
      setWaliExpanded(false);
      updatePrivacyMutation.mutate({ waliMode: false });
      return;
    }
    setWaliExpanded(true);
    if (waliDraftName.trim().length >= 2 && waliDraftPhone.trim().length >= 7) {
      updatePrivacyMutation.mutate({
        waliMode: true,
        waliName: waliDraftName.trim(),
        waliPhone: waliDraftPhone.trim(),
      });
    }
  };

  const handleSaveWali = () => {
    if (waliDraftName.trim().length < 2 || waliDraftPhone.trim().length < 7) {
      toast.error(
        language === 'ar'
          ? 'أدخل اسم ورقم جوال ولي الأمر بشكل صحيح.'
          : 'Enter valid guardian name and phone number.'
      );
      return;
    }
    updatePrivacyMutation.mutate({
      waliMode: true,
      waliName: waliDraftName.trim(),
      waliPhone: waliDraftPhone.trim(),
    });
  };

  const handleSelectTravelCountry = (nextCountry: CountryCode) => {
    setTravelCountryOverride(nextCountry);
    setTravelGovOverride(null);
    setTravelCityOverride(null);
  };

  const handleResetTravelMode = () => {
    setTravelCountryOverride(null);
    setTravelGovOverride(undefined);
    setTravelCityOverride(undefined);
    updatePrivacyMutation.mutate({ travelCityCode: null });
  };

  const handleTravelLocationChange = (next: {
    governorateCode: GovernorateCode | null;
    cityCode: CityCode | null;
  }) => {
    setTravelGovOverride(next.governorateCode);
    setTravelCityOverride(next.cityCode);

    if (next.cityCode && next.cityCode !== savedTravelCityCode) {
      if (!canUsePremium) {
        setTravelCountryOverride(null);
        setTravelGovOverride(undefined);
        setTravelCityOverride(undefined);
        router.push('/(tabs)/plans');
        return;
      }
      updatePrivacyMutation.mutate(
        { travelCityCode: next.cityCode },
        {
          onSuccess: () => {
            setTravelCountryOverride(null);
            setTravelGovOverride(undefined);
            setTravelCityOverride(undefined);
          },
        }
      );
    }
  };

  const handleAddBlockedCity = (next: {
    governorateCode: GovernorateCode | null;
    cityCode: CityCode | null;
  }) => {
    setBlockGov(next.governorateCode);
    setBlockCity(next.cityCode);
    if (!next.cityCode) return;

    const current = privacyQuery.data?.blockedCities ?? [];
    if (current.includes(next.cityCode)) {
      toast.info(
        language === 'ar'
          ? 'هذه المدينة مضافة بالفعل إلى قائمة الإخفاء.'
          : 'This city is already in your hidden list.'
      );
      setBlockCity(null);
      return;
    }

    updatePrivacyMutation.mutate(
      { blockedCities: [...current, next.cityCode] },
      {
        onSuccess: () => {
          setBlockCity(null);
        },
      }
    );
  };

  const handleRemoveBlockedCity = (cityCode: CityCode) => {
    const current = privacyQuery.data?.blockedCities ?? [];
    updatePrivacyMutation.mutate({
      blockedCities: current.filter((c) => c !== cityCode),
    });
  };

  const handleConfirmDeleteAccount = async () => {
    setDeleting(true);
    try {
      await AuthApi.deleteAccount();
      await clearLocalSession();
      setDeleteModalOpen(false);
      router.replace('/welcome');
    } catch (err) {
      toast.error(translateApiError(err, language));
      setDeleteModalOpen(false);
    } finally {
      setDeleting(false);
    }
  };

  const settings = privacyQuery.data;
  const incomingReveals = revealsQuery.data?.incomingRequests ?? [];
  const approvedViewers = revealsQuery.data?.approvedViewers ?? [];
  const blockedUsers = blockedQuery.data?.blockedUsers ?? [];

  return (
    <ScreenShell edges={['top', 'bottom']}>
      <View
        style={[
          styles.header,
          { borderBottomColor: colors.divider, flexDirection: isRTL ? 'row-reverse' : 'row' },
        ]}
      >
        <Pressable
          onPress={() => router.back()}
          style={[styles.iconBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
        >
          {isRTL ? (
            <ArrowRight size={19} color={colors.text} />
          ) : (
            <ArrowLeft size={19} color={colors.text} />
          )}
        </Pressable>
        <AppText weight="bold" size={17} color={colors.text}>
          {language === 'ar' ? 'الخصوصية وحماية الفتيات' : 'Privacy & Safety'}
        </AppText>
        <View style={{ width: 36 }} />
      </View>

      {privacyQuery.isLoading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color={colors.brand} />
        </View>
      ) : privacyQuery.isError || !settings ? (
        <View style={styles.centerBox}>
          <AlertCircle size={32} color={colors.danger} />
          <AppText size={14} color={colors.text} align="center">
            {translateApiError(privacyQuery.error, language)}
          </AppText>
          <GradientButton
            title={language === 'ar' ? 'إعادة المحاولة' : 'Retry'}
            variant="primary"
            size="md"
            icon={<RefreshCw size={16} color="#FFFFFF" />}
            onPress={() => void privacyQuery.refetch()}
          />
        </View>
      ) : (
        <KeyboardSafeScrollView
          contentContainerStyle={styles.scroll}
          showsVerticalScrollIndicator={false}
        >
          {/* Shield Status Banner */}
          <View
            style={[
              styles.shieldCard,
              {
                backgroundColor: colors.likeSoft,
                borderColor: colors.likeBorder,
                flexDirection: isRTL ? 'row-reverse' : 'row',
              },
            ]}
          >
            <ShieldCheck size={24} color={colors.like} />
            <View style={{ flex: 1, gap: 2 }}>
              <AppText weight="bold" size={14.5} color={colors.text}>
                {language === 'ar'
                  ? 'حماية لقطات الشاشة والتمويه السيرفري'
                  : 'Screenshot & Server-Blur Shield'}
              </AppText>
              <AppText size={12} color={colors.textSecondary}>
                {language === 'ar'
                  ? 'صورك تُعالج وتُموّه على الخادم مع إزالة EXIF/GPS ولا تُكشف إلا بموافقتك الصريحة.'
                  : 'Photos are server-blurred with EXIF/GPS stripped and revealed only on your explicit approval.'}
              </AppText>
            </View>
          </View>

          {/* Group 1: Visibility & Blur */}
          <AppText size={12} weight="bold" color={colors.textMuted} style={styles.groupLabel}>
            {language === 'ar' ? 'الظهور والتمويه' : 'VISIBILITY & PHOTO PRIVACY'}
          </AppText>
          <View
            style={[
              styles.card,
              Shadows.soft,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <View
              style={[
                styles.toggleRow,
                styles.divider,
                { borderBottomColor: colors.divider, flexDirection: isRTL ? 'row-reverse' : 'row' },
              ]}
            >
              <View style={[styles.rowIcon, { backgroundColor: colors.brandSoft }]}>
                <Lock size={17} color={colors.brand} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <AppText weight="semibold" size={14} color={colors.text}>
                  {language === 'ar' ? 'تمويه صوري حتى أوافق' : 'Blur my photos until approved'}
                </AppText>
                <AppText size={11.5} color={colors.textMuted}>
                  {language === 'ar'
                    ? 'يُرسل الخادم النسخة المموّهة فقط حتى تمنح صلاحية الكشف'
                    : 'Server sends blurred copy only until you grant permission'}
                </AppText>
              </View>
              <Switch
                value={settings.blurMyPhotos}
                onValueChange={(val) => updatePrivacyMutation.mutate({ blurMyPhotos: val })}
                trackColor={{ false: colors.borderStrong, true: colors.brand }}
                thumbColor="#FFFFFF"
              />
            </View>

            <View
              style={[
                styles.toggleRow,
                styles.divider,
                { borderBottomColor: colors.divider, flexDirection: isRTL ? 'row-reverse' : 'row' },
              ]}
            >
              <View style={[styles.rowIcon, { backgroundColor: colors.verifiedSoft }]}>
                <EyeOff size={17} color={colors.verified} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <View style={[styles.inline, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                  <AppText weight="semibold" size={14} color={colors.text}>
                    {language === 'ar' ? 'التصفّح الخفي' : 'Incognito Browsing'}
                  </AppText>
                  {!canUsePremium && <Crown size={13} color={colors.goldDeep} />}
                </View>
                <AppText size={11.5} color={colors.textMuted}>
                  {language === 'ar'
                    ? 'لا يظهر ملفك إلا لمن تبدي اهتماماً به'
                    : 'Only people you like can see your profile'}
                </AppText>
              </View>
              <Switch
                value={settings.incognitoMode}
                onValueChange={(val) => {
                  if (val && !canUsePremium) {
                    router.push('/(tabs)/plans');
                    return;
                  }
                  updatePrivacyMutation.mutate({ incognitoMode: val });
                }}
                trackColor={{ false: colors.borderStrong, true: colors.verified }}
                thumbColor="#FFFFFF"
              />
            </View>

            <View style={[styles.toggleRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
              <View style={[styles.rowIcon, { backgroundColor: colors.warningSoft }]}>
                <PauseCircle size={17} color={colors.warning} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <AppText weight="semibold" size={14} color={colors.text}>
                  {language === 'ar' ? 'إيقاف ظهور ملفي مؤقتاً' : 'Pause Matchmaking'}
                </AppText>
                <AppText size={11.5} color={colors.textMuted}>
                  {language === 'ar'
                    ? 'تجميد المقترحات والطلبات الجديدة مع بقاء محادثاتك الحالية'
                    : 'Pause new proposals & requests while keeping active chats'}
                </AppText>
              </View>
              <Switch
                value={settings.pauseMatchmaking}
                onValueChange={(val) => updatePrivacyMutation.mutate({ pauseMatchmaking: val })}
                trackColor={{ false: colors.borderStrong, true: colors.warning }}
                thumbColor="#FFFFFF"
              />
            </View>
          </View>

          {/* Group 2: Wali Mode */}
          <AppText size={12} weight="bold" color={colors.textMuted} style={styles.groupLabel}>
            {language === 'ar' ? 'وضع ولي الأمر والأهل' : 'GUARDIAN / WALI MODE'}
          </AppText>
          <View
            style={[
              styles.card,
              Shadows.soft,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <View style={[styles.toggleRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
              <View style={[styles.rowIcon, { backgroundColor: colors.likeSoft }]}>
                <Users size={17} color={colors.like} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <AppText weight="bold" size={14} color={colors.text}>
                  {language === 'ar'
                    ? 'إشراك ولي الأمر / الأهل (مشفّر)'
                    : 'Wali / Guardian Mode (Encrypted)'}
                </AppText>
                <AppText size={11.5} color={colors.textMuted}>
                  {language === 'ar'
                    ? 'تُشفّر بيانات الولي بـ AES-256 ولا تُكشف إلا بموافقتك الصريحة في خطوة الأهل.'
                    : 'Guardian details are AES-256 encrypted and shared only upon explicit consent in Family Step.'}
                </AppText>
              </View>
              <Switch
                value={waliExpanded}
                onValueChange={handleToggleWali}
                trackColor={{ false: colors.borderStrong, true: colors.like }}
                thumbColor="#FFFFFF"
              />
            </View>

            {waliExpanded && (
              <View style={{ gap: 8, paddingTop: 4 }}>
                <TextInput
                  value={waliDraftName}
                  onChangeText={setWaliDraftName}
                  placeholder={language === 'ar' ? 'اسم ولي الأمر' : 'Guardian name'}
                  placeholderTextColor={colors.textMuted}
                  style={[
                    styles.waliInput,
                    {
                      backgroundColor: colors.inputBg,
                      borderColor: colors.borderStrong,
                      color: colors.text,
                      textAlign: isRTL ? 'right' : 'left',
                      fontFamily: language === 'ar' ? Fonts.ar.medium : Fonts.en.medium,
                    },
                  ]}
                />
                <TextInput
                  value={waliDraftPhone}
                  onChangeText={setWaliDraftPhone}
                  keyboardType="phone-pad"
                  placeholder={language === 'ar' ? 'رقم جوال ولي الأمر' : 'Guardian mobile number'}
                  placeholderTextColor={colors.textMuted}
                  style={[
                    styles.waliInput,
                    {
                      backgroundColor: colors.inputBg,
                      borderColor: colors.borderStrong,
                      color: colors.text,
                      textAlign: isRTL ? 'right' : 'left',
                      fontFamily: Fonts.en.medium,
                    },
                  ]}
                />
                <GradientButton
                  title={
                    updatePrivacyMutation.isPending
                      ? language === 'ar'
                        ? 'جاري الحفظ...'
                        : 'Saving...'
                      : language === 'ar'
                      ? 'حفظ وتشفير بيانات ولي الأمر'
                      : 'Save & Encrypt Wali Details'
                  }
                  variant="emerald"
                  size="sm"
                  onPress={handleSaveWali}
                />
              </View>
            )}
          </View>

          {/* Group 3: Comfort Cap & Cities */}
          <AppText size={12} weight="bold" color={colors.textMuted} style={styles.groupLabel}>
            {language === 'ar' ? 'المدن والحد اليومي' : 'LOCATION & COMFORT CONTROLS'}
          </AppText>
          <View
            style={[
              styles.card,
              Shadows.soft,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <AppText weight="bold" size={14} color={colors.text}>
              {language === 'ar' ? 'الحد اليومي للطلبات الواردة' : 'Daily Incoming Request Cap'}
            </AppText>
            <View style={[styles.chipsRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
              {BUSINESS_RULES.ALLOWED_DAILY_REQUEST_CAPS.map((cap) => {
                const active = settings.dailyRequestCap === cap;
                return (
                  <Pressable
                    key={cap}
                    onPress={() => updatePrivacyMutation.mutate({ dailyRequestCap: cap })}
                    style={[
                      styles.capChip,
                      {
                        backgroundColor: active ? colors.likeSoft : colors.surface,
                        borderColor: active ? colors.like : colors.border,
                      },
                    ]}
                  >
                    <AppText
                      latin
                      weight="bold"
                      size={14}
                      color={active ? colors.like : colors.textSecondary}
                    >
                      {cap}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {/* Travel Mode (Passport — Structured Country + Cascading Governorate/City Picker) */}
          <View
            style={[
              styles.card,
              Shadows.soft,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <View style={[styles.inline, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
              <View style={[styles.rowIcon, { backgroundColor: colors.verifiedSoft }]}>
                <Plane size={17} color={colors.verified} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <View style={[styles.inline, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                  <AppText weight="bold" size={14.5} color={colors.text}>
                    {language === 'ar' ? 'وضع السفر (تغيير المدينة)' : 'Travel Mode (Passport)'}
                  </AppText>
                  {!canUsePremium ? <Crown size={13} color={colors.goldDeep} /> : null}
                </View>
                <AppText size={11.5} color={colors.textMuted}>
                  {language === 'ar'
                    ? 'استعرض المقترحات في أي محافظة ومدينة داخل الدول الـ 6 بسهولة'
                    : 'Browse serious proposals in any governorate & city across all 6 countries'}
                </AppText>
              </View>
            </View>

            {/* Current Travel Mode Status Card */}
            <View
              style={[
                styles.travelStatusCard,
                {
                  backgroundColor: savedTravelCityMeta ? colors.verifiedSoft : colors.surface,
                  borderColor: savedTravelCityMeta ? colors.verifiedBorder : colors.border,
                },
              ]}
            >
              <View
                style={[
                  styles.travelStatusRow,
                  { flexDirection: isRTL ? 'row-reverse' : 'row' },
                ]}
              >
                <MapPin
                  size={16}
                  color={savedTravelCityMeta ? colors.verified : colors.textMuted}
                />
                <View style={{ flex: 1, gap: 2 }}>
                  <AppText
                    size={11}
                    weight="semibold"
                    color={savedTravelCityMeta ? colors.verified : colors.textMuted}
                  >
                    {savedTravelCityMeta
                      ? language === 'ar'
                        ? 'وضع السفر نشط حالياً في:'
                        : 'Travel Mode Active In:'
                      : language === 'ar'
                      ? 'الموقع الحالي المفعّل:'
                      : 'Active Location:'}
                  </AppText>
                  <AppText size={13.5} weight="bold" color={colors.text}>
                    {savedTravelCityMeta
                      ? `${tText(savedTravelCityMeta.label, language)}${
                          savedTravelGovMeta
                            ? ` • ${tText(savedTravelGovMeta.label, language)}`
                            : ''
                        } • ${COUNTRY_LOOKUPS[savedTravelCityMeta.countryCode].flag} ${
                          language === 'ar'
                            ? COUNTRY_LOOKUPS[savedTravelCityMeta.countryCode].name.ar
                            : COUNTRY_LOOKUPS[savedTravelCityMeta.countryCode].name.en
                        }`
                      : language === 'ar'
                      ? 'الموقع الفعلي (موقعي الأصلي)'
                      : 'Actual Home Location'}
                  </AppText>
                </View>
              </View>

              {savedTravelCityMeta ? (
                <Pressable
                  disabled={updatePrivacyMutation.isPending}
                  onPress={handleResetTravelMode}
                  style={[
                    styles.resetTravelBtn,
                    {
                      alignSelf: isRTL ? 'flex-end' : 'flex-start',
                      backgroundColor: colors.card,
                      borderColor: colors.verifiedBorder,
                      flexDirection: isRTL ? 'row-reverse' : 'row',
                    },
                  ]}
                >
                  <RotateCcw size={13.5} color={colors.verified} />
                  <AppText size={12} weight="bold" color={colors.verified}>
                    {language === 'ar' ? 'العودة لموقعي الأصلي' : 'Return to Home Location'}
                  </AppText>
                </Pressable>
              ) : null}
            </View>

            {/* Destination Country Selector (6 Countries Only) */}
            <View style={{ gap: 6 }}>
              <View style={[styles.inline, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                <Globe size={14} color={colors.textSecondary} />
                <AppText size={12.5} weight="semibold" color={colors.textSecondary}>
                  {language === 'ar' ? 'دولة الوجهة' : 'Destination Country'}
                </AppText>
              </View>
              <View style={[styles.chipsRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                {COUNTRY_CODES.map((cCode) => {
                  const meta = COUNTRY_LOOKUPS[cCode];
                  const active = activeTravelCountry === cCode;
                  return (
                    <Pressable
                      key={cCode}
                      onPress={() => handleSelectTravelCountry(cCode)}
                      style={[
                        styles.countryChip,
                        {
                          backgroundColor: active ? colors.verifiedSoft : colors.surface,
                          borderColor: active ? colors.verified : colors.border,
                        },
                      ]}
                    >
                      <AppText
                        size={12}
                        weight={active ? 'bold' : 'medium'}
                        color={active ? colors.verified : colors.textSecondary}
                      >
                        {meta.flag} {language === 'ar' ? meta.name.ar : meta.name.en}
                      </AppText>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* Unified Cascading Governorate -> City Picker with Smart Quick Search */}
            <LocationCascadePicker
              countryCode={activeTravelCountry}
              governorateCode={activeTravelGov}
              cityCode={activeTravelCity}
              onChange={handleTravelLocationChange}
            />
          </View>

          {/* Blocked Cities (Clean Removable Chips + Cascading City Adder) */}
          <View
            style={[
              styles.card,
              Shadows.soft,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <View
              style={[
                styles.sectionHeaderRow,
                { flexDirection: isRTL ? 'row-reverse' : 'row' },
              ]}
            >
              <View
                style={[styles.inline, { flex: 1, flexDirection: isRTL ? 'row-reverse' : 'row' }]}
              >
                <View style={[styles.rowIcon, { backgroundColor: colors.dangerSoft }]}>
                  <MapPinOff size={17} color={colors.danger} />
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <AppText weight="bold" size={14} color={colors.text}>
                    {language === 'ar'
                      ? `إخفاء ملفي عن مدن محددة (${settings.blockedCities.length})`
                      : `Hide Profile from Cities (${settings.blockedCities.length})`}
                  </AppText>
                  <AppText size={11.5} color={colors.textMuted}>
                    {language === 'ar'
                      ? 'لن يظهر ملفك لأعضاء المدن التي تختارها هنا'
                      : 'Members in selected cities will not see your profile'}
                  </AppText>
                </View>
              </View>
              <Pressable
                onPress={() => setBlockPickerOpen((prev) => !prev)}
                style={[
                  styles.addCityBtn,
                  {
                    backgroundColor: blockPickerOpen ? colors.surface : colors.dangerSoft,
                    borderColor: blockPickerOpen ? colors.border : colors.dangerBorder,
                    flexDirection: isRTL ? 'row-reverse' : 'row',
                  },
                ]}
              >
                {blockPickerOpen ? (
                  <X size={13.5} color={colors.textSecondary} />
                ) : (
                  <Plus size={13.5} color={colors.danger} />
                )}
                <AppText
                  size={11.5}
                  weight="bold"
                  color={blockPickerOpen ? colors.textSecondary : colors.danger}
                >
                  {blockPickerOpen
                    ? language === 'ar'
                      ? 'إغلاق'
                      : 'Close'
                    : language === 'ar'
                    ? 'إخفاء مدينة'
                    : 'Add City'}
                </AppText>
              </Pressable>
            </View>

            {settings.blockedCities.length === 0 ? (
              <AppText size={12} color={colors.textMuted}>
                {language === 'ar'
                  ? 'لا توجد مدن مخفية حالياً.'
                  : 'No hidden cities configured yet.'}
              </AppText>
            ) : (
              <View style={[styles.chipsRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                {settings.blockedCities.map((cCode) => {
                  const cityMeta = CITY_LOOKUPS[cCode];
                  const govMeta = findGovernorateByCityCode(cCode);
                  if (!cityMeta) return null;
                  return (
                    <Pressable
                      key={cCode}
                      onPress={() => handleRemoveBlockedCity(cCode)}
                      style={[
                        styles.blockedCityChip,
                        {
                          backgroundColor: colors.dangerSoft,
                          borderColor: colors.dangerBorder,
                          flexDirection: isRTL ? 'row-reverse' : 'row',
                        },
                      ]}
                    >
                      <AppText size={12} weight="bold" color={colors.danger}>
                        {tText(cityMeta.label, language)}
                        {govMeta ? ` • ${tText(govMeta.label, language)}` : ''}
                      </AppText>
                      <X size={13} color={colors.danger} />
                    </Pressable>
                  );
                })}
              </View>
            )}

            {blockPickerOpen ? (
              <View
                style={[
                  styles.blockPickerPanel,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
              >
                <View style={[styles.chipsRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                  {COUNTRY_CODES.map((cCode) => {
                    const meta = COUNTRY_LOOKUPS[cCode];
                    const active = activeBlockCountry === cCode;
                    return (
                      <Pressable
                        key={cCode}
                        onPress={() => {
                          setBlockCountry(cCode);
                          setBlockGov(null);
                          setBlockCity(null);
                        }}
                        style={[
                          styles.countryChip,
                          {
                            backgroundColor: active ? colors.dangerSoft : colors.card,
                            borderColor: active ? colors.danger : colors.border,
                          },
                        ]}
                      >
                        <AppText
                          size={11.5}
                          weight={active ? 'bold' : 'medium'}
                          color={active ? colors.danger : colors.textSecondary}
                        >
                          {meta.flag} {language === 'ar' ? meta.name.ar : meta.name.en}
                        </AppText>
                      </Pressable>
                    );
                  })}
                </View>

                <LocationCascadePicker
                  countryCode={activeBlockCountry}
                  governorateCode={blockGov}
                  cityCode={blockCity}
                  onChange={handleAddBlockedCity}
                />
              </View>
            ) : null}
          </View>

          {/* Group 4: Photo Reveal Permissions & Blocked Accounts */}
          <AppText size={12} weight="bold" color={colors.textMuted} style={styles.groupLabel}>
            {language === 'ar' ? 'الصلاحيات والحظر' : 'PERMISSIONS & BLOCKED ACCOUNTS'}
          </AppText>

          <View
            style={[
              styles.card,
              Shadows.soft,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <View style={[styles.inline, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
              <Lock size={16} color={colors.brand} />
              <AppText weight="bold" size={14} color={colors.text}>
                {language === 'ar' ? 'طلبات وصلاحيات إظهار صوري' : 'Photo Reveal Permissions'}
              </AppText>
            </View>
            {revealsQuery.isLoading ? (
              <ActivityIndicator color={colors.brand} />
            ) : incomingReveals.length === 0 && approvedViewers.length === 0 ? (
              <AppText size={12.5} color={colors.textMuted}>
                {language === 'ar'
                  ? 'لا توجد طلبات أو صلاحيات كشف صور نشطة حالياً.'
                  : 'No active photo reveal requests or approved viewers.'}
              </AppText>
            ) : (
              <>
                {incomingReveals.map((req) => (
                  <View
                    key={req.id}
                    style={[
                      styles.blockedRow,
                      {
                        borderTopColor: colors.divider,
                        flexDirection: isRTL ? 'row-reverse' : 'row',
                      },
                    ]}
                  >
                    <AppText size={13.5} color={colors.text}>
                      {req.viewer.firstName || (language === 'ar' ? 'عضو' : 'Member')}
                      {req.viewer.age ? ` (${req.viewer.age})` : ''}
                    </AppText>
                    <Pressable
                      disabled={approveRevealMutation.isPending}
                      onPress={() => approveRevealMutation.mutate(req.viewer.userId)}
                    >
                      <AppText size={12} weight="bold" color={colors.like}>
                        {language === 'ar' ? 'موافقة على الإظهار' : 'Approve Reveal'}
                      </AppText>
                    </Pressable>
                  </View>
                ))}
                {approvedViewers.map((perm) => (
                  <View
                    key={perm.id}
                    style={[
                      styles.blockedRow,
                      {
                        borderTopColor: colors.divider,
                        flexDirection: isRTL ? 'row-reverse' : 'row',
                      },
                    ]}
                  >
                    <AppText size={13.5} color={colors.text}>
                      {perm.viewer.firstName || (language === 'ar' ? 'عضو' : 'Member')}{' '}
                      <AppText size={11} color={colors.like}>
                        ({language === 'ar' ? 'مصرّح له' : 'Approved'})
                      </AppText>
                    </AppText>
                    <Pressable
                      disabled={revokeRevealMutation.isPending}
                      onPress={() => revokeRevealMutation.mutate(perm.viewer.userId)}
                    >
                      <AppText size={12} weight="bold" color={colors.danger}>
                        {language === 'ar' ? 'سحب الصلاحية فوراً' : 'Revoke Now'}
                      </AppText>
                    </Pressable>
                  </View>
                ))}
              </>
            )}
          </View>

          <View
            style={[
              styles.card,
              Shadows.soft,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <View style={[styles.inline, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
              <UserX size={16} color={colors.textMuted} />
              <AppText weight="bold" size={14} color={colors.text}>
                {language === 'ar'
                  ? `الحسابات المحظورة (${blockedUsers.length})`
                  : `Blocked Accounts (${blockedUsers.length})`}
              </AppText>
            </View>
            {blockedQuery.isLoading ? (
              <ActivityIndicator color={colors.brand} />
            ) : blockedUsers.length === 0 ? (
              <AppText size={12.5} color={colors.textMuted}>
                {language === 'ar' ? 'لا توجد حسابات محظورة.' : 'No blocked accounts.'}
              </AppText>
            ) : (
              blockedUsers.map((b) => (
                <View
                  key={b.id}
                  style={[
                    styles.blockedRow,
                    {
                      borderTopColor: colors.divider,
                      flexDirection: isRTL ? 'row-reverse' : 'row',
                    },
                  ]}
                >
                  <AppText size={13.5} color={colors.text}>
                    {b.firstName || (language === 'ar' ? 'حساب محظور' : 'Blocked user')}
                  </AppText>
                  <Pressable
                    disabled={unblockMutation.isPending}
                    onPress={() => unblockMutation.mutate(b.id)}
                  >
                    <AppText size={12} color={colors.brand} weight="bold">
                      {language === 'ar' ? 'إلغاء الحظر' : 'Unblock'}
                    </AppText>
                  </Pressable>
                </View>
              ))
            )}
          </View>

          {/* Delete Account */}
          <Pressable
            onPress={() => setDeleteModalOpen(true)}
            style={[
              styles.deleteCard,
              {
                backgroundColor: colors.dangerSoft,
                borderColor: colors.dangerBorder,
                flexDirection: isRTL ? 'row-reverse' : 'row',
              },
            ]}
          >
            <Trash2 size={17} color={colors.danger} />
            <AppText size={13} weight="bold" color={colors.danger} style={{ flex: 1 }}>
              {language === 'ar' ? 'حذف حسابي وجميع بياناتي نهائياً' : 'Delete My Account Permanently'}
            </AppText>
          </Pressable>
        </KeyboardSafeScrollView>
      )}

      {/* Unified Double-Confirmation Deletion Modal */}
      <AppConfirmModal
        visible={deleteModalOpen}
        tone="danger"
        title={language === 'ar' ? 'تأكيد حذف الحساب نهائياً' : 'Confirm Permanent Deletion'}
        description={
          language === 'ar'
            ? 'سيتم حذف ملفك وبياناتك وإبطال جميع الجلسات نهائياً، مع تطبيق فترة تهدئة لمدة 7 أيام قبل إمكانية التسجيل مجدداً.'
            : 'Your profile and sessions will be permanently deleted, and a 7-day re-registration cooldown will apply.'
        }
        requireCheckboxLabel={
          language === 'ar'
            ? 'أفهم أن هذا الإجراء نهائي ولا يمكن التراجع عنه.'
            : 'I understand this action is permanent and cannot be undone.'
        }
        confirmLabel={language === 'ar' ? 'حذف الحساب نهائياً' : 'Delete Permanently'}
        loading={deleting}
        onCancel={() => setDeleteModalOpen(false)}
        onConfirm={() => void handleConfirmDeleteAccount()}
      />
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  centerBox: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
    gap: 14,
  },
  header: {
    paddingTop: 12,
    paddingHorizontal: 16,
    paddingBottom: 10,
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  scroll: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 32,
    gap: 12,
  },
  groupLabel: {
    marginTop: 6,
    paddingHorizontal: 4,
    letterSpacing: 0.4,
  },
  shieldCard: {
    alignItems: 'center',
    gap: 12,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: 14,
  },
  card: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: 15,
    gap: 11,
  },
  toggleRow: {
    alignItems: 'center',
    gap: 11,
    paddingVertical: 4,
  },
  rowIcon: {
    width: 36,
    height: 36,
    borderRadius: 11,
    justifyContent: 'center',
    alignItems: 'center',
  },
  divider: {
    paddingBottom: 12,
    borderBottomWidth: 1,
  },
  inline: {
    alignItems: 'center',
    gap: 6,
  },
  waliInput: {
    height: 44,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 13.5,
  },
  chipsRow: {
    flexWrap: 'wrap',
    gap: 8,
  },
  capChip: {
    flex: 1,
    minWidth: 62,
    paddingVertical: 10,
    borderRadius: RADIUS.md,
    borderWidth: 1.2,
    alignItems: 'center',
  },
  countryChip: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
    borderWidth: 1.2,
  },
  travelStatusCard: {
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: 12,
    gap: 10,
  },
  travelStatusRow: {
    alignItems: 'center',
    gap: 8,
  },
  resetTravelBtn: {
    alignSelf: 'flex-start',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  sectionHeaderRow: {
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  addCityBtn: {
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  blockedCityChip: {
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  blockPickerPanel: {
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: 12,
    gap: 11,
  },
  blockedRow: {
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 10,
    borderTopWidth: 1,
  },
  deleteCard: {
    alignItems: 'center',
    gap: 10,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: 14,
    marginTop: 6,
  },
  modalBackdrop: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalCard: {
    width: '100%',
    maxWidth: 380,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    padding: 20,
    gap: 14,
  },
  modalHeader: {
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  confirmCheckRow: {
    alignItems: 'center',
    gap: 10,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
