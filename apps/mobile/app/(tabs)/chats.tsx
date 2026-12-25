import { CHAT_STAGE_LOOKUPS, type ChatStage } from '@sola/shared';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import {
  AlertCircle,
  BadgeCheck,
  HeartHandshake,
  MessageCircleHeart,
  MessageSquareQuote,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react-native';
import React, { useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { AppText } from '@/components/AppText';
import { BlurredPortrait } from '@/components/BlurredPortrait';
import { GradientButton } from '@/components/GradientButton';
import { ScreenShell } from '@/components/ScreenShell';
import { ChatsListSkeleton } from '@/components/Skeleton';
import { tText } from '@/constants/i18n';
import { RADIUS, Shadows } from '@/constants/theme';
import { useAuth } from '@/providers/AuthProvider';
import { useLanguage } from '@/providers/LanguageProvider';
import { useTheme } from '@/providers/ThemeProvider';
import { translateApiError } from '@/services/api-client';
import { ChatApi, type ConversationSummaryItem } from '@/services/api/chat.api';
import { QueryKeys } from '@/services/query-keys';

type FilterKey = 'all' | 'icebreaker' | 'chat' | 'serious';

function formatShortTime(iso: string | null, lang: 'ar' | 'en'): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString(lang === 'ar' ? 'ar-QA' : 'en-US', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function ChatsScreen() {
  const { language, isRTL } = useLanguage();
  const { colors } = useTheme();
  const { isAuthenticated, me } = useAuth();
  const [filter, setFilter] = useState<FilterKey>('all');

  const isOnboarded = isAuthenticated && Boolean(me?.user.onboardingCompleted);

  const allConversationsQuery = useQuery({
    queryKey: [...QueryKeys.conversations, 'all'],
    queryFn: () => ChatApi.listConversations('all'),
    enabled: isOnboarded,
  });

  const filteredConversationsQuery = useQuery({
    queryKey: [...QueryKeys.conversations, filter],
    queryFn: () => ChatApi.listConversations(filter),
    enabled: isOnboarded && filter !== 'all',
  });

  const activeQuery = filter === 'all' ? allConversationsQuery : filteredConversationsQuery;

  const stageStyle = (stage: ChatStage) => {
    if (stage === 'icebreaker') {
      return { color: colors.brand, bg: colors.brandSoft };
    }
    if (stage === 'serious_confirmed') {
      return { color: colors.like, bg: colors.likeSoft };
    }
    if (stage === 'serious_pending') {
      return { color: colors.goldDeep, bg: colors.goldSoft };
    }
    if (stage === 'closed') {
      return { color: colors.textMuted, bg: colors.surface };
    }
    return { color: colors.verified, bg: colors.verifiedSoft };
  };

  const getLastMessagePreview = (conv: ConversationSummaryItem): string => {
    const m = conv.lastMessage;
    if (!m) {
      return language === 'ar'
        ? 'بانتظار الخطوة الأولى...'
        : 'Waiting for first message...';
    }
    if (m.hasMedia && !m.content) {
      return language === 'ar' ? '📷 صورة محمية بالتمويه' : '📷 Protected blurred image';
    }
    return m.content ?? '';
  };

  const openThread = (conv: ConversationSummaryItem) => {
    if (conv.stage === 'icebreaker') {
      router.push({ pathname: '/icebreaker/[id]', params: { id: conv.conversationId } });
    } else {
      router.push({ pathname: '/chat/[id]', params: { id: conv.conversationId } });
    }
  };

  const allItems = allConversationsQuery.data?.conversations ?? [];
  // New Matches strip: icebreaker stage or fresh conversations without user messages yet
  const newMatches = allItems.filter(
    (c) =>
      c.stage === 'icebreaker' ||
      (c.stage === 'chat' && (!c.lastMessage || c.lastMessage.senderType === 'system'))
  );

  const items = activeQuery.data?.conversations ?? [];

  const handleRefresh = () => {
    void allConversationsQuery.refetch();
    if (filter !== 'all') void filteredConversationsQuery.refetch();
  };

  return (
    <ScreenShell>
      {/* Crisp Header */}
      <View style={[styles.header, { borderBottomColor: colors.divider }]}>
        <View style={[styles.headerTop, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
          <AppText weight="bold" size={23} color={colors.text}>
            {language === 'ar' ? 'المحادثات' : 'Messages'}
          </AppText>
          <View
            style={[
              styles.shieldPill,
              {
                backgroundColor: colors.likeSoft,
                borderColor: colors.likeBorder,
                flexDirection: isRTL ? 'row-reverse' : 'row',
              },
            ]}
          >
            <ShieldCheck size={13} color={colors.like} />
            <AppText size={11} color={colors.like} weight="bold">
              {language === 'ar' ? 'حماية مفعّلة' : 'Protected'}
            </AppText>
          </View>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={activeQuery.isRefetching}
            onRefresh={handleRefresh}
            tintColor={colors.brand}
          />
        }
      >
        {/* Tinder-Style Horizontal "New Matches" Circular Strip */}
        {newMatches.length > 0 && (
          <View style={styles.matchesSection}>
            <AppText weight="bold" size={13} color={colors.brand} style={styles.sectionTitle}>
              {language === 'ar'
                ? `مطابقات جديدة (${newMatches.length})`
                : `New Matches (${newMatches.length})`}
            </AppText>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={[
                styles.matchesStrip,
                { flexDirection: isRTL ? 'row-reverse' : 'row' },
              ]}
            >
              {newMatches.map((conv) => {
                const photo =
                  conv.partner.photos.find((ph) => ph.isPrimary) ?? conv.partner.photos[0] ?? null;
                const isIce = conv.stage === 'icebreaker';
                return (
                  <Pressable
                    key={conv.conversationId}
                    onPress={() => openThread(conv)}
                    style={styles.matchCircleCol}
                  >
                    <View
                      style={[
                        styles.matchRing,
                        { borderColor: isIce ? colors.brand : colors.like },
                      ]}
                    >
                      <BlurredPortrait
                        blurredUrl={photo?.blurredUrl ?? null}
                        originalUrl={photo?.originalUrl ?? null}
                        isBlurred={conv.partner.isBlurred}
                        compact
                        showPrivacyBadge={false}
                        borderRadius={34}
                        style={styles.matchAvatar}
                      />
                      {conv.partner.isOnlineNow ? (
                        <View
                          style={[
                            styles.onlineDot,
                            { backgroundColor: colors.like, borderColor: colors.bg },
                          ]}
                        />
                      ) : null}
                      {isIce ? (
                        <View
                          style={[
                            styles.miniStageBadge,
                            { backgroundColor: colors.brand, borderColor: colors.bg },
                          ]}
                        >
                          <MessageSquareQuote size={10} color="#FFFFFF" />
                        </View>
                      ) : null}
                    </View>
                    <AppText
                      size={12}
                      weight="bold"
                      color={colors.text}
                      align="center"
                      numberOfLines={1}
                    >
                      {conv.partner.firstName ?? (language === 'ar' ? 'عضو' : 'Member')}
                    </AppText>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        )}

        {/* Filter Chips */}
        <ScrollView
          horizontal
          nestedScrollEnabled
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={[
            styles.filtersRow,
            { flexDirection: isRTL ? 'row-reverse' : 'row' },
          ]}
        >
          {(
            [
              { key: 'all', ar: 'الكل', en: 'All' },
              { key: 'icebreaker', ar: 'سؤال البداية', en: 'Icebreaker' },
              { key: 'chat', ar: 'نشطة', en: 'Active' },
              { key: 'serious', ar: 'تأكيد الجدية', en: 'Serious' },
            ] as const
          ).map((f) => {
            const active = filter === f.key;
            return (
              <Pressable
                key={f.key}
                onPress={() => setFilter(f.key)}
                style={[
                  styles.filterPill,
                  {
                    backgroundColor: active ? colors.brandSoft : colors.surface,
                    borderColor: active ? colors.brand : colors.border,
                  },
                ]}
              >
                <AppText
                  size={12.5}
                  weight={active ? 'bold' : 'medium'}
                  color={active ? colors.brand : colors.textSecondary}
                >
                  {language === 'ar' ? f.ar : f.en}
                </AppText>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Active Threads List */}
        {activeQuery.isLoading ? (
          <ChatsListSkeleton />
        ) : activeQuery.isError ? (
          <View
            style={[
              styles.emptyBox,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <AlertCircle size={30} color={colors.danger} />
            <AppText size={13.5} color={colors.textSecondary} align="center">
              {translateApiError(activeQuery.error, language)}
            </AppText>
            <GradientButton
              title={language === 'ar' ? 'إعادة المحاولة' : 'Retry'}
              variant="primary"
              size="sm"
              icon={<RefreshCw size={14} color="#FFFFFF" />}
              onPress={handleRefresh}
            />
          </View>
        ) : items.length === 0 ? (
          <View
            style={[
              styles.emptyBox,
              Shadows.soft,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <View style={[styles.emptyIcon, { backgroundColor: colors.brandSoft }]}>
              <MessageCircleHeart size={30} color={colors.brand} />
            </View>
            <AppText weight="bold" size={16.5} color={colors.text} align="center">
              {language === 'ar' ? 'لا توجد محادثات في هذا القسم' : 'No threads here yet'}
            </AppText>
            <AppText size={13} color={colors.textSecondary} align="center">
              {language === 'ar'
                ? 'تُفتح المحادثات تلقائياً عند حدوث تطابق متبادل أو قبول طلب تواصل.'
                : 'Conversations open automatically on mutual match or accepted requests.'}
            </AppText>
          </View>
        ) : (
          <View
            style={[
              styles.listCard,
              Shadows.soft,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            {items.map((conv, idx) => {
              const st = stageStyle(conv.stage);
              const photo =
                conv.partner.photos.find((ph) => ph.isPrimary) ?? conv.partner.photos[0] ?? null;

              return (
                <Pressable
                  key={conv.conversationId}
                  onPress={() => openThread(conv)}
                  style={[
                    styles.convRow,
                    idx < items.length - 1 && {
                      borderBottomWidth: 1,
                      borderBottomColor: colors.divider,
                    },
                    { flexDirection: isRTL ? 'row-reverse' : 'row' },
                  ]}
                >
                  <View style={styles.avatarWrap}>
                    <BlurredPortrait
                      blurredUrl={photo?.blurredUrl ?? null}
                      originalUrl={photo?.originalUrl ?? null}
                      isBlurred={conv.partner.isBlurred}
                      compact
                      showPrivacyBadge={false}
                      borderRadius={30}
                      style={{ width: 60, height: 60 }}
                    />
                    {conv.partner.isOnlineNow ? (
                      <View
                        style={[
                          styles.listOnlineDot,
                          { backgroundColor: colors.like, borderColor: colors.card },
                        ]}
                      />
                    ) : conv.stage === 'icebreaker' ? (
                      <View
                        style={[
                          styles.stageDot,
                          { backgroundColor: colors.brand, borderColor: colors.card },
                        ]}
                      >
                        <MessageSquareQuote size={10} color="#FFFFFF" />
                      </View>
                    ) : conv.stage === 'serious_confirmed' ? (
                      <View
                        style={[
                          styles.stageDot,
                          { backgroundColor: colors.like, borderColor: colors.card },
                        ]}
                      >
                        <HeartHandshake size={10} color="#FFFFFF" />
                      </View>
                    ) : null}
                  </View>

                  <View style={{ flex: 1, gap: 4 }}>
                    <View
                      style={[styles.rowBetween, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}
                    >
                      <View
                        style={[styles.inline, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}
                      >
                        <AppText weight="bold" size={15.5} color={colors.text}>
                          {conv.partner.firstName ?? (language === 'ar' ? 'عضو' : 'Member')}
                        </AppText>
                        {conv.partner.idVerified ? (
                          <BadgeCheck size={15} color={colors.verified} />
                        ) : null}
                      </View>
                      <AppText latin size={11.5} color={colors.textMuted}>
                        {formatShortTime(conv.lastMessageAt ?? conv.createdAt, language)}
                      </AppText>
                    </View>

                    <AppText
                      size={13}
                      color={conv.unreadCount > 0 ? colors.text : colors.textSecondary}
                      weight={conv.unreadCount > 0 ? 'semibold' : 'regular'}
                      numberOfLines={1}
                    >
                      {getLastMessagePreview(conv)}
                    </AppText>

                    <View
                      style={[styles.rowBetween, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}
                    >
                      <View
                        style={[
                          styles.inline,
                          { flexDirection: isRTL ? 'row-reverse' : 'row', flexWrap: 'wrap' },
                        ]}
                      >
                        <View style={[styles.stagePill, { backgroundColor: st.bg }]}>
                          <AppText size={10.5} weight="bold" color={st.color}>
                            {tText(CHAT_STAGE_LOOKUPS[conv.stage], language)}
                          </AppText>
                        </View>
                        {conv.waliModeActive && (
                          <View
                            style={[
                              styles.miniTag,
                              {
                                backgroundColor: colors.likeSoft,
                                flexDirection: isRTL ? 'row-reverse' : 'row',
                              },
                            ]}
                          >
                            <Users size={10} color={colors.like} />
                            <AppText size={10} color={colors.like} weight="bold">
                              {language === 'ar' ? 'ولي الأمر' : 'Wali'}
                            </AppText>
                          </View>
                        )}
                        {conv.dailyQuestionPending && (
                          <View
                            style={[
                              styles.miniTag,
                              {
                                backgroundColor: colors.goldSoft,
                                flexDirection: isRTL ? 'row-reverse' : 'row',
                              },
                            ]}
                          >
                            <Sparkles size={10} color={colors.goldDeep} />
                            <AppText size={10} color={colors.goldDeep} weight="bold">
                              {language === 'ar' ? 'سؤال اليوم' : 'Daily Q'}
                            </AppText>
                          </View>
                        )}
                      </View>

                      {conv.unreadCount > 0 && (
                        <View style={[styles.unreadBadge, { backgroundColor: colors.brand }]}>
                          <AppText latin size={10.5} weight="bold" color="#FFFFFF" align="center">
                            {conv.unreadCount > 9 ? '9+' : conv.unreadCount}
                          </AppText>
                        </View>
                      )}
                    </View>
                  </View>
                </Pressable>
              );
            })}
          </View>
        )}
      </ScrollView>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  header: {
    paddingTop: 14,
    paddingHorizontal: 18,
    paddingBottom: 12,
    borderBottomWidth: 1,
  },
  headerTop: {
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  shieldPill: {
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  scroll: {
    paddingTop: 12,
    paddingBottom: 32,
    gap: 12,
  },
  matchesSection: {
    gap: 8,
  },
  sectionTitle: {
    paddingHorizontal: 18,
  },
  matchesStrip: {
    paddingHorizontal: 16,
    gap: 14,
  },
  matchCircleCol: {
    width: 74,
    alignItems: 'center',
    gap: 5,
  },
  matchRing: {
    width: 72,
    height: 72,
    borderRadius: 36,
    borderWidth: 2.5,
    padding: 3,
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  matchAvatar: {
    width: 62,
    height: 62,
  },
  onlineDot: {
    position: 'absolute',
    bottom: 2,
    right: 2,
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 2,
  },
  miniStageBadge: {
    position: 'absolute',
    top: -2,
    right: -2,
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    justifyContent: 'center',
    alignItems: 'center',
  },
  filtersRow: {
    paddingHorizontal: 16,
    gap: 8,
  },
  filterPill: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
    borderWidth: 1.2,
  },
  listCard: {
    marginHorizontal: 16,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    overflow: 'hidden',
  },
  convRow: {
    alignItems: 'center',
    gap: 12,
    padding: 13,
  },
  avatarWrap: {
    position: 'relative',
  },
  listOnlineDot: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 2,
  },
  stageDot: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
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
    gap: 5,
  },
  stagePill: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
  },
  miniTag: {
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
  },
  unreadBadge: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 5,
  },
  emptyBox: {
    marginHorizontal: 16,
    marginTop: 20,
    padding: 26,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    alignItems: 'center',
    gap: 10,
  },
  emptyIcon: {
    width: 60,
    height: 60,
    borderRadius: 30,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
