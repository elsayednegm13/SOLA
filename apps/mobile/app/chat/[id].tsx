import {
  MESSAGE_REACTION_EMOJIS,
  type MessageReactionEmoji,
  type ReportReasonCode,
} from '@sola/shared';
import { router, useLocalSearchParams } from 'expo-router';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Camera,
  Flag,
  HeartHandshake,
  ImagePlus,
  RefreshCw,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Star,
  Users,
  X,
  XCircle,
} from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Keyboard,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
  type ListRenderItem,
} from 'react-native';
import { AppText } from '@/components/AppText';
import { BlurredPortrait } from '@/components/BlurredPortrait';
import { ChatMessageBubble } from '@/components/chat/ChatMessageBubble';
import { ChatSafetyModals } from '@/components/chat/ChatSafetyModals';
import { GradientButton } from '@/components/GradientButton';
import { KeyboardSafeContainer } from '@/components/KeyboardSafeView';
import { ScreenShell } from '@/components/ScreenShell';
import { ChatMessagesSkeleton } from '@/components/Skeleton';
import { tText } from '@/constants/i18n';
import { Fonts, RADIUS, Shadows } from '@/constants/theme';
import { CHAT_QUICK_REPLIES } from '@/constants/ui-presets';
import { useChatRoom } from '@/hooks/useChatRoom';
import { useScreenProtection } from '@/hooks/useScreenProtection';
import { useAuth } from '@/providers/AuthProvider';
import { useLanguage } from '@/providers/LanguageProvider';
import { useTheme } from '@/providers/ThemeProvider';
import { useToast } from '@/providers/ToastProvider';
import { translateApiError } from '@/services/api-client';
import type { ChatMessageItem } from '@/services/api/chat.api';

function MessageSeparator() {
  return <View style={styles.msgSeparator} />;
}

