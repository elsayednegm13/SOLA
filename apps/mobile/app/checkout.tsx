import {
  PAYMENT_CHANNEL_TYPE_LOOKUPS,
  type BillingCycle,
  type CountryCode,
} from '@sola/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Crown,
  ExternalLink,
  Gem,
  Headphones,
  ImagePlus,
  Landmark,
  Lock,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  X,
  Zap,
} from 'lucide-react-native';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StyleSheet,
  Switch,
  TextInput,
  View,
} from 'react-native';
import { AppText } from '@/components/AppText';
import { GradientButton } from '@/components/GradientButton';
import { KeyboardSafeScrollView } from '@/components/KeyboardSafeView';
import { ScreenShell } from '@/components/ScreenShell';
import { tText } from '@/constants/i18n';
import { Fonts, RADIUS, Shadows } from '@/constants/theme';
import { useAuth } from '@/providers/AuthProvider';
import { useLanguage } from '@/providers/LanguageProvider';
import { useTheme } from '@/providers/ThemeProvider';
import { useToast } from '@/providers/ToastProvider';
import { translateApiError } from '@/services/api-client';
import {
  BillingApi,
  type CouponValidationResponse,
  type PaymentChannelDto,
  type SubmitManualTransferResponse,
  type VerifyIapResponse,
  type WebCheckoutSessionResponse,
} from '@/services/api/billing.api';
import { QueryKeys } from '@/services/query-keys';

