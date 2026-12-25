import { CITY_LOOKUPS } from '@sola/shared';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import {
  BadgeCheck,
  Heart,
  MessageCircleHeart,
  MessageSquareQuote,
  Sparkles,
  Star,
} from 'lucide-react-native';
import React from 'react';
import { Modal, Platform, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, ZoomIn } from 'react-native-reanimated';
import { AppText } from '@/components/AppText';
import { BlurredPortrait } from '@/components/BlurredPortrait';
import { GradientButton } from '@/components/GradientButton';
import { tText } from '@/constants/i18n';
import { RADIUS, Shadows } from '@/constants/theme';
import { useAuth } from '@/providers/AuthProvider';
import { useLanguage } from '@/providers/LanguageProvider';
import { useRealtime } from '@/providers/RealtimeProvider';
import { useTheme } from '@/providers/ThemeProvider';
import { MediaApi } from '@/services/api/media.api';
import { QueryKeys } from '@/services/query-keys';

export function MutualMatchModal() {
  const { language, isRTL } = useLanguage();
  const { colors } = useTheme();
  const { isAuthenticated } = useAuth();
  const { pendingMutualMatch, clearPendingMutualMatch } = useRealtime();

  const myPhotosQuery = useQuery({
    queryKey: QueryKeys.myPhotos,
    queryFn: () => MediaApi.getMyPhotos(),
    enabled: isAuthenticated && Boolean(pendingMutualMatch),
    staleTime: 60_000,
  });

  if (!pendingMutualMatch) {
    return null;
  }

  const { conversationId, stage, partnerPreview, isSuperLike, compatibilityScore } =
    pendingMutualMatch;

  const myPhoto =
    myPhotosQuery.data?.photos?.find((p) => p.isPrimary) ??
    myPhotosQuery.data?.photos?.[0] ??
    null;

  const partnerPhoto =
    partnerPreview.photos.find((p) => p.isPrimary) ?? partnerPreview.photos[0] ?? null;

  const partnerName =
    partnerPreview.firstName ?? (language === 'ar' ? 'شريكك المحتمل' : 'Your Match');

  const partnerCity = partnerPreview.cityCode
    ? tText(CITY_LOOKUPS[partnerPreview.cityCode].label, language)
    : null;

  const isDirectChat = stage === 'chat';

  const handleOpenNextStep = () => {
    clearPendingMutualMatch();
    if (isDirectChat) {
      router.push({ pathname: '/chat/[id]', params: { id: conversationId } });
    } else {
      router.push({ pathname: '/icebreaker/[id]', params: { id: conversationId } });
    }
  };

  return (
    <Modal
      visible
      transparent
      animationType="fade"
      onRequestClose={clearPendingMutualMatch}
    >
      <View style={[styles.backdrop, { backgroundColor: colors.overlay }]}>
        <Animated.View
          entering={Platform.OS === 'web' ? undefined : ZoomIn.duration(260)}
          style={[
            styles.card,
            Shadows.card,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          {/* Celebration Pill */}
          <Animated.View
            entering={Platform.OS === 'web' ? undefined : FadeIn.delay(80)}
            style={[
              styles.badgePill,
              {
                backgroundColor: isSuperLike ? colors.verifiedSoft : colors.brandSoft,
                borderColor: isSuperLike ? colors.verifiedBorder : colors.brandBorder,
                flexDirection: isRTL ? 'row-reverse' : 'row',
              },
            ]}
          >
            {isSuperLike ? (
              <Star size={14} color={colors.superLike} fill={colors.superLike} />
            ) : (
              <Sparkles size={14} color={colors.brand} />
            )}
            <AppText
              size={12}
              weight="bold"
              color={isSuperLike ? colors.superLike : colors.brand}
            >
              {isSuperLike
                ? language === 'ar'
                  ? 'تطابق مميز!'
                  : 'Super Match!'
                : language === 'ar'
                ? 'تطابق متبادل!'
                : 'Mutual Match!'}
            </AppText>
            {compatibilityScore ? (
              <AppText
                latin
                size={12}
                weight="bold"
                color={isSuperLike ? colors.superLike : colors.brand}
              >
                • {compatibilityScore}%
              </AppText>
            ) : null}
          </Animated.View>

          <AppText weight="bold" size={28} color={colors.text} align="center">
            {language === 'ar' ? 'تم التطابق!' : "It's a Match!"}
          </AppText>

          <AppText size={14} color={colors.textSecondary} align="center" lineHeight={22}>
            {language === 'ar'
              ? `أبديتَ أنت و${partnerName} اهتماماً متبادلاً بنية الزواج الجاد.`
              : `You and ${partnerName} expressed mutual interest for serious marriage.`}
          </AppText>

          {/* Dual Circular Portraits with Coral Heart Bridge */}
          <View style={styles.portraitsRow}>
            <View style={[styles.avatarRing, { borderColor: colors.brand }]}>
              <BlurredPortrait
                blurredUrl={myPhoto?.blurredUrl ?? null}
                originalUrl={myPhoto?.originalUrl ?? null}
                isBlurred={false}
                showPrivacyBadge={false}
                compact
                borderRadius={50}
                style={styles.avatar}
              />
            </View>

            <View
              style={[
                styles.heartBridge,
                Shadows.brandButton,
                { backgroundColor: colors.brand, borderColor: colors.card },
              ]}
            >
              <Heart size={20} color="#FFFFFF" fill="#FFFFFF" />
            </View>

            <View style={[styles.avatarRing, { borderColor: colors.brand }]}>
              <BlurredPortrait
                blurredUrl={partnerPhoto?.blurredUrl ?? null}
                originalUrl={partnerPhoto?.originalUrl ?? null}
                isBlurred={partnerPreview.isBlurred}
                showPrivacyBadge={partnerPreview.isBlurred}
                compact
                borderRadius={50}
                style={styles.avatar}
              />
            </View>
          </View>

          {/* Partner Meta */}
          <View style={[styles.partnerMeta, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
            <AppText weight="bold" size={16} color={colors.text}>
              {partnerName}
              {partnerPreview.age ? `، ${partnerPreview.age}` : ''}
            </AppText>
            {partnerPreview.idVerified ? (
              <BadgeCheck size={17} color={colors.verified} />
            ) : null}
            {partnerCity ? (
              <AppText size={13} color={colors.textSecondary}>
                • {partnerCity}
              </AppText>
            ) : null}
          </View>

          <View
            style={[
              styles.stageHintBox,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <AppText size={12.5} color={colors.textSecondary} align="center" lineHeight={20}>
              {isDirectChat
                ? language === 'ar'
                  ? 'المحادثة المحمية مفتوحة الآن مباشرةً — ابدأ بتحية محترمة وواضحة.'
                  : 'Your protected chat is open immediately — start with a respectful greeting.'
                : language === 'ar'
                ? 'الخطوة التالية: يجيب كلٌّ منكما عن سؤال البداية بمعزل عن الآخر لفتح المحادثة.'
                : 'Next step: both answer the shared starter question privately to unlock chat.'}
            </AppText>
          </View>

          {/* Actions */}
          <View style={styles.actions}>
            <GradientButton
              title={
                isDirectChat
                  ? language === 'ar'
                    ? 'ابدأ المحادثة الآن'
                    : 'Start Chatting Now'
                  : language === 'ar'
                  ? 'أجب سؤال البداية المشترك'
                  : 'Answer Shared Icebreaker'
              }
              variant="primary"
              size="lg"
              icon={
                isDirectChat ? (
                  <MessageCircleHeart size={18} color="#FFFFFF" />
                ) : (
                  <MessageSquareQuote size={18} color="#FFFFFF" />
                )
              }
              onPress={handleOpenNextStep}
            />

            <GradientButton
              title={language === 'ar' ? 'متابعة التصفح' : 'Keep Swiping'}
              variant="secondary"
              size="md"
              onPress={clearPendingMutualMatch}
            />
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 380,
    borderRadius: 28,
    borderWidth: 1,
    padding: 24,
    alignItems: 'center',
    gap: 12,
  },
  badgePill: {
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  portraitsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 8,
  },
  avatarRing: {
    width: 102,
    height: 102,
    borderRadius: 51,
    borderWidth: 3,
    padding: 3,
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatar: {
    width: 90,
    height: 90,
  },
  heartBridge: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 3,
    justifyContent: 'center',
    alignItems: 'center',
    marginHorizontal: -14,
    zIndex: 5,
  },
  partnerMeta: {
    alignItems: 'center',
    gap: 6,
  },
  stageHintBox: {
    width: '100%',
    borderRadius: RADIUS.md,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  actions: {
    width: '100%',
    gap: 9,
    marginTop: 4,
  },
});