export default function ChatScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const conversationId = typeof id === 'string' ? id : '';

  useScreenProtection({
    screenKey: 'sola-chat',
    conversationId: conversationId || undefined,
  });

  const { language, isRTL } = useLanguage();
  const { colors, isDark } = useTheme();
  const { isAuthenticated, me } = useAuth();
  const toast = useToast();

  const myUserId = me?.user.id ?? '';
  const isFemale = me?.user.gender === 'female';
  const selfieVerified = Boolean(me?.verification.selfieVerified);

  const listRef = useRef<FlatList<ChatMessageItem>>(null);
  const lastScrolledMsgIdRef = useRef<string | null>(null);

  const [draft, setDraft] = useState('');
  const [answeringDaily, setAnsweringDaily] = useState(false);

  // Modals & Reaction Picker
  const [reactionTargetMsg, setReactionTargetMsg] = useState<ChatMessageItem | null>(null);
  const [showVerifyGate, setShowVerifyGate] = useState(false);
  const [showReportModal, setShowReportModal] = useState(false);
  const [showRateModal, setShowRateModal] = useState(false);
  const [showFamilyModal, setShowFamilyModal] = useState(false);
  const [showCloseModal, setShowCloseModal] = useState(false);
  const [hasRatedLocal, setHasRatedLocal] = useState(false);

  const [reportReason, setReportReason] = useState<ReportReasonCode>('inappropriate_language');
  const [reportDetails, setReportDetails] = useState('');
  const [selectedStars, setSelectedStars] = useState(5);

  const handleRequireSelfie = useCallback(() => setShowVerifyGate(true), []);
  const handleSeriousConfirmed = useCallback(
    (unlocked: boolean) => {
      toast.success(
        unlocked
          ? language === 'ar'
            ? 'تم تأكيد الجدية من الطرفين! خطوة الأهل متاحة الآن ✓'
            : 'Mutual seriousness confirmed! Family Step is now unlocked ✓'
          : language === 'ar'
          ? 'تم تسجيل تأكيد جديتك بنجاح، بانتظار موافقة الطرف الآخر.'
          : 'Your seriousness confirmation is saved, awaiting partner consent.'
      );
    },
    [language, toast]
  );
  const handleWaliShared = useCallback(() => {
    toast.success(
      language === 'ar'
        ? 'تمت مشاركة بيانات ولي الأمر بأمان داخل خطوة الأهل.'
        : 'Guardian contact shared securely in Family Step.'
    );
  }, [language, toast]);
  const handleRatedSuccess = useCallback(
    (alreadyRated?: boolean) => {
      setHasRatedLocal(true);
      setShowRateModal(false);
      toast.success(
        alreadyRated
          ? language === 'ar'
            ? 'تم تسجيل تقييمك السري لهذه المحادثة مسبقاً.'
            : 'Your confidential rating was already recorded.'
          : language === 'ar'
          ? 'تم إرسال تقييمك السري بنجاح، شكراً لمساهمتك في أمان سولا.'
          : 'Confidential rating submitted. Thank you for keeping Sola safe.'
      );
    },
    [language, toast]
  );
  const handleReportSuccess = useCallback(() => {
    setShowReportModal(false);
    toast.info(
      language === 'ar'
        ? 'تم إرسال البلاغ وحظر الحساب بنجاح.'
        : 'Report submitted and user blocked.'
    );
    router.replace('/(tabs)/chats');
  }, [language, toast]);
  const handleCloseSuccess = useCallback(() => {
    setShowCloseModal(false);
    toast.info(
      language === 'ar'
        ? 'تم إغلاق المحادثة باحترام وتحرير خانة المحادثات النشطة.'
        : 'Conversation closed respectfully and your chat slot is freed.'
    );
  }, [language, toast]);
  const handleCloseError = useCallback(() => setShowCloseModal(false), []);

  const room = useChatRoom({
    conversationId,
    isAuthenticated,
    myUserId,
    language,
    selfieVerified,
    showFamilyModal,
    onRequireSelfie: handleRequireSelfie,
    onSeriousConfirmed: handleSeriousConfirmed,
    onWaliShared: handleWaliShared,
    onRatedSuccess: handleRatedSuccess,
    onReportSuccess: handleReportSuccess,
    onCloseSuccess: handleCloseSuccess,
    onCloseError: handleCloseError,
  });

  const {
    messagesQuery,
    familyStepQuery,
    convSummary,
    stage,
    isClosed,
    isSeriousConfirmed,
    allMessages,
    effectiveCursor,
    effectiveHasMore,
    loadingOlder,
    loadOlderMessages,
    partnerTyping,
    filterWarn,
    setFilterWarn,
    screenshotBanner,
    setScreenshotBanner,
    notifyDraftTyping,
    pickAndSendBlurredPhoto,
    sendMessageMutation,
    sendImageMutation,
    revealImageMutation,
    reactToMessageMutation,
    confirmSeriousMutation,
    shareWaliMutation,
    rateBehaviorMutation,
    blockReportMutation,
    closeConversationMutation,
  } = room;

  const latestMessageId = allMessages.length > 0 ? allMessages[allMessages.length - 1].id : null;

  useEffect(() => {
    if (!latestMessageId || latestMessageId === lastScrolledMsgIdRef.current) return;
    lastScrolledMsgIdRef.current = latestMessageId;
    const t = setTimeout(() => {
      listRef.current?.scrollToEnd({ animated: true });
    }, 100);
    return () => clearTimeout(t);
  }, [latestMessageId]);

  useEffect(() => {
    const sub = Keyboard.addListener('keyboardDidShow', () => {
      if (allMessages.length > 0) {
        setTimeout(() => {
          listRef.current?.scrollToEnd({ animated: true });
        }, 120);
      }
    });
    return () => sub.remove();
  }, [allMessages.length]);

  const handleDraftChange = useCallback(
    (value: string) => {
      setDraft(value);
      if (filterWarn) setFilterWarn(null);
      notifyDraftTyping(value);
    },
    [filterWarn, notifyDraftTyping, setFilterWarn]
  );

  const handleSend = useCallback(() => {
    const trimmed = draft.trim();
    if (!trimmed || isClosed) return;
    if (!selfieVerified) {
      setShowVerifyGate(true);
      return;
    }
    sendMessageMutation.mutate(
      { text: trimmed, isDaily: answeringDaily },
      {
        onSuccess: () => {
          setDraft('');
          setAnsweringDaily(false);
        },
      }
    );
  }, [answeringDaily, draft, isClosed, selfieVerified, sendMessageMutation]);

  const handleRevealImage = useCallback(
    (messageId: string) => {
      revealImageMutation.mutate(messageId);
    },
    [revealImageMutation]
  );

  const handleToggleReaction = useCallback(
    (msg: ChatMessageItem, emoji: MessageReactionEmoji) => {
      if (isClosed || msg.senderType !== 'user') return;
      const myExisting = msg.reactions?.find((r) => r.reactedByMe)?.emoji ?? null;
      const nextEmoji: MessageReactionEmoji | null = myExisting === emoji ? null : emoji;
      setReactionTargetMsg(null);
      reactToMessageMutation.mutate({ messageId: msg.id, emoji: nextEmoji });
    },
    [isClosed, reactToMessageMutation]
  );

  const handleLongPressMessage = useCallback(
    (msg: ChatMessageItem) => {
      if (isClosed || msg.senderType !== 'user') return;
      setReactionTargetMsg(msg);
    },
    [isClosed]
  );

  const recipientBubbleBg = isDark ? '#242A33' : '#F1F3F5';

  const keyExtractor = useCallback((item: ChatMessageItem) => item.id, []);

  const renderMessageItem: ListRenderItem<ChatMessageItem> = useCallback(
    ({ item }) => (
      <ChatMessageBubble
        message={item}
        isMe={item.senderId === myUserId}
        recipientBubbleBg={recipientBubbleBg}
        revealingImage={revealImageMutation.isPending}
        onRevealImage={handleRevealImage}
        onLongPress={!isClosed && item.senderType === 'user' ? handleLongPressMessage : undefined}
        onToggleReaction={!isClosed && item.senderType === 'user' ? handleToggleReaction : undefined}
      />
    ),
    [
      handleLongPressMessage,
      handleRevealImage,
      handleToggleReaction,
      isClosed,
      myUserId,
      recipientBubbleBg,
      revealImageMutation.isPending,
    ]
  );

  const partner = convSummary?.partner ?? null;
  const partnerPhoto =
    partner?.photos.find((ph) => ph.isPrimary) ?? partner?.photos[0] ?? null;
  const partnerName = partner?.firstName ?? (language === 'ar' ? 'عضو سولا' : 'Sola Member');
  const mySeriousConfirmed = Boolean(convSummary?.mySeriousConfirmed) || isSeriousConfirmed;
  const theirSeriousConfirmed = Boolean(convSummary?.theirSeriousConfirmed) || isSeriousConfirmed;
  const dailyQ = messagesQuery.data?.dailyQuestion ?? null;

  const listHeader = useMemo(
    () => (
      <View style={styles.listHeaderWrap}>
        {effectiveHasMore && effectiveCursor ? (
          <Pressable
            disabled={loadingOlder}
            onPress={() => void loadOlderMessages()}
            style={[
              styles.loadOlderBtn,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            {loadingOlder ? (
              <ActivityIndicator size="small" color={colors.verified} />
            ) : (
              <AppText size={12} weight="bold" color={colors.verified}>
                {language === 'ar' ? 'تحميل الرسائل الأقدم' : 'Load older messages'}
              </AppText>
            )}
          </Pressable>
        ) : null}

        {/* Marriage Etiquette / Wali Reminder */}
        <View
          style={[
            styles.sysMsg,
            {
              backgroundColor: colors.likeSoft,
              borderColor: colors.likeBorder,
              flexDirection: isRTL ? 'row-reverse' : 'row',
            },
          ]}
        >
          <ShieldCheck size={12} color={colors.like} />
          <AppText size={11.5} color={colors.like} align="center" style={{ flex: 1 }}>
            {convSummary?.waliModeActive
              ? language === 'ar'
                ? 'وضع ولي الأمر مفعّل • تواصل محترم بنية الزواج الحلال'
                : 'Guardian mode active • respectful marriage dialogue'
              : language === 'ar'
              ? 'تذكير: نية الزواج الحلال — نرجو الالتزام بالآداب الإسلامية'
              : 'Reminder: sincere halal marriage intent & respectful etiquette'}
          </AppText>
        </View>

        {/* Daily Optional Question Card */}
        {!isClosed && dailyQ ? (
          <Pressable
            onPress={() => {
              setAnsweringDaily(true);
              setDraft(language === 'ar' ? 'إجابتي على سؤال اليوم: ' : 'Daily Q answer: ');
            }}
            style={[
              styles.dailyCard,
              { backgroundColor: colors.goldSoft, borderColor: colors.goldBorder },
            ]}
          >
            <View style={[styles.rowBetween, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
              <View style={[styles.inline, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                <Sparkles size={14} color={colors.goldDeep} />
                <AppText size={11.5} weight="bold" color={colors.goldDeep}>
                  {language === 'ar' ? 'سؤال اليوم الاختياري' : 'Optional Daily Question'} •{' '}
                  {tText(dailyQ.category, language)}
                </AppText>
              </View>
              <AppText size={11} color={colors.brand} weight="bold">
                {dailyQ.myAnswered
                  ? language === 'ar'
                    ? 'تمت إجابتك ✓'
                    : 'Answered ✓'
                  : language === 'ar'
                  ? 'اضغط للإجابة'
                  : 'Tap to reply'}
              </AppText>
            </View>
            <AppText size={13} color={colors.text} weight="medium">
              {tText(dailyQ.text, language)}
            </AppText>
          </Pressable>
        ) : null}
      </View>
    ),
    [
      colors,
      convSummary?.waliModeActive,
      dailyQ,
      effectiveCursor,
      effectiveHasMore,
      isClosed,
      isRTL,
      language,
      loadOlderMessages,
      loadingOlder,
    ]
  );

  const listFooter = useMemo(
    () => (
      <View style={styles.listFooterWrap}>
        {/* Real Partner Typing Indicator via Socket.IO */}
        {partnerTyping && !isClosed ? (
          <View style={[styles.typingWrap, { alignItems: isRTL ? 'flex-end' : 'flex-start' }]}>
            <View
              style={[
                styles.typingBubble,
                { backgroundColor: recipientBubbleBg, borderColor: colors.border },
              ]}
            >
              <AppText size={12.5} color={colors.textSecondary}>
                {language === 'ar'
                  ? `${partnerName} يكتب الآن...`
                  : `${partnerName} is typing...`}
              </AppText>
            </View>
          </View>
        ) : null}

        {/* Confidential Post-Chat Behavior Rating Trigger (Female-only) */}
        {isFemale && !hasRatedLocal && stage !== 'icebreaker' ? (
          <Pressable
            onPress={() => setShowRateModal(true)}
            style={[
              styles.rateStrip,
              {
                backgroundColor: colors.verifiedSoft,
                borderColor: colors.verifiedBorder,
                flexDirection: isRTL ? 'row-reverse' : 'row',
              },
            ]}
          >
            <Star size={14} color={colors.verified} />
            <AppText size={12} color={colors.verified} weight="bold">
              {language === 'ar'
                ? 'تقييم سرّي لسلوك الشاب (ميزة حماية الفتيات)'
                : 'Confidential post-chat behavior rating'}
            </AppText>
          </Pressable>
        ) : null}
      </View>
    ),
    [
      colors,
      hasRatedLocal,
      isClosed,
      isFemale,
      isRTL,
      language,
      partnerName,
      partnerTyping,
      recipientBubbleBg,
      stage,
    ]
  );

  if (!conversationId) {
    return (
      <ScreenShell edges={['top', 'bottom']}>
        <View style={styles.missing}>
          <AppText weight="bold" size={18} color={colors.text}>
            {language === 'ar' ? 'المحادثة غير متوفرة' : 'Conversation unavailable'}
          </AppText>
          <GradientButton
            title={language === 'ar' ? 'رجوع' : 'Back'}
            variant="primary"
            onPress={() => router.back()}
          />
        </View>
      </ScreenShell>
    );
  }

  if (messagesQuery.isLoading && !messagesQuery.data) {
    return (
      <ScreenShell edges={['top', 'bottom']}>
        <ChatMessagesSkeleton />
      </ScreenShell>
    );
  }

  if (messagesQuery.isError && !messagesQuery.data) {
    return (
      <ScreenShell edges={['top', 'bottom']}>
        <View style={styles.missing}>
          <AlertCircle size={32} color={colors.danger} />
          <AppText size={14} color={colors.text} align="center">
            {translateApiError(messagesQuery.error, language)}
          </AppText>
          <GradientButton
            title={language === 'ar' ? 'إعادة المحاولة' : 'Retry'}
            variant="primary"
            size="md"
            icon={<RefreshCw size={16} color="#FFFFFF" />}
            onPress={() => void messagesQuery.refetch()}
          />
          <GradientButton
            title={language === 'ar' ? 'رجوع' : 'Back'}
            variant="secondary"
            size="sm"
            onPress={() => router.back()}
          />
        </View>
      </ScreenShell>
    );
  }

  const seriousStatusText = isClosed
    ? language === 'ar'
      ? 'تم إغلاق هذه المحادثة باحترام.'
      : 'This conversation has been closed respectfully.'
    : isSeriousConfirmed
    ? language === 'ar'
      ? 'تم تأكيد الجدية من الطرفين ✓ جاهز لخطوة الأهل وولي الأمر'
      : 'Mutual seriousness confirmed ✓ Ready for Family Step'
    : mySeriousConfirmed
    ? language === 'ar'
      ? 'أكّدت جديتك — بانتظار موافقة الطرف الآخر'
      : 'You confirmed — awaiting partner consent'
    : theirSeriousConfirmed
    ? language === 'ar'
      ? 'أكّد الطرف الآخر جديته — هل تؤكد جديتك أيضاً؟'
      : 'Partner confirmed seriousness — confirm yours to unlock Family Step'
    : language === 'ar'
    ? 'الانتقال لمرحلة تأكيد الجدية يتم بموافقة الطرفين فقط'
    : 'Advances to Seriousness Confirmation only by mutual consent';

  const quickReplies = CHAT_QUICK_REPLIES[language];

  return (
    <ScreenShell edges={['top', 'bottom']}>
      <KeyboardSafeContainer>
        {/* Crisp Light-First Chat Header */}
        <View
          style={[
            styles.header,
            { backgroundColor: colors.card, borderBottomColor: colors.divider },
          ]}
        >
          <View style={[styles.headerRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
            <Pressable
              onPress={() => router.back()}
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

            <View style={[styles.identity, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
              <View style={styles.avatarHeaderWrap}>
                <BlurredPortrait
                  blurredUrl={partnerPhoto?.blurredUrl ?? null}
                  originalUrl={partnerPhoto?.originalUrl ?? null}
                  isBlurred={partner?.isBlurred ?? true}
                  compact
                  showPrivacyBadge={false}
                  borderRadius={20}
                  style={{ width: 40, height: 40 }}
                />
                {partner?.isOnlineNow ? (
                  <View
                    style={[
                      styles.headerOnlineDot,
                      { backgroundColor: colors.like, borderColor: colors.card },
                    ]}
                  />
                ) : null}
              </View>
              <View style={{ flex: 1 }}>
                <View style={[styles.inline, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                  <AppText weight="bold" size={15.5} color={colors.text} numberOfLines={1}>
                    {partnerName}
                  </AppText>
                  {partner?.idVerified ? <BadgeCheck size={15} color={colors.verified} /> : null}
                </View>
                <View style={[styles.inline, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                  <ShieldCheck size={11} color={colors.like} />
                  <AppText size={10.5} color={colors.like} weight="semibold">
                    {partner?.isOnlineNow
                      ? language === 'ar'
                        ? 'نشط الآن • محمي'
                        : 'Active now • Protected'
                      : language === 'ar'
                      ? 'منع لقطات الشاشة مفعّل'
                      : 'Screen protection active'}
                  </AppText>
                </View>
              </View>
            </View>

            <View style={[styles.inline, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
              {!isClosed ? (
                <Pressable
                  onPress={() => setShowCloseModal(true)}
                  style={[
                    styles.iconBtn,
                    { backgroundColor: colors.surface, borderColor: colors.border },
                  ]}
                  accessibilityLabel="Close conversation respectfully"
                >
                  <XCircle size={17} color={colors.textSecondary} />
                </Pressable>
              ) : null}
              {partner ? (
                <Pressable
                  onPress={() => setShowReportModal(true)}
                  style={[
                    styles.iconBtn,
                    { backgroundColor: colors.dangerSoft, borderColor: colors.dangerBorder },
                  ]}
                  accessibilityLabel="Report and block"
                >
                  <Flag size={16} color={colors.danger} />
                </Pressable>
              ) : null}
            </View>
          </View>

          {/* Mutual Seriousness Confirmation Strip */}
          <View
            style={[
              styles.seriousBar,
              {
                backgroundColor: isClosed
                  ? colors.surface
                  : isSeriousConfirmed
                  ? colors.likeSoft
                  : colors.goldSoft,
                borderColor: isClosed
                  ? colors.border
                  : isSeriousConfirmed
                  ? colors.likeBorder
                  : colors.goldBorder,
              },
            ]}
          >
            <View style={[styles.rowBetween, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
              <View
                style={[styles.inline, { flex: 1, flexDirection: isRTL ? 'row-reverse' : 'row' }]}
              >
                <HeartHandshake
                  size={15}
                  color={
                    isClosed
                      ? colors.textMuted
                      : isSeriousConfirmed
                      ? colors.like
                      : colors.goldDeep
                  }
                />
                <AppText
                  size={11.5}
                  color={colors.text}
                  weight="semibold"
                  style={{ flex: 1 }}
                  numberOfLines={2}
                >
                  {seriousStatusText}
                </AppText>
              </View>

              {isClosed ? null : isSeriousConfirmed ? (
                <Pressable
                  onPress={() => setShowFamilyModal(true)}
                  style={[
                    styles.familyPill,
                    {
                      backgroundColor: colors.card,
                      borderColor: colors.likeBorder,
                      flexDirection: isRTL ? 'row-reverse' : 'row',
                    },
                  ]}
                >
                  <Users size={12} color={colors.like} />
                  <AppText size={11} color={colors.like} weight="bold">
                    {language === 'ar' ? 'خطوة الأهل' : 'Family Step'}
                  </AppText>
                </Pressable>
              ) : !mySeriousConfirmed ? (
                <Pressable
                  disabled={confirmSeriousMutation.isPending}
                  onPress={() => confirmSeriousMutation.mutate()}
                  style={[styles.confirmPill, { backgroundColor: colors.brand }]}
                >
                  <AppText size={11} weight="bold" color="#FFFFFF">
                    {confirmSeriousMutation.isPending
                      ? '...'
                      : language === 'ar'
                      ? 'أؤكد جديتي'
                      : 'Confirm'}
                  </AppText>
                </Pressable>
              ) : (
                <View style={[styles.pendingPill, { backgroundColor: colors.card }]}>
                  <AppText size={10.5} weight="bold" color={colors.goldDeep}>
                    {language === 'ar' ? 'بانتظاره' : 'Pending'}
                  </AppText>
                </View>
              )}
            </View>
          </View>

          {screenshotBanner ? (
            <View
              style={[
                styles.warnStrip,
                {
                  marginHorizontal: 0,
                  marginBottom: 0,
                  backgroundColor: colors.dangerSoft,
                  borderColor: colors.dangerBorder,
                  flexDirection: isRTL ? 'row-reverse' : 'row',
                },
              ]}
            >
              <ShieldAlert size={15} color={colors.danger} />
              <AppText size={11.5} color={colors.danger} style={{ flex: 1 }}>
                {screenshotBanner}
              </AppText>
              <Pressable onPress={() => setScreenshotBanner(null)}>
                <X size={14} color={colors.danger} />
              </Pressable>
            </View>
          ) : null}
        </View>

        {/* Virtualized Messages Feed (FlatList) */}
        <FlatList
          ref={listRef}
          data={allMessages}
          keyExtractor={keyExtractor}
          renderItem={renderMessageItem}
          ItemSeparatorComponent={MessageSeparator}
          ListHeaderComponent={listHeader}
          ListFooterComponent={listFooter}
          contentContainerStyle={styles.messagesScroll}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          removeClippedSubviews={Platform.OS !== 'web'}
          initialNumToRender={18}
          maxToRenderPerBatch={12}
          windowSize={9}
        />

        {/* Server Filter / Error Warning */}
        {filterWarn ? (
          <View
            style={[
              styles.warnStrip,
              {
                backgroundColor: colors.dangerSoft,
                borderColor: colors.dangerBorder,
                flexDirection: isRTL ? 'row-reverse' : 'row',
              },
            ]}
          >
            <ShieldAlert size={16} color={colors.danger} />
            <AppText size={12} color={colors.danger} style={{ flex: 1 }}>
              {filterWarn}
            </AppText>
            <Pressable onPress={() => setFilterWarn(null)}>
              <X size={16} color={colors.danger} />
            </Pressable>
          </View>
        ) : null}

        {/* Composer or Closed Banner */}
        {isClosed ? (
          <View
            style={[
              styles.closedBar,
              { backgroundColor: colors.surface, borderTopColor: colors.border },
            ]}
          >
            <AppText size={12.5} color={colors.textSecondary} align="center">
              {language === 'ar'
                ? 'تم إغلاق هذه المحادثة باحترام وتحرير خانة المحادثات النشطة.'
                : 'This conversation is respectfully closed and your active chat slot is freed.'}
            </AppText>
          </View>
        ) : (
          <View
            style={[
              styles.composerWrap,
              { backgroundColor: colors.card, borderTopColor: colors.divider },
            ]}
          >
            {!selfieVerified ? (
              <Pressable
                onPress={() => router.push('/verify')}
                style={[
                  styles.verifyPromptBar,
                  {
                    backgroundColor: colors.brandSoft,
                    borderColor: colors.brandBorder,
                    flexDirection: isRTL ? 'row-reverse' : 'row',
                  },
                ]}
              >
                <Camera size={14} color={colors.brand} />
                <AppText size={11.5} weight="bold" color={colors.brand} style={{ flex: 1 }}>
                  {language === 'ar'
                    ? 'وثّق بصورة حيّة سريعة قبل إرسال رسالتك الأولى ←'
                    : 'Quick live selfie required before your first message →'}
                </AppText>
              </Pressable>
            ) : null}

            {/* Respectful Quick Replies */}
            <ScrollView
              horizontal
              nestedScrollEnabled
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={[
                styles.quickRepliesRow,
                { flexDirection: isRTL ? 'row-reverse' : 'row' },
              ]}
            >
              {quickReplies.map((qr) => (
                <Pressable
                  key={qr}
                  onPress={() => handleDraftChange(qr)}
                  style={[
                    styles.quickReplyChip,
                    { backgroundColor: colors.surface, borderColor: colors.border },
                  ]}
                >
                  <AppText size={11.5} color={colors.textSecondary}>
                    {qr}
                  </AppText>
                </Pressable>
              ))}
            </ScrollView>

            <View style={[styles.composerRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
              <Pressable
                disabled={sendImageMutation.isPending}
                onPress={() => void pickAndSendBlurredPhoto()}
                style={[
                  styles.attachBtn,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
                accessibilityLabel="Send blurred photo"
              >
                {sendImageMutation.isPending ? (
                  <ActivityIndicator size="small" color={colors.brand} />
                ) : (
                  <ImagePlus size={19} color={colors.textSecondary} />
                )}
              </Pressable>
              <TextInput
                value={draft}
                onChangeText={handleDraftChange}
                placeholder={
                  language === 'ar' ? 'اكتب رسالة محترمة...' : 'Write a respectful message...'
                }
                placeholderTextColor={colors.textMuted}
                multiline
                maxLength={1000}
                style={[
                  styles.input,
                  {
                    backgroundColor: colors.inputBg,
                    borderColor: colors.borderStrong,
                    color: colors.text,
                    textAlign: isRTL ? 'right' : 'left',
                    fontFamily: language === 'ar' ? Fonts.ar.regular : Fonts.en.regular,
                  },
                ]}
              />
              <Pressable
                disabled={sendMessageMutation.isPending}
                onPress={handleSend}
                style={[styles.sendBtn, { backgroundColor: colors.brand }]}
                accessibilityLabel="Send message"
              >
                {sendMessageMutation.isPending ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Send size={17} color="#FFFFFF" />
                )}
              </Pressable>
            </View>
          </View>
        )}
      </KeyboardSafeContainer>

      {/* Floating Quick Message Reaction Picker (Long-Press) */}
      <Modal
        visible={Boolean(reactionTargetMsg)}
        transparent
        statusBarTranslucent
        animationType="fade"
        onRequestClose={() => setReactionTargetMsg(null)}
      >
        <View style={[styles.reactionBackdrop, { backgroundColor: colors.overlay }]}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setReactionTargetMsg(null)}
          />
          {reactionTargetMsg ? (
            <View style={styles.reactionDialogWrap}>
              {reactionTargetMsg.content ? (
                <View
                  style={[
                    styles.reactionPreviewCard,
                    { backgroundColor: colors.card, borderColor: colors.border },
                  ]}
                >
                  <AppText size={13} color={colors.text} numberOfLines={3}>
                    {reactionTargetMsg.content}
                  </AppText>
                </View>
              ) : null}

              <View
                style={[
                  styles.reactionBar,
                  Shadows.card,
                  {
                    backgroundColor: colors.card,
                    borderColor: colors.border,
                    flexDirection: isRTL ? 'row-reverse' : 'row',
                  },
                ]}
              >
                {MESSAGE_REACTION_EMOJIS.map((emoji) => {
                  const active =
                    reactionTargetMsg.reactions?.some(
                      (r) => r.emoji === emoji && r.reactedByMe
                    ) ?? false;
                  return (
                    <Pressable
                      key={emoji}
                      onPress={() => handleToggleReaction(reactionTargetMsg, emoji)}
                      style={[
                        styles.reactionEmojiBtn,
                        active && {
                          backgroundColor: colors.brandSoft,
                          borderColor: colors.brandBorder,
                          borderWidth: 1.5,
                        },
                      ]}
                      accessibilityLabel={`React with ${emoji}`}
                    >
                      <AppText size={24}>{emoji}</AppText>
                      {active ? (
                        <View
                          style={[
                            styles.reactionActiveDot,
                            { backgroundColor: colors.brand },
                          ]}
                        />
                      ) : null}
                    </Pressable>
                  );
                })}
              </View>

              <AppText size={11.5} color="#FFFFFF" align="center">
                {language === 'ar'
                  ? 'اضغط على الإيموجي للتفاعل أو لإزالته'
                  : 'Tap an emoji to react or remove your reaction'}
              </AppText>
            </View>
          ) : null}
        </View>
      </Modal>

      <ChatSafetyModals
        isFemale={isFemale}
        showVerifyGate={showVerifyGate}
        onCloseVerifyGate={() => setShowVerifyGate(false)}
        onOpenVerify={() => {
          setShowVerifyGate(false);
          router.push('/verify');
        }}
        showReportModal={showReportModal}
        reportReason={reportReason}
        reportDetails={reportDetails}
        submittingReport={blockReportMutation.isPending}
        onChangeReportReason={setReportReason}
        onChangeReportDetails={setReportDetails}
        onCloseReportModal={() => setShowReportModal(false)}
        onSubmitReport={() => {
          if (partner) {
            blockReportMutation.mutate({
              targetUserId: partner.userId,
              reasonCode: reportReason,
              details: reportDetails.trim() || undefined,
            });
          }
        }}
        showRateModal={showRateModal}
        selectedStars={selectedStars}
        submittingRating={rateBehaviorMutation.isPending}
        onSelectStars={setSelectedStars}
        onCloseRateModal={() => setShowRateModal(false)}
        onSubmitRating={() => rateBehaviorMutation.mutate(selectedStars)}
        showFamilyModal={showFamilyModal}
        familyStepLoading={familyStepQuery.isLoading}
        familyStepErrorText={
          familyStepQuery.isError ? translateApiError(familyStepQuery.error, language) : null
        }
        familyStepData={familyStepQuery.data}
        sharingWali={shareWaliMutation.isPending}
        onCloseFamilyModal={() => setShowFamilyModal(false)}
        onRetryFamilyStep={() => void familyStepQuery.refetch()}
        onConfigureWali={() => {
          setShowFamilyModal(false);
          router.push('/privacy');
        }}
        onShareWali={() => shareWaliMutation.mutate()}
        showCloseModal={showCloseModal}
        closingConversation={closeConversationMutation.isPending}
        onCloseCloseModal={() => setShowCloseModal(false)}
        onConfirmCloseConversation={() => closeConversationMutation.mutate()}
      />
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  header: {
    paddingTop: 12,
    paddingHorizontal: 14,
    paddingBottom: 10,
    gap: 10,
    borderBottomWidth: 1,
  },
  headerRow: {
    alignItems: 'center',
    gap: 10,
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  identity: {
    flex: 1,
    alignItems: 'center',
    gap: 10,
  },
  avatarHeaderWrap: {
    position: 'relative',
  },
  headerOnlineDot: {
    position: 'absolute',
    bottom: -1,
    right: -1,
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 2,
  },
  inline: {
    alignItems: 'center',
    gap: 5,
  },
  rowBetween: {
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  seriousBar: {
    borderWidth: 1,
    borderRadius: RADIUS.md,
    paddingHorizontal: 11,
    paddingVertical: 8,
  },
  familyPill: {
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  confirmPill: {
    borderRadius: RADIUS.pill,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  pendingPill: {
    borderRadius: RADIUS.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  messagesScroll: {
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  msgSeparator: {
    height: 9,
  },
  listHeaderWrap: {
    gap: 9,
    marginBottom: 9,
  },
  listFooterWrap: {
    gap: 9,
    marginTop: 9,
  },
  loadOlderBtn: {
    alignSelf: 'center',
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 7,
    marginBottom: 4,
  },
  sysMsg: {
    alignSelf: 'center',
    alignItems: 'center',
    gap: 6,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    paddingHorizontal: 13,
    paddingVertical: 7,
    maxWidth: '92%',
  },
  dailyCard: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: 12,
    gap: 5,
  },
  typingWrap: {
    width: '100%',
  },
  typingBubble: {
    maxWidth: '82%',
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  rateStrip: {
    alignSelf: 'center',
    alignItems: 'center',
    gap: 6,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 8,
    marginTop: 6,
  },
  warnStrip: {
    marginHorizontal: 12,
    marginBottom: 6,
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    padding: 10,
  },
  closedBar: {
    borderTopWidth: 1,
    paddingHorizontal: 18,
    paddingVertical: 16,
  },
  composerWrap: {
    borderTopWidth: 1,
    paddingHorizontal: 12,
    paddingTop: 8,
    paddingBottom: 14,
    gap: 8,
  },
  verifyPromptBar: {
    alignItems: 'center',
    gap: 7,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    paddingHorizontal: 11,
    paddingVertical: 8,
  },
  quickRepliesRow: {
    gap: 7,
    paddingVertical: 2,
  },
  quickReplyChip: {
    borderWidth: 1,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  composerRow: {
    alignItems: 'flex-end',
    gap: 8,
  },
  attachBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  input: {
    flex: 1,
    minHeight: 42,
    maxHeight: 110,
    borderRadius: 21,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 14,
  },
  sendBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    justifyContent: 'center',
    alignItems: 'center',
  },
  missing: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
    gap: 14,
  },
  reactionBackdrop: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  reactionDialogWrap: {
    width: '100%',
    maxWidth: 340,
    alignItems: 'center',
    gap: 12,
  },
  reactionPreviewCard: {
    width: '100%',
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  reactionBar: {
    alignItems: 'center',
    justifyContent: 'space-evenly',
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 6,
    width: '100%',
  },
  reactionEmojiBtn: {
    width: 50,
    height: 50,
    borderRadius: 25,
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  reactionActiveDot: {
    position: 'absolute',
    bottom: 4,
    width: 5,
    height: 5,
    borderRadius: 2.5,
  },
});
