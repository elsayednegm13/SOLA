import { CITY_LOOKUPS } from '@sola/shared';
import { BadgeCheck, Gem, Heart, Star, X } from 'lucide-react-native';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/AppText';
import { BlurredPortrait } from '@/components/BlurredPortrait';
import { tText } from '@/constants/i18n';
import { RADIUS, Shadows } from '@/constants/theme';
import { useLanguage } from '@/providers/LanguageProvider';
import { useTheme } from '@/providers/ThemeProvider';
import type { IncomingMatchRequestItem } from '@/services/api/requests.api';

export interface LikesGridCardProps {
  request: IncomingMatchRequestItem;
  declineDisabled: boolean;
  priorityBadge?: string;
  superLikeNote?: string | null;
  onPreview: (req: IncomingMatchRequestItem) => void;
  onPass: (req: IncomingMatchRequestItem) => void;
  onAccept: (req: IncomingMatchRequestItem) => void;
}

export const LikesGridCard = React.memo(function LikesGridCard({
  request,
  declineDisabled,
  priorityBadge,
  superLikeNote,
  onPreview,
  onPass,
  onAccept,
}: LikesGridCardProps) {
  const { language, isRTL } = useLanguage();
  const { colors } = useTheme();

  const sender = request.sender;
  const photo = sender.photos.find((ph) => ph.isPrimary) ?? sender.photos[0] ?? null;
  const cityLabel = sender.cityCode
    ? tText(CITY_LOOKUPS[sender.cityCode].label, language)
    : null;
  const isSuper = Boolean(request.isSuperLike);
  const isPriority = Boolean(request.isPriority);
  const effectiveNote = (superLikeNote ?? request.superLikeNote)?.trim() || null;

  return (
    <Pressable
      onPress={() => onPreview(request)}
      style={[
        styles.gridCard,
        Shadows.soft,
        {
          backgroundColor: colors.card,
          borderColor: isPriority
            ? colors.gold
            : isSuper
            ? colors.superLike
            : colors.border,
          borderWidth: isPriority || isSuper ? 2 : 1,
        },
      ]}
    >
      <View style={styles.gridPhotoWrap}>
        <BlurredPortrait
          blurredUrl={photo?.blurredUrl ?? null}
          originalUrl={photo?.originalUrl ?? null}
          isBlurred={sender.isBlurred}
          isOnlineNow={sender.isOnlineNow}
          compact
          borderRadius={0}
          style={styles.gridPhoto}
        />
        {isPriority || isSuper ? (
          <View style={styles.badgeStack}>
            {isPriority ? (
              <View style={[styles.priorityBadge, { backgroundColor: '#18181B', borderColor: colors.gold }]}>
                <Gem size={10} color={colors.gold} />
                <AppText size={9.5} weight="bold" color={colors.gold}>
                  {priorityBadge ?? (language === 'ar' ? 'أولوية ماسية' : 'Diamond Priority')}
                </AppText>
              </View>
            ) : null}
            {isSuper ? (
              <View style={[styles.superBadge, { backgroundColor: colors.superLike }]}>
                <Star size={10} color="#FFFFFF" fill="#FFFFFF" />
                <AppText size={9.5} weight="bold" color="#FFFFFF">
                  Super Like
                </AppText>
              </View>
            ) : null}
          </View>
        ) : null}
        <View style={styles.compatCorner}>
          <AppText latin size={10.5} weight="bold" color="#FFFFFF">
            {request.compatibilityScore}%
          </AppText>
        </View>
      </View>

      <View style={styles.gridFooter}>
        <View style={[styles.inline, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
          <AppText
            weight="bold"
            size={14}
            color={colors.text}
            numberOfLines={1}
            style={{ flexShrink: 1 }}
          >
            {sender.firstName ?? (language === 'ar' ? 'عضو' : 'Member')}
            {sender.age ? `، ${sender.age}` : ''}
          </AppText>
          {sender.idVerified ? <BadgeCheck size={14} color={colors.verified} /> : null}
        </View>

        <AppText size={11.5} color={colors.textSecondary} numberOfLines={1}>
          {cityLabel ?? (language === 'ar' ? 'عضو سولا' : 'Sola Member')}
        </AppText>

        {effectiveNote ? (
          <View
            style={[
              styles.notePreviewBox,
              {
                backgroundColor: colors.verifiedSoft,
                borderColor: colors.verifiedBorder,
                flexDirection: isRTL ? 'row-reverse' : 'row',
              },
            ]}
          >
            <Star size={10.5} color={colors.superLike} fill={colors.superLike} style={{ marginTop: 2 }} />
            <AppText
              size={11}
              weight="medium"
              color={colors.text}
              numberOfLines={2}
              lineHeight={15}
              style={{ flex: 1 }}
            >
              “{effectiveNote}”
            </AppText>
          </View>
        ) : null}

        {/* Quick 1-Tap Pass / Accept Buttons */}
        <View
          style={[
            styles.cardQuickRow,
            { flexDirection: isRTL ? 'row-reverse' : 'row' },
          ]}
        >
          <Pressable
            disabled={declineDisabled}
            onPress={() => onPass(request)}
            style={[
              styles.quickCircleBtn,
              { backgroundColor: colors.nopeSoft, borderColor: colors.border },
            ]}
            accessibilityLabel="Pass"
          >
            <X size={16} color={colors.nope} strokeWidth={2.5} />
          </Pressable>

          <Pressable
            onPress={() => onAccept(request)}
            style={[
              styles.quickCircleBtn,
              { backgroundColor: colors.likeSoft, borderColor: colors.likeBorder },
            ]}
            accessibilityLabel="Accept"
          >
            <Heart size={16} color={colors.like} fill={colors.like} />
          </Pressable>
        </View>
      </View>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  gridCard: {
    width: '48%',
    borderRadius: RADIUS.lg,
    overflow: 'hidden',
    position: 'relative',
  },
  gridPhotoWrap: {
    width: '100%',
    height: 178,
    position: 'relative',
  },
  gridPhoto: {
    width: '100%',
    height: 178,
  },
  badgeStack: {
    position: 'absolute',
    top: 8,
    left: 8,
    alignItems: 'flex-start',
    gap: 5,
  },
  priorityBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  superBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
  },
  notePreviewBox: {
    alignItems: 'flex-start',
    gap: 5,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    paddingHorizontal: 7,
    paddingVertical: 5,
    marginTop: 2,
  },
  compatCorner: {
    position: 'absolute',
    bottom: 8,
    right: 8,
    backgroundColor: 'rgba(17, 20, 24, 0.72)',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: RADIUS.pill,
  },
  gridFooter: {
    padding: 10,
    gap: 5,
  },
  inline: {
    alignItems: 'center',
    gap: 6,
  },
  cardQuickRow: {
    justifyContent: 'space-evenly',
    paddingTop: 4,
    gap: 8,
  },
  quickCircleBtn: {
    flex: 1,
    height: 36,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
