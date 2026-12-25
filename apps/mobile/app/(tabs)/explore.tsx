import {
  CITY_LOOKUPS,
  EXPLORE_CATEGORY_CODES,
  EXPLORE_CATEGORY_LOOKUPS,
  type ExploreCategoryCode,
} from '@sola/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import {
  AlertCircle,
  BadgeCheck,
  CalendarClock,
  CheckCircle2,
  Compass,
  Crown,
  Gem,
  Heart,
  MapPin,
  Radio,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react-native';
import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { AppText } from '@/components/AppText';
import { BlurredPortrait } from '@/components/BlurredPortrait';
import { TopPicksSection } from '@/components/explore/TopPicksSection';
import { GradientButton } from '@/components/GradientButton';
import { ProfileDetailSheet } from '@/components/ProfileDetailSheet';
import { ScreenShell } from '@/components/ScreenShell';
import { ExploreGridSkeleton } from '@/components/Skeleton';
import { tText } from '@/constants/i18n';
import { RADIUS, Shadows } from '@/constants/theme';
import { useAuth } from '@/providers/AuthProvider';
import { useLanguage } from '@/providers/LanguageProvider';
import { useRealtime } from '@/providers/RealtimeProvider';
import { useTheme } from '@/providers/ThemeProvider';
import { useToast } from '@/providers/ToastProvider';
import { translateApiError } from '@/services/api-client';
import {
  DiscoveryApi,
  type CompatibilityQuizOption,
  type ProposalItem,
} from '@/services/api/discovery.api';
import { MediaApi } from '@/services/api/media.api';
import { QueryKeys } from '@/services/query-keys';

function getQuizOptionLabel(opt: CompatibilityQuizOption, language: 'ar' | 'en'): string {
  if (opt.label) return tText(opt.label, language);
  return language === 'ar' ? opt.ar ?? opt.en ?? opt.key : opt.en ?? opt.ar ?? opt.key;
}

