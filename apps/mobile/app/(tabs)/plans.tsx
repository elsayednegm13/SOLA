import {
  MANUAL_PAYMENT_STATUS_LOOKUPS,
  PLAN_TIER_LOOKUPS,
  type BillingCycle,
  type CountryCode,
} from '@sola/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  CreditCard,
  Crown,
  ExternalLink,
  Gem,
  Headphones,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  XCircle,
} from 'lucide-react-native';
import React, { useState } from 'react';
import {
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { AppConfirmModal } from '@/components/AppConfirmModal';
import { AppText } from '@/components/AppText';
import { GradientButton } from '@/components/GradientButton';
import { ScreenShell } from '@/components/ScreenShell';
import { PlansSkeleton } from '@/components/Skeleton';
import { tText } from '@/constants/i18n';
import { RADIUS, Shadows } from '@/constants/theme';
import { useAuth } from '@/providers/AuthProvider';
import { useLanguage } from '@/providers/LanguageProvider';
import { useTheme } from '@/providers/ThemeProvider';
import { useToast } from '@/providers/ToastProvider';
import { translateApiError } from '@/services/api-client';
import { BillingApi, type PaymentChannelDto } from '@/services/api/billing.api';
import { QueryKeys } from '@/services/query-keys';

export default function PlansScreen() {
  const queryClient = useQueryClient();
  const { language, isRTL } = useLanguage();
  const { colors, isDark } = useTheme();
  const { isAuthenticated, me } = useAuth();
  const toast = useToast();

  const [cycle, setCycle] = useState<BillingCycle>('six_months');
  const [selectedCountryOverride, setSelectedCountryOverride] = useState<CountryCode | null>(null);
  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [storeManageBanner, setStoreManageBanner] = useState<{
    text: string;
    manageUrl: string;
  } | null>(null);

  const countriesPlansQuery = useQuery({
    queryKey: QueryKeys.countriesPlans,
    queryFn: () => BillingApi.getCountriesPlans(),
    staleTime: 60_000,
  });

  const subscriptionQuery = useQuery({
    queryKey: QueryKeys.subscription,
    queryFn: () => BillingApi.getSubscription(),
    enabled: isAuthenticated,
  });

  const manualTransfersQuery = useQuery({
    queryKey: QueryKeys.manualTransfers,
    queryFn: () => BillingApi.listMyManualTransfers(),
    enabled: isAuthenticated,
  });

  const cancelMutation = useMutation({
    mutationFn: () => BillingApi.cancelSubscription(),
    onSuccess: (res) => {
      setCancelModalOpen(false);
      if (res.managedByStore) {
        const msg = res.message
          ? tText(res.message, language)
          : language === 'ar'
          ? 'يُدار هذا الاشتراك عبر إعدادات حسابك في المتجر.'
          : 'This subscription is managed in your App Store / Google Play account settings.';
        toast.info(msg);
        if (res.manageUrl) {
          setStoreManageBanner({ text: msg, manageUrl: res.manageUrl });
        }
      } else {
        setStoreManageBanner(null);
        toast.success(
          language === 'ar'
            ? 'تم إلغاء الاشتراك بخطوة واحدة بنجاح.'
            : 'Subscription cancelled successfully.'
        );
        void queryClient.invalidateQueries({ queryKey: QueryKeys.subscription });
        void queryClient.invalidateQueries({ queryKey: QueryKeys.me });
      }
    },
    onError: (err) => {
      setCancelModalOpen(false);
      toast.error(translateApiError(err, language));
    },
  });

  const restoreMutation = useMutation({
    mutationFn: () =>
      BillingApi.restoreIap({
        platform: Platform.OS === 'ios' ? 'apple_iap' : 'google_play',
      }),
    onSuccess: (res) => {
      if (res.restored) {
        toast.success(
          language === 'ar'
            ? 'تمت استعادة اشتراكك الفعّال ومزامنته بنجاح'
            : 'Your active subscription has been restored and synced'
        );
      } else {
        toast.info(
          language === 'ar'
            ? 'لا توجد مشتريات سابقة فعّالة مرتبطة بهذا الحساب حالياً.'
            : 'No previous active store purchases found for this account.'
        );
      }
      void queryClient.invalidateQueries({ queryKey: QueryKeys.subscription });
      void queryClient.invalidateQueries({ queryKey: QueryKeys.me });
    },
    onError: (err) => {
      toast.error(translateApiError(err, language));
    },
  });

  const countries = countriesPlansQuery.data?.countries ?? [];
  const desiredCountryCode =
    selectedCountryOverride ?? me?.user.countryCode ?? countries[0]?.countryCode ?? 'QA';
  const currentCountry =
    countries.find((c) => c.countryCode === desiredCountryCode) ?? countries[0] ?? null;
  const countryChannels: PaymentChannelDto[] = currentCountry?.channels ?? [];
  const recentTransfers = (manualTransfersQuery.data?.requests ?? []).slice(0, 3);

  const isFemale = me?.user.gender === 'female';
  const isFreeFemalePrivilege = Boolean(
    subscriptionQuery.data?.isFreeFemalePrivilege ?? me?.entitlements.isFreeFemalePrivilege
  );
  const effectiveTier =
    subscriptionQuery.data?.effectiveTier ?? me?.entitlements.effectiveTier ?? 'free';
  const activeSub = subscriptionQuery.data?.activeSubscription ?? null;
  const Chevron = isRTL ? ChevronLeft : ChevronRight;

  const goldFeatures = [
    { ar: 'مقترحات يومية غير محدودة + فلاتر متقدمة', en: 'Unlimited daily proposals & advanced filters' },
    { ar: '5 إعجابات مميزة (Super Like) أسبوعياً', en: '5 Super Likes per week' },
    { ar: 'تعزيز ظهور (Boost 30 دقيقة) شهرياً', en: '1 Profile Boost (30 min) per month' },
    { ar: 'معرفة من أبدى اهتماماً بالزواج وتقرير التوافق', en: 'See who liked you & compatibility breakdown' },
    { ar: 'وضع السفر + التصفح الخفي + التراجع عن التمرير', en: 'Travel mode, Incognito & Undo last pass' },
  ];

  const diamondExtra = [
    { ar: 'كل مزايا الباقة الذهبية بالكامل', en: 'Everything included in Sola Gold' },
    { ar: '10 إعجابات مميزة (Super Like) أسبوعياً', en: '10 Super Likes per week' },
    { ar: '3 تعزيزات ظهور (Boost 30 دقيقة) شهرياً', en: '3 Profile Boosts (30 min) per month' },
    { ar: 'ترشيح أسبوعي منتقى بـ 3 مطابقات VIP', en: 'Weekly curated shortlist of 3 VIP matches' },
  ];

  const openCheckout = (tier: 'gold' | 'diamond') => {
    if (isFreeFemalePrivilege || !currentCountry) return;
    router.push({
      pathname: '/checkout',
      params: {
        tier,
        cycle: tier === 'diamond' ? 'monthly' : cycle,
        countryCode: currentCountry.countryCode,
      },
    });
  };

  const handleCancelTap = () => {
    setCancelModalOpen(true);
  };

  const getChannelDotColor = (type: PaymentChannelDto['type']) => {
    if (type === 'store_iap') return colors.like;
    if (type === 'online_gateway') return colors.verified;
    return colors.gold;
  };

  return (
    <ScreenShell>
      <View style={[styles.header, { borderBottomColor: colors.divider }]}>
        <AppText weight="bold" size={23} color={colors.text}>
          {language === 'ar' ? 'باقات سولا والمدفوعات' : 'Sola Plans & Billing'}
        </AppText>
        <AppText size={13} color={colors.textSecondary}>
          {language === 'ar'
            ? 'المطابقة والمحادثة الأساسية والتوثيق مجانية دائماً • بلا إعلانات'
            : 'Core matching, chat & verification are always free • Ad-free'}
        </AppText>
      </View>

      {countriesPlansQuery.isLoading ? (
        <PlansSkeleton />
      ) : countriesPlansQuery.isError || !currentCountry ? (
        <View style={styles.centerBox}>
          <AlertCircle size={32} color={colors.danger} />
          <AppText size={14} color={colors.text} align="center">
            {translateApiError(countriesPlansQuery.error, language)}
          </AppText>
          <GradientButton
            title={language === 'ar' ? 'إعادة المحاولة' : 'Retry'}
            variant="primary"
            size="md"
            icon={<RefreshCw size={16} color="#FFFFFF" />}
            onPress={() => void countriesPlansQuery.refetch()}
          />
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
          {storeManageBanner ? (
            <View
              style={[
                styles.statusCard,
                {
                  backgroundColor: colors.verifiedSoft,
                  borderColor: colors.verifiedBorder,
                },
              ]}
            >
              <View style={[styles.inline, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                <CheckCircle2 size={16} color={colors.verified} />
                <AppText size={12.5} color={colors.text} style={{ flex: 1 }}>
                  {storeManageBanner.text}
                </AppText>
              </View>
              <Pressable
                onPress={() => void Linking.openURL(storeManageBanner.manageUrl)}
                style={[styles.manageLink, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}
              >
                <ExternalLink size={13} color={colors.brand} />
                <AppText size={12} weight="bold" color={colors.brand}>
                  {language === 'ar'
                    ? 'فتح إعدادات الاشتراكات بالمتجر'
                    : 'Open Store Subscriptions'}
                </AppText>
              </Pressable>
            </View>
          ) : null}

          {/* Verified Woman Free Forever Banner */}
          {isFemale && (
            <View
              style={[
                styles.womanFreeCard,
                { backgroundColor: colors.goldSoft, borderColor: colors.goldBorder },
              ]}
            >
              <View style={[styles.inline, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                <Crown size={20} color={colors.goldDeep} />
                <AppText weight="bold" size={16} color={colors.text}>
                  {isFreeFemalePrivilege
                    ? language === 'ar'
                      ? 'الباقة الماسية مجاناً دائماً لكِ'
                      : 'Diamond Tier is FREE Forever for You'
                    : language === 'ar'
                    ? 'كل الباقات مجانية لكِ بعد التوثيق'
                    : 'All Tiers Are Free After Verification'}
                </AppText>
              </View>
              <AppText size={13} color={colors.textSecondary}>
                {isFreeFemalePrivilege
                  ? language === 'ar'
                    ? 'حسابك موثّق — تتمتعين بكامل مزايا الذهبية والماسية وحماية الفتيات مجاناً للأبد دون أي دفع.'
                    : 'Verified sister — all Gold, Diamond & Safety privileges are permanently unlocked for free.'
                  : language === 'ar'
                  ? 'وثّقي حسابك بصورة حيّة لفتح الباقة الذهبية والماسية مجاناً فوراً.'
                  : 'Complete quick live selfie verification to unlock Gold & Diamond free forever.'}
              </AppText>
              {!isFreeFemalePrivilege && (
                <GradientButton
                  title={language === 'ar' ? 'توثيق مجاني الآن' : 'Verify Free Now'}
                  variant="emerald"
                  size="sm"
                  onPress={() => router.push('/verify')}
                />
              )}
            </View>
          )}

          {/* Active Paid Subscription */}
          {activeSub && !isFreeFemalePrivilege && (
            <View
              style={[
                styles.activeBanner,
                { backgroundColor: colors.likeSoft, borderColor: colors.likeBorder },
              ]}
            >
              <View style={[styles.rowBetween, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                <View style={[styles.inline, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                  <Sparkles size={17} color={colors.like} />
                  <View>
                    <AppText weight="bold" size={14.5} color={colors.text}>
                      {activeSub.tier === 'diamond'
                        ? language === 'ar'
                          ? 'اشتراكك الحالي: الباقة الماسية'
                          : 'Active: Diamond Tier'
                        : language === 'ar'
                        ? 'اشتراكك الحالي: الباقة الذهبية'
                        : 'Active: Gold Tier'}
                    </AppText>
                    <AppText latin size={11.5} color={colors.textSecondary}>
                      {language === 'ar' ? 'ينتهي في: ' : 'Renews / Ends: '}
                      {new Date(activeSub.endsAt).toLocaleDateString(
                        language === 'ar' ? 'ar-QA' : 'en-US'
                      )}
                    </AppText>
                  </View>
                </View>
                <Pressable
                  disabled={cancelMutation.isPending}
                  onPress={handleCancelTap}
                  style={[
                    styles.cancelTapBtn,
                    {
                      backgroundColor: colors.dangerSoft,
                      borderColor: colors.dangerBorder,
                      flexDirection: isRTL ? 'row-reverse' : 'row',
                    },
                  ]}
                >
                  <XCircle size={14} color={colors.danger} />
                  <AppText size={11.5} weight="bold" color={colors.danger}>
                    {cancelMutation.isPending
                      ? '...'
                      : language === 'ar'
                      ? 'إلغاء'
                      : 'Cancel'}
                  </AppText>
                </Pressable>
              </View>
            </View>
          )}

          {/* Manual Transfer Status */}
          {recentTransfers.length > 0 && (
            <View
              style={[
                styles.transfersCard,
                Shadows.soft,
                { backgroundColor: colors.card, borderColor: colors.goldBorder },
              ]}
            >
              <View style={[styles.inline, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                <Clock size={16} color={colors.goldDeep} />
                <AppText weight="bold" size={14} color={colors.text}>
                  {language === 'ar' ? 'حالة طلبات التحويل اللحظي' : 'Instant Transfer Status'}
                </AppText>
              </View>
              {recentTransfers.map((req) => {
                const statusColor =
                  req.status === 'approved'
                    ? colors.like
                    : req.status === 'pending'
                    ? colors.goldDeep
                    : colors.danger;
                return (
                  <View
                    key={req.id}
                    style={[
                      styles.transferRow,
                      { backgroundColor: colors.surface, borderColor: colors.border },
                    ]}
                  >
                    <View
                      style={[styles.rowBetween, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}
                    >
                      <AppText weight="semibold" size={13} color={colors.text}>
                        {tText(req.channel.name, language)} •{' '}
                        {tText(PLAN_TIER_LOOKUPS[req.tier], language)}
                      </AppText>
                      <AppText size={11.5} weight="bold" color={statusColor}>
                        {tText(MANUAL_PAYMENT_STATUS_LOOKUPS[req.status], language)}
                      </AppText>
                    </View>
                    <AppText latin size={11.5} color={colors.textSecondary}>
                      Ref: {req.referenceNumber} • {req.amount} {req.currencyCode}
                    </AppText>
                    {req.reviewNote ? (
                      <AppText size={11.5} color={colors.goldDeep}>
                        {req.reviewNote}
                      </AppText>
                    ) : null}
                    {req.supportTicket ? (
                      <Pressable
                        onPress={() =>
                          router.push({
                            pathname: '/support/[id]',
                            params: { id: req.supportTicket!.id },
                          })
                        }
                        style={[
                          styles.inline,
                          { flexDirection: isRTL ? 'row-reverse' : 'row', marginTop: 2 },
                        ]}
                      >
                        <Headphones size={13} color={colors.verified} />
                        <AppText size={11.5} weight="bold" color={colors.verified}>
                          {language === 'ar'
                            ? `متابعة التذكرة ${req.supportTicket.ticketNumber}`
                            : `Open Ticket ${req.supportTicket.ticketNumber}`}
                        </AppText>
                      </Pressable>
                    ) : null}
                  </View>
                );
              })}
            </View>
          )}

          {/* Country Pricing Selector */}
          <View style={styles.selectorBlock}>
            <AppText size={12.5} weight="semibold" color={colors.textMuted}>
              {language === 'ar' ? 'التسعير حسب الدولة:' : 'Country pricing:'}
            </AppText>
            <View
              style={[
                styles.countryRow,
                { flexDirection: isRTL ? 'row-reverse' : 'row', flexWrap: 'wrap' },
              ]}
            >
              {countries.map((c) => {
                const active = c.countryCode === currentCountry.countryCode;
                return (
                  <Pressable
                    key={c.countryCode}
                    onPress={() => setSelectedCountryOverride(c.countryCode)}
                    style={[
                      styles.cChip,
                      {
                        backgroundColor: active ? colors.brandSoft : colors.card,
                        borderColor: active ? colors.brand : colors.border,
                        flexDirection: isRTL ? 'row-reverse' : 'row',
                      },
                    ]}
                  >
                    <AppText size={14}>{c.flag}</AppText>
                    <AppText
                      size={12}
                      weight={active ? 'bold' : 'medium'}
                      color={active ? colors.brand : colors.textSecondary}
                    >
                      {tText(c.name, language)}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {/* Billing Cycle Toggle */}
          <View
            style={[
              styles.cycleToggle,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
                flexDirection: isRTL ? 'row-reverse' : 'row',
              },
            ]}
          >
            <Pressable
              onPress={() => setCycle('monthly')}
              style={[
                styles.cycleBtn,
                cycle === 'monthly' && [
                  styles.cycleBtnActive,
                  Shadows.soft,
                  { backgroundColor: colors.card },
                ],
              ]}
            >
              <AppText
                size={13}
                weight={cycle === 'monthly' ? 'bold' : 'medium'}
                color={cycle === 'monthly' ? colors.text : colors.textMuted}
                align="center"
              >
                {language === 'ar' ? 'اشتراك شهري' : 'Monthly'}
              </AppText>
            </Pressable>
            <Pressable
              onPress={() => setCycle('six_months')}
              style={[
                styles.cycleBtn,
                cycle === 'six_months' && [
                  styles.cycleBtnActive,
                  Shadows.soft,
                  { backgroundColor: colors.card },
                ],
              ]}
            >
              <AppText
                size={13}
                weight={cycle === 'six_months' ? 'bold' : 'medium'}
                color={cycle === 'six_months' ? colors.brand : colors.textMuted}
                align="center"
              >
                {language === 'ar' ? '6 أشهر • وفّر 15%' : '6 Months • Save 15%'}
              </AppText>
            </Pressable>
          </View>

          {/* Sola Gold Card (#D4A017) */}
          <View
            style={[
              styles.tierCard,
              Shadows.card,
              { backgroundColor: colors.card, borderColor: colors.goldBorder },
            ]}
          >
            <View
              style={[
                styles.tierHeaderBand,
                { backgroundColor: colors.goldSoft, borderBottomColor: colors.goldBorder },
              ]}
            >
              <View style={[styles.rowBetween, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                <View style={[styles.inline, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                  <Crown size={20} color={colors.gold} />
                  <AppText weight="bold" size={19} color={colors.text}>
                    {language === 'ar' ? 'سولا الذهبية' : 'Sola Gold'}
                  </AppText>
                </View>
                <View style={[styles.popularBadge, { backgroundColor: colors.gold }]}>
                  <AppText size={10.5} weight="bold" color="#111418">
                    {language === 'ar' ? 'الأكثر اختياراً' : 'Most Popular'}
                  </AppText>
                </View>
              </View>

              <View style={[styles.priceRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                <AppText latin weight="bold" size={32} color={colors.goldDeep}>
                  {isFreeFemalePrivilege
                    ? '0'
                    : cycle === 'monthly'
                    ? currentCountry.pricing.goldMonthly
                    : currentCountry.pricing.goldSixMonths}
                </AppText>
                <AppText size={13} color={colors.textSecondary}>
                  {isFreeFemalePrivilege
                    ? language === 'ar'
                      ? 'مجانية للفتيات الموثّقات'
                      : 'Free for verified women'
                    : `${tText(currentCountry.currencySymbol, language)} / ${
                        cycle === 'monthly'
                          ? language === 'ar'
                            ? 'شهرياً'
                            : 'month'
                          : language === 'ar'
                          ? '6 أشهر'
                          : '6 months'
                      }`}
                </AppText>
              </View>
            </View>

            <View style={styles.tierBody}>
              <View style={{ gap: 9 }}>
                {goldFeatures.map((f) => (
                  <View
                    key={f.en}
                    style={[styles.featRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}
                  >
                    <Check size={15} color={colors.goldDeep} strokeWidth={2.6} />
                    <AppText size={13} color={colors.text} style={{ flex: 1 }}>
                      {tText(f, language)}
                    </AppText>
                  </View>
                ))}
              </View>

              {!isFreeFemalePrivilege && (
                <GradientButton
                  title={
                    effectiveTier === 'gold'
                      ? language === 'ar'
                        ? 'مفعّلة لحسابك ✓'
                        : 'Active on your account ✓'
                      : language === 'ar'
                      ? 'اختيار الذهبية والمتابعة'
                      : 'Choose Gold & Continue'
                  }
                  variant="gold"
                  disabled={effectiveTier === 'gold'}
                  onPress={() => openCheckout('gold')}
                />
              )}
            </View>
          </View>

          {/* Sola Diamond Card (#18181B Executive Card) */}
          <View
            style={[
              styles.diamondCard,
              Shadows.card,
              {
                backgroundColor: isDark ? '#1C2128' : '#18181B',
                borderColor: isDark ? '#373F4C' : '#27272A',
              },
            ]}
          >
            <View style={[styles.rowBetween, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
              <View style={[styles.inline, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                <Gem size={20} color="#F4F4F5" />
                <AppText weight="bold" size={19} color="#FFFFFF">
                  {language === 'ar' ? 'سولا الماسية' : 'Sola Diamond'}
                </AppText>
              </View>
              <View style={styles.vipBadge}>
                <AppText latin size={10.5} weight="bold" color="#111418">
                  VIP
                </AppText>
              </View>
            </View>

            <View style={[styles.priceRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
              <AppText latin weight="bold" size={32} color="#FFFFFF">
                {isFreeFemalePrivilege ? '0' : currentCountry.pricing.diamondMonthly}
              </AppText>
              <AppText size={13} color="#A1A1AA">
                {isFreeFemalePrivilege
                  ? language === 'ar'
                    ? 'مجانية للفتيات الموثّقات'
                    : 'Free for verified women'
                  : `${tText(currentCountry.currencySymbol, language)} / ${
                      language === 'ar' ? 'شهرياً' : 'month'
                    }`}
              </AppText>
            </View>

            <View style={{ gap: 9 }}>
              {diamondExtra.map((f) => (
                <View
                  key={f.en}
                  style={[styles.featRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}
                >
                  <Check size={15} color="#00C389" strokeWidth={2.6} />
                  <AppText size={13} color="#F4F4F5" style={{ flex: 1 }}>
                    {tText(f, language)}
                  </AppText>
                </View>
              ))}
            </View>

            {!isFreeFemalePrivilege && (
              <GradientButton
                title={
                  effectiveTier === 'diamond'
                    ? language === 'ar'
                      ? 'مفعّلة لحسابك ✓'
                      : 'Active on your account ✓'
                    : language === 'ar'
                    ? 'اختيار الماسية والمتابعة'
                    : 'Choose Diamond & Continue'
                }
                variant="primary"
                disabled={effectiveTier === 'diamond'}
                onPress={() => openCheckout('diamond')}
              />
            )}
          </View>

          {/* Free Tier Compact Summary */}
          <View
            style={[
              styles.freeCard,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <View style={[styles.rowBetween, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
              <AppText weight="bold" size={16} color={colors.text}>
                {language === 'ar' ? 'الباقة المجانية' : 'Free Tier'}
              </AppText>
              <AppText latin weight="bold" size={17} color={colors.textSecondary}>
                0 {tText(currentCountry.currencySymbol, language)}
              </AppText>
            </View>
            <AppText size={12.5} color={colors.textSecondary}>
              {language === 'ar'
                ? 'التسجيل السريع، التوثيق، 5 مقترحات يومياً، إعجاب مميز واحد أسبوعياً، والمحادثة الأساسية.'
                : 'Quick sign-up, verification, 5 daily matches, 1 weekly Super Like & core chat.'}
            </AppText>
          </View>

          {/* Server-Driven Dynamic Payment Channels */}
          <View
            style={[
              styles.gatewaysBox,
              Shadows.soft,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <View style={[styles.inline, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
              {Platform.OS === 'web' ? (
                <CreditCard size={17} color={colors.brand} />
              ) : (
                <Smartphone size={17} color={colors.brand} />
              )}
              <AppText weight="bold" size={14.5} color={colors.text}>
                {language === 'ar'
                  ? `قنوات الدفع المتاحة في ${tText(currentCountry.name, language)}`
                  : `Available Payment Channels (${tText(currentCountry.name, language)})`}
              </AppText>
            </View>

            {countryChannels.length > 0 ? (
              <View style={[styles.gatewayChips, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                {countryChannels.map((ch) => (
                  <View
                    key={ch.id}
                    style={[
                      styles.gatewayChip,
                      {
                        backgroundColor: colors.surface,
                        borderColor: colors.border,
                        flexDirection: isRTL ? 'row-reverse' : 'row',
                      },
                    ]}
                  >
                    <View
                      style={[styles.gwDot, { backgroundColor: getChannelDotColor(ch.type) }]}
                    />
                    <AppText size={11.5} weight="semibold" color={colors.text}>
                      {tText(ch.name, language)}
                    </AppText>
                  </View>
                ))}
              </View>
            ) : (
              <AppText size={12.5} color={colors.textSecondary}>
                {language === 'ar'
                  ? 'يمكنك التواصل مع فريق الدعم الفني لمساعدتك في التفعيل المناسب لبلدك.'
                  : 'Contact Sola Support for assistance activating your subscription.'}
              </AppText>
            )}

            <View style={[styles.safetyFoot, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
              <ShieldCheck size={14} color={colors.like} />
              <AppText size={11.5} color={colors.textMuted} style={{ flex: 1 }}>
                {language === 'ar'
                  ? 'الاشتراك لا يغيّر قواعد الأمان أبداً • إلغاء سهل • بلا إعلانات.'
                  : 'Subscriptions never bypass safety rules • Easy cancel • Zero ads.'}
              </AppText>
            </View>
          </View>

          {/* Customer Support Help Card */}
          <Pressable
            onPress={() => router.push('/support')}
            style={[
              styles.supportCard,
              Shadows.soft,
              {
                backgroundColor: colors.card,
                borderColor: colors.border,
                flexDirection: isRTL ? 'row-reverse' : 'row',
              },
            ]}
          >
            <View style={[styles.supportIconBox, { backgroundColor: colors.brandSoft }]}>
              <Headphones size={19} color={colors.brand} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <AppText weight="bold" size={13.5} color={colors.text}>
                {language === 'ar'
                  ? 'هل تحتاج مساعدة في الاشتراك أو واجهت مشكلة؟'
                  : 'Need help with billing or activation?'}
              </AppText>
              <AppText size={12} color={colors.textSecondary}>
                {language === 'ar'
                  ? 'تواصل مع الدعم الفني للمتابعة والتفعيل اللحظي'
                  : 'Contact Sola Support for quick help & activation'}
              </AppText>
            </View>
            <Chevron size={18} color={colors.textMuted} />
          </Pressable>

          {/* Restore Purchases */}
          <View
            style={[
              styles.noteFoot,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <AppText size={11.5} color={colors.textMuted} align="center">
              {language === 'ar'
                ? 'تُحدَّث الأسعار وقنوات الدفع حسب الدولة مباشرة من خوادم سولا بدون إعلانات.'
                : 'Country pricing & payment channels are fetched live from Sola servers, 100% ad-free.'}
            </AppText>
            {!isFreeFemalePrivilege && Platform.OS !== 'web' && (
              <Pressable
                disabled={restoreMutation.isPending}
                onPress={() => restoreMutation.mutate()}
                style={{ marginTop: 8, alignItems: 'center' }}
              >
                <AppText size={12.5} weight="bold" color={colors.brand}>
                  {restoreMutation.isPending
                    ? language === 'ar'
                      ? 'جاري استعادة المشتريات...'
                      : 'Restoring purchases...'
                    : language === 'ar'
                    ? 'استعادة المشتريات السابقة'
                    : 'Restore Purchases'}
                </AppText>
              </Pressable>
            )}
          </View>
        </ScrollView>
      )}

      <AppConfirmModal
        visible={cancelModalOpen}
        tone="warning"
        title={language === 'ar' ? 'إلغاء الاشتراك؟' : 'Cancel Subscription?'}
        description={
          language === 'ar'
            ? 'يمكنك إلغاء اشتراكك في أي وقت وتبقى ميزاتك الأساسية والمحادثة مجانية دائماً.'
            : 'You can cancel anytime. Core matching and protected chat remain free forever.'
        }
        confirmLabel={language === 'ar' ? 'تأكيد الإلغاء' : 'Confirm Cancel'}
        loading={cancelMutation.isPending}
        onCancel={() => setCancelModalOpen(false)}
        onConfirm={() => cancelMutation.mutate()}
      />
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  header: {
    paddingTop: 14,
    paddingHorizontal: 18,
    paddingBottom: 12,
    gap: 3,
    borderBottomWidth: 1,
  },
  centerBox: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
    gap: 14,
  },
  scroll: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 112,
    gap: 14,
  },
  inline: {
    alignItems: 'center',
    gap: 7,
  },
  rowBetween: {
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  statusCard: {
    borderWidth: 1,
    borderRadius: RADIUS.md,
    padding: 12,
    gap: 8,
  },
  manageLink: {
    alignItems: 'center',
    gap: 6,
  },
  womanFreeCard: {
    borderRadius: RADIUS.lg,
    borderWidth: 1.2,
    padding: 15,
    gap: 10,
  },
  activeBanner: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: 14,
  },
  cancelTapBtn: {
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  transfersCard: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: 14,
    gap: 10,
  },
  transferRow: {
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: 11,
    gap: 4,
  },
  selectorBlock: {
    gap: 8,
  },
  countryRow: {
    gap: 7,
  },
  cChip: {
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
    borderWidth: 1.2,
  },
  cycleToggle: {
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    padding: 4,
    gap: 4,
  },
  cycleBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: RADIUS.pill,
  },
  cycleBtnActive: {},
  tierCard: {
    borderRadius: RADIUS.xl,
    borderWidth: 1.5,
    overflow: 'hidden',
  },
  tierHeaderBand: {
    padding: 16,
    gap: 10,
    borderBottomWidth: 1,
  },
  tierBody: {
    padding: 16,
    gap: 14,
  },
  popularBadge: {
    borderRadius: RADIUS.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  priceRow: {
    alignItems: 'baseline',
    gap: 7,
  },
  featRow: {
    alignItems: 'center',
    gap: 9,
  },
  diamondCard: {
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    padding: 18,
    gap: 14,
  },
  vipBadge: {
    backgroundColor: '#F4F4F5',
    borderRadius: RADIUS.pill,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  freeCard: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: 14,
    gap: 6,
  },
  gatewaysBox: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: 15,
    gap: 11,
  },
  gatewayChips: {
    flexWrap: 'wrap',
    gap: 7,
  },
  gatewayChip: {
    alignItems: 'center',
    gap: 6,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  gwDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  safetyFoot: {
    alignItems: 'center',
    gap: 7,
    paddingTop: 4,
  },
  supportCard: {
    alignItems: 'center',
    gap: 12,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: 14,
  },
  supportIconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  noteFoot: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: 14,
  },
});
