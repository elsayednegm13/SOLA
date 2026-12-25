import {
  LIKES_FILTER_CODES,
  LIKES_FILTER_LOOKUPS,
  MATCH_REQUEST_STATUS_LOOKUPS,
  type LikesFilterCode,
} from '@sola/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import {
  AlertCircle,
  BadgeCheck,
  Clock,
  Crown,
  Gem,
  Lock,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  Star,
  X,
} from 'lucide-react-native';
import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { AppConfirmModal } from '@/components/AppConfirmModal';
import { AppText } from '@/components/AppText';
import { BlurredPortrait } from '@/components/BlurredPortrait';
import { GradientButton } from '@/components/GradientButton';
import { KeyboardSafeModal } from '@/components/KeyboardSafeView';
import { IcebreakerPickerModal } from '@/components/requests/IcebreakerPickerModal';
import { LikesGridCard } from '@/components/requests/LikesGridCard';
import { ScreenShell } from '@/components/ScreenShell';
import { LikesGridSkeleton } from '@/components/Skeleton';
import { tText } from '@/constants/i18n';
import { RADIUS, Shadows } from '@/constants/theme';
import { useScreenProtection } from '@/hooks/useScreenProtection';
import { useAuth } from '@/providers/AuthProvider';
import { useLanguage } from '@/providers/LanguageProvider';
import { useTheme } from '@/providers/ThemeProvider';
import { useToast } from '@/providers/ToastProvider';
import { translateApiError } from '@/services/api-client';
import { DiscoveryApi } from '@/services/api/discovery.api';
import {
  RequestsApi,
  type IncomingMatchRequestItem,
} from '@/services/api/requests.api';
import { QueryKeys } from '@/services/query-keys';