export default function ExploreScreen() {
  const params = useLocalSearchParams<{ openQuiz?: string }>();
  const queryClient = useQueryClient();
  const { language, isRTL } = useLanguage();
  const { colors, isDark } = useTheme();
  const { isAuthenticated, me } = useAuth();
  const { setPendingMutualMatch } = useRealtime();
  const toast = useToast();

  const isOnboarded = isAuthenticated && Boolean(me?.user.onboardingCompleted);
  const effectiveTier = me?.entitlements.effectiveTier ?? 'free';
  const isDiamond = effectiveTier === 'diamond';
  const canUsePremium = effectiveTier !== 'free';

  // Quiz modal state
  const [showQuiz, setShowQuiz] = useState(false);
  const [quizStep, setQuizStep] = useState(0);
  const [quizAnswers, setQuizAnswers] = useState<Record<string, string>>({});
  const [selectedProfile, setSelectedProfile] = useState<ProposalItem | null>(null);

  const topPicksQuery = useQuery({
    queryKey: QueryKeys.topPicks,
    queryFn: () => DiscoveryApi.getTopPicks(),
    enabled: isOnboarded,
  });

  const categoriesQuery = useQuery({
    queryKey: QueryKeys.exploreCategories,
    queryFn: () => DiscoveryApi.getExploreCategories(),
    enabled: isOnboarded,
  });

  const shortlistQuery = useQuery({
    queryKey: QueryKeys.shortlist,
    queryFn: () => DiscoveryApi.getShortlist(),
    enabled: isOnboarded && isDiamond,
  });

  const quizQuery = useQuery({
    queryKey: QueryKeys.compatibilityQuiz,
    queryFn: () => DiscoveryApi.getCompatibilityQuiz(),
    enabled: isOnboarded,
  });

  const submitQuizMutation = useMutation({
    mutationFn: (answers: { questionId: string; selectedOptionKey: string }[]) =>
      DiscoveryApi.submitCompatibilityQuiz(answers),
    onSuccess: () => {
      setShowQuiz(false);
      if (params.openQuiz === '1') {
        router.setParams({ openQuiz: '' });
      }
      toast.success(
        language === 'ar'
          ? 'تم حفظ اختبار التوافق وتحديث دقة الترشيحات'
          : 'Compatibility quiz saved — match rankings updated'
      );
      void queryClient.invalidateQueries({ queryKey: QueryKeys.compatibilityQuiz });
      void queryClient.invalidateQueries({ queryKey: QueryKeys.proposals });
      void queryClient.invalidateQueries({ queryKey: QueryKeys.topPicks });
      void queryClient.invalidateQueries({ queryKey: QueryKeys.shortlist });
      void queryClient.invalidateQueries({ queryKey: QueryKeys.me });
    },
    onError: (err) => {
      toast.error(translateApiError(err, language));
    },
  });

  const likeMutation = useMutation({
    mutationFn: ({
      profile,
      isSuperLike,
      introSentence,
    }: {
      profile: ProposalItem;
      isSuperLike?: boolean;
      introSentence?: string;
    }) =>
      DiscoveryApi.likeProfile(profile.userId, {
        introSentence,
        isSuperLike,
        superLikeNote: isSuperLike ? introSentence : undefined,
      }),
    onSuccess: (res) => {
      setSelectedProfile(null);
      if (res.isMutualMatch && res.conversationId && res.partnerPreview) {
        setPendingMutualMatch({
          conversationId: res.conversationId,
          stage: res.stage ?? 'icebreaker',
          isSuperLike: res.isSuperLike,
          compatibilityScore: res.compatibilityScore,
          partnerPreview: res.partnerPreview,
        });
      } else {
        toast.success(
          language === 'ar'
            ? 'تم إرسال إعجابك بنجاح'
            : 'Interest sent successfully'
        );
      }
      void queryClient.invalidateQueries({ queryKey: QueryKeys.topPicks });
      void queryClient.invalidateQueries({ queryKey: QueryKeys.shortlist });
      void queryClient.invalidateQueries({ queryKey: QueryKeys.proposals });
      void queryClient.invalidateQueries({ queryKey: QueryKeys.outgoingRequests });
    },
    onError: (err) => toast.error(translateApiError(err, language)),
  });

  const passMutation = useMutation({
    mutationFn: (profile: ProposalItem) => DiscoveryApi.passProfile(profile.userId),
    onSuccess: () => {
      setSelectedProfile(null);
      void queryClient.invalidateQueries({ queryKey: QueryKeys.topPicks });
      void queryClient.invalidateQueries({ queryKey: QueryKeys.shortlist });
      void queryClient.invalidateQueries({ queryKey: QueryKeys.proposals });
    },
    onError: (err) => toast.error(translateApiError(err, language)),
  });

  const revealRequestMutation = useMutation({
    mutationFn: (targetUserId: string) => MediaApi.requestPhotoReveal(targetUserId),
    onSuccess: () => {
      toast.success(
        language === 'ar'
          ? 'تم إرسال طلب إظهار الصورة بنجاح.'
          : 'Photo reveal request sent.'
      );
      void queryClient.invalidateQueries({ queryKey: QueryKeys.topPicks });
      void queryClient.invalidateQueries({ queryKey: QueryKeys.shortlist });
    },
    onError: (err) => toast.error(translateApiError(err, language)),
  });

  const isRefreshing =
    topPicksQuery.isRefetching ||
    categoriesQuery.isRefetching ||
    shortlistQuery.isRefetching ||
    quizQuery.isRefetching;

  const handleRefresh = () => {
    void Promise.all([
      topPicksQuery.refetch(),
      categoriesQuery.refetch(),
      isDiamond ? shortlistQuery.refetch() : Promise.resolve(),
      quizQuery.refetch(),
    ]);
  };

  const getCategoryTheme = (code: ExploreCategoryCode) => {
    switch (code) {
      case 'ready_soon':
        return {
          bg: isDark ? '#25181C' : '#FFF1F4',
          border: colors.brandBorder,
          accent: colors.brand,
          Icon: CalendarClock,
        };
      case 'verified_id':
        return {
          bg: isDark ? '#14202B' : '#EDF7FF',
          border: colors.verifiedBorder,
          accent: colors.verified,
          Icon: BadgeCheck,
        };
      case 'same_city':
        return {
          bg: isDark ? '#132420' : '#EBFBF4',
          border: colors.likeBorder,
          accent: colors.like,
          Icon: MapPin,
        };
      case 'active_now':
        return {
          bg: isDark ? '#15251E' : '#ECFAF3',
          border: colors.likeBorder,
          accent: colors.like,
          Icon: Radio,
        };
      case 'new_members':
        return {
          bg: isDark ? '#241F13' : '#FEF8E7',
          border: colors.goldBorder,
          accent: colors.goldDeep,
          Icon: Sparkles,
        };
      case 'family_oriented':
      default:
        return {
          bg: isDark ? '#1D1829' : '#F4F0FF',
          border: colors.boostBorder,
          accent: colors.boost,
          Icon: ShieldCheck,
        };
    }
  };

  const categories =
    categoriesQuery.data?.categories ??
    EXPLORE_CATEGORY_CODES.map((code) => ({
      ...EXPLORE_CATEGORY_LOOKUPS[code],
      count: 0,
    }));

  const vipShortlist = shortlistQuery.data?.shortlist ?? [];
  const quizQuestions = useMemo(
    () => quizQuery.data?.questions ?? [],
    [quizQuery.data?.questions]
  );
  const quizCompleted = Boolean(quizQuery.data?.quizCompleted ?? me?.profile?.quizCompleted);
  const currentQuizQ = quizQuestions[quizStep] ?? null;
  const quizModalVisible = showQuiz || (params.openQuiz === '1' && isOnboarded);

  const openQuizModal = useCallback(() => {
    const prefilled: Record<string, string> = {};
    for (const q of quizQuestions) {
      if (q.selectedOptionKey) prefilled[q.id] = q.selectedOptionKey;
    }
    setQuizAnswers(prefilled);
    setQuizStep(0);
    setShowQuiz(true);
  }, [quizQuestions]);

  const closeQuizModal = useCallback(() => {
    setShowQuiz(false);
    setQuizStep(0);
    if (params.openQuiz === '1') {
      router.setParams({ openQuiz: '' });
    }
  }, [params.openQuiz]);

  const handleSelectPick = useCallback((pick: ProposalItem) => {
    setSelectedProfile(pick);
  }, []);

  const handleSelectQuizOption = (questionId: string, optionKey: string) => {
    const baseAnswers: Record<string, string> = {};
    for (const q of quizQuestions) {
      if (q.selectedOptionKey) baseAnswers[q.id] = q.selectedOptionKey;
    }
    const nextAnswers = { ...baseAnswers, ...quizAnswers, [questionId]: optionKey };
    setQuizAnswers(nextAnswers);
    if (quizStep < quizQuestions.length - 1) {
      setQuizStep((s) => s + 1);
      return;
    }
    const payload = Object.entries(nextAnswers).map(([qId, selectedOptionKey]) => ({
      questionId: qId,
      selectedOptionKey,
    }));
    submitQuizMutation.mutate(payload);
  };

  return (
    <ScreenShell>
      {/* Crisp Header */}
      <View style={[styles.header, { borderBottomColor: colors.divider }]}>
        <View style={[styles.inline, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
          <Compass size={22} color={colors.brand} />
          <AppText weight="bold" size={23} color={colors.text}>
            {language === 'ar' ? 'استكشف' : 'Explore'}
          </AppText>
        </View>
        <AppText size={13} color={colors.textSecondary}>
          {language === 'ar'
            ? 'اختر فئة تناسب أولوياتك في الزواج — متاحة مجاناً لجميع الأعضاء'
            : 'Browse curated marriage categories — open free for every member'}
        </AppText>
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
        {/* Section 0: Daily Top Picks Strip with Live Countdown */}
        <TopPicksSection
          picks={topPicksQuery.data?.picks ?? []}
          resetsAt={topPicksQuery.data?.resetsAt ?? null}
          isLoading={topPicksQuery.isLoading}
          isError={topPicksQuery.isError}
          errorText={
            topPicksQuery.isError ? translateApiError(topPicksQuery.error, language) : null
          }
          onRetry={() => void topPicksQuery.refetch()}
          onSelectPick={handleSelectPick}
        />

        {/* 2-Column Editorial Categories Grid */}
        {categoriesQuery.isLoading ? (
          <ExploreGridSkeleton />
        ) : categoriesQuery.isError ? (
          <View
            style={[
              styles.errorBox,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <AlertCircle size={28} color={colors.danger} />
            <AppText size={13.5} color={colors.textSecondary} align="center">
              {translateApiError(categoriesQuery.error, language)}
            </AppText>
            <GradientButton
              title={language === 'ar' ? 'إعادة المحاولة' : 'Retry'}
              variant="primary"
              size="sm"
              icon={<RefreshCw size={14} color="#FFFFFF" />}
              onPress={() => void categoriesQuery.refetch()}
            />
          </View>
        ) : (
          <View style={[styles.grid, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
            {categories.map((cat) => {
              const theme = getCategoryTheme(cat.code);
              const Icon = theme.Icon;
              return (
                <Pressable
                  key={cat.code}
                  onPress={() => {
                    router.push({
                      pathname: '/(tabs)',
                      params: { exploreCategory: cat.code },
                    });
                  }}
                  style={[
                    styles.catCard,
                    Shadows.soft,
                    {
                      backgroundColor: theme.bg,
                      borderColor: theme.border,
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.catTopRow,
                      { flexDirection: isRTL ? 'row-reverse' : 'row' },
                    ]}
                  >
                    <View style={[styles.catIconWrap, { backgroundColor: colors.card }]}>
                      <Icon size={20} color={theme.accent} />
                    </View>
                    <View style={[styles.countPill, { backgroundColor: colors.card }]}>
                      <AppText latin size={11.5} weight="bold" color={theme.accent}>
                        {cat.count}
                      </AppText>
                    </View>
                  </View>

                  <View style={{ gap: 4 }}>
                    <AppText weight="bold" size={15} color={colors.text} numberOfLines={2}>
                      {tText(cat.title, language)}
                    </AppText>
                    <AppText size={11.5} color={colors.textSecondary} numberOfLines={2} lineHeight={17}>
                      {tText(cat.description, language)}
                    </AppText>
                  </View>
                </Pressable>
              );
            })}
          </View>
        )}

        {/* Section 2: Weekly VIP Shortlist (3 Curated Picks) */}
        <View style={styles.sectionBlock}>
          <View style={[styles.rowBetween, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
            <View style={[styles.inline, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
              <Gem size={18} color={colors.text} />
              <AppText weight="bold" size={17} color={colors.text}>
                {language === 'ar' ? 'ترشيح الأسبوع VIP' : 'Weekly VIP Shortlist'}
              </AppText>
            </View>
            <View style={[styles.vipTag, { backgroundColor: colors.surface }]}>
              <AppText latin size={10.5} weight="bold" color={colors.text}>
                3 PICKS
              </AppText>
            </View>
          </View>

          {!isDiamond ? (
            <Pressable
              onPress={() => router.push('/(tabs)/plans')}
              style={[
                styles.vipUpgradeCard,
                Shadows.card,
                {
                  backgroundColor: isDark ? '#1C2128' : '#18181B',
                  borderColor: isDark ? '#373F4C' : '#27272A',
                },
              ]}
            >
              <View style={[styles.inline, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                <Crown size={20} color={colors.gold} />
                <AppText weight="bold" size={16} color="#FFFFFF">
                  {language === 'ar'
                    ? 'افتح ترشيح الأسبوع المنتقى (3 مطابقات)'
                    : 'Unlock Weekly Curated Shortlist (3 Picks)'}
                </AppText>
              </View>
              <AppText size={13} color="#A1A1AA" lineHeight={20}>
                {language === 'ar'
                  ? 'أعلى 3 ملفات توافقاً وجدية منتقاة لك كل أسبوع — متاحة مع سولا الماسية ومجاناً للفتيات الموثّقات.'
                  : 'Top 3 highest-compatibility serious profiles picked weekly — included with Diamond & free for verified women.'}
              </AppText>
              <View style={[styles.vipCtaPill, { backgroundColor: colors.gold }]}>
                <AppText size={12.5} weight="bold" color="#111418">
                  {language === 'ar' ? 'استعراض الباقة الماسية' : 'Explore Sola Diamond'}
                </AppText>
              </View>
            </Pressable>
          ) : shortlistQuery.isLoading ? (
            <View style={styles.loaderBox}>
              <ActivityIndicator color={colors.brand} />
            </View>
          ) : vipShortlist.length === 0 ? (
            <View
              style={[
                styles.emptyVip,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <AppText size={13} color={colors.textSecondary} align="center">
                {language === 'ar'
                  ? 'تم عرض جميع ترشيحات هذا الأسبوع — تتجدد بداية الأسبوع القادم.'
                  : 'All curated picks for this week have been viewed — refreshes next week.'}
              </AppText>
            </View>
          ) : (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={[
                styles.vipScrollRow,
                { flexDirection: isRTL ? 'row-reverse' : 'row' },
              ]}
            >
              {vipShortlist.map((pick) => {
                const photo = pick.photos.find((ph) => ph.isPrimary) ?? pick.photos[0] ?? null;
                const city = pick.effectiveCityCode
                  ? tText(CITY_LOOKUPS[pick.effectiveCityCode].label, language)
                  : null;
                return (
                  <Pressable
                    key={pick.userId}
                    onPress={() => setSelectedProfile(pick)}
                    style={[
                      styles.vipCard,
                      Shadows.soft,
                      { backgroundColor: colors.card, borderColor: colors.border },
                    ]}
                  >
                    <BlurredPortrait
                      blurredUrl={photo?.blurredUrl ?? null}
                      originalUrl={photo?.originalUrl ?? null}
                      isBlurred={pick.isBlurred}
                      isVerified={pick.idVerified}
                      isOnlineNow={pick.isOnlineNow}
                      compact
                      borderRadius={RADIUS.md}
                      style={styles.vipPhoto}
                    />
                    <View style={styles.vipBody}>
                      <AppText weight="bold" size={14.5} color={colors.text} numberOfLines={1}>
                        {pick.firstName ?? (language === 'ar' ? 'عضو' : 'Member')}
                        {pick.age ? `، ${pick.age}` : ''}
                      </AppText>
                      <AppText size={11.5} color={colors.textSecondary} numberOfLines={1}>
                        {city ?? '—'} • {pick.compatibilityScore}%
                      </AppText>
                    </View>
                  </Pressable>
                );
              })}
            </ScrollView>
          )}
        </View>

        {/* Section 3: 30-Second Quick Compatibility Quiz */}
        <Pressable
          onPress={openQuizModal}
          style={[
            styles.quizCard,
            Shadows.soft,
            {
              backgroundColor: colors.card,
              borderColor: quizCompleted ? colors.likeBorder : colors.brandBorder,
            },
          ]}
        >
          <View style={[styles.rowBetween, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
            <View style={[styles.inline, { flex: 1, flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
              <View
                style={[
                  styles.quizIconWrap,
                  { backgroundColor: quizCompleted ? colors.likeSoft : colors.brandSoft },
                ]}
              >
                {quizCompleted ? (
                  <CheckCircle2 size={20} color={colors.like} />
                ) : (
                  <Heart size={20} color={colors.brand} />
                )}
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <AppText weight="bold" size={15} color={colors.text}>
                  {language === 'ar'
                    ? 'اختبار التوافق السريع (30 ثانية)'
                    : '30-Second Compatibility Quiz'}
                </AppText>
                <AppText size={12.5} color={colors.textSecondary}>
                  {quizCompleted
                    ? language === 'ar'
                      ? 'مكتمل ✓ اضغط لتحديث إجاباتك ورفع دقة التوافق'
                      : 'Completed ✓ Tap to refine answers anytime'
                    : language === 'ar'
                    ? 'أجب عن أسئلة سريعة لرفع دقة حساب التوافق بينك وبين المرشحين'
                    : 'Answer quick marriage questions to boost compatibility accuracy'}
                </AppText>
              </View>
            </View>
          </View>
        </Pressable>
      </ScrollView>

      {/* Top Pick / VIP Pick Detail Sheet */}
      <ProfileDetailSheet
        profile={selectedProfile}
        visible={Boolean(selectedProfile)}
        canUsePremium={canUsePremium}
        submittingAction={likeMutation.isPending || passMutation.isPending}
        requestingReveal={revealRequestMutation.isPending}
        onClose={() => setSelectedProfile(null)}
        onPass={(p) => passMutation.mutate(p)}
        onSuperLike={(p, note) =>
          likeMutation.mutate({ profile: p, isSuperLike: true, introSentence: note })
        }
        onLike={(p, note) =>
          likeMutation.mutate({ profile: p, isSuperLike: false, introSentence: note })
        }
        onRequestReveal={(p) => revealRequestMutation.mutate(p.userId)}
        onUpgradePress={() => router.push('/(tabs)/plans')}
      />

      {/* Compatibility Quiz Modal */}
      <Modal
        visible={quizModalVisible}
        transparent
        animationType="slide"
        onRequestClose={closeQuizModal}
      >
        <View style={[styles.modalBackdrop, { backgroundColor: colors.overlay }]}>
          <View
            style={[
              styles.modalSheet,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <View style={[styles.rowBetween, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
              <AppText weight="bold" size={17} color={colors.text}>
                {language === 'ar' ? 'اختبار التوافق السريع' : 'Compatibility Quiz'}
              </AppText>
              <Pressable
                onPress={closeQuizModal}
                style={[styles.closeCircle, { backgroundColor: colors.surface }]}
              >
                <X size={18} color={colors.text} />
              </Pressable>
            </View>

            {quizQuestions.length === 0 ? (
              <View style={styles.loaderBox}>
                <ActivityIndicator color={colors.brand} />
              </View>
            ) : currentQuizQ ? (
              <View style={{ gap: 12 }}>
                <View style={[styles.quizProgressTrack, { backgroundColor: colors.surface }]}>
                  <View
                    style={[
                      styles.quizProgressFill,
                      {
                        width: `${((quizStep + 1) / quizQuestions.length) * 100}%`,
                        backgroundColor: colors.brand,
                      },
                    ]}
                  />
                </View>

                <AppText latin size={12} weight="bold" color={colors.textMuted}>
                  {quizStep + 1} / {quizQuestions.length}
                </AppText>

                <AppText weight="bold" size={17} color={colors.text} lineHeight={26}>
                  {tText(currentQuizQ.question, language)}
                </AppText>

                <View style={{ gap: 8 }}>
                  {currentQuizQ.options.map((opt) => {
                    const selected =
                      (quizAnswers[currentQuizQ.id] ?? currentQuizQ.selectedOptionKey) ===
                      opt.key;
                    return (
                      <Pressable
                        key={opt.key}
                        disabled={submitQuizMutation.isPending}
                        onPress={() => handleSelectQuizOption(currentQuizQ.id, opt.key)}
                        style={[
                          styles.quizOptionBtn,
                          {
                            backgroundColor: selected ? colors.brandSoft : colors.surface,
                            borderColor: selected ? colors.brand : colors.border,
                          },
                        ]}
                      >
                        <AppText
                          size={14}
                          weight={selected ? 'bold' : 'medium'}
                          color={selected ? colors.brand : colors.text}
                        >
                          {getQuizOptionLabel(opt, language)}
                        </AppText>
                      </Pressable>
                    );
                  })}
                </View>

                {submitQuizMutation.isPending ? (
                  <ActivityIndicator color={colors.brand} />
                ) : null}
              </View>
            ) : null}
          </View>
        </View>
      </Modal>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  header: {
    paddingTop: 14,
    paddingHorizontal: 18,
    paddingBottom: 12,
    gap: 4,
    borderBottomWidth: 1,
  },
  inline: {
    alignItems: 'center',
    gap: 8,
  },
  rowBetween: {
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  scroll: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 32,
    gap: 18,
  },
  loaderBox: {
    paddingVertical: 32,
    alignItems: 'center',
  },
  errorBox: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: 20,
    alignItems: 'center',
    gap: 12,
  },
  grid: {
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 11,
  },
  catCard: {
    width: '48%',
    minHeight: 146,
    borderRadius: RADIUS.lg,
    borderWidth: 1.2,
    padding: 14,
    justifyContent: 'space-between',
    gap: 12,
  },
  catTopRow: {
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  catIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  countPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
  },
  sectionBlock: {
    gap: 10,
  },
  vipTag: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
  },
  vipUpgradeCard: {
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    padding: 18,
    gap: 10,
    alignItems: 'flex-start',
  },
  vipCtaPill: {
    borderRadius: RADIUS.pill,
    paddingHorizontal: 16,
    paddingVertical: 8,
    marginTop: 4,
  },
  emptyVip: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: 18,
  },
  vipScrollRow: {
    gap: 11,
    paddingVertical: 2,
  },
  vipCard: {
    width: 158,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    overflow: 'hidden',
  },
  vipPhoto: {
    width: '100%',
    height: 174,
  },
  vipBody: {
    padding: 10,
    gap: 2,
  },
  quizCard: {
    borderRadius: RADIUS.lg,
    borderWidth: 1.2,
    padding: 15,
  },
  quizIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 15,
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalBackdrop: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  modalSheet: {
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    borderWidth: 1,
    padding: 20,
    paddingBottom: 28,
    gap: 14,
  },
  closeCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    justifyContent: 'center',
    alignItems: 'center',
  },
  quizProgressTrack: {
    height: 5,
    borderRadius: 3,
    overflow: 'hidden',
  },
  quizProgressFill: {
    height: '100%',
    borderRadius: 3,
  },
  quizOptionBtn: {
    borderRadius: RADIUS.md,
    borderWidth: 1.2,
    paddingHorizontal: 14,
    paddingVertical: 13,
  },
});
