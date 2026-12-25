import {
  CITY_LOOKUPS,
  COUNTRY_LOOKUPS,
  PLAN_TIER_LOOKUPS,
} from '@sola/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import {
  AlertCircle,
  BadgeCheck,
  ChevronLeft,
  ChevronRight,
  Crown,
  Download,
  Gift,
  Globe,
  Headphones,
  Lock,
  LogOut,
  Moon,
  Pencil,
  RefreshCw,
  Share2,
  ShieldCheck,
  Star,
  Sun,
  Zap,
} from 'lucide-react-native';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  View,
} from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { AppConfirmModal } from '@/components/AppConfirmModal';
import { AppText } from '@/components/AppText';
import { BlurredPortrait } from '@/components/BlurredPortrait';
import { GradientButton } from '@/components/GradientButton';
import { ProfileStrengthCard } from '@/components/profile/ProfileStrengthCard';
import { ScreenShell } from '@/components/ScreenShell';
import { ProfileHubSkeleton } from '@/components/Skeleton';
import { SolaLogo } from '@/components/SolaLogo';
import { tText } from '@/constants/i18n';
import { Gradients, RADIUS, Shadows } from '@/constants/theme';
import { useAppUpdates } from '@/hooks/useAppUpdates';
import { useAuth } from '@/providers/AuthProvider';
import { useLanguage } from '@/providers/LanguageProvider';
import { useTheme } from '@/providers/ThemeProvider';
import { useToast } from '@/providers/ToastProvider';
import { DiscoveryApi } from '@/services/api/discovery.api';
import { MediaApi } from '@/services/api/media.api';
import { ProfileApi } from '@/services/api/profile.api';
import { SupportApi } from '@/services/api/support.api';
import { ApiError, translateApiError } from '@/services/api-client';
import { QueryKeys } from '@/services/query-keys';