export default function RequestsScreen() {
  useScreenProtection({ screenKey: 'sola-requests' });

  const queryClient = useQueryClient();
  const { language, isRTL } = useLanguage();
  const { colors } = useTheme();
  const { isAuthenticated, me } = useAuth();
  const toast = useToast();

  const isOnboarded = isAuthenticated && Boolean(me?.user.onboardingCompleted);
  const isFemale = me?.user.gender === 'female';

  const [activeTab, setActiveTab] = useState<'likes' | 'sent'>('likes');
  const [likesFilter, setLikesFilter] = useState<LikesFilterCode>('all');
  const [previewReq, setPreviewReq] = useState<IncomingMatchRequestItem | null>(null);
  const [declineTargetReq, setDeclineTargetReq] = useState<IncomingMatchRequestItem | null>(null);
  const [pickingFor, setPickingFor] = useState<IncomingMatchRequestItem | null>(null);
  const [selectedQId, setSelectedQId] = useState<string | null>(null);

  const incomingQuery = useQuery({
    queryKey: [...QueryKeys.incomingRequests, likesFilter],
    queryFn: () => RequestsApi.getIncoming(likesFilter),
    enabled: isOnboarded,
  });

  const outgoingQuery = useQuery({
    queryKey: QueryKeys.outgoingRequests,
    queryFn: () => RequestsApi.getOutgoing(),
    enabled: isOnboarded,
  });

  const admirersQuery = useQuery({
    queryKey: [...QueryKeys.admirers, likesFilter],
    queryFn: () => DiscoveryApi.getAdmirers(likesFilter),
    enabled: isOnboarded,
  });

  const questionsQuery = useQuery({
    queryKey: QueryKeys.icebreakerQuestions,
    queryFn: () => RequestsApi.getIcebreakerQuestions(),
    enabled: isOnboarded && Boolean(pickingFor),
  });

  const acceptMutation = useMutation({
    mutationFn: ({ requestId, questionId }: { requestId: string; questionId: string }) =>
      RequestsApi.accept(requestId, questionId),
    onSuccess: (res) => {
      setPickingFor(null);
      setPreviewReq(null);
      void queryClient.invalidateQueries({ queryKey: QueryKeys.incomingRequests });
      void queryClient.invalidateQueries({ queryKey: QueryKeys.admirers });
      void queryClient.invalidateQueries({ queryKey: QueryKeys.conversations });
      if (res.stage === 'chat') {
        router.push({ pathname: '/chat/[id]', params: { id: res.conversationId } });
      } else {
        router.push({ pathname: '/icebreaker/[id]', params: { id: res.conversationId } });
      }
    },
    onError: (err) => {
      toast.error(translateApiError(err, language));
    },
  });

  const declineMutation = useMutation({
    mutationFn: (requestId: string) => RequestsApi.decline(requestId),
    onSuccess: () => {
      setPreviewReq(null);
      setDeclineTargetReq(null);
      toast.info(
        language === 'ar' ? 'تم الاعتذار عن الطلب باحترام.' : 'Request passed respectfully.'
      );
      void queryClient.invalidateQueries({ queryKey: QueryKeys.incomingRequests });
      void queryClient.invalidateQueries({ queryKey: QueryKeys.admirers });
    },
    onError: (err) => {
      setDeclineTargetReq(null);
      toast.error(translateApiError(err, language));
    },
  });

  const incomingRequests = incomingQuery.data?.requests ?? [];
  const dailyCap = incomingQuery.data?.dailyCap ?? 10;
  const receivedToday = incomingQuery.data?.receivedToday ?? 0;
  const outgoingRequests = outgoingQuery.data?.requests ?? [];
  const questions = questionsQuery.data?.questions ?? [];
  const effectiveSelectedQId = selectedQId ?? questions[0]?.id ?? null;

  const isLockedAdmirers = Boolean(admirersQuery.data?.isLocked);
  const lockedAdmirersList =
    admirersQuery.data && admirersQuery.data.isLocked ? admirersQuery.data.admirers : [];

  const likesCount = Math.max(incomingRequests.length, admirersQuery.data?.totalCount ?? 0);

  const isRefreshing =
    incomingQuery.isRefetching || outgoingQuery.isRefetching || admirersQuery.isRefetching;

  const handleRefresh = () => {
    void Promise.all([
      incomingQuery.refetch(),
      outgoingQuery.refetch(),
      admirersQuery.refetch(),
    ]);
  };

  const openQuestionPicker = useCallback((req: IncomingMatchRequestItem) => {
    setPreviewReq(null);
    setSelectedQId(null);
    setPickingFor(req);
  }, []);

  const handleConfirmAccept = useCallback(() => {
    if (!pickingFor || !effectiveSelectedQId) return;
    acceptMutation.mutate({
      requestId: pickingFor.requestId,
      questionId: effectiveSelectedQId,
    });
  }, [acceptMutation, effectiveSelectedQId, pickingFor]);

  return (
    <ScreenShell>
      {/* Crisp Header + Segmented Control */}
      <View style={[styles.header, { borderBottomColor: colors.divider }]}>
        <View style={[styles.rowBetween, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
          <View style={[styles.inline, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
            <Star size={21} color={colors.gold} fill={colors.gold} />
            <AppText weight="bold" size={22} color={colors.text}>
              {language === 'ar' ? 'المعجبون والطلبات' : 'Likes You'}
            </AppText>
          </View>
          {likesCount > 0 ? (
            <View style={[styles.goldCountPill, { backgroundColor: colors.goldSoft, borderColor: colors.goldBorder }]}>
              <AppText latin size={12} weight="bold" color={colors.goldDeep}>
                {likesCount}
              </AppText>
            </View>
          ) : null}
        </View>

        {/* 2-Tab Segmented Control */}
        <View
          style={[
            styles.segmentBar,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              flexDirection: isRTL ? 'row-reverse' : 'row',
            },
          ]}
        >
          <Pressable
            onPress={() => setActiveTab('likes')}
            style={[
              styles.segmentBtn,
              activeTab === 'likes' && [Shadows.soft, { backgroundColor: colors.card }],
            ]}
          >
            <AppText
              size={13}
              weight={activeTab === 'likes' ? 'bold' : 'medium'}
              color={activeTab === 'likes' ? colors.text : colors.textMuted}
              align="center"
            >
              {language === 'ar'
                ? `أبدوا اهتمامهم بك (${likesCount})`
                : `Likes You (${likesCount})`}
            </AppText>
          </Pressable>

          <Pressable
            onPress={() => setActiveTab('sent')}
            style={[
              styles.segmentBtn,
              activeTab === 'sent' && [Shadows.soft, { backgroundColor: colors.card }],
            ]}
          >
            <AppText
              size={13}
              weight={activeTab === 'sent' ? 'bold' : 'medium'}
              color={activeTab === 'sent' ? colors.text : colors.textMuted}
              align="center"
            >
              {language === 'ar'
                ? `طلباتي المرسلة (${outgoingRequests.length})`
                : `Sent (${outgoingRequests.length})`}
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
        {activeTab === 'likes' ? (
          <>
            {/* Daily Comfort Cap Bar (Women Protection Rule) */}
            {isFemale && (
              <View
                style={[
                  styles.capCard,
                  Shadows.soft,
                  { backgroundColor: colors.card, borderColor: colors.likeBorder },
                ]}
              >
                <View style={[styles.rowBetween, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                  <View style={[styles.inline, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                    <ShieldCheck size={16} color={colors.like} />
                    <AppText size={13} weight="bold" color={colors.text}>
                      {language === 'ar' ? 'الحد اليومي لحماية راحتك' : 'Daily Comfort Cap'}
                    </AppText>
                  </View>
                  <AppText latin size={12.5} weight="bold" color={colors.like}>
                    {receivedToday} / {dailyCap}
                  </AppText>
                </View>
                <View style={[styles.track, { backgroundColor: colors.surface }]}>
                  <View
                    style={[
                      styles.fill,
                      {
                        backgroundColor: colors.like,
                        width: `${Math.min(100, dailyCap > 0 ? (receivedToday / dailyCap) * 100 : 0)}%`,
                      },
                    ]}
                  />
                </View>
                <Pressable onPress={() => router.push('/privacy')}>
                  <AppText size={12} color={colors.brand} weight="bold">
                    {language === 'ar'
                      ? 'تعديل الحد اليومي وإعدادات الخصوصية ←'
                      : 'Adjust daily cap & privacy →'}
                  </AppText>
                </Pressable>
              </View>
            )}

            {/* Horizontal Likes You Filter Chips */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={[
                styles.filterChipsRow,
                { flexDirection: isRTL ? 'row-reverse' : 'row' },
              ]}
            >
              {LIKES_FILTER_CODES.map((code) => {
                const active = likesFilter === code;
                const label =
                  code === 'verified'
                    ? language === 'ar'
                      ? 'الموثّقون'
                      : 'Verified'
                    : code === 'active_now'
                    ? language === 'ar'
                      ? 'نشط الآن'
                      : 'Active Now'
                    : code === 'super_like'
                    ? language === 'ar'
                      ? 'سوبر لايك'
                      : 'Super Like'
                    : tText(LIKES_FILTER_LOOKUPS[code], language);

                return (
                  <Pressable
                    key={code}
                    onPress={() => setLikesFilter(code)}
                    style={[
                      styles.filterChip,
                      {
                        backgroundColor: active ? colors.brand : colors.card,
                        borderColor: active ? colors.brand : colors.border,
                      },
                    ]}
                  >
                    <AppText
                      size={12.5}
                      weight={active ? 'bold' : 'semibold'}
                      color={active ? '#FFFFFF' : colors.textSecondary}
                    >
                      {label}
                    </AppText>
                  </Pressable>
                );
              })}
            </ScrollView>

            {/* Main Likes You 2-Column Tinder Gold Grid */}
            {incomingQuery.isLoading && admirersQuery.isLoading ? (
              <LikesGridSkeleton />
            ) : incomingQuery.isError && admirersQuery.isError ? (
              <View
                style={[
                  styles.emptyBox,
                  { backgroundColor: colors.card, borderColor: colors.border },
                ]}
              >
                <AlertCircle size={28} color={colors.danger} />
                <AppText size={13} color={colors.textSecondary} align="center">
                  {translateApiError(incomingQuery.error, language)}
                </AppText>
                <GradientButton
                  title={language === 'ar' ? 'إعادة المحاولة' : 'Retry'}
                  variant="primary"
                  size="sm"
                  icon={<RefreshCw size={14} color="#FFFFFF" />}
                  onPress={handleRefresh}
                />
              </View>
            ) : isLockedAdmirers && !isFemale && lockedAdmirersList.length > 0 ? (
              /* Free Male Locked Tinder Gold Grid */
              <View style={{ gap: 14 }}>
                <View
                  style={[
                    styles.goldBanner,
                    { backgroundColor: colors.goldSoft, borderColor: colors.goldBorder },
                  ]}
                >
                  <Crown size={20} color={colors.goldDeep} />
                  <AppText weight="bold" size={14.5} color={colors.text} align="center">
                    {language === 'ar'
                      ? `أبدى ${lockedAdmirersList.length} عضو اهتماماً بملفك — افتحهم بسولا الذهبية`
                      : `${lockedAdmirersList.length} member(s) liked you — unlock with Sola Gold`}
                  </AppText>
                  <GradientButton
                    title={language === 'ar' ? 'اكشف المعجبين بالذهبية' : 'See Who Likes You'}
                    variant="gold"
                    size="md"
                    onPress={() => router.push('/(tabs)/plans')}
                  />
                </View>

                <View style={[styles.grid, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                  {lockedAdmirersList.map((adm, idx) => (
                    <Pressable
                      key={`locked-${idx}`}
                      onPress={() => router.push('/(tabs)/plans')}
                      style={[
                        styles.gridCard,
                        Shadows.soft,
                        {
                          backgroundColor: colors.card,
                          borderColor: adm.isPriority
                            ? colors.gold
                            : adm.isSuperLike
                            ? colors.superLike
                            : colors.goldBorder,
                          borderWidth: adm.isPriority || adm.isSuperLike ? 2 : 1.2,
                        },
                      ]}
                    >
                      <BlurredPortrait
                        blurredUrl={adm.blurredUrl}
                        originalUrl={null}
                        isBlurred
                        compact
                        showPrivacyBadge={false}
                        borderRadius={0}
                        style={styles.gridPhoto}
                      />
                      {adm.isPriority || adm.isSuperLike ? (
                        <View style={styles.lockedBadgeStack}>
                          {adm.isPriority ? (
                            <View
                              style={[
                                styles.priorityBadgeChip,
                                { backgroundColor: '#18181B', borderColor: colors.gold },
                              ]}
                            >
                              <Gem size={10} color={colors.gold} />
                              <AppText size={9.5} weight="bold" color={colors.gold}>
                                {language === 'ar' ? 'أولوية ماسية' : 'Priority'}
                              </AppText>
                            </View>
                          ) : null}
                          {adm.isSuperLike ? (
                            <View style={[styles.superBadge, { backgroundColor: colors.superLike }]}>
                              <Star size={10} color="#FFFFFF" fill="#FFFFFF" />
                              <AppText size={9.5} weight="bold" color="#FFFFFF">
                                Super Like
                              </AppText>
                            </View>
                          ) : null}
                        </View>
                      ) : null}
                      <View style={styles.lockedOverlay}>
                        <View style={[styles.lockCircle, { backgroundColor: colors.gold }]}>
                          <Lock size={16} color="#111418" />
                        </View>
                      </View>
                      <View style={styles.gridFooter}>
                        <AppText weight="bold" size={13.5} color={colors.text}>
                          •••
                        </AppText>
                        <AppText size={11} color={colors.goldDeep} weight="bold">
                          {language === 'ar' ? 'مقفل • ذهبية' : 'Gold Locked'}
                        </AppText>
                      </View>
                    </Pressable>
                  ))}
                </View>
              </View>
            ) : incomingRequests.length === 0 ? (
              <View
                style={[
                  styles.emptyBox,
                  Shadows.soft,
                  { backgroundColor: colors.card, borderColor: colors.border },
                ]}
              >
                <View style={[styles.emptyIcon, { backgroundColor: colors.goldSoft }]}>
                  <Sparkles size={28} color={colors.goldDeep} />
                </View>
                <AppText weight="bold" size={16.5} color={colors.text} align="center">
                  {likesFilter !== 'all'
                    ? language === 'ar'
                      ? 'لا توجد طلبات مطابقة لهذا الفلتر حالياً'
                      : 'No likes match this filter right now'
                    : language === 'ar'
                    ? 'لا توجد طلبات واردة معلّقة حالياً'
                    : 'No pending likes yet'}
                </AppText>
                <AppText size={13} color={colors.textSecondary} align="center">
                  {likesFilter !== 'all'
                    ? language === 'ar'
                      ? 'جرّب عرض جميع الطلبات أو اختيار فلتر آخر.'
                      : 'Try showing all likes or selecting another filter.'
                    : language === 'ar'
                    ? 'استكمل ملفك بصور واضحة واهتماماتك لرفع ظهورك أمام الأعضاء الجادّين.'
                    : 'Complete your profile, interests & verification to stand out to serious members.'}
                </AppText>
                {likesFilter !== 'all' ? (
                  <GradientButton
                    title={language === 'ar' ? 'عرض الكل' : 'Show All'}
                    variant="primary"
                    size="sm"
                    onPress={() => setLikesFilter('all')}
                  />
                ) : null}
              </View>
            ) : (
              /* Unlocked 2-Column Likes You Grid (Super Like Ranked First with #1D9BF0 Blue Frame!) */
              <View style={[styles.grid, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                {incomingRequests.map((req) => (
                  <LikesGridCard
                    key={req.requestId}
                    request={req}
                    declineDisabled={declineMutation.isPending}
                    onPreview={setPreviewReq}
                    onPass={setDeclineTargetReq}
                    onAccept={openQuestionPicker}
                  />
                ))}
              </View>
            )}
          </>
        ) : (
          /* TAB 2: Outgoing Sent Requests */
          <View style={{ gap: 10 }}>
            {outgoingQuery.isLoading ? (
              <View style={styles.emptyBox}>
                <ActivityIndicator color={colors.brand} />
              </View>
            ) : outgoingQuery.isError ? (
              <View
                style={[
                  styles.emptyBox,
                  { backgroundColor: colors.card, borderColor: colors.border },
                ]}
              >
                <AppText size={13} color={colors.danger} align="center">
                  {translateApiError(outgoingQuery.error, language)}
                </AppText>
                <GradientButton
                  title={language === 'ar' ? 'إعادة المحاولة' : 'Retry'}
                  variant="primary"
                  size="sm"
                  onPress={() => void outgoingQuery.refetch()}
                />
              </View>
            ) : outgoingRequests.length === 0 ? (
              <View
                style={[
                  styles.emptyBox,
                  Shadows.soft,
                  { backgroundColor: colors.card, borderColor: colors.border },
                ]}
              >
                <Send size={26} color={colors.textMuted} />
                <AppText weight="bold" size={15.5} color={colors.text} align="center">
                  {language === 'ar' ? 'لم ترسل أي طلبات بعد' : 'No sent requests yet'}
                </AppText>
                <AppText size={13} color={colors.textSecondary} align="center">
                  {language === 'ar'
                    ? 'اسحب لليمين أو للأعلى في تبويب اكتشف لإرسال إعجابك.'
                    : 'Swipe right or up in Discover to send your first like.'}
                </AppText>
              </View>
            ) : (
              outgoingRequests.map((req) => {
                const r = req.receiver;
                const photo = r.photos.find((ph) => ph.isPrimary) ?? r.photos[0] ?? null;
                const statusColor =
                  req.status === 'accepted'
                    ? colors.like
                    : req.status === 'declined' || req.status === 'expired'
                    ? colors.danger
                    : colors.goldDeep;

                return (
                  <View
                    key={req.requestId}
                    style={[
                      styles.outgoingCard,
                      Shadows.soft,
                      {
                        backgroundColor: colors.card,
                        borderColor: req.isSuperLike ? colors.verifiedBorder : colors.border,
                        flexDirection: isRTL ? 'row-reverse' : 'row',
                      },
                    ]}
                  >
                    <BlurredPortrait
                      blurredUrl={photo?.blurredUrl ?? null}
                      originalUrl={photo?.originalUrl ?? null}
                      isBlurred={r.isBlurred}
                      compact
                      borderRadius={14}
                      style={{ width: 54, height: 62 }}
                    />
                    <View style={{ flex: 1, gap: 4 }}>
                      <View
                        style={[
                          styles.rowBetween,
                          { flexDirection: isRTL ? 'row-reverse' : 'row' },
                        ]}
                      >
                        <View
                          style={[styles.inline, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}
                        >
                          <AppText weight="bold" size={15} color={colors.text}>
                            {r.firstName ?? (language === 'ar' ? 'عضو' : 'Member')}
                            {r.age ? `، ${r.age}` : ''}
                          </AppText>
                          {r.idVerified ? (
                            <BadgeCheck size={14} color={colors.verified} />
                          ) : null}
                          {req.isSuperLike ? (
                            <Star size={13} color={colors.superLike} fill={colors.superLike} />
                          ) : null}
                        </View>
                        <View style={[styles.statusPill, { borderColor: statusColor }]}>
                          <AppText size={10.5} weight="bold" color={statusColor}>
                            {tText(MATCH_REQUEST_STATUS_LOOKUPS[req.status], language)}
                          </AppText>
                        </View>
                      </View>
                      <AppText size={12.5} color={colors.textSecondary} numberOfLines={2}>
                        “{req.introSentence}”
                      </AppText>
                      <View
                        style={[styles.inline, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}
                      >
                        <Clock size={11} color={colors.textMuted} />
                        <AppText latin size={11} color={colors.textMuted}>
                          {new Date(req.createdAt).toLocaleDateString(
                            language === 'ar' ? 'ar-QA' : 'en-US'
                          )}
                        </AppText>
                      </View>
                    </View>
                  </View>
                );
              })
            )}
          </View>
        )}
      </ScrollView>

      {/* Incoming Request Full Preview Modal */}
      <KeyboardSafeModal
        visible={Boolean(previewReq)}
        onClose={() => setPreviewReq(null)}
        variant="center"
        maxHeight="82%"
      >
        {previewReq ? (
          <View style={styles.modalCard}>
            <View style={[styles.rowBetween, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
              <View style={[styles.inline, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                <AppText weight="bold" size={18} color={colors.text}>
                  {previewReq.sender.firstName ?? (language === 'ar' ? 'عضو' : 'Member')}
                  {previewReq.sender.age ? `، ${previewReq.sender.age}` : ''}
                </AppText>
                {previewReq.sender.idVerified ? (
                  <BadgeCheck size={17} color={colors.verified} />
                ) : null}
              </View>
              <Pressable onPress={() => setPreviewReq(null)}>
                <X size={20} color={colors.textMuted} />
              </Pressable>
            </View>

            {previewReq.isPriority ? (
              <View
                style={[
                  styles.superBanner,
                  {
                    backgroundColor: colors.goldSoft,
                    borderColor: colors.goldBorder,
                    flexDirection: isRTL ? 'row-reverse' : 'row',
                  },
                ]}
              >
                <Gem size={14} color={colors.goldDeep} />
                <AppText size={12} weight="bold" color={colors.goldDeep}>
                  {language === 'ar'
                    ? 'أولوية ماسية — يظهر في صدارة صندوقك'
                    : 'Diamond Priority — placed at the top of your inbox'}
                </AppText>
              </View>
            ) : null}

            {previewReq.isSuperLike ? (
              <View
                style={[
                  styles.superBanner,
                  {
                    backgroundColor: colors.verifiedSoft,
                    borderColor: colors.verifiedBorder,
                    flexDirection: isRTL ? 'row-reverse' : 'row',
                  },
                ]}
              >
                <Star size={14} color={colors.superLike} fill={colors.superLike} />
                <AppText size={12} weight="bold" color={colors.superLike}>
                  {language === 'ar'
                    ? 'أرسل لك إعجاباً مميزاً (Super Like)'
                    : 'Sent you a priority Super Like'}
                </AppText>
              </View>
            ) : null}

            {previewReq.superLikeNote ? (
              <View
                style={[
                  styles.superNoteQuoteBox,
                  {
                    backgroundColor: colors.verifiedSoft,
                    borderColor: colors.verifiedBorder,
                  },
                ]}
              >
                <View style={[styles.inline, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                  <Star size={12.5} color={colors.superLike} fill={colors.superLike} />
                  <AppText size={11.5} weight="bold" color={colors.superLike}>
                    {language === 'ar' ? 'تعليق السوبر لايك' : 'Super Like Note'}
                  </AppText>
                </View>
                <AppText size={14} weight="medium" color={colors.text} lineHeight={22}>
                  “{previewReq.superLikeNote}”
                </AppText>
              </View>
            ) : null}

            <View
              style={[
                styles.quoteBox,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <AppText size={14} color={colors.text} lineHeight={22}>
                “{previewReq.introSentence}”
              </AppText>
            </View>

            <View style={[styles.rowBetween, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
              <AppText latin size={12.5} weight="bold" color={colors.brand}>
                {previewReq.compatibilityScore}% {language === 'ar' ? 'توافق' : 'Match'}
              </AppText>
              <AppText size={12.5} color={colors.textSecondary}>
                {language === 'ar'
                  ? `جدية ${previewReq.sender.seriousnessScore}%`
                  : `${previewReq.sender.seriousnessScore}% Serious`}
              </AppText>
            </View>

            <View style={[styles.modalBtnsRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
              <View style={{ flex: 1 }}>
                <GradientButton
                  title={language === 'ar' ? 'اعتذار' : 'Pass'}
                  variant="secondary"
                  size="md"
                  onPress={() => {
                    const target = previewReq;
                    setPreviewReq(null);
                    setDeclineTargetReq(target);
                  }}
                />
              </View>
              <View style={{ flex: 1.5 }}>
                <GradientButton
                  title={language === 'ar' ? 'قبول واختيار السؤال' : 'Accept & Pick Q'}
                  variant="primary"
                  size="md"
                  onPress={() => openQuestionPicker(previewReq)}
                />
              </View>
            </View>
          </View>
        ) : null}
      </KeyboardSafeModal>

      {/* Confirm Decline / Pass Request Modal */}
      <AppConfirmModal
        visible={Boolean(declineTargetReq)}
        tone="warning"
        title={language === 'ar' ? 'الاعتذار عن الطلب؟' : 'Decline Request?'}
        description={
          language === 'ar'
            ? `سيتم الاعتذار باحترام عن طلب ${declineTargetReq?.sender.firstName ?? 'هذا العضو'} وإزالته من صندوق الوارد.`
            : `Respectfully pass on ${declineTargetReq?.sender.firstName ?? 'this member'}'s request and remove it from your inbox.`
        }
        confirmLabel={language === 'ar' ? 'تأكيد الاعتذار' : 'Confirm Pass'}
        loading={declineMutation.isPending}
        onCancel={() => setDeclineTargetReq(null)}
        onConfirm={() => {
          if (declineTargetReq) {
            declineMutation.mutate(declineTargetReq.requestId);
          }
        }}
      />

      {/* Choose Icebreaker Question Modal */}
      <IcebreakerPickerModal
        visible={Boolean(pickingFor)}
        questions={questions}
        selectedQuestionId={effectiveSelectedQId}
        isLoading={questionsQuery.isLoading}
        errorText={
          questionsQuery.isError ? translateApiError(questionsQuery.error, language) : null
        }
        submitErrorText={
          acceptMutation.isError ? translateApiError(acceptMutation.error, language) : null
        }
        isSubmitting={acceptMutation.isPending}
        onSelectQuestion={setSelectedQId}
        onRetry={() => void questionsQuery.refetch()}
        onConfirm={handleConfirmAccept}
        onClose={() => setPickingFor(null)}
      />
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  header: {
    paddingTop: 14,
    paddingHorizontal: 16,
    paddingBottom: 12,
    gap: 12,
    borderBottomWidth: 1,
  },
  rowBetween: {
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  inline: {
    alignItems: 'center',
    gap: 6,
  },
  goldCountPill: {
    borderWidth: 1,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 11,
    paddingVertical: 3,
  },
  segmentBar: {
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    padding: 4,
    gap: 4,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: RADIUS.pill,
  },
  scroll: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 32,
    gap: 14,
  },
  capCard: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: 14,
    gap: 9,
  },
  track: {
    height: 7,
    borderRadius: 4,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: 4,
  },
  goldBanner: {
    borderRadius: RADIUS.lg,
    borderWidth: 1.2,
    padding: 16,
    alignItems: 'center',
    gap: 10,
  },
  grid: {
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 11,
  },
  gridCard: {
    width: '48%',
    borderRadius: RADIUS.lg,
    overflow: 'hidden',
    position: 'relative',
  },
  gridPhoto: {
    width: '100%',
    height: 178,
  },
  filterChipsRow: {
    gap: 8,
    paddingVertical: 2,
  },
  filterChip: {
    borderWidth: 1,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  lockedBadgeStack: {
    position: 'absolute',
    top: 8,
    left: 8,
    alignItems: 'flex-start',
    gap: 5,
  },
  priorityBadgeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  superNoteQuoteBox: {
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: 12,
    gap: 6,
  },
  superBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
  },
  lockedOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 178,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(15, 23, 42, 0.18)',
  },
  lockCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    justifyContent: 'center',
    alignItems: 'center',
  },
  gridFooter: {
    padding: 10,
    gap: 5,
  },
  outgoingCard: {
    alignItems: 'center',
    gap: 12,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: 12,
  },
  statusPill: {
    borderWidth: 1,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 9,
    paddingVertical: 2,
  },
  emptyBox: {
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    padding: 24,
    alignItems: 'center',
    gap: 10,
    marginTop: 12,
  },
  emptyIcon: {
    width: 58,
    height: 58,
    borderRadius: 29,
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalCard: {
    width: '100%',
    padding: 20,
    gap: 12,
  },
  superBanner: {
    alignItems: 'center',
    gap: 7,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  quoteBox: {
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: 13,
  },
  modalBtnsRow: {
    gap: 10,
    marginTop: 4,
  },
});
