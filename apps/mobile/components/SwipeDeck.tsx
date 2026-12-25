import {
  CITY_LOOKUPS,
  INTEREST_LOOKUPS,
  MARRIAGE_TIMELINE_LOOKUPS,
} from '@sola/shared';
import { LinearGradient } from 'expo-linear-gradient';
import {
  BadgeCheck,
  ChevronUp,
  MapPin,
  Sparkles,
  Zap,
} from 'lucide-react-native';
import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { AppText } from '@/components/AppText';
import { BlurredPortrait } from '@/components/BlurredPortrait';
import { tText } from '@/constants/i18n';
import { RADIUS, Shadows } from '@/constants/theme';
import { useLanguage } from '@/providers/LanguageProvider';
import { useTheme } from '@/providers/ThemeProvider';
import type { ProposalItem } from '@/services/api/discovery.api';

export interface SwipeDeckHandle {
  swipeRight: () => void;
  swipeLeft: () => void;
  swipeUp: () => void;
}

interface SwipeDeckProps {
  profiles: ProposalItem[];
  disabled?: boolean;
  onSwipeRight: (profile: ProposalItem) => void;
  onSwipeLeft: (profile: ProposalItem) => void;
  onSwipeUp: (profile: ProposalItem) => void;
  onOpenDetails: (profile: ProposalItem) => void;
}

const SWIPE_X_THRESHOLD = 112;
const SWIPE_Y_THRESHOLD = 108;

