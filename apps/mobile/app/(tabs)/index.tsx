import {
  CITY_LOOKUPS,
  EXPLORE_CATEGORY_LOOKUPS,
  GOVERNORATE_LOOKUPS,
  type CityCode,
  type CountryCode,
  type ExploreCategoryCode,
  type GovernorateCode,
} from '@sola/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import {
  AlertCircle,
  Compass,
  Crown,
  MapPin,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Star,
  X,
  Zap,
} from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/AppText';
import { DiscoverActionBar } from '@/components/discover/DiscoverActionBar';
import { DiscoverFiltersModal } from '@/components/discover/DiscoverFiltersModal';
import { SuperLikeNoteModal } from '@/components/discover/SuperLikeNoteModal';
import { GradientButton } from '@/components/GradientButton';
import { ProfileDetailSheet } from '@/components/ProfileDetailSheet';
import { ScreenShell } from '@/components/ScreenShell';
import { DiscoverCardSkeleton } from '@/components/Skeleton';
import { SolaLoader } from '@/components/SolaLoader';
import { SolaLogo } from '@/components/SolaLogo';
import { SwipeDeck, type SwipeDeckHandle } from '@/components/SwipeDeck';
import { tText } from '@/constants/i18n';
import { RADIUS, Shadows } from '@/constants/theme';
import { useScreenProtection } from '@/hooks/useScreenProtection';
import { useAuth } from '@/providers/AuthProvider';
import { useLanguage } from '@/providers/LanguageProvider';
import { useRealtime } from '@/providers/RealtimeProvider';
import { useTheme } from '@/providers/ThemeProvider';
import { useToast } from '@/providers/ToastProvider';
import { ApiError, translateApiError } from '@/services/api-client';
import { DiscoveryApi, type ProposalItem } from '@/services/api/discovery.api';
import { MediaApi } from '@/services/api/media.api';
import { QueryKeys } from '@/services/query-keys';