export default function CheckoutScreen() {
  const params = useLocalSearchParams<{
    tier?: string;
    cycle?: string;
    countryCode?: string;
  }>();

  const queryClient = useQueryClient();
  const { language, isRTL } = useLanguage();
  const { colors } = useTheme();
  const { isAuthenticated, me } = useAuth();
  const toast = useToast();
  const copiedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copiedTimerRef.current) {
        clearTimeout(copiedTimerRef.current);
      }
    };
  }, []);

  const tier: 'gold' | 'diamond' = params.tier === 'diamond' ? 'diamond' : 'gold';
  const initialCycle: BillingCycle =
    tier === 'diamond' ? 'monthly' : params.cycle === 'monthly' ? 'monthly' : 'six_months';

  const [cycle, setCycle] = useState<BillingCycle>(initialCycle);
  const [countryOverride, setCountryOverride] = useState<CountryCode | null>(
    (params.countryCode as CountryCode | undefined) ?? null
  );
  const [selectedChannelId, setSelectedChannelId] = useState<string | null>(null);

  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<CouponValidationResponse | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [referenceNumber, setReferenceNumber] = useState('');
  const [senderNote, setSenderNote] = useState('');
  const [openSupportTicket, setOpenSupportTicket] = useState(true);
  const [receiptFile, setReceiptFile] = useState<{
    uri: string;
    filename: string;
    mimeType: string;
  } | null>(null);
  const [copiedId, setCopiedId] = useState(false);

  const [iapVerified, setIapVerified] = useState<VerifyIapResponse | null>(null);
  const [webSession, setWebSession] = useState<WebCheckoutSessionResponse | null>(null);
  const [manualSubmitted, setManualSubmitted] = useState<SubmitManualTransferResponse | null>(null);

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

  const countries = countriesPlansQuery.data?.countries ?? [];
  const desiredCountry =
    countryOverride ?? me?.user.countryCode ?? countries[0]?.countryCode ?? 'QA';
  const currentCountry =
    countries.find((c) => c.countryCode === desiredCountry) ?? countries[0] ?? null;

  // 100% server-driven dynamic channels (filtered by platform & play_store_review_safe_mode)
  const channels: PaymentChannelDto[] = useMemo(
    () => currentCountry?.channels ?? [],
    [currentCountry?.channels]
  );

  const activeChannel = useMemo(() => {
    if (channels.length === 0) return null;
    return channels.find((c) => c.id === selectedChannelId) ?? channels[0];
  }, [channels, selectedChannelId]);

  const nativePlatform: 'apple_iap' | 'google_play' =
    Platform.OS === 'ios' ? 'apple_iap' : 'google_play';

  const activeStoreProductId = useMemo(() => {
    if (!currentCountry) return null;
    const products =
      nativePlatform === 'apple_iap'
        ? currentCountry.storeProducts.apple
        : currentCountry.storeProducts.google;
    if (tier === 'diamond') return products.diamondMonthly;
    return cycle === 'six_months' ? products.goldSixMonths : products.goldMonthly;
  }, [currentCountry, nativePlatform, tier, cycle]);

  const basePrice = currentCountry
    ? tier === 'diamond'
      ? currentCountry.pricing.diamondMonthly
      : cycle === 'six_months'
      ? currentCountry.pricing.goldSixMonths
      : currentCountry.pricing.goldMonthly
    : 0;

  const discountAmount = appliedCoupon?.valid ? appliedCoupon.discountAmount : 0;
  const finalTotal = appliedCoupon?.valid ? appliedCoupon.finalPrice : basePrice;

  const validateCouponMutation = useMutation({
    mutationFn: () => {
      if (!currentCountry) throw new Error('Country not selected');
      return BillingApi.validateCoupon({
        code: couponInput.trim(),
        countryCode: currentCountry.countryCode,
        tier,
        billingCycle: cycle,
      });
    },
    onSuccess: (res) => {
      if (res.valid) {
        setAppliedCoupon(res);
        setErrorMsg(null);
        toast.success(
          language === 'ar'
            ? `تم تطبيق كود الخصم (${res.code}) بنسبة ${res.discountPercent}% بنجاح`
            : `Promo code (${res.code}) applied — ${res.discountPercent}% off`
        );
      } else {
        setAppliedCoupon(null);
        const msg =
          language === 'ar'
            ? 'كود الخصم غير صالح أو منتهي الصلاحية.'
            : 'Promo code is invalid or expired.';
        setErrorMsg(msg);
        toast.error(msg);
      }
    },
    onError: (err) => {
      setAppliedCoupon(null);
      const msg = translateApiError(err, language);
      setErrorMsg(msg);
      toast.error(msg);
    },
  });

  const verifyIapMutation = useMutation({
    mutationFn: (receiptOrToken: string) => {
      if (!currentCountry || !activeStoreProductId) {
        throw new Error(
          language === 'ar'
            ? 'معرّف منتج المتجر غير مهيّأ لهذه الدولة حالياً.'
            : 'Store product ID is not configured for this country yet.'
        );
      }
      return BillingApi.verifyIap({
        platform: nativePlatform,
        receiptOrToken,
        productId: activeStoreProductId,
        countryCode: currentCountry.countryCode,
      });
    },
    onSuccess: (res) => {
      setErrorMsg(null);
      setIapVerified(res);
      void queryClient.invalidateQueries({ queryKey: QueryKeys.subscription });
      void queryClient.invalidateQueries({ queryKey: QueryKeys.me });
    },
    onError: (err) => {
      const msg = translateApiError(err, language);
      setErrorMsg(msg);
      toast.error(msg);
    },
  });

  const webSessionMutation = useMutation({
    mutationFn: () => {
      if (!currentCountry || !activeChannel || activeChannel.type !== 'online_gateway') {
        throw new Error(
          language === 'ar'
            ? 'يرجى اختيار بوابة دفع إلكترونية متاحة أولاً.'
            : 'Please select an enabled online payment gateway first.'
        );
      }
      return BillingApi.createWebCheckoutSession({
        countryCode: currentCountry.countryCode,
        tier,
        billingCycle: cycle,
        channelCode: activeChannel.code,
        ...(appliedCoupon?.valid ? { promoCode: appliedCoupon.code } : {}),
      });
    },
    onSuccess: async (session) => {
      setErrorMsg(null);
      setWebSession(session);
      try {
        await WebBrowser.openBrowserAsync(session.checkoutUrl);
      } catch {
        // Hosted checkout session card remains visible
      }
      void queryClient.invalidateQueries({ queryKey: QueryKeys.subscription });
      void queryClient.invalidateQueries({ queryKey: QueryKeys.me });
    },
    onError: (err) => {
      const msg = translateApiError(err, language);
      setErrorMsg(msg);
      toast.error(msg);
    },
  });

  const manualTransferMutation = useMutation({
    mutationFn: () => {
      if (!activeChannel || activeChannel.type !== 'manual_transfer') {
        throw new Error(
          language === 'ar'
            ? 'يرجى اختيار قناة تحويل لحظي صالحة.'
            : 'Select a manual transfer channel.'
        );
      }
      if (activeChannel.requiresReference && referenceNumber.trim().length < 3) {
        throw new Error(
          language === 'ar'
            ? 'يرجى إدخال رقم العملية المرجعي الصحيح (3 أحرف فأكثر).'
            : 'Please enter a valid transfer reference number (at least 3 characters).'
        );
      }
      if (activeChannel.requiresReceipt && !receiptFile) {
        throw new Error(
          language === 'ar'
            ? 'يرجى إرفاق صورة إيصال التحويل قبل الإرسال.'
            : 'Please attach a screenshot of your transfer receipt.'
        );
      }
      return BillingApi.submitManualTransfer({
        channelId: activeChannel.id,
        tier,
        billingCycle: cycle,
        referenceNumber: referenceNumber.trim(),
        ...(appliedCoupon?.valid ? { promoCode: appliedCoupon.code } : {}),
        ...(senderNote.trim() ? { senderNote: senderNote.trim() } : {}),
        openSupportTicket,
        receiptImage: receiptFile,
      });
    },
    onSuccess: (res) => {
      setErrorMsg(null);
      setManualSubmitted(res);
      void queryClient.invalidateQueries({ queryKey: QueryKeys.manualTransfers });
      void queryClient.invalidateQueries({ queryKey: QueryKeys.supportTickets });
    },
    onError: (err) => {
      const msg = translateApiError(err, language);
      setErrorMsg(msg);
      toast.error(msg);
    },
  });

  const handleCopyAccount = async (value: string) => {
    try {
      await Clipboard.setStringAsync(value);
      setCopiedId(true);
      if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
      copiedTimerRef.current = setTimeout(() => setCopiedId(false), 2200);
      toast.success(
        language === 'ar'
          ? 'تم نسخ بيانات الحساب بنجاح'
          : 'Account details copied to clipboard'
      );
    } catch {
      toast.error(
        language === 'ar'
          ? 'تعذّر نسخ بيانات الحساب.'
          : 'Could not copy account details.'
      );
    }
  };

  const handlePickReceipt = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: false,
        quality: 0.85,
      });
      if (!result.canceled && result.assets[0]) {
        const asset = result.assets[0];
        setReceiptFile({
          uri: asset.uri,
          filename: asset.fileName || `receipt_${Date.now()}.jpg`,
          mimeType: asset.mimeType || 'image/jpeg',
        });
        setErrorMsg(null);
        toast.success(
          language === 'ar'
            ? 'تم إرفاق صورة إيصال التحويل'
            : 'Transfer receipt image attached'
        );
      }
    } catch {
      const msg =
        language === 'ar'
          ? 'تعذّر فتح معرض الصور لاختيار الإيصال.'
          : 'Could not open image library.';
      setErrorMsg(msg);
      toast.error(msg);
    }
  };

  const renderChannelIcon = (ch: PaymentChannelDto) => {
    const props = { size: 19, color: '#FFFFFF' };
    if (ch.type === 'store_iap') return <Smartphone {...props} />;
    if (ch.type === 'manual_transfer') {
      if (ch.provider === 'instapay' || ch.provider === 'cliq') return <Zap {...props} />;
      if (ch.provider === 'vodafone_cash' || ch.provider === 'stc_pay')
        return <Smartphone {...props} />;
      return <Landmark {...props} />;
    }
    return <CreditCard {...props} />;
  };

  const getChannelAccent = (ch: PaymentChannelDto) => {
    if (ch.type === 'store_iap') return colors.like;
    if (ch.type === 'manual_transfer') return colors.gold;
    return colors.verified;
  };

  const isFreeFemalePrivilege = Boolean(
    subscriptionQuery.data?.isFreeFemalePrivilege ?? me?.entitlements.isFreeFemalePrivilege
  );

  if (isFreeFemalePrivilege) {
    return (
      <ScreenShell edges={['top', 'bottom']}>
        <View style={styles.successWrap}>
          <View style={[styles.successCircle, { backgroundColor: colors.like }]}>
            <Crown size={42} color="#FFFFFF" />
          </View>
          <AppText weight="bold" size={23} align="center" color={colors.text}>
            {language === 'ar'
              ? 'جميع المزايا مجانية ومفعّلة لكِ دائماً'
              : 'All Privileges Are Free For You'}
          </AppText>
          <AppText size={14} color={colors.textSecondary} align="center">
            {language === 'ar'
              ? 'بصفتك فتاة موثّقة في سولا، الباقة الذهبية والماسية مفعّلتان لكِ مجاناً بالكامل ولا يلزم أي دفع.'
              : 'As a verified sister on Sola, Gold & Diamond privileges are permanently unlocked — no payment is required.'}
          </AppText>
          <GradientButton
            title={language === 'ar' ? 'العودة للتطبيق' : 'Back to Sola'}
            variant="emerald"
            onPress={() => router.back()}
          />
        </View>
      </ScreenShell>
    );
  }

  if (iapVerified) {
    return (
      <ScreenShell edges={['top', 'bottom']}>
        <View style={styles.successWrap}>
          <View style={[styles.successCircle, { backgroundColor: colors.like }]}>
            <CheckCircle2 size={44} color="#FFFFFF" />
          </View>
          <AppText weight="bold" size={24} align="center" color={colors.text}>
            {language === 'ar' ? 'تم تفعيل الباقة بنجاح!' : 'Subscription Activated!'}
          </AppText>
          <AppText size={14} color={colors.textSecondary} align="center">
            {language === 'ar'
              ? 'تم التحقق من إيصال المتجر وتفعيل مزايا الباقة على حسابك.'
              : 'Your store receipt was verified and your tier privileges are now live.'}
          </AppText>
          <GradientButton
            title={language === 'ar' ? 'العودة لاستكشاف المقترحات' : 'Back to Daily Matches'}
            variant="primary"
            onPress={() => router.replace('/(tabs)')}
          />
        </View>
      </ScreenShell>
    );
  }

  if (manualSubmitted) {
    return (
      <ScreenShell edges={['top', 'bottom']}>
        <View style={styles.successWrap}>
          <View style={[styles.successCircle, { backgroundColor: colors.like }]}>
            <CheckCircle2 size={44} color="#FFFFFF" />
          </View>
          <AppText weight="bold" size={23} align="center" color={colors.text}>
            {language === 'ar' ? 'تم استلام طلب التحويل بنجاح!' : 'Transfer Request Received!'}
          </AppText>
          <AppText size={13.5} color={colors.textSecondary} align="center">
            {language === 'ar'
              ? 'سيقوم الفريق المالي بمراجعة الإيصال وتفعيل باقتك لحظياً، وستتفعّل المزايا تلقائياً في حسابك فور الاعتماد.'
              : 'Our billing team will verify your receipt and activate your plan instantly — features will unlock automatically.'}
          </AppText>

          <View
            style={[
              styles.receiptCard,
              Shadows.soft,
              { backgroundColor: colors.card, borderColor: colors.likeBorder },
            ]}
          >
            <View style={[styles.receiptRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
              <AppText size={12.5} color={colors.textMuted}>
                {language === 'ar' ? 'القناة' : 'Channel'}
              </AppText>
              <AppText size={13} weight="bold" color={colors.text}>
                {tText(manualSubmitted.channelName, language)}
              </AppText>
            </View>
            <View style={[styles.receiptRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
              <AppText size={12.5} color={colors.textMuted}>
                {language === 'ar' ? 'رقم العملية' : 'Reference'}
              </AppText>
              <AppText latin size={13} weight="bold" color={colors.brand}>
                {manualSubmitted.referenceNumber}
              </AppText>
            </View>
            <View style={[styles.receiptRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
              <AppText size={12.5} color={colors.textMuted}>
                {language === 'ar' ? 'المبلغ' : 'Amount'}
              </AppText>
              <AppText latin size={13} weight="bold" color={colors.like}>
                {manualSubmitted.amount} {manualSubmitted.currencyCode}
              </AppText>
            </View>
          </View>

          <View style={{ width: '100%', gap: 10 }}>
            {manualSubmitted.supportTicket ? (
              <GradientButton
                title={
                  language === 'ar'
                    ? `متابعة التفعيل عبر التذكرة (${manualSubmitted.supportTicket.ticketNumber})`
                    : `Track Activation in Ticket (${manualSubmitted.supportTicket.ticketNumber})`
                }
                variant="primary"
                icon={<Headphones size={16} color="#FFFFFF" />}
                onPress={() =>
                  router.replace({
                    pathname: '/support/[id]',
                    params: { id: manualSubmitted.supportTicket!.id },
                  })
                }
              />
            ) : null}
            <GradientButton
              title={language === 'ar' ? 'العودة إلى صفحة الباقات' : 'Back to Plans'}
              variant="secondary"
              onPress={() => router.replace('/(tabs)/plans')}
            />
          </View>
        </View>
      </ScreenShell>
    );
  }

  return (
    <ScreenShell edges={['top', 'bottom']}>
      {/* Header */}
      <View
        style={[
          styles.header,
          { borderBottomColor: colors.divider, flexDirection: isRTL ? 'row-reverse' : 'row' },
        ]}
      >
        <View style={[styles.inline, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
          <Lock size={17} color={colors.like} />
          <AppText weight="bold" size={18} color={colors.text}>
            {language === 'ar' ? 'إتمام الاشتراك الآمن' : 'Secure Subscription'}
          </AppText>
        </View>
        <Pressable
          onPress={() => router.back()}
          style={[styles.closeBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
        >
          <X size={19} color={colors.text} />
        </Pressable>
      </View>

      {countriesPlansQuery.isLoading ? (
        <View style={styles.successWrap}>
          <ActivityIndicator size="large" color={colors.brand} />
        </View>
      ) : countriesPlansQuery.isError || !currentCountry ? (
        <View style={styles.successWrap}>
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
        <KeyboardSafeScrollView
          contentContainerStyle={styles.scroll}
          showsVerticalScrollIndicator={false}
          footer={
            activeChannel ? (
              <View
                style={[
                  styles.footer,
                  { backgroundColor: colors.bg, borderTopColor: colors.divider },
                ]}
              >
                {activeChannel.type === 'manual_transfer' ? (
                  <GradientButton
                    title={
                      language === 'ar'
                        ? `إرسال طلب التحويل (${finalTotal} ${tText(currentCountry.currencySymbol, language)})`
                        : `Submit Transfer (${finalTotal} ${currentCountry.currencyCode})`
                    }
                    variant={tier === 'diamond' ? 'diamond' : 'primary'}
                    loading={manualTransferMutation.isPending}
                    icon={<CheckCircle2 size={16} color="#FFFFFF" />}
                    onPress={() => manualTransferMutation.mutate()}
                  />
                ) : activeChannel.type === 'online_gateway' ? (
                  <GradientButton
                    title={
                      language === 'ar'
                        ? `المتابعة لبوابة الدفع (${finalTotal} ${tText(currentCountry.currencySymbol, language)})`
                        : `Continue to Checkout (${finalTotal} ${currentCountry.currencyCode})`
                    }
                    variant={tier === 'diamond' ? 'diamond' : 'primary'}
                    loading={webSessionMutation.isPending}
                    icon={<Lock size={16} color="#FFFFFF" />}
                    onPress={() => webSessionMutation.mutate()}
                  />
                ) : (
                  <GradientButton
                    title={
                      activeChannel.provider === 'apple_iap'
                        ? language === 'ar'
                          ? `الاشتراك عبر App Store (${finalTotal} ${tText(currentCountry.currencySymbol, language)})`
                          : `Subscribe via App Store (${finalTotal} ${currentCountry.currencyCode})`
                        : language === 'ar'
                        ? `الاشتراك عبر Google Play (${finalTotal} ${tText(currentCountry.currencySymbol, language)})`
                        : `Subscribe via Google Play (${finalTotal} ${currentCountry.currencyCode})`
                    }
                    variant={tier === 'diamond' ? 'diamond' : 'primary'}
                    loading={verifyIapMutation.isPending}
                    icon={<Lock size={16} color="#FFFFFF" />}
                    onPress={() => {
                      const msg =
                        activeChannel.provider === 'apple_iap'
                          ? language === 'ar'
                            ? 'يتطلب الشراء الحي عبر Apple StoreKit 2 نسخة EAS Production/TestFlight مرتبطة بحساب App Store Connect.'
                            : 'Live Apple StoreKit 2 purchase requires an EAS Production/TestFlight build linked to App Store Connect.'
                          : language === 'ar'
                          ? 'يتطلب الشراء الحي عبر Google Play Billing نسخة EAS Production/Internal Track مرتبطة بحساب Google Play Console.'
                          : 'Live Google Play Billing purchase requires an EAS Production/Internal Track build linked to Google Play Console.';
                      setErrorMsg(msg);
                      toast.warning(msg);
                    }}
                  />
                )}
              </View>
            ) : null
          }
        >
              {/* Plan Summary Card */}
              <View
                style={[
                  styles.summaryCard,
                  Shadows.soft,
                  {
                    backgroundColor: tier === 'diamond' ? colors.surface : colors.goldSoft,
                    borderColor: tier === 'diamond' ? colors.borderStrong : colors.goldBorder,
                  },
                ]}
              >
                <View style={[styles.rowBetween, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                  <View style={[styles.inline, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                    {tier === 'diamond' ? (
                      <Gem size={21} color={colors.diamond} />
                    ) : (
                      <Crown size={21} color={colors.goldDeep} />
                    )}
                    <AppText weight="bold" size={18} color={colors.text}>
                      {tier === 'diamond'
                        ? language === 'ar'
                          ? 'سولا الماسية'
                          : 'Sola Diamond'
                        : language === 'ar'
                        ? 'سولا الذهبية'
                        : 'Sola Gold'}
                    </AppText>
                  </View>
                  <AppText
                    latin
                    weight="bold"
                    size={22}
                    color={tier === 'diamond' ? colors.text : colors.goldDeep}
                  >
                    {finalTotal} {tText(currentCountry.currencySymbol, language)}
                  </AppText>
                </View>

                {tier === 'gold' && (
                  <View style={[styles.miniCycle, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                    <Pressable
                      onPress={() => {
                        setCycle('monthly');
                        setAppliedCoupon(null);
                      }}
                      style={[
                        styles.miniBtn,
                        {
                          backgroundColor: cycle === 'monthly' ? colors.card : 'transparent',
                          borderColor: cycle === 'monthly' ? colors.brand : colors.border,
                        },
                      ]}
                    >
                      <AppText
                        size={12}
                        weight="bold"
                        color={cycle === 'monthly' ? colors.brand : colors.textSecondary}
                      >
                        {language === 'ar'
                          ? `شهري (${currentCountry.pricing.goldMonthly})`
                          : `Monthly (${currentCountry.pricing.goldMonthly})`}
                      </AppText>
                    </Pressable>
                    <Pressable
                      onPress={() => {
                        setCycle('six_months');
                        setAppliedCoupon(null);
                      }}
                      style={[
                        styles.miniBtn,
                        {
                          backgroundColor: cycle === 'six_months' ? colors.card : 'transparent',
                          borderColor: cycle === 'six_months' ? colors.brand : colors.border,
                        },
                      ]}
                    >
                      <AppText
                        size={12}
                        weight="bold"
                        color={cycle === 'six_months' ? colors.brand : colors.textSecondary}
                      >
                        {language === 'ar'
                          ? `6 أشهر (${currentCountry.pricing.goldSixMonths})`
                          : `6 Mo (${currentCountry.pricing.goldSixMonths})`}
                      </AppText>
                    </Pressable>
                  </View>
                )}

                {appliedCoupon?.valid && discountAmount > 0 && (
                  <View
                    style={[styles.rowBetween, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}
                  >
                    <AppText size={12} color={colors.like} weight="semibold">
                      {language === 'ar'
                        ? `تم تطبيق خصم ${appliedCoupon.discountPercent}% (${appliedCoupon.code})`
                        : `${appliedCoupon.discountPercent}% discount applied (${appliedCoupon.code})`}
                    </AppText>
                    <AppText latin size={12} color={colors.like} weight="bold">
                      -{discountAmount} {currentCountry.currencyCode}
                    </AppText>
                  </View>
                )}
              </View>

              {/* Country Selector */}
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
                      onPress={() => {
                        setCountryOverride(c.countryCode);
                        setSelectedChannelId(null);
                        setAppliedCoupon(null);
                        setWebSession(null);
                        setErrorMsg(null);
                      }}
                      style={[
                        styles.cPill,
                        {
                          backgroundColor: active ? colors.brandSoft : colors.card,
                          borderColor: active ? colors.brand : colors.border,
                          flexDirection: isRTL ? 'row-reverse' : 'row',
                        },
                      ]}
                    >
                      <AppText size={14}>{c.flag}</AppText>
                      <AppText
                        size={11.5}
                        weight={active ? 'bold' : 'medium'}
                        color={active ? colors.brand : colors.textSecondary}
                      >
                        {tText(c.name, language)} ({c.currencyCode})
                      </AppText>
                    </Pressable>
                  );
                })}
              </View>

              {/* Server-Driven Channels */}
              {channels.length === 0 ? (
                <View
                  style={[
                    styles.emptyChannelsCard,
                    { backgroundColor: colors.card, borderColor: colors.border },
                  ]}
                >
                  <Headphones size={28} color={colors.brand} />
                  <AppText weight="bold" size={15} color={colors.text} align="center">
                    {language === 'ar'
                      ? 'لا توجد قنوات دفع متاحة حالياً لهذه الدولة على هذه المنصة'
                      : 'No payment channels are currently enabled for this country on this platform'}
                  </AppText>
                  <AppText size={12.5} color={colors.textSecondary} align="center">
                    {language === 'ar'
                      ? 'تواصل مع خدمة عملاء سولا وسنساعدك في تفعيل باقتك فوراً.'
                      : 'Reach out to Sola Support and we will help activate your subscription.'}
                  </AppText>
                  <GradientButton
                    title={language === 'ar' ? 'التواصل مع الدعم الفني' : 'Contact Support'}
                    variant="primary"
                    size="md"
                    onPress={() => router.push('/support')}
                  />
                </View>
              ) : (
                <>
                  <View style={{ gap: 9 }}>
                    <AppText weight="bold" size={15} color={colors.text}>
                      {language === 'ar'
                        ? `اختر وسيلة الدفع في ${tText(currentCountry.name, language)}`
                        : `Choose Payment Method (${tText(currentCountry.name, language)})`}
                    </AppText>

                    {channels.map((ch) => {
                      const active = activeChannel?.id === ch.id;
                      const subtitleText =
                        language === 'ar'
                          ? ch.subtitle.ar || ch.subtitle.en
                          : ch.subtitle.en || ch.subtitle.ar;
                      return (
                        <Pressable
                          key={ch.id}
                          onPress={() => {
                            setSelectedChannelId(ch.id);
                            setWebSession(null);
                            setErrorMsg(null);
                          }}
                          style={[
                            styles.gwCard,
                            Shadows.soft,
                            {
                              backgroundColor: active ? colors.brandSoft : colors.card,
                              borderColor: active ? colors.brand : colors.border,
                              flexDirection: isRTL ? 'row-reverse' : 'row',
                            },
                          ]}
                        >
                          <View
                            style={[styles.gwIcon, { backgroundColor: getChannelAccent(ch) }]}
                          >
                            {renderChannelIcon(ch)}
                          </View>
                          <View style={{ flex: 1, gap: 2 }}>
                            <AppText weight="bold" size={14.5} color={colors.text}>
                              {tText(ch.name, language)}
                            </AppText>
                            <AppText size={11.5} color={colors.textSecondary}>
                              {subtitleText || tText(PAYMENT_CHANNEL_TYPE_LOOKUPS[ch.type], language)}
                            </AppText>
                          </View>
                          <View
                            style={[
                              styles.radio,
                              {
                                borderColor: active ? colors.brand : colors.borderStrong,
                                backgroundColor: active ? colors.brand : 'transparent',
                              },
                            ]}
                          >
                            {active && <Check size={13} color="#FFFFFF" />}
                          </View>
                        </Pressable>
                      );
                    })}
                  </View>

                  {/* Promo Code */}
                  {activeChannel && activeChannel.type !== 'store_iap' && (
                    <View
                      style={[
                        styles.promoBox,
                        { backgroundColor: colors.card, borderColor: colors.border },
                      ]}
                    >
                      <AppText weight="bold" size={13.5} color={colors.text}>
                        {language === 'ar' ? 'كود خصم (اختياري)' : 'Promo Code (Optional)'}
                      </AppText>
                      <View
                        style={[styles.couponRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}
                      >
                        <TextInput
                          value={couponInput}
                          onChangeText={(t) => {
                            setCouponInput(t);
                            setErrorMsg(null);
                          }}
                          placeholder={language === 'ar' ? 'أدخل كود الخصم' : 'Enter promo code'}
                          placeholderTextColor={colors.textMuted}
                          autoCapitalize="characters"
                          style={[
                            styles.couponInput,
                            {
                              backgroundColor: colors.inputBg,
                              borderColor: colors.borderStrong,
                              color: colors.text,
                              fontFamily: Fonts.en.semibold,
                              textAlign: isRTL ? 'right' : 'left',
                            },
                          ]}
                        />
                        <Pressable
                          disabled={!couponInput.trim() || validateCouponMutation.isPending}
                          onPress={() => validateCouponMutation.mutate()}
                          style={[styles.couponBtn, { backgroundColor: colors.diamond }]}
                        >
                          <AppText size={12.5} weight="bold" color={colors.bg}>
                            {validateCouponMutation.isPending
                              ? '...'
                              : language === 'ar'
                              ? 'تحقق'
                              : 'Apply'}
                          </AppText>
                        </Pressable>
                      </View>
                    </View>
                  )}

                  {/* MODE 1: STORE IAP */}
                  {activeChannel?.type === 'store_iap' && (
                    <View
                      style={[
                        styles.nativeStoreCard,
                        { backgroundColor: colors.card, borderColor: colors.likeBorder },
                      ]}
                    >
                      <View
                        style={[styles.inline, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}
                      >
                        <Smartphone size={20} color={colors.like} />
                        <AppText weight="bold" size={15} color={colors.text}>
                          {activeChannel.provider === 'apple_iap'
                            ? language === 'ar'
                              ? 'الاشتراك عبر Apple StoreKit 2'
                              : 'Subscribe via Apple StoreKit 2'
                            : language === 'ar'
                            ? 'الاشتراك عبر Google Play Billing'
                            : 'Subscribe via Google Play Billing'}
                        </AppText>
                      </View>

                      <AppText size={12.5} color={colors.textSecondary} lineHeight={20}>
                        {language === 'ar'
                          ? 'تتم معالجة الاشتراك عبر المتجر الرسمي مع التحقق الفوري من الإيصال على خوادم سولا.'
                          : 'Your subscription is billed securely through the official app store and verified instantly on Sola servers.'}
                      </AppText>

                      {activeStoreProductId ? (
                        <View
                          style={[
                            styles.productIdBox,
                            { backgroundColor: colors.surface, borderColor: colors.border },
                          ]}
                        >
                          <AppText size={11} color={colors.textMuted}>
                            {language === 'ar' ? 'معرّف المنتج بالمتجر:' : 'Store Product ID:'}
                          </AppText>
                          <AppText latin size={12.5} weight="bold" color={colors.text}>
                            {activeStoreProductId}
                          </AppText>
                        </View>
                      ) : null}

                      {__DEV__ && (
                        <View
                          style={[
                            styles.devSandboxBox,
                            { backgroundColor: colors.goldSoft, borderColor: colors.goldBorder },
                          ]}
                        >
                          <AppText size={11.5} color={colors.goldDeep} weight="semibold">
                            {language === 'ar'
                              ? 'وضع التطوير فقط (__DEV__): اختبار التحقق الحقيقي من إيصال Sandbox.'
                              : 'Dev build only (__DEV__): test live Sandbox IAP receipt verification.'}
                          </AppText>
                          <GradientButton
                            title={
                              language === 'ar'
                                ? 'اختبار إيصال Sandbox (تطوير فقط)'
                                : 'Test Sandbox Receipt (Dev Only)'
                            }
                            variant="diamond"
                            size="md"
                            loading={verifyIapMutation.isPending}
                            onPress={() => {
                              const prefix =
                                nativePlatform === 'apple_iap'
                                  ? 'sandbox_apple_'
                                  : 'sandbox_google_';
                              verifyIapMutation.mutate(`${prefix}${tier}_${cycle}_${Date.now()}`);
                            }}
                          />
                        </View>
                      )}
                    </View>
                  )}

                  {/* MODE 2: ONLINE GATEWAY SESSION STATUS */}
                  {activeChannel?.type === 'online_gateway' && webSession && (
                    <View
                      style={[
                        styles.sessionCard,
                        { backgroundColor: colors.likeSoft, borderColor: colors.likeBorder },
                      ]}
                    >
                      <View
                        style={[styles.inline, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}
                      >
                        <ExternalLink size={16} color={colors.like} />
                        <AppText weight="bold" size={14} color={colors.like}>
                          {language === 'ar'
                            ? 'تم إنشاء جلسة الدفع الإلكتروني'
                            : 'Hosted Checkout Session Ready'}
                        </AppText>
                      </View>
                      <AppText latin size={11.5} color={colors.textSecondary}>
                        Ref: {webSession.externalRef} • {webSession.amount}{' '}
                        {webSession.currencyCode}
                      </AppText>
                      <View style={{ gap: 8 }}>
                        <GradientButton
                          title={
                            language === 'ar' ? 'فتح صفحة بوابة الدفع' : 'Open Hosted Checkout Page'
                          }
                          variant="primary"
                          size="sm"
                          onPress={() => void WebBrowser.openBrowserAsync(webSession.checkoutUrl)}
                        />
                        <GradientButton
                          title={
                            language === 'ar'
                              ? 'تحديث حالة الاشتراك بعد الدفع'
                              : 'Refresh Subscription Status'
                          }
                          variant="emerald"
                          size="sm"
                          onPress={() => {
                            void queryClient.invalidateQueries({
                              queryKey: QueryKeys.subscription,
                            });
                            void queryClient.invalidateQueries({ queryKey: QueryKeys.me });
                          }}
                        />
                      </View>
                    </View>
                  )}

                  {/* MODE 3: INSTANT MANUAL TRANSFER */}
                  {activeChannel?.type === 'manual_transfer' && (
                    <View
                      style={[
                        styles.manualCard,
                        Shadows.soft,
                        { backgroundColor: colors.card, borderColor: colors.goldBorder },
                      ]}
                    >
                      <AppText weight="bold" size={15} color={colors.text}>
                        {language === 'ar'
                          ? `بيانات التحويل — ${activeChannel.name.ar}`
                          : `Transfer Details — ${activeChannel.name.en}`}
                      </AppText>

                      {activeChannel.accountTitle ? (
                        <View style={{ gap: 2 }}>
                          <AppText size={11.5} color={colors.textMuted}>
                            {language === 'ar' ? 'اسم المستفيد:' : 'Beneficiary:'}
                          </AppText>
                          <AppText size={13.5} weight="bold" color={colors.text}>
                            {activeChannel.accountTitle}
                          </AppText>
                        </View>
                      ) : null}

                      {activeChannel.accountIdentifier ? (
                        <View
                          style={[
                            styles.copyBox,
                            { backgroundColor: colors.goldSoft, borderColor: colors.goldBorder },
                          ]}
                        >
                          <View style={{ flex: 1, gap: 2 }}>
                            <AppText size={11} color={colors.textSecondary}>
                              {language === 'ar'
                                ? 'رقم الحساب / IBAN / العنوان:'
                                : 'Account / IBAN / Handle:'}
                            </AppText>
                            <AppText latin size={14} weight="bold" color={colors.text}>
                              {activeChannel.accountIdentifier}
                            </AppText>
                          </View>
                          <Pressable
                            onPress={() => void handleCopyAccount(activeChannel.accountIdentifier!)}
                            style={[
                              styles.copyBtn,
                              {
                                backgroundColor: colors.card,
                                borderColor: colors.borderStrong,
                                flexDirection: isRTL ? 'row-reverse' : 'row',
                              },
                            ]}
                          >
                            {copiedId ? (
                              <Check size={14} color={colors.like} />
                            ) : (
                              <Copy size={14} color={colors.text} />
                            )}
                            <AppText
                              size={12}
                              weight="bold"
                              color={copiedId ? colors.like : colors.text}
                            >
                              {copiedId
                                ? language === 'ar'
                                  ? 'تم النسخ'
                                  : 'Copied'
                                : language === 'ar'
                                ? 'نسخ'
                                : 'Copy'}
                            </AppText>
                          </Pressable>
                        </View>
                      ) : null}

                      {activeChannel.instructions.ar || activeChannel.instructions.en ? (
                        <AppText size={12.5} color={colors.textSecondary} lineHeight={20}>
                          {language === 'ar'
                            ? activeChannel.instructions.ar || activeChannel.instructions.en
                            : activeChannel.instructions.en || activeChannel.instructions.ar}
                        </AppText>
                      ) : null}

                      {/* Reference Number */}
                      <View style={{ gap: 6 }}>
                        <AppText size={12.5} weight="semibold" color={colors.text}>
                          {language === 'ar'
                            ? `رقم العملية المرجعي ${activeChannel.requiresReference ? '*' : '(اختياري)'}`
                            : `Transfer Reference Number ${activeChannel.requiresReference ? '*' : '(Optional)'}`}
                        </AppText>
                        <TextInput
                          value={referenceNumber}
                          onChangeText={(t) => {
                            setReferenceNumber(t);
                            setErrorMsg(null);
                          }}
                          placeholder={
                            language === 'ar' ? 'مثلاً: INSTA-998877' : 'e.g. INSTA-998877'
                          }
                          placeholderTextColor={colors.textMuted}
                          autoCapitalize="characters"
                          style={[
                            styles.couponInput,
                            {
                              backgroundColor: colors.inputBg,
                              borderColor: colors.borderStrong,
                              color: colors.text,
                              fontFamily: Fonts.en.semibold,
                              textAlign: isRTL ? 'right' : 'left',
                            },
                          ]}
                        />
                      </View>

                      {/* Receipt Picker */}
                      <View style={{ gap: 8 }}>
                        <AppText size={12.5} weight="semibold" color={colors.text}>
                          {language === 'ar'
                            ? `صورة إيصال التحويل ${activeChannel.requiresReceipt ? '*' : '(اختياري)'}`
                            : `Receipt Screenshot ${activeChannel.requiresReceipt ? '*' : '(Optional)'}`}
                        </AppText>
                        <Pressable
                          onPress={() => void handlePickReceipt()}
                          style={[
                            styles.uploadBox,
                            {
                              borderColor: colors.brandBorder,
                              backgroundColor: colors.brandSoft,
                              flexDirection: isRTL ? 'row-reverse' : 'row',
                            },
                          ]}
                        >
                          <ImagePlus size={18} color={colors.brand} />
                          <AppText size={13} weight="bold" color={colors.brand}>
                            {receiptFile
                              ? language === 'ar'
                                ? 'تغيير صورة الإيصال'
                                : 'Change Receipt Image'
                              : language === 'ar'
                              ? 'رفع صورة الإيصال من المعرض'
                              : 'Upload Receipt Screenshot'}
                          </AppText>
                        </Pressable>
                        {receiptFile ? (
                          <Image
                            source={{ uri: receiptFile.uri }}
                            style={[styles.receiptPreview, { borderColor: colors.border }]}
                            contentFit="cover"
                          />
                        ) : null}
                      </View>

                      {/* Sender Note */}
                      <View style={{ gap: 6 }}>
                        <AppText size={12.5} weight="semibold" color={colors.text}>
                          {language === 'ar' ? 'ملاحظة إضافية (اختياري)' : 'Optional Note'}
                        </AppText>
                        <TextInput
                          value={senderNote}
                          onChangeText={setSenderNote}
                          placeholder={
                            language === 'ar'
                              ? 'اسم المحوِّل أو أي ملاحظة للتأكيد السريع...'
                              : 'Sender name or note for faster approval...'
                          }
                          placeholderTextColor={colors.textMuted}
                          style={[
                            styles.couponInput,
                            {
                              backgroundColor: colors.inputBg,
                              borderColor: colors.borderStrong,
                              color: colors.text,
                              fontFamily: language === 'ar' ? Fonts.ar.regular : Fonts.en.regular,
                              textAlign: isRTL ? 'right' : 'left',
                            },
                          ]}
                        />
                      </View>

                      {/* Auto Support Ticket Switch */}
                      <View
                        style={[
                          styles.switchRow,
                          {
                            borderTopColor: colors.divider,
                            flexDirection: isRTL ? 'row-reverse' : 'row',
                          },
                        ]}
                      >
                        <AppText size={12.5} color={colors.text} style={{ flex: 1 }}>
                          {language === 'ar'
                            ? 'فتح تذكرة دعم تلقائياً لمتابعة التفعيل اللحظي'
                            : 'Automatically open a support ticket for instant activation'}
                        </AppText>
                        <Switch
                          value={openSupportTicket}
                          onValueChange={setOpenSupportTicket}
                          trackColor={{ false: colors.borderStrong, true: colors.brand }}
                          thumbColor="#FFFFFF"
                        />
                      </View>
                    </View>
                  )}
                </>
              )}

              {errorMsg ? (
                <View
                  style={[
                    styles.errBox,
                    {
                      backgroundColor: colors.dangerSoft,
                      borderColor: colors.dangerBorder,
                      flexDirection: isRTL ? 'row-reverse' : 'row',
                    },
                  ]}
                >
                  <AlertCircle size={15} color={colors.danger} />
                  <AppText size={12.5} color={colors.danger} style={{ flex: 1 }}>
                    {errorMsg}
                  </AppText>
                </View>
              ) : null}

              <View style={[styles.guaranteeRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                <ShieldCheck size={15} color={colors.like} />
                <AppText size={11.5} color={colors.textMuted} style={{ flex: 1 }}>
                  {language === 'ar'
                    ? 'لا تُخزّن بيانات بطاقات داخل التطبيق • تجريد EXIF تلقائي للإيصالات • بلا إعلانات.'
                    : 'Zero card storage inside app • Automatic EXIF stripping on receipts • Ad-free.'}
                </AppText>
              </View>
        </KeyboardSafeScrollView>
      )}
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  header: {
    paddingTop: 14,
    paddingHorizontal: 18,
    paddingBottom: 12,
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
  },
  closeBtn: {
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
    paddingBottom: 24,
    gap: 13,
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
  summaryCard: {
    borderRadius: RADIUS.lg,
    borderWidth: 1.2,
    padding: 15,
    gap: 11,
  },
  miniCycle: {
    gap: 8,
  },
  miniBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: RADIUS.pill,
    borderWidth: 1.2,
    alignItems: 'center',
  },
  countryRow: {
    gap: 7,
  },
  cPill: {
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
    borderWidth: 1.2,
  },
  emptyChannelsCard: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: 20,
    alignItems: 'center',
    gap: 12,
  },
  nativeStoreCard: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: 15,
    gap: 11,
  },
  productIdBox: {
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: 11,
    gap: 3,
  },
  devSandboxBox: {
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: 12,
    gap: 10,
  },
  manualCard: {
    borderRadius: RADIUS.lg,
    borderWidth: 1.2,
    padding: 15,
    gap: 12,
  },
  copyBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: 12,
  },
  copyBtn: {
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADIUS.md,
    borderWidth: 1,
  },
  uploadBox: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 13,
    paddingHorizontal: 14,
    borderRadius: RADIUS.md,
    borderWidth: 1.5,
    borderStyle: 'dashed',
  },
  receiptPreview: {
    width: '100%',
    height: 170,
    borderRadius: RADIUS.md,
    borderWidth: 1,
  },
  switchRow: {
    alignItems: 'center',
    gap: 10,
    paddingTop: 8,
    borderTopWidth: 1,
  },
  promoBox: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: 14,
    gap: 8,
  },
  couponRow: {
    gap: 8,
  },
  couponInput: {
    flex: 1,
    minWidth: 0,
    height: 44,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 13.5,
  },
  couponBtn: {
    height: 44,
    paddingHorizontal: 16,
    borderRadius: RADIUS.md,
    justifyContent: 'center',
    alignItems: 'center',
  },
  gwCard: {
    alignItems: 'center',
    gap: 12,
    borderRadius: RADIUS.lg,
    borderWidth: 1.5,
    padding: 13,
  },
  gwIcon: {
    width: 42,
    height: 42,
    borderRadius: 13,
    justifyContent: 'center',
    alignItems: 'center',
  },
  radio: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1.5,
    justifyContent: 'center',
    alignItems: 'center',
  },
  sessionCard: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: 14,
    gap: 10,
  },
  errBox: {
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    padding: 11,
  },
  guaranteeRow: {
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 4,
  },
  footer: {
    paddingHorizontal: 16,
    paddingBottom: 18,
    paddingTop: 10,
    borderTopWidth: 1,
  },
  successWrap: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
    gap: 15,
  },
  successCircle: {
    width: 88,
    height: 88,
    borderRadius: 44,
    justifyContent: 'center',
    alignItems: 'center',
  },
  receiptCard: {
    width: '100%',
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: 16,
    gap: 10,
  },
  receiptRow: {
    justifyContent: 'space-between',
    alignItems: 'center',
  },
});
