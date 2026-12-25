import { Heart, RotateCcw, Star, X, Zap } from 'lucide-react-native';
import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/AppText';
import { RADIUS, Shadows } from '@/constants/theme';
import { useLanguage } from '@/providers/LanguageProvider';
import { useTheme } from '@/providers/ThemeProvider';

export interface DiscoverActionBarProps {
  disabledDeck: boolean;
  rewinding: boolean;
  boosting: boolean;
  boostActive: boolean;
  boostCountdown: string;
  remainingSuperLikes: number;
  onRewind: () => void;
  onNope: () => void;
  onSuperLike: () => void;
  onSuperLikeLongPress?: () => void;
  onLike: () => void;
  onBoost: () => void;
}

export const DiscoverActionBar = React.memo(function DiscoverActionBar({
  disabledDeck,
  rewinding,
  boosting,
  boostActive,
  boostCountdown,
  remainingSuperLikes,
  onRewind,
  onNope,
  onSuperLike,
  onSuperLikeLongPress,
  onLike,
  onBoost,
}: DiscoverActionBarProps) {
  const { language } = useLanguage();
  const { colors } = useTheme();

  return (
    <View style={styles.actionsDock}>
      {/* 1. Rewind (44px, Amber) */}
      <Pressable
        disabled={rewinding}
        onPress={onRewind}
        style={[
          styles.btnSm,
          Shadows.card,
          { backgroundColor: colors.card, borderColor: colors.border },
        ]}
        accessibilityLabel={language === 'ar' ? 'تراجع' : 'Rewind'}
      >
        {rewinding ? (
          <ActivityIndicator size="small" color={colors.warning} />
        ) : (
          <RotateCcw size={20} color={colors.warning} strokeWidth={2.4} />
        )}
      </Pressable>

      {/* 2. Nope (60px, Coral Red) */}
      <Pressable
        disabled={disabledDeck}
        onPress={onNope}
        style={[
          styles.btnLg,
          Shadows.card,
          { backgroundColor: colors.card, borderColor: colors.border },
          disabledDeck && styles.disabledBtn,
        ]}
        accessibilityLabel={language === 'ar' ? 'تمرير' : 'Nope'}
      >
        <X size={29} color={colors.nope} strokeWidth={2.8} />
      </Pressable>

      {/* 3. Super Like (50px, Blue + Weekly Remaining Badge) */}
      <Pressable
        disabled={disabledDeck}
        onPress={onSuperLike}
        onLongPress={onSuperLikeLongPress}
        style={[
          styles.btnMd,
          Shadows.card,
          { backgroundColor: colors.card, borderColor: colors.verifiedBorder },
          disabledDeck && styles.disabledBtn,
        ]}
        accessibilityLabel={language === 'ar' ? 'إعجاب مميز' : 'Super Like'}
      >
        <Star size={23} color={colors.superLike} fill={colors.superLike} />
        <View style={[styles.superCountPill, { backgroundColor: colors.superLike }]}>
          <AppText latin size={9.5} weight="bold" color="#FFFFFF">
            {remainingSuperLikes}
          </AppText>
        </View>
      </Pressable>

      {/* 4. Like (60px, Emerald Green) */}
      <Pressable
        disabled={disabledDeck}
        onPress={onLike}
        style={[
          styles.btnLg,
          Shadows.card,
          { backgroundColor: colors.card, borderColor: colors.likeBorder },
          disabledDeck && styles.disabledBtn,
        ]}
        accessibilityLabel={language === 'ar' ? 'إعجاب' : 'Like'}
      >
        <Heart size={28} color={colors.like} fill={colors.like} />
      </Pressable>

      {/* 5. Boost (44px, Purple + Live Countdown when Active) */}
      <Pressable
        disabled={boosting}
        onPress={onBoost}
        style={[
          styles.btnSm,
          Shadows.card,
          {
            backgroundColor: boostActive ? colors.boost : colors.card,
            borderColor: boostActive ? colors.boost : colors.boostBorder,
          },
        ]}
        accessibilityLabel={language === 'ar' ? 'تعزيز الظهور' : 'Boost'}
      >
        {boosting ? (
          <ActivityIndicator size="small" color={colors.boost} />
        ) : (
          <Zap
            size={20}
            color={boostActive ? '#FFFFFF' : colors.boost}
            fill={boostActive ? '#FFFFFF' : colors.boost}
          />
        )}
        {boostActive ? (
          <View style={[styles.boostTimerPill, { backgroundColor: colors.boost }]}>
            <AppText latin size={9} weight="bold" color="#FFFFFF">
              {boostCountdown}
            </AppText>
          </View>
        ) : null}
      </Pressable>
    </View>
  );
});

const styles = StyleSheet.create({
  actionsDock: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-evenly',
    paddingHorizontal: 14,
    paddingTop: 6,
    paddingBottom: 12,
  },
  btnSm: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  btnMd: {
    width: 50,
    height: 50,
    borderRadius: 25,
    borderWidth: 1.2,
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  btnLg: {
    width: 60,
    height: 60,
    borderRadius: 30,
    borderWidth: 1.2,
    justifyContent: 'center',
    alignItems: 'center',
  },
  disabledBtn: {
    opacity: 0.4,
  },
  superCountPill: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    justifyContent: 'center',
    alignItems: 'center',
  },
  boostTimerPill: {
    position: 'absolute',
    bottom: -9,
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: RADIUS.pill,
  },
});