export const SwipeDeck = forwardRef<SwipeDeckHandle, SwipeDeckProps>(function SwipeDeck(
  {
    profiles,
    disabled = false,
    onSwipeRight,
    onSwipeLeft,
    onSwipeUp,
    onOpenDetails,
  },
  ref
) {
  const { language, isRTL } = useLanguage();
  const { colors } = useTheme();
  const { width: winWidth, height: winHeight } = useWindowDimensions();

  const cardWidth = Math.min(winWidth - 24, 432);
  const offscreenX = Math.max(cardWidth * 1.45, 520);
  const offscreenY = Math.max(winHeight * 0.95, 720);

  const topProfile = profiles[0] ?? null;
  const nextProfile = profiles[1] ?? null;

  const [photoIdx, setPhotoIdx] = useState(0);
  const animatingRef = useRef(false);

  const translateX = useSharedValue(0);
  const translateY = useSharedValue(0);

  const topProfileId = topProfile?.userId ?? null;

  // Reset card position & story index cleanly whenever the top card changes
  useEffect(() => {
    translateX.value = 0;
    translateY.value = 0;
    animatingRef.current = false;
    setPhotoIdx(0);
  }, [topProfileId, translateX, translateY]);

  const emitSwipe = useCallback(
    (direction: 'right' | 'left' | 'up') => {
      animatingRef.current = false;
      if (!topProfile) return;
      if (direction === 'right') onSwipeRight(topProfile);
      else if (direction === 'left') onSwipeLeft(topProfile);
      else onSwipeUp(topProfile);
    },
    [topProfile, onSwipeRight, onSwipeLeft, onSwipeUp]
  );

  const triggerProgrammaticSwipe = useCallback(
    (direction: 'right' | 'left' | 'up') => {
      if (disabled || !topProfile || animatingRef.current) return;
      animatingRef.current = true;

      if (direction === 'right') {
        translateX.value = withTiming(offscreenX, { duration: 240 }, (finished) => {
          if (finished) scheduleOnRN(emitSwipe, 'right');
        });
        translateY.value = withTiming(-24, { duration: 240 });
      } else if (direction === 'left') {
        translateX.value = withTiming(-offscreenX, { duration: 240 }, (finished) => {
          if (finished) scheduleOnRN(emitSwipe, 'left');
        });
        translateY.value = withTiming(-24, { duration: 240 });
      } else {
        translateY.value = withTiming(-offscreenY, { duration: 250 }, (finished) => {
          if (finished) scheduleOnRN(emitSwipe, 'up');
        });
        translateX.value = withTiming(0, { duration: 250 });
      }
    },
    [disabled, topProfile, offscreenX, offscreenY, translateX, translateY, emitSwipe]
  );

  useImperativeHandle(
    ref,
    () => ({
      swipeRight: () => triggerProgrammaticSwipe('right'),
      swipeLeft: () => triggerProgrammaticSwipe('left'),
      swipeUp: () => triggerProgrammaticSwipe('up'),
    }),
    [triggerProgrammaticSwipe]
  );

  const panGesture = useMemo(
    () =>
      Gesture.Pan()
        .enabled(!disabled && Boolean(topProfile))
        .minDistance(10)
        .onUpdate((event) => {
          translateX.value = event.translationX;
          translateY.value = event.translationY;
        })
        .onEnd((event) => {
          const goRight =
            translateX.value > SWIPE_X_THRESHOLD || event.velocityX > 850;
          const goLeft =
            translateX.value < -SWIPE_X_THRESHOLD || event.velocityX < -850;
          const goUp =
            (translateY.value < -SWIPE_Y_THRESHOLD || event.velocityY < -850) &&
            Math.abs(translateX.value) < 95;

          if (goRight) {
            translateX.value = withTiming(offscreenX, { duration: 220 }, (finished) => {
              if (finished) scheduleOnRN(emitSwipe, 'right');
            });
            return;
          }
          if (goLeft) {
            translateX.value = withTiming(-offscreenX, { duration: 220 }, (finished) => {
              if (finished) scheduleOnRN(emitSwipe, 'left');
            });
            return;
          }
          if (goUp) {
            translateY.value = withTiming(-offscreenY, { duration: 230 }, (finished) => {
              if (finished) scheduleOnRN(emitSwipe, 'up');
            });
            return;
          }

          translateX.value = withSpring(0, { damping: 16, stiffness: 220 });
          translateY.value = withSpring(0, { damping: 16, stiffness: 220 });
        }),
    [disabled, topProfile, offscreenX, offscreenY, translateX, translateY, emitSwipe]
  );

  const topCardStyle = useAnimatedStyle(() => {
    const rotateDeg = interpolate(
      translateX.value,
      [-cardWidth, 0, cardWidth],
      [-13, 0, 13],
      Extrapolation.CLAMP
    );
    return {
      transform: [
        { translateX: translateX.value },
        { translateY: translateY.value },
        { rotateZ: `${rotateDeg}deg` },
      ],
    };
  });

  const backCardStyle = useAnimatedStyle(() => {
    const xProgress = Math.abs(translateX.value) / SWIPE_X_THRESHOLD;
    const yProgress = Math.max(0, -translateY.value) / SWIPE_Y_THRESHOLD;
    const progress = Math.min(1, Math.max(xProgress, yProgress));
    return {
      transform: [
        { scale: interpolate(progress, [0, 1], [0.95, 1], Extrapolation.CLAMP) },
        { translateY: interpolate(progress, [0, 1], [10, 0], Extrapolation.CLAMP) },
      ],
      opacity: interpolate(progress, [0, 1], [0.84, 1], Extrapolation.CLAMP),
    };
  });

  const likeStampStyle = useAnimatedStyle(() => ({
    opacity: interpolate(translateX.value, [22, 102], [0, 1], Extrapolation.CLAMP),
    transform: [
      { rotateZ: '-12deg' },
      { scale: interpolate(translateX.value, [22, 102], [0.85, 1], Extrapolation.CLAMP) },
    ],
  }));

  const nopeStampStyle = useAnimatedStyle(() => ({
    opacity: interpolate(translateX.value, [-102, -22], [1, 0], Extrapolation.CLAMP),
    transform: [
      { rotateZ: '12deg' },
      { scale: interpolate(translateX.value, [-102, -22], [1, 0.85], Extrapolation.CLAMP) },
    ],
  }));

  const superLikeStampStyle = useAnimatedStyle(() => {
    const horizPenalty = interpolate(
      Math.abs(translateX.value),
      [40, 100],
      [1, 0],
      Extrapolation.CLAMP
    );
    const upOpacity = interpolate(translateY.value, [-105, -28], [1, 0], Extrapolation.CLAMP);
    return {
      opacity: upOpacity * horizPenalty,
      transform: [
        { rotateZ: '-4deg' },
        { scale: interpolate(translateY.value, [-105, -28], [1, 0.88], Extrapolation.CLAMP) },
      ],
    };
  });

  if (!topProfile) return null;

  const photos = topProfile.photos ?? [];
  const safePhotoIdx = Math.min(photoIdx, Math.max(0, photos.length - 1));
  const activePhoto = photos[safePhotoIdx] ?? null;

  const stepPhoto = (delta: number) => {
    if (photos.length <= 1) return;
    const next = Math.max(0, Math.min(photos.length - 1, safePhotoIdx + delta));
    if (next !== safePhotoIdx) {
      setPhotoIdx(next);
    }
  };

  const renderCardContent = (item: ProposalItem, isTop: boolean) => {
    const itemPhotos = item.photos ?? [];
    const displayPhoto = isTop
      ? activePhoto
      : itemPhotos.find((ph) => ph.isPrimary) ?? itemPhotos[0] ?? null;
    const cityLabel = item.effectiveCityCode
      ? tText(CITY_LOOKUPS[item.effectiveCityCode].label, language)
      : item.cityCode
      ? tText(CITY_LOOKUPS[item.cityCode].label, language)
      : null;
    const timelineLabel = item.marriageTimeline
      ? tText(MARRIAGE_TIMELINE_LOOKUPS[item.marriageTimeline], language)
      : null;
    const topInterests = (item.interests ?? []).slice(0, 3);
    const displayName = item.firstName ?? (language === 'ar' ? 'عضو سولا' : 'Sola Member');

    return (
      <View
        style={[
          styles.cardInner,
          Shadows.card,
          { backgroundColor: colors.card, borderColor: colors.border },
        ]}
      >
        <BlurredPortrait
          blurredUrl={displayPhoto?.blurredUrl ?? null}
          originalUrl={displayPhoto?.originalUrl ?? null}
          isBlurred={item.isBlurred}
          showPrivacyBadge={item.isBlurred}
          borderRadius={24}
          style={StyleSheet.absoluteFill}
        />

        {/* Stories Progress Bars */}
        {itemPhotos.length > 1 && (
          <View
            pointerEvents="none"
            style={[
              styles.storyBars,
              { flexDirection: isRTL ? 'row-reverse' : 'row' },
            ]}
          >
            {itemPhotos.map((ph, idx) => (
              <View
                key={ph.id}
                style={[
                  styles.storyBar,
                  {
                    backgroundColor:
                      (isTop ? safePhotoIdx : 0) === idx
                        ? '#FFFFFF'
                        : 'rgba(255, 255, 255, 0.38)',
                  },
                ]}
              />
            ))}
          </View>
        )}

        {/* Top Left / Right Story Tap Zones (RTL-aware) */}
        {isTop && itemPhotos.length > 1 && (
          <View style={styles.tapZonesRow}>
            <Pressable
              style={styles.tapZone}
              onPress={() => stepPhoto(isRTL ? 1 : -1)}
              accessibilityLabel="Previous photo"
            />
            <Pressable
              style={styles.tapZone}
              onPress={() => stepPhoto(isRTL ? -1 : 1)}
              accessibilityLabel="Next photo"
            />
          </View>
        )}

        {/* Live Swipe Stamps (Top card only) */}
        {isTop && (
          <>
            <Animated.View
              pointerEvents="none"
              style={[
                styles.stamp,
                styles.stampLeft,
                { borderColor: colors.like },
                likeStampStyle,
              ]}
            >
              <AppText weight="bold" size={26} color={colors.like} align="center">
                {language === 'ar' ? 'إعجاب' : 'LIKE'}
              </AppText>
            </Animated.View>

            <Animated.View
              pointerEvents="none"
              style={[
                styles.stamp,
                styles.stampRight,
                { borderColor: colors.nope },
                nopeStampStyle,
              ]}
            >
              <AppText weight="bold" size={26} color={colors.nope} align="center">
                {language === 'ar' ? 'تمرير' : 'NOPE'}
              </AppText>
            </Animated.View>

            <Animated.View
              pointerEvents="none"
              style={[
                styles.stamp,
                styles.stampSuper,
                { borderColor: colors.superLike },
                superLikeStampStyle,
              ]}
            >
              <AppText weight="bold" size={22} color={colors.superLike} align="center">
                {language === 'ar' ? 'إعجاب مميز' : 'SUPER LIKE'}
              </AppText>
            </Animated.View>
          </>
        )}

        {/* Clean Bottom Gradient Scrim for Crisp Readability */}
        <LinearGradient
          pointerEvents="none"
          colors={['rgba(17, 20, 24, 0)', 'rgba(17, 20, 24, 0.56)', 'rgba(17, 20, 24, 0.92)']}
          locations={[0, 0.45, 1]}
          style={styles.bottomScrim}
        />

        {/* Profile Info Overlay */}
        <View style={styles.infoOverlay}>
          {/* Status Pills Row (Online / Recently Active / Boosted / Compatibility) */}
          <View style={[styles.statusPills, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
            {item.isOnlineNow ? (
              <View style={styles.onlinePill}>
                <View style={[styles.greenDot, { backgroundColor: colors.like }]} />
                <AppText size={11} weight="bold" color="#FFFFFF">
                  {language === 'ar' ? 'نشط الآن' : 'Active Now'}
                </AppText>
              </View>
            ) : item.recentlyActive ? (
              <View style={styles.recentPill}>
                <AppText size={11} weight="semibold" color="#FFFFFF">
                  {language === 'ar' ? 'نشط مؤخراً' : 'Recently Active'}
                </AppText>
              </View>
            ) : null}

            {item.isBoosted ? (
              <View style={[styles.boostPill, { backgroundColor: colors.boost }]}>
                <Zap size={11} color="#FFFFFF" fill="#FFFFFF" />
                <AppText size={10.5} weight="bold" color="#FFFFFF">
                  {language === 'ar' ? 'Boost' : 'Boost'}
                </AppText>
              </View>
            ) : null}

            <View style={styles.compatPill}>
              <Sparkles size={11} color="#FFFFFF" />
              <AppText latin size={11} weight="bold" color="#FFFFFF">
                {item.compatibilityScore}%
              </AppText>
            </View>
          </View>

          {/* Name + Age + Verified + Expand ↑ Button */}
          <View style={[styles.headlineRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
            <View style={{ flex: 1, gap: 4 }}>
              <View style={[styles.nameRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                <AppText weight="bold" size={27} color="#FFFFFF" numberOfLines={1}>
                  {displayName}
                  {item.age ? ` ${item.age}` : ''}
                </AppText>
                {item.idVerified ? (
                  <View style={styles.verifiedWrap}>
                    <BadgeCheck size={20} color="#FFFFFF" fill={colors.verified} />
                  </View>
                ) : null}
              </View>

              <View style={[styles.subRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                {cityLabel ? (
                  <View style={[styles.inline, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                    <MapPin size={13} color="rgba(255,255,255,0.88)" />
                    <AppText size={13} weight="medium" color="rgba(255,255,255,0.92)">
                      {cityLabel}
                    </AppText>
                  </View>
                ) : null}
                {timelineLabel ? (
                  <AppText
                    size={12.5}
                    color="rgba(255,255,255,0.82)"
                    numberOfLines={1}
                    style={{ flexShrink: 1 }}
                  >
                    {cityLabel ? '• ' : ''}
                    {timelineLabel}
                  </AppText>
                ) : null}
              </View>
            </View>

            {isTop && (
              <Pressable
                onPress={() => onOpenDetails(item)}
                style={styles.expandBtn}
                accessibilityLabel={language === 'ar' ? 'عرض التفاصيل الكاملة' : 'Open full profile'}
              >
                <ChevronUp size={22} color="#111418" strokeWidth={2.6} />
              </Pressable>
            )}
          </View>

          {/* Top 3 Interests Chips */}
          {topInterests.length > 0 && (
            <View style={[styles.interestsRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
              {topInterests.map((code) => {
                const lookup = INTEREST_LOOKUPS[code];
                if (!lookup) return null;
                return (
                  <View key={code} style={styles.interestChip}>
                    <AppText size={11.5} weight="semibold" color="#FFFFFF">
                      {tText(lookup.label, language)}
                    </AppText>
                  </View>
                );
              })}
            </View>
          )}
        </View>
      </View>
    );
  };

  return (
    <View style={styles.deckContainer}>
      {/* Stacked Next Card (Scales smoothly from 0.95 -> 1.0 during drag) */}
      {nextProfile && (
        <Animated.View
          pointerEvents="none"
          style={[styles.cardSlot, backCardStyle]}
        >
          {renderCardContent(nextProfile, false)}
        </Animated.View>
      )}

      {/* Active Top Swipable Card */}
      <GestureDetector gesture={panGesture}>
        <Animated.View style={[styles.cardSlot, topCardStyle]}>
          {renderCardContent(topProfile, true)}
        </Animated.View>
      </GestureDetector>
    </View>
  );
});

const styles = StyleSheet.create({
  deckContainer: {
    flex: 1,
    width: '100%',
    position: 'relative',
  },
  cardSlot: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  cardInner: {
    flex: 1,
    borderRadius: 24,
    borderWidth: 1,
    overflow: 'hidden',
    position: 'relative',
  },
  storyBars: {
    position: 'absolute',
    top: 10,
    left: 12,
    right: 12,
    gap: 5,
    zIndex: 12,
  },
  storyBar: {
    flex: 1,
    height: 3.5,
    borderRadius: 2,
  },
  tapZonesRow: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: '66%',
    flexDirection: 'row',
    zIndex: 10,
  },
  tapZone: {
    flex: 1,
  },
  stamp: {
    position: 'absolute',
    borderWidth: 3.5,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 14,
    paddingVertical: 5,
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
    zIndex: 20,
  },
  stampLeft: {
    top: 46,
    left: 20,
  },
  stampRight: {
    top: 46,
    right: 20,
  },
  stampSuper: {
    bottom: 185,
    alignSelf: 'center',
  },
  bottomScrim: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: '48%',
    zIndex: 6,
  },
  infoOverlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 18,
    paddingBottom: 18,
    gap: 8,
    zIndex: 15,
  },
  statusPills: {
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  onlinePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(17, 20, 24, 0.62)',
    borderRadius: RADIUS.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  greenDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  recentPill: {
    backgroundColor: 'rgba(17, 20, 24, 0.56)',
    borderRadius: RADIUS.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  boostPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  compatPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(254, 60, 114, 0.88)',
    borderRadius: RADIUS.pill,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  headlineRow: {
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 10,
  },
  nameRow: {
    alignItems: 'center',
    gap: 7,
  },
  verifiedWrap: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  subRow: {
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  inline: {
    alignItems: 'center',
    gap: 4,
  },
  expandBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255, 255, 255, 0.94)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  interestsRow: {
    flexWrap: 'wrap',
    gap: 6,
  },
  interestChip: {
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.28)',
    borderRadius: RADIUS.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
});