function formatCountdown(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export default function DiscoverScreen() {
  useScreenProtection({ screenKey: 'sola-discover' });

  const params = useLocalSearchParams<{ exploreCategory?: string }>();
  const queryClient = useQueryClient();
  const { language, isRTL } = useLanguage();
  const { colors } = useTheme();
  const { isReady, isAuthenticated, me, isLoadingMe, refreshMe } = useAuth();
  const { setPendingMutualMatch } = useRealtime();
  const toast = useToast();

  const deckRef = useRef<SwipeDeckHandle>(null);

  const activeExploreCategory =
    typeof params.exploreCategory === 'string' &&
    params.exploreCategory in EXPLORE_CATEGORY_LOOKUPS
      ? (params.exploreCategory as ExploreCategoryCode)
      : undefined;

  // Advanced Filters (Gold+ unlocked / Verified women free)
  const [showFilters, setShowFilters] = useState(false);
  const [filterGovernorate, setFilterGovernorate] = useState<GovernorateCode | undefined>(undefined);
  const [filterCity, setFilterCity] = useState<CityCode | undefined>(undefined);
  const [filterVerifiedOnly, setFilterVerifiedOnly] = useState(false);
  const [filterMinAge, setFilterMinAge] = useState<number | undefined>(undefined);
  const [filterMaxAge, setFilterMaxAge] = useState<number | undefined>(undefined);
  const [draftGovernorate, setDraftGovernorate] = useState<GovernorateCode | undefined>(undefined);
  const [draftCity, setDraftCity] = useState<CityCode | undefined>(undefined);
  const [draftVerifiedOnly, setDraftVerifiedOnly] = useState(false);
  const [draftMinAge, setDraftMinAge] = useState<number | undefined>(undefined);
  const [draftMaxAge, setDraftMaxAge] = useState<number | undefined>(undefined);

  // Detail Sheet, Super Like Note Modal, Boost/Super Like Upgrade Modal, & Optimistic Dismissals
  const [detailProfile, setDetailProfile] = useState<ProposalItem | null>(null);
  const [superLikeTarget, setSuperLikeTarget] = useState<ProposalItem | null>(null);
  const [superLikeError, setSuperLikeError] = useState<string | null>(null);
  const [dismissedIds, setDismissedIds] = useState<Set<string>>(() => new Set());
  const [upgradePrompt, setUpgradePrompt] = useState<{
    title: string;
    desc: string;
    tone: 'gold' | 'boost' | 'super';
  } | null>(null);

  const isOnboarded = isAuthenticated && Boolean(me?.user.onboardingCompleted);
  const effectiveTier = me?.entitlements.effectiveTier ?? 'free';
  const canUsePremium = effectiveTier !== 'free';

  const proposalsQueryKey = useMemo(
    () => [
      ...QueryKeys.proposals,
      {
        governorateCode: filterGovernorate ?? null,
        cityCode: filterCity ?? null,
        verifiedOnly: filterVerifiedOnly,
        minAge: filterMinAge ?? null,
        maxAge: filterMaxAge ?? null,
        exploreCategory: activeExploreCategory ?? null,
      },
    ],
    [
      filterGovernorate,
      filterCity,
      filterVerifiedOnly,
      filterMinAge,
      filterMaxAge,
      activeExploreCategory,
    ]
  );

  const proposalsQuery = useQuery({
    queryKey: proposalsQueryKey,
    queryFn: () =>
      DiscoveryApi.getProposals({
        governorateCode: filterGovernorate,
        cityCode: filterCity,
        verifiedOnly: filterVerifiedOnly || undefined,
        minAge: filterMinAge,
        maxAge: filterMaxAge,
        exploreCategory: activeExploreCategory,
        limit: 15,
      }),
    enabled: isOnboarded,
  });

  const boostStatusQuery = useQuery({
    queryKey: QueryKeys.boostStatus,
    queryFn: () => DiscoveryApi.getBoostStatus(),
    enabled: isOnboarded,
    staleTime: 20_000,
  });

  // Live 1-second local countdown when Boost is active
  const [nowMs, setNowMs] = useState(() => Date.now());
  const boostExpiresAt = boostStatusQuery.data?.expiresAt ?? null;
  const boostActive =
    Boolean(boostStatusQuery.data?.isActive) &&
    Boolean(boostExpiresAt && new Date(boostExpiresAt).getTime() > nowMs);

  useEffect(() => {
    if (!boostExpiresAt) return;
    const targetMs = new Date(boostExpiresAt).getTime();
    if (targetMs <= Date.now()) return;
    const id = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(id);
  }, [boostExpiresAt]);

  const boostSecondsLeft = boostActive && boostExpiresAt
    ? Math.max(0, Math.ceil((new Date(boostExpiresAt).getTime() - nowMs) / 1000))
    : 0;

  const restoreDismissed = (userId: string) => {
    setDismissedIds((prev) => {
      const next = new Set(prev);
      next.delete(userId);
      return next;
    });
  };

  const likeMutation = useMutation({
    mutationFn: ({
      profile,
      isSuperLike,
      introSentence,
      superLikeNote,
    }: {
      profile: ProposalItem;
      isSuperLike?: boolean;
      introSentence?: string;
      superLikeNote?: string;
      fromSuperLikeModal?: boolean;
    }) =>
      DiscoveryApi.likeProfile(profile.userId, {
        introSentence,
        isSuperLike,
        superLikeNote,
      }),
    onSuccess: (res, vars) => {
      if (vars.fromSuperLikeModal) {
        setDismissedIds((prev) => new Set(prev).add(vars.profile.userId));
        setSuperLikeTarget(null);
        setSuperLikeError(null);
      }
      if (res.isMutualMatch && res.conversationId && res.partnerPreview) {
        setPendingMutualMatch({
          conversationId: res.conversationId,
          stage: res.stage ?? 'icebreaker',
          isSuperLike: res.isSuperLike,
          compatibilityScore: res.compatibilityScore,
          partnerPreview: res.partnerPreview,
        });
      } else if (vars.isSuperLike) {
        toast.success(
          language === 'ar'
            ? 'تم إرسال إعجابك المميز (Super Like) بصدارة قائمة الطرف الآخر ★'
            : 'Super Like sent! Placed at the top of their inbox ★'
        );
      }
      void queryClient.invalidateQueries({ queryKey: QueryKeys.proposals });
      void queryClient.invalidateQueries({ queryKey: QueryKeys.topPicks });
      void queryClient.invalidateQueries({ queryKey: QueryKeys.outgoingRequests });
      void queryClient.invalidateQueries({ queryKey: QueryKeys.exploreCategories });
      void queryClient.invalidateQueries({ queryKey: QueryKeys.me });
    },
    onError: (err, vars) => {
      if (!vars.fromSuperLikeModal) {
        restoreDismissed(vars.profile.userId);
      }
      if (err instanceof ApiError && err.code === 'SUPER_LIKE_LIMIT_REACHED') {
        setSuperLikeTarget(null);
        setSuperLikeError(null);
        setUpgradePrompt({
          tone: 'super',
          title:
            language === 'ar'
              ? 'استنفدت إعجاباتك المميزة هذا الأسبوع'
              : 'Weekly Super Likes Used',
          desc:
            language === 'ar'
              ? 'احصل على 5 Super Likes أسبوعياً مع سولا الذهبية أو 10 مع الماسية (ومجاناً للفتيات الموثّقات).'
              : 'Get 5 weekly Super Likes with Sola Gold or 10 with Diamond (free for verified women).',
        });
        return;
      }
      if (err instanceof ApiError && err.code === 'DAILY_LIMIT_REACHED') {
        setSuperLikeTarget(null);
        setSuperLikeError(null);
        setUpgradePrompt({
          tone: 'gold',
          title:
            language === 'ar' ? 'بلغت الحد اليومي للباقة المجانية' : 'Daily Free Limit Reached',
          desc:
            language === 'ar'
              ? 'اشترك في سولا الذهبية لمقترحات يومية غير محدودة وتصفية متقدمة (مجاناً للفتيات الموثّقات).'
              : 'Upgrade to Sola Gold for unlimited daily proposals & advanced filters (free for verified women).',
        });
        return;
      }
      const errMsg = translateApiError(err, language);
      if (vars.fromSuperLikeModal) {
        // Keep SuperLikeNoteModal open (e.g. 422 Arabic Content Filter) so user can edit without losing the card
        setSuperLikeError(errMsg);
        return;
      }
      toast.error(errMsg);
    },
  });

  const passMutation = useMutation({
    mutationFn: (profile: ProposalItem) => DiscoveryApi.passProfile(profile.userId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: QueryKeys.proposals });
      void queryClient.invalidateQueries({ queryKey: QueryKeys.exploreCategories });
    },
    onError: (err, profile) => {
      restoreDismissed(profile.userId);
      toast.error(translateApiError(err, language));
    },
  });

  const undoMutation = useMutation({
    mutationFn: () => DiscoveryApi.undoLastPass(),
    onSuccess: (res) => {
      restoreDismissed(res.restoredUserId);
      toast.success(
        language === 'ar'
          ? 'تمت استعادة آخر ملف مرّرته بنجاح ↺'
          : 'Last passed profile restored ↺'
      );
      void queryClient.invalidateQueries({ queryKey: QueryKeys.proposals });
    },
    onError: (err) => {
      if (err instanceof ApiError && err.code === 'UPGRADE_REQUIRED') {
        setUpgradePrompt({
          tone: 'gold',
          title: language === 'ar' ? 'التراجع عن التمرير (Rewind)' : 'Rewind Last Pass',
          desc:
            language === 'ar'
              ? 'ميزة استرجاع آخر ملف متاحة في سولا الذهبية والماسية (ومجاناً للفتيات الموثّقات).'
              : 'Rewind your last pass with Sola Gold or Diamond (free for verified women).',
        });
        return;
      }
      toast.error(translateApiError(err, language));
    },
  });

  const boostMutation = useMutation({
    mutationFn: () => DiscoveryApi.activateBoost(),
    onSuccess: (res) => {
      setNowMs(Date.now());
      toast.success(
        language === 'ar'
          ? `تم تفعيل Boost لمدة ${Math.ceil(res.remainingSeconds / 60)} دقيقة! ملفك في الصدارة ⚡`
          : `Boost active for ${Math.ceil(res.remainingSeconds / 60)} min! You are at the top ⚡`
      );
      void queryClient.invalidateQueries({ queryKey: QueryKeys.boostStatus });
      void queryClient.invalidateQueries({ queryKey: QueryKeys.me });
    },
    onError: (err) => {
      if (
        err instanceof ApiError &&
        (err.code === 'UPGRADE_REQUIRED' || err.code === 'BOOST_LIMIT_REACHED')
      ) {
        setUpgradePrompt({
          tone: 'boost',
          title:
            err.code === 'BOOST_LIMIT_REACHED'
              ? language === 'ar'
                ? 'استنفدت حصتك الشهرية من Boost'
                : 'Monthly Boost Quota Used'
              : language === 'ar'
              ? 'عزّز ظهور ملفك لمدة 30 دقيقة'
              : 'Boost Your Profile for 30 Minutes',
          desc:
            language === 'ar'
              ? 'احصل على Boost شهرياً مع الذهبية أو 3 شهرياً مع الماسية (ومجاناً للفتيات الموثّقات).'
              : 'Get 1 monthly Boost with Gold or 3 with Diamond (free for verified women).',
        });
        return;
      }
      toast.error(translateApiError(err, language));
    },
  });

  const revealRequestMutation = useMutation({
    mutationFn: (targetUserId: string) => MediaApi.requestPhotoReveal(targetUserId),
    onSuccess: () => {
      toast.success(
        language === 'ar'
          ? 'تم إرسال طلب إظهار الصورة؛ ستظهر فور موافقة صاحبها.'
          : 'Photo reveal request sent; awaits owner approval.'
      );
      void queryClient.invalidateQueries({ queryKey: QueryKeys.proposals });
      void queryClient.invalidateQueries({ queryKey: QueryKeys.revealPermissions });
    },
    onError: (err) => {
      toast.error(translateApiError(err, language));
    },
  });

  const handleBoostPress = useCallback(() => {
    if (boostActive) {
      toast.info(
        language === 'ar'
          ? `تعزيز الظهور نشط الآن — المتبقي ${formatCountdown(boostSecondsLeft)}`
          : `Boost active — ${formatCountdown(boostSecondsLeft)} remaining`
      );
      return;
    }
    boostMutation.mutate();
  }, [boostActive, boostMutation, boostSecondsLeft, language, toast]);

  const handleToggleDraftVerified = useCallback(() => {
    setDraftVerifiedOnly((v) => !v);
  }, []);

  const handleChangeDraftAgeRange = useCallback((min?: number, max?: number) => {
    setDraftMinAge(min);
    setDraftMaxAge(max);
  }, []);

  const handleChangeDraftLocation = useCallback(
    ({
      governorateCode: nextGov,
      cityCode: nextCity,
    }: {
      governorateCode?: GovernorateCode;
      cityCode?: CityCode;
    }) => {
      setDraftGovernorate(nextGov);
      setDraftCity(nextCity);
    },
    []
  );

  if (!isReady) return <SolaLoader />;
  if (!isAuthenticated) return <Redirect href="/welcome" />;
  if (isLoadingMe) return <SolaLoader />;
  if (me && !me.user.onboardingCompleted) return <Redirect href="/onboarding" />;

  if (!me) {
    return (
      <ScreenShell>
        <View style={styles.centerBox}>
          <AlertCircle size={32} color={colors.danger} />
          <AppText size={14} color={colors.text} align="center">
            {language === 'ar'
              ? 'تعذّر تحميل بيانات حسابك. يرجى المحاولة مجدداً.'
              : 'Unable to load your profile. Please try again.'}
          </AppText>
          <GradientButton
            title={language === 'ar' ? 'إعادة المحاولة' : 'Retry'}
            variant="primary"
            size="md"
            icon={<RefreshCw size={16} color="#FFFFFF" />}
            onPress={() => void refreshMe()}
          />
        </View>
      </ScreenShell>
    );
  }

  const rawProposals = proposalsQuery.data?.proposals ?? [];
  const visibleProposals = rawProposals.filter((p) => !dismissedIds.has(p.userId));
  const quota = proposalsQuery.data?.quota;
  const activeTier = proposalsQuery.data?.effectiveTier ?? effectiveTier;
  const remainingSuperLikes =
    quota?.superLikes?.remainingThisWeek ?? me.entitlements.superLikes?.remainingThisWeek ?? 0;

  const activeFiltersCount =
    (filterGovernorate || filterCity ? 1 : 0) +
    (filterVerifiedOnly ? 1 : 0) +
    (filterMinAge !== undefined || filterMaxAge !== undefined ? 1 : 0);

  const filterCountryCode: CountryCode = me.privacySummary?.travelCityCode
    ? CITY_LOOKUPS[me.privacySummary.travelCityCode].countryCode
    : me.user.countryCode;

  const activeLocationPillText = (() => {
    if (filterCity && filterGovernorate) {
      return `${tText(GOVERNORATE_LOOKUPS[filterGovernorate].label, language)} • ${tText(
        CITY_LOOKUPS[filterCity].label,
        language
      )}`;
    }
    if (filterCity) {
      return tText(CITY_LOOKUPS[filterCity].label, language);
    }
    if (filterGovernorate) {
      return tText(GOVERNORATE_LOOKUPS[filterGovernorate].label, language);
    }
    return null;
  })();

  const handleDismissAndLike = (
    profile: ProposalItem,
    isSuperLike = false,
    introSentence?: string
  ) => {
    setDismissedIds((prev) => new Set(prev).add(profile.userId));
    likeMutation.mutate({
      profile,
      isSuperLike,
      introSentence,
      superLikeNote: isSuperLike ? introSentence : undefined,
    });
  };

  const openSuperLikeNoteModal = (profile: ProposalItem) => {
    setSuperLikeError(null);
    setSuperLikeTarget(profile);
  };

  const handleDismissAndPass = (profile: ProposalItem) => {
    setDismissedIds((prev) => new Set(prev).add(profile.userId));
    passMutation.mutate(profile);
  };

  const openFiltersModal = () => {
    setDraftGovernorate(filterGovernorate);
    setDraftCity(filterCity);
    setDraftVerifiedOnly(filterVerifiedOnly);
    setDraftMinAge(filterMinAge);
    setDraftMaxAge(filterMaxAge);
    setShowFilters(true);
  };

  const applyFilters = () => {
    const wantsAnyFilter =
      draftGovernorate !== undefined ||
      draftCity !== undefined ||
      draftVerifiedOnly ||
      draftMinAge !== undefined ||
      draftMaxAge !== undefined;

    if (wantsAnyFilter && !canUsePremium) {
      setShowFilters(false);
      router.push('/(tabs)/plans');
      return;
    }
    setFilterGovernorate(draftGovernorate);
    setFilterCity(draftCity);
    setFilterVerifiedOnly(draftVerifiedOnly);
    setFilterMinAge(draftMinAge);
    setFilterMaxAge(draftMaxAge);
    setDismissedIds(new Set());
    setShowFilters(false);
  };

  const clearFilters = () => {
    setFilterGovernorate(undefined);
    setFilterCity(undefined);
    setFilterVerifiedOnly(false);
    setFilterMinAge(undefined);
    setFilterMaxAge(undefined);
    setDraftGovernorate(undefined);
    setDraftCity(undefined);
    setDraftVerifiedOnly(false);
    setDraftMinAge(undefined);
    setDraftMaxAge(undefined);
    setDismissedIds(new Set());
    setShowFilters(false);
  };

  const activeCategoryMeta = activeExploreCategory
    ? EXPLORE_CATEGORY_LOOKUPS[activeExploreCategory]
    : null;

  return (
    <ScreenShell>
      {/* Ultra-Clean 1-Line Tinder Header */}
      <View style={[styles.topBar, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
        <SolaLogo size={28} showWordmark wordmarkSize={22} />

        <View style={[styles.topRight, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
          {activeTier === 'free' && quota ? (
            <View
              style={[
                styles.quotaChip,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <AppText latin size={11.5} weight="bold" color={colors.textSecondary}>
                {quota.remainingLikes}/{quota.likesLimit}
              </AppText>
            </View>
          ) : null}

          <Pressable
            onPress={openFiltersModal}
            style={[
              styles.filterBtn,
              {
                backgroundColor: activeFiltersCount > 0 ? colors.brandSoft : colors.surface,
                borderColor: activeFiltersCount > 0 ? colors.brandBorder : colors.border,
              },
            ]}
            accessibilityLabel="Discovery filters"
          >
            <SlidersHorizontal
              size={18}
              color={activeFiltersCount > 0 ? colors.brand : colors.text}
            />
            {activeFiltersCount > 0 ? (
              <View style={[styles.filterDot, { backgroundColor: colors.brand }]} />
            ) : null}
          </Pressable>
        </View>
      </View>

      {/* Active Explore Category & Location Filter Pills */}
      {(activeCategoryMeta || activeLocationPillText) && (
        <View
          style={[
            styles.categoryBarWrap,
            {
              flexDirection: isRTL ? 'row-reverse' : 'row',
              flexWrap: 'wrap',
              justifyContent: 'center',
              gap: 8,
            },
          ]}
        >
          {activeCategoryMeta && (
            <View
              style={[
                styles.categoryPill,
                {
                  backgroundColor: colors.brandSoft,
                  borderColor: colors.brandBorder,
                  flexDirection: isRTL ? 'row-reverse' : 'row',
                },
              ]}
            >
              <Compass size={14} color={colors.brand} />
              <AppText size={12.5} weight="bold" color={colors.brand}>
                {tText(activeCategoryMeta.title, language)}
              </AppText>
              <Pressable
                onPress={() => {
                  setDismissedIds(new Set());
                  router.setParams({ exploreCategory: '' });
                }}
                style={[styles.clearCatBtn, { backgroundColor: colors.card }]}
                accessibilityLabel="Clear explore category"
              >
                <X size={13} color={colors.brand} />
              </Pressable>
            </View>
          )}

          {activeLocationPillText && (
            <View
              style={[
                styles.categoryPill,
                {
                  backgroundColor: colors.verifiedSoft,
                  borderColor: colors.verifiedBorder,
                  flexDirection: isRTL ? 'row-reverse' : 'row',
                },
              ]}
            >
              <MapPin size={13} color={colors.verified} />
              <AppText size={12} weight="bold" color={colors.verified}>
                {activeLocationPillText}
              </AppText>
              <Pressable
                onPress={() => {
                  setFilterGovernorate(undefined);
                  setFilterCity(undefined);
                  setDraftGovernorate(undefined);
                  setDraftCity(undefined);
                  setDismissedIds(new Set());
                }}
                style={[styles.clearCatBtn, { backgroundColor: colors.card }]}
                accessibilityLabel="Clear location filter"
              >
                <X size={13} color={colors.verified} />
              </Pressable>
            </View>
          )}
        </View>
      )}

      {/* Center Stage: Full-Bleed 60fps Swipe Deck */}
      <View style={styles.deckStage}>
        {proposalsQuery.isLoading ? (
          <DiscoverCardSkeleton />
        ) : proposalsQuery.isError ? (
          <View style={styles.centerBox}>
            <AlertCircle size={34} color={colors.danger} />
            <AppText size={14} color={colors.text} align="center">
              {translateApiError(proposalsQuery.error, language)}
            </AppText>
            <GradientButton
              title={language === 'ar' ? 'إعادة المحاولة' : 'Retry'}
              variant="primary"
              size="md"
              icon={<RefreshCw size={16} color="#FFFFFF" />}
              onPress={() => void proposalsQuery.refetch()}
            />
          </View>
        ) : visibleProposals.length === 0 ? (
          <View
            style={[
              styles.emptyDeckCard,
              Shadows.soft,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <View style={[styles.emptyIconCircle, { backgroundColor: colors.brandSoft }]}>
              <Sparkles size={32} color={colors.brand} />
            </View>
            <AppText weight="bold" size={19} color={colors.text} align="center">
              {language === 'ar'
                ? 'تصفّحت جميع المقترحات المتاحة حالياً'
                : 'You have seen all current profiles'}
            </AppText>
            <AppText size={13.5} color={colors.textSecondary} align="center" lineHeight={21}>
              {language === 'ar'
                ? 'يمكنك تعديل الفلاتر، استكشاف فئة أخرى، أو استرجاع آخر تمرير.'
                : 'Try adjusting your filters, exploring another category, or rewinding your last pass.'}
            </AppText>
            <View style={styles.emptyActions}>
              {activeExploreCategory || activeFiltersCount > 0 ? (
                <GradientButton
                  title={language === 'ar' ? 'عرض كل المقترحات' : 'Show All Profiles'}
                  variant="primary"
                  size="md"
                  onPress={() => {
                    clearFilters();
                    router.setParams({ exploreCategory: '' });
                  }}
                />
              ) : (
                <GradientButton
                  title={language === 'ar' ? 'استكشف فئات أخرى' : 'Browse Explore Categories'}
                  variant="primary"
                  size="md"
                  icon={<Compass size={16} color="#FFFFFF" />}
                  onPress={() => router.push('/(tabs)/explore')}
                />
              )}
              <GradientButton
                title={language === 'ar' ? 'استرجاع آخر تمرير' : 'Rewind Last Pass'}
                variant="secondary"
                size="md"
                icon={<RotateCcw size={15} color={colors.text} />}
                loading={undoMutation.isPending}
                onPress={() => undoMutation.mutate()}
              />
            </View>
          </View>
        ) : (
          <SwipeDeck
            ref={deckRef}
            profiles={visibleProposals}
            onSwipeRight={(p) => handleDismissAndLike(p, false)}
            onSwipeLeft={(p) => handleDismissAndPass(p)}
            onSwipeUp={(p) => handleDismissAndLike(p, true)}
            onOpenDetails={(p) => setDetailProfile(p)}
          />
        )}
      </View>

      {/* Bottom 5 Floating Circular Tinder Action Buttons (1:1 Hierarchy) */}
      <DiscoverActionBar
        disabledDeck={visibleProposals.length === 0}
        rewinding={undoMutation.isPending}
        boosting={boostMutation.isPending}
        boostActive={boostActive}
        boostCountdown={formatCountdown(boostSecondsLeft)}
        remainingSuperLikes={remainingSuperLikes}
        onRewind={() => undoMutation.mutate()}
        onNope={() => deckRef.current?.swipeLeft()}
        onSuperLike={() => {
          const topProfile = visibleProposals[0];
          if (topProfile) {
            openSuperLikeNoteModal(topProfile);
          }
        }}
        onLike={() => deckRef.current?.swipeRight()}
        onBoost={handleBoostPress}
      />

      {/* Super Like Optional Note Modal */}
      <SuperLikeNoteModal
        profile={superLikeTarget}
        visible={Boolean(superLikeTarget)}
        submitting={likeMutation.isPending}
        errorText={superLikeError}
        remainingSuperLikes={remainingSuperLikes}
        onClearError={() => setSuperLikeError(null)}
        onClose={() => {
          setSuperLikeTarget(null);
          setSuperLikeError(null);
        }}
        onSubmit={(note) => {
          if (!superLikeTarget) return;
          likeMutation.mutate({
            profile: superLikeTarget,
            isSuperLike: true,
            superLikeNote: note,
            fromSuperLikeModal: true,
          });
        }}
      />

      {/* Expanded Profile Detail Sheet */}
      <ProfileDetailSheet
        profile={detailProfile}
        visible={Boolean(detailProfile)}
        canUsePremium={canUsePremium}
        submittingAction={likeMutation.isPending || passMutation.isPending}
        requestingReveal={revealRequestMutation.isPending}
        onClose={() => setDetailProfile(null)}
        onPass={(p) => handleDismissAndPass(p)}
        onSuperLike={(p, note) => handleDismissAndLike(p, true, note)}
        onLike={(p, note) => handleDismissAndLike(p, false, note)}
        onRequestReveal={(p) => revealRequestMutation.mutate(p.userId)}
        onUpgradePress={() => router.push('/(tabs)/plans')}
      />

      {/* Advanced Filters Modal */}
      <DiscoverFiltersModal
        visible={showFilters}
        canUsePremium={canUsePremium}
        filterCountryCode={filterCountryCode}
        draftGovernorate={draftGovernorate}
        draftCity={draftCity}
        draftVerifiedOnly={draftVerifiedOnly}
        draftMinAge={draftMinAge}
        draftMaxAge={draftMaxAge}
        onChangeLocation={handleChangeDraftLocation}
        onToggleVerifiedOnly={handleToggleDraftVerified}
        onChangeAgeRange={handleChangeDraftAgeRange}
        onReset={clearFilters}
        onApply={applyFilters}
        onClose={() => setShowFilters(false)}
      />

      {/* Upgrade Gate Modal (Super Like / Boost / Daily Cap / Rewind) */}
      <Modal
        visible={Boolean(upgradePrompt)}
        transparent
        animationType="fade"
        onRequestClose={() => setUpgradePrompt(null)}
      >
        <View style={[styles.centerModalBg, { backgroundColor: colors.overlay }]}>
          <View
            style={[
              styles.upgradeCard,
              Shadows.card,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <View
              style={[
                styles.upgradeIcon,
                {
                  backgroundColor:
                    upgradePrompt?.tone === 'boost'
                      ? colors.boostSoft
                      : upgradePrompt?.tone === 'super'
                      ? colors.verifiedSoft
                      : colors.goldSoft,
                },
              ]}
            >
              {upgradePrompt?.tone === 'boost' ? (
                <Zap size={28} color={colors.boost} fill={colors.boost} />
              ) : upgradePrompt?.tone === 'super' ? (
                <Star size={28} color={colors.superLike} fill={colors.superLike} />
              ) : (
                <Crown size={28} color={colors.gold} />
              )}
            </View>
            <AppText weight="bold" size={19} color={colors.text} align="center">
              {upgradePrompt?.title}
            </AppText>
            <AppText size={13.5} color={colors.textSecondary} align="center" lineHeight={21}>
              {upgradePrompt?.desc}
            </AppText>
            <GradientButton
              title={language === 'ar' ? 'استعراض الباقات' : 'View Plans'}
              variant="gold"
              size="md"
              onPress={() => {
                setUpgradePrompt(null);
                router.push('/(tabs)/plans');
              }}
            />
            <GradientButton
              title={language === 'ar' ? 'لاحقاً' : 'Maybe Later'}
              variant="ghost"
              size="sm"
              onPress={() => setUpgradePrompt(null)}
            />
          </View>
        </View>
      </Modal>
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
    paddingTop: 10,
    paddingHorizontal: 16,
    paddingBottom: 8,
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  topRight: {
    alignItems: 'center',
    gap: 8,
  },
  quotaChip: {
    borderWidth: 1,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  filterBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  filterDot: {
    position: 'absolute',
    top: 7,
    right: 7,
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  categoryBarWrap: {
    paddingHorizontal: 16,
    paddingBottom: 6,
    alignItems: 'center',
  },
  categoryPill: {
    alignItems: 'center',
    gap: 7,
    borderWidth: 1,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  clearCatBtn: {
    width: 20,
    height: 20,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  deckStage: {
    flex: 1,
    paddingHorizontal: 12,
    paddingTop: 2,
    paddingBottom: 6,
  },
  emptyDeckCard: {
    flex: 1,
    borderRadius: 24,
    borderWidth: 1,
    padding: 24,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 14,
  },
  emptyIconCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyActions: {
    width: '100%',
    maxWidth: 280,
    gap: 10,
    marginTop: 6,
  },
  centerModalBg: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 22,
  },
  upgradeCard: {
    width: '100%',
    maxWidth: 360,
    borderRadius: 24,
    borderWidth: 1,
    padding: 22,
    alignItems: 'center',
    gap: 12,
  },
  upgradeIcon: {
    width: 60,
    height: 60,
    borderRadius: 30,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