export default function ProfileScreen() {
  const { language, isRTL, toggleLanguage } = useLanguage();
  const { colors, isDark, toggleTheme } = useTheme();
  const { isAuthenticated, signOut } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();

  const [signingOut, setSigningOut] = useState(false);
  const [signOutModalOpen, setSignOutModalOpen] = useState(false);
  const [lastUpdateLogError, setLastUpdateLogError] = useState<string | null>(null);

  const updates = useAppUpdates({ autoCheck: false });

  const meQuery = useQuery({
    queryKey: QueryKeys.me,
    queryFn: () => ProfileApi.getMe(),
    enabled: isAuthenticated,
  });

  const photosQuery = useQuery({
    queryKey: QueryKeys.myPhotos,
    queryFn: () => MediaApi.getMyPhotos(),
    enabled: isAuthenticated,
  });

  const boostQuery = useQuery({
    queryKey: QueryKeys.boostStatus,
    queryFn: () => DiscoveryApi.getBoostStatus(),
    enabled: isAuthenticated && Boolean(meQuery.data?.user.onboardingCompleted),
  });

  const invitesQuery = useQuery({
    queryKey: QueryKeys.myInvites,
    queryFn: () => ProfileApi.getInvites(),
    enabled: isAuthenticated,
  });

  const supportQuery = useQuery({
    queryKey: QueryKeys.supportTickets,
    queryFn: () => SupportApi.listMyTickets(),
    enabled: isAuthenticated,
  });

  const activateBoostMutation = useMutation({
    mutationFn: () => DiscoveryApi.activateBoost(),
    onSuccess: (res) => {
      toast.success(
        language === 'ar'
          ? `تم تفعيل تعزيز الظهور لمدة ${Math.ceil(res.remainingSeconds / 60)} دقيقة! ملفك الآن في صدارة المقترحات.`
          : `Profile Boost active for ${Math.ceil(res.remainingSeconds / 60)} min! You are now at the top of Discovery.`
      );
      void queryClient.invalidateQueries({ queryKey: QueryKeys.boostStatus });
      void queryClient.invalidateQueries({ queryKey: QueryKeys.me });
    },
    onError: (err) => {
      if (err instanceof ApiError && err.code === 'UPGRADE_REQUIRED') {
        router.push('/(tabs)/plans');
        return;
      }
      toast.error(translateApiError(err, language));
    },
  });

  const unreadSupportCount = (supportQuery.data?.tickets ?? []).reduce(
    (sum, t) => sum + (t.unreadByUser ?? 0),
    0
  );

  const Chevron = isRTL ? ChevronLeft : ChevronRight;
  const me = meQuery.data;
  const primaryPhoto =
    photosQuery.data?.photos?.find((p) => p.isPrimary) ?? photosQuery.data?.photos?.[0] ?? null;

  const isRefreshing =
    meQuery.isRefetching ||
    photosQuery.isRefetching ||
    boostQuery.isRefetching ||
    invitesQuery.isRefetching ||
    supportQuery.isRefetching;

  const handleRefresh = () => {
    void Promise.all([
      meQuery.refetch(),
      photosQuery.refetch(),
      boostQuery.refetch(),
      invitesQuery.refetch(),
      supportQuery.refetch(),
    ]);
  };

  const handleShareInvite = async () => {
    const code = invitesQuery.data?.referralCode ?? me?.user.referralCode;
    if (!code) return;
    const message =
      language === 'ar'
        ? `انضم إلى منصة سولا للزواج الشرعي الآمن باستخدام رمز الدعوة: ${code}`
        : `Join Sola for serious Islamic marriage using my invite code: ${code}`;

    if (Platform.OS === 'web') {
      try {
        await navigator.clipboard?.writeText(code);
        toast.success(
          language === 'ar'
            ? `تم نسخ كود الدعوة (${code}) بنجاح`
            : `Invite code (${code}) copied to clipboard`
        );
      } catch {
        toast.error(
          language === 'ar' ? 'تعذّر نسخ كود الدعوة.' : 'Could not copy invite code.'
        );
      }
      return;
    }

    try {
      await Share.share({ message });
    } catch {
      // user cancelled share sheet
    }
  };

  const handleSignOut = () => {
    setSignOutModalOpen(true);
  };

  const confirmSignOut = async () => {
    setSigningOut(true);
    try {
      await signOut();
      setSignOutModalOpen(false);
    } finally {
      setSigningOut(false);
    }
  };

  const handleCheckUpdates = async () => {
    if (updates.isUpdateReady) {
      await updates.applyUpdate();
      const logErr = await updates.readLastUpdateError();
      setLastUpdateLogError(logErr);
      if (logErr) {
        toast.error(
          language === 'ar'
            ? 'تعذّر تطبيق التحديث الآن، حاول مرة أخرى.'
            : 'Could not apply update right now. Please try again.'
        );
      }
      return;
    }
    const result = await updates.checkForUpdates({ force: true });
    const logErr = await updates.readLastUpdateError();
    setLastUpdateLogError(logErr);

    if (result.status === 'up_to_date') {
      toast.info(
        language === 'ar'
          ? 'أنت على أحدث إصدار من سولا ✓'
          : 'You are on the latest version of Sola ✓'
      );
    } else if (result.status === 'ready') {
      toast.success(
        language === 'ar'
          ? 'تم تنزيل تحديث جديد وجاهز للتطبيق'
          : 'A new update has been downloaded and is ready'
      );
    } else if (result.status === 'error') {
      toast.error(
        language === 'ar'
          ? 'تعذّر التحقق من التحديثات الآن، تحقّق من الاتصال.'
          : 'Could not check for updates right now. Please check your connection.'
      );
    } else if (result.status === 'unsupported') {
      toast.info(
        language === 'ar'
          ? 'التحديثات الهوائية متاحة في النسخ المثبتة فقط.'
          : 'Over-the-air updates are available in installed builds only.'
      );
    }
  };

  if (meQuery.isLoading) {
    return (
      <ScreenShell>
        <ProfileHubSkeleton />
      </ScreenShell>
    );
  }

  if (meQuery.isError || !me) {
    return (
      <ScreenShell>
        <View style={styles.centerBox}>
          <AlertCircle size={36} color={colors.danger} />
          <AppText weight="bold" size={16} color={colors.text} align="center">
            {translateApiError(meQuery.error, language)}
          </AppText>
          <GradientButton
            title={language === 'ar' ? 'إعادة المحاولة' : 'Retry'}
            variant="primary"
            size="md"
            icon={<RefreshCw size={16} color="#FFFFFF" />}
            onPress={handleRefresh}
          />
        </View>
      </ScreenShell>
    );
  }

  const countryMeta = COUNTRY_LOOKUPS[me.user.countryCode];
  const cityLabel = me.profile?.cityCode
    ? tText(CITY_LOOKUPS[me.profile.cityCode].label, language)
    : tText(CITY_LOOKUPS[countryMeta.defaultCity].label, language);
  const completionPct = Math.min(100, Math.max(0, me.profile?.completionPct ?? 0));
  const effectiveTier = me.entitlements.effectiveTier;
  const referralCode = invitesQuery.data?.referralCode ?? me.user.referralCode;
  const inviteCount = invitesQuery.data?.inviteCount ?? me.user.inviteCount;

  const superLikes = me.entitlements.superLikes;
  const boostState = boostQuery.data ?? me.entitlements.boosts;
  const boostActive = Boolean(boostState?.isActive);
  const boostRemainingMins =
    boostActive && boostState?.remainingSeconds
      ? Math.max(1, Math.ceil(boostState.remainingSeconds / 60))
      : 0;

  // Completion Ring SVG math
  const ringSize = 116;
  const strokeWidth = 4.5;
  const radius = (ringSize - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (circumference * completionPct) / 100;

  const updateStatusLabel = (() => {
    if (updates.isReloading) {
      return language === 'ar'
        ? 'جاري تطبيق التحديث وإعادة التشغيل...'
        : 'Applying update & restarting...';
    }
    if (updates.reloadError) {
      return language === 'ar'
        ? `تعذّر التطبيق: ${updates.reloadError}`
        : `Apply failed: ${updates.reloadError}`;
    }
    if (updates.status === 'ready') {
      return language === 'ar' ? 'تحديث جاهز — اضغط للتطبيق' : 'Update ready — tap to apply';
    }
    if (updates.status === 'checking') {
      return language === 'ar' ? 'جاري التحقق...' : 'Checking...';
    }
    if (updates.status === 'downloading') {
      return language === 'ar' ? 'جاري التنزيل...' : 'Downloading...';
    }
    if (updates.status === 'up_to_date') {
      return language === 'ar' ? 'أنت على أحدث إصدار ✓' : 'Up to date ✓';
    }
    if (updates.status === 'error') {
      return language === 'ar' ? 'تعذّر التحقق الآن' : 'Could not check now';
    }
    if (!updates.isSupported) {
      return language === 'ar'
        ? `الإصدار v${updates.appVersion} (بيئة تطوير/ويب)`
        : `v${updates.appVersion} (Dev/Web)`;
    }
    return `v${updates.appVersion} • ${updates.channel}`;
  })();

  const otaSourceLabel =
    updates.isEmbeddedLaunch || updates.shortUpdateId === 'embedded'
      ? 'Embedded'
      : `OTA: ${updates.shortUpdateId}`;
  const otaDiagLine = `v${updates.appVersion} • ${updates.channel} • ${otaSourceLabel}`;
  const effectiveUpdateError =
    updates.reloadError ?? lastUpdateLogError ?? updates.nativeError ?? null;

  return (
    <ScreenShell>
      {/* Clean top bar */}
      <View style={[styles.topBar, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
        <SolaLogo size={28} showWordmark wordmarkSize={20} />
        <View style={[styles.topActions, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
          <Pressable
            onPress={toggleTheme}
            style={[
              styles.iconPill,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
            accessibilityLabel="Toggle light/dark mode"
          >
            {isDark ? (
              <Sun size={16} color={colors.gold} />
            ) : (
              <Moon size={16} color={colors.textSecondary} />
            )}
          </Pressable>
          <Pressable
            onPress={toggleLanguage}
            style={[
              styles.langPill,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Globe size={14} color={colors.textSecondary} />
            <AppText latin size={12} weight="bold" color={colors.text}>
              {language === 'ar' ? 'EN' : 'عربي'}
            </AppText>
          </Pressable>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={handleRefresh}
            tintColor={colors.brand}
          />
        }
      >
        {/* Tinder-style Centered Profile Hub Hero */}
        <View style={styles.hubHero}>
          <Pressable onPress={() => router.push('/profile-edit')} style={styles.avatarRingWrap}>
            <Svg width={ringSize} height={ringSize} style={styles.ringSvg}>
              <Circle
                cx={ringSize / 2}
                cy={ringSize / 2}
                r={radius}
                stroke={colors.border}
                strokeWidth={strokeWidth}
                fill="none"
              />
              <Circle
                cx={ringSize / 2}
                cy={ringSize / 2}
                r={radius}
                stroke={colors.brand}
                strokeWidth={strokeWidth}
                strokeDasharray={`${circumference} ${circumference}`}
                strokeDashoffset={strokeDashoffset}
                strokeLinecap="round"
                fill="none"
                rotation="-90"
                origin={`${ringSize / 2}, ${ringSize / 2}`}
              />
            </Svg>

            <BlurredPortrait
              blurredUrl={primaryPhoto?.blurredUrl ?? null}
              originalUrl={primaryPhoto?.originalUrl ?? null}
              isBlurred={false}
              showPrivacyBadge={false}
              borderRadius={52}
              style={styles.avatarCircle}
            />

            <View style={[styles.pctPill, { backgroundColor: colors.brand }]}>
              <AppText latin size={11} weight="bold" color="#FFFFFF">
                {completionPct}%
              </AppText>
            </View>
          </Pressable>

          <View style={[styles.nameRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
            <AppText weight="bold" size={23} color={colors.text}>
              {me.profile?.firstName || (language === 'ar' ? 'عضو سولا' : 'Sola Member')}
              {me.profile?.age ? `، ${me.profile.age}` : ''}
            </AppText>
            {me.verification.idVerified ? (
              <BadgeCheck size={20} color={colors.verified} />
            ) : me.verification.selfieVerified ? (
              <ShieldCheck size={19} color={colors.like} />
            ) : null}
          </View>

          <AppText size={13.5} color={colors.textSecondary} align="center">
            {cityLabel} • {countryMeta.flag} {tText(countryMeta.name, language)}
          </AppText>

          {/* 3 Circular Tinder-Style Quick Action Buttons */}
          <View style={[styles.hubActionsRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
            <Pressable onPress={() => router.push('/privacy')} style={styles.hubActionCol}>
              <View
                style={[
                  styles.hubCircleSm,
                  Shadows.soft,
                  { backgroundColor: colors.card, borderColor: colors.border },
                ]}
              >
                <Lock size={21} color={colors.textSecondary} />
              </View>
              <AppText size={12} weight="semibold" color={colors.textSecondary} align="center">
                {language === 'ar' ? 'الخصوصية' : 'Privacy'}
              </AppText>
            </Pressable>

            <Pressable onPress={() => router.push('/profile-edit')} style={styles.hubActionCol}>
              <View
                style={[
                  styles.hubCircleLg,
                  Shadows.card,
                  { backgroundColor: colors.card, borderColor: colors.brandBorder },
                ]}
              >
                <Pencil size={24} color={colors.brand} />
              </View>
              <AppText size={12.5} weight="bold" color={colors.text} align="center">
                {language === 'ar' ? 'تعديل الملف' : 'Edit Profile'}
              </AppText>
            </Pressable>

            <Pressable onPress={() => router.push('/verify')} style={styles.hubActionCol}>
              <View
                style={[
                  styles.hubCircleSm,
                  Shadows.soft,
                  {
                    backgroundColor: me.verification.idVerified
                      ? colors.verifiedSoft
                      : colors.card,
                    borderColor: me.verification.idVerified
                      ? colors.verifiedBorder
                      : colors.border,
                  },
                ]}
              >
                <BadgeCheck
                  size={22}
                  color={
                    me.verification.idVerified
                      ? colors.verified
                      : me.verification.selfieVerified
                      ? colors.like
                      : colors.textSecondary
                  }
                />
              </View>
              <AppText size={12} weight="semibold" color={colors.textSecondary} align="center">
                {language === 'ar' ? 'التوثيق' : 'Verify'}
              </AppText>
            </Pressable>
          </View>
        </View>

        {/* Interactive Profile Strength Card (Phase 13) */}
        {me.profileStrength ? (
          <ProfileStrengthCard strength={me.profileStrength} />
        ) : null}

        {/* Super Like & Boost Quick Balance Strip */}
        <View style={[styles.quotaRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
          <View
            style={[
              styles.quotaCard,
              Shadows.soft,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <View style={[styles.quotaIcon, { backgroundColor: colors.verifiedSoft }]}>
              <Star size={18} color={colors.superLike} fill={colors.superLike} />
            </View>
            <AppText latin weight="bold" size={18} color={colors.text}>
              {superLikes?.remainingThisWeek ?? 0} / {superLikes?.weeklyQuota ?? 1}
            </AppText>
            <AppText size={11.5} color={colors.textSecondary} align="center">
              {language === 'ar' ? 'إعجاب مميز أسبوعياً' : 'Super Likes / week'}
            </AppText>
          </View>

          <View
            style={[
              styles.quotaCard,
              Shadows.soft,
              {
                backgroundColor: colors.card,
                borderColor: boostActive ? colors.boostBorder : colors.border,
              },
            ]}
          >
            <View style={[styles.quotaIcon, { backgroundColor: colors.boostSoft }]}>
              <Zap size={18} color={colors.boost} fill={colors.boost} />
            </View>
            <AppText latin weight="bold" size={17} color={colors.text}>
              {boostActive
                ? `${boostRemainingMins}m`
                : `${boostState?.remainingThisMonth ?? 0} / ${boostState?.monthlyQuota ?? 0}`}
            </AppText>
            <Pressable
              disabled={activateBoostMutation.isPending || boostActive}
              onPress={() => activateBoostMutation.mutate()}
              style={[
                styles.boostTapPill,
                {
                  backgroundColor: boostActive ? colors.likeSoft : colors.boostSoft,
                },
              ]}
            >
              {activateBoostMutation.isPending ? (
                <ActivityIndicator size="small" color={colors.boost} />
              ) : (
                <AppText
                  size={11}
                  weight="bold"
                  color={boostActive ? colors.like : colors.boost}
                >
                  {boostActive
                    ? language === 'ar'
                      ? 'تعزيز نشط الآن'
                      : 'Boost Active'
                    : language === 'ar'
                    ? 'تفعيل Boost'
                    : 'Activate Boost'}
                </AppText>
              )}
            </Pressable>
          </View>
        </View>

        {/* Interactive Upgrade / Plan Card */}
        {me.entitlements.isFreeFemalePrivilege ? (
          <View
            style={[
              styles.planCard,
              Shadows.soft,
              { backgroundColor: colors.goldSoft, borderColor: colors.goldBorder },
            ]}
          >
            <View style={[styles.rowBetween, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
              <View style={[styles.inline, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                <Crown size={20} color={colors.goldDeep} />
                <AppText weight="bold" size={15.5} color={colors.text}>
                  {language === 'ar'
                    ? 'الباقة الماسية مجانية لكِ مدى الحياة'
                    : 'Diamond Tier Free Forever'}
                </AppText>
              </View>
            </View>
            <AppText size={12.5} color={colors.textSecondary}>
              {language === 'ar'
                ? 'تمتلكين كافة مزايا الذهبية والماسية، 10 Super Likes أسبوعياً و 3 Boosts شهرياً مجاناً كفتاة موثّقة.'
                : 'All Gold & Diamond privileges, 10 weekly Super Likes & 3 monthly Boosts are permanently free.'}
            </AppText>
          </View>
        ) : (
          <Pressable
            onPress={() => router.push('/(tabs)/plans')}
            style={[
              styles.planCard,
              Shadows.card,
              { backgroundColor: colors.card, borderColor: colors.goldBorder },
            ]}
          >
            <View style={[styles.rowBetween, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
              <View style={[styles.inline, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                <LinearGradient colors={Gradients.gold} style={styles.planCrownBadge}>
                  <Crown size={16} color="#111418" />
                </LinearGradient>
                <View>
                  <AppText weight="bold" size={15.5} color={colors.text}>
                    {effectiveTier === 'free'
                      ? language === 'ar'
                        ? 'الترقية إلى سولا الذهبية أو الماسية'
                        : 'Upgrade to Sola Gold or Diamond'
                      : `${language === 'ar' ? 'باقتك الحالية: ' : 'Active Plan: '}${tText(
                          PLAN_TIER_LOOKUPS[effectiveTier],
                          language
                        )}`}
                  </AppText>
                  <AppText size={12} color={colors.textSecondary}>
                    {language === 'ar'
                      ? 'إعجابات غير محدودة • Super Likes • تعزيز 30 دقيقة'
                      : 'Unlimited likes • Super Likes • 30-min Boosts'}
                  </AppText>
                </View>
              </View>
              <Chevron size={18} color={colors.goldDeep} />
            </View>
          </Pressable>
        )}

        {/* Clean Grouped Rows */}
        <View
          style={[
            styles.menuCard,
            Shadows.soft,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          {/* Support & Help Center */}
          <Pressable
            onPress={() => router.push('/support')}
            style={[
              styles.menuRow,
              { borderBottomColor: colors.divider, flexDirection: isRTL ? 'row-reverse' : 'row' },
            ]}
          >
            <View style={[styles.iconBox, { backgroundColor: colors.brandSoft }]}>
              <Headphones size={18} color={colors.brand} />
            </View>
            <View style={{ flex: 1 }}>
              <AppText weight="semibold" size={14.5} color={colors.text}>
                {language === 'ar' ? 'الدعم الفني وخدمة العملاء' : 'Support & Help Center'}
              </AppText>
              <AppText size={12} color={colors.textMuted} numberOfLines={1}>
                {unreadSupportCount > 0
                  ? language === 'ar'
                    ? `لديك ${unreadSupportCount} رد جديد من فريق سولا`
                    : `${unreadSupportCount} new reply(ies) from Sola`
                  : language === 'ar'
                  ? 'تذاكر المساعدة وتفعيل الاشتراكات'
                  : 'Help tickets & plan activation'}
              </AppText>
            </View>
            {unreadSupportCount > 0 ? (
              <View style={[styles.unreadPill, { backgroundColor: colors.brand }]}>
                <AppText latin size={11} weight="bold" color="#FFFFFF">
                  {unreadSupportCount}
                </AppText>
              </View>
            ) : null}
            <Chevron size={18} color={colors.textMuted} />
          </Pressable>

          {/* Theme Switch Row */}
          <Pressable
            onPress={toggleTheme}
            style={[
              styles.menuRow,
              { borderBottomColor: colors.divider, flexDirection: isRTL ? 'row-reverse' : 'row' },
            ]}
          >
            <View style={[styles.iconBox, { backgroundColor: colors.surface }]}>
              {isDark ? (
                <Moon size={18} color={colors.text} />
              ) : (
                <Sun size={18} color={colors.goldDeep} />
              )}
            </View>
            <View style={{ flex: 1 }}>
              <AppText weight="semibold" size={14.5} color={colors.text}>
                {language === 'ar' ? 'مظهر التطبيق' : 'App Appearance'}
              </AppText>
              <AppText size={12} color={colors.textMuted}>
                {isDark
                  ? language === 'ar'
                    ? 'الوضع الداكن الفحمي النظيف'
                    : 'Clean Charcoal Dark'
                  : language === 'ar'
                  ? 'الوضع الفاتح النقي (الافتراضي)'
                  : 'Crisp Light (Default)'}
              </AppText>
            </View>
            <View style={[styles.modeBadge, { backgroundColor: colors.surface }]}>
              <AppText size={11.5} weight="bold" color={colors.text}>
                {isDark
                  ? language === 'ar'
                    ? 'داكن'
                    : 'Dark'
                  : language === 'ar'
                  ? 'فاتح'
                  : 'Light'}
              </AppText>
            </View>
          </Pressable>

          {/* Share Referral Code */}
          <Pressable
            onPress={() => void handleShareInvite()}
            style={[
              styles.menuRow,
              { borderBottomColor: colors.divider, flexDirection: isRTL ? 'row-reverse' : 'row' },
            ]}
          >
            <View style={[styles.iconBox, { backgroundColor: colors.likeSoft }]}>
              <Gift size={18} color={colors.like} />
            </View>
            <View style={{ flex: 1 }}>
              <AppText weight="semibold" size={14.5} color={colors.text}>
                {language === 'ar' ? 'مشاركة كود الدعوة' : 'Share Invite Code'}
              </AppText>
              <AppText size={12} color={colors.textMuted}>
                {language === 'ar'
                  ? `الرمز: ${referralCode} • الدعوات: ${inviteCount}`
                  : `Code: ${referralCode} • Invites: ${inviteCount}`}
              </AppText>
            </View>
            <Share2 size={17} color={colors.like} />
          </Pressable>

          {/* OTA Check for Updates */}
          <Pressable
            disabled={updates.isReloading}
            onPress={() => void handleCheckUpdates()}
            style={[
              styles.menuRow,
              {
                borderBottomWidth: 0,
                backgroundColor: updates.hasPendingUpdate ? colors.brandSoft : 'transparent',
                flexDirection: isRTL ? 'row-reverse' : 'row',
              },
            ]}
          >
            <View
              style={[
                styles.iconBox,
                {
                  backgroundColor: updates.hasPendingUpdate
                    ? colors.brand
                    : colors.verifiedSoft,
                },
              ]}
            >
              {updates.isChecking || updates.isDownloading || updates.isReloading ? (
                <ActivityIndicator
                  size="small"
                  color={updates.hasPendingUpdate ? '#FFFFFF' : colors.verified}
                />
              ) : (
                <Download
                  size={18}
                  color={updates.hasPendingUpdate ? '#FFFFFF' : colors.verified}
                />
              )}
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <AppText weight="semibold" size={14.5} color={colors.text}>
                {updates.hasPendingUpdate
                  ? language === 'ar'
                    ? 'تحديث جديد متاح للتطبيق'
                    : 'App Update Available'
                  : language === 'ar'
                  ? 'التحقق من التحديثات'
                  : 'Check for Updates'}
              </AppText>
              <AppText
                size={12}
                color={
                  updates.reloadError
                    ? colors.danger
                    : updates.hasPendingUpdate
                    ? colors.brand
                    : colors.textMuted
                }
                weight={updates.hasPendingUpdate || updates.reloadError ? 'bold' : 'regular'}
              >
                {updateStatusLabel}
              </AppText>
              <View
                style={[
                  styles.otaDiagRow,
                  { flexDirection: isRTL ? 'row-reverse' : 'row' },
                ]}
              >
                <AppText latin size={11} color={colors.textMuted} numberOfLines={1}>
                  {otaDiagLine}
                </AppText>
                {updates.isEmergencyLaunch ? (
                  <View
                    style={[
                      styles.emergencyBadge,
                      {
                        backgroundColor: colors.dangerSoft,
                        borderColor: colors.dangerBorder,
                      },
                    ]}
                  >
                    <AlertCircle size={10} color={colors.danger} />
                    <AppText size={10} weight="bold" color={colors.danger}>
                      {language === 'ar' ? 'إقلاع طوارئ' : 'Emergency Launch'}
                    </AppText>
                  </View>
                ) : null}
              </View>
              {effectiveUpdateError ? (
                <AppText
                  latin
                  size={10.5}
                  color={colors.danger}
                  numberOfLines={2}
                  style={{ marginTop: 2 }}
                >
                  {effectiveUpdateError}
                </AppText>
              ) : null}
            </View>
            {updates.hasPendingUpdate ? (
              <View style={[styles.modeBadge, { backgroundColor: colors.brand }]}>
                <AppText size={11} weight="bold" color="#FFFFFF">
                  {updates.isUpdateReady
                    ? language === 'ar'
                      ? 'تحديث الآن'
                      : 'Update'
                    : language === 'ar'
                    ? 'تحميل'
                    : 'Get'}
                </AppText>
              </View>
            ) : (
              <Chevron size={18} color={colors.textMuted} />
            )}
          </Pressable>
        </View>

        {/* Sign Out Button */}
        <Pressable
          disabled={signingOut}
          onPress={handleSignOut}
          style={[
            styles.signOutRow,
            {
              backgroundColor: colors.dangerSoft,
              borderColor: colors.dangerBorder,
              flexDirection: isRTL ? 'row-reverse' : 'row',
            },
          ]}
        >
          <LogOut size={16} color={colors.danger} />
          <AppText size={13.5} weight="bold" color={colors.danger}>
            {signingOut
              ? language === 'ar'
                ? 'جاري تسجيل الخروج...'
                : 'Signing out...'
              : language === 'ar'
              ? 'تسجيل الخروج'
              : 'Sign Out'}
          </AppText>
        </Pressable>
      </ScrollView>

      <AppConfirmModal
        visible={signOutModalOpen}
        tone="danger"
        title={language === 'ar' ? 'تسجيل الخروج' : 'Sign Out'}
        description={
          language === 'ar'
            ? 'هل تريد تسجيل الخروج من حسابك على هذا الجهاز؟'
            : 'Do you want to sign out of your account on this device?'
        }
        confirmLabel={language === 'ar' ? 'تسجيل الخروج' : 'Sign Out'}
        loading={signingOut}
        onCancel={() => setSignOutModalOpen(false)}
        onConfirm={() => void confirmSignOut()}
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
  topBar: {
    paddingTop: 12,
    paddingHorizontal: 18,
    paddingBottom: 8,
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  topActions: {
    alignItems: 'center',
    gap: 8,
  },
  iconPill: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  langPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  scroll: {
    paddingHorizontal: 16,
    paddingTop: 6,
    paddingBottom: 112,
    gap: 14,
  },
  hubHero: {
    alignItems: 'center',
    paddingVertical: 8,
    gap: 8,
  },
  avatarRingWrap: {
    width: 116,
    height: 116,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 4,
  },
  ringSvg: {
    position: 'absolute',
    top: 0,
    left: 0,
  },
  avatarCircle: {
    width: 100,
    height: 100,
  },
  pctPill: {
    position: 'absolute',
    bottom: -6,
    paddingHorizontal: 10,
    paddingVertical: 2,
    borderRadius: RADIUS.pill,
  },
  nameRow: {
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
  },
  hubActionsRow: {
    width: '100%',
    justifyContent: 'space-evenly',
    alignItems: 'center',
    marginTop: 10,
    paddingHorizontal: 8,
  },
  hubActionCol: {
    alignItems: 'center',
    gap: 6,
  },
  hubCircleSm: {
    width: 54,
    height: 54,
    borderRadius: 27,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  hubCircleLg: {
    width: 64,
    height: 64,
    borderRadius: 32,
    borderWidth: 1.5,
    justifyContent: 'center',
    alignItems: 'center',
  },
  quotaRow: {
    gap: 10,
  },
  quotaCard: {
    flex: 1,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: 14,
    alignItems: 'center',
    gap: 6,
  },
  quotaIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    justifyContent: 'center',
    alignItems: 'center',
  },
  boostTapPill: {
    borderRadius: RADIUS.pill,
    paddingHorizontal: 12,
    paddingVertical: 5,
    minHeight: 26,
    justifyContent: 'center',
    alignItems: 'center',
  },
  planCard: {
    borderRadius: RADIUS.lg,
    borderWidth: 1.2,
    padding: 15,
    gap: 6,
  },
  planCrownBadge: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
  },
  rowBetween: {
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  inline: {
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  menuCard: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    overflow: 'hidden',
  },
  menuRow: {
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 13,
    borderBottomWidth: 1,
  },
  iconBox: {
    width: 38,
    height: 38,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  unreadPill: {
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    paddingHorizontal: 6,
    justifyContent: 'center',
    alignItems: 'center',
  },
  modeBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
  },
  otaDiagRow: {
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 2,
  },
  emergencyBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  signOutRow: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 48,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
});
