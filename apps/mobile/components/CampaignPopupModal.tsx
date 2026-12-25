import {
  CAMPAIGN_THEME_LOOKUPS,
  type CampaignCtaAction,
  type CampaignThemeCode,
  type CampaignType,
} from '@sola/shared';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import {
  Crown,
  ExternalLink,
  Gift,
  Megaphone,
  MoonStar,
  ShieldCheck,
  Sparkles,
  Star,
  X,
} from 'lucide-react-native';
import React, { useEffect } from 'react';
import {
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  ZoomIn,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { AppText } from '@/components/AppText';
import { RADIUS, Shadows } from '@/constants/theme';
import { useActiveCampaigns } from '@/hooks/useActiveCampaigns';
import { useLanguage } from '@/providers/LanguageProvider';
import { useTheme } from '@/providers/ThemeProvider';

function FestiveAccentLayer({
  secondaryHex,
  themeCode,
}: {
  secondaryHex: string;
  themeCode: CampaignThemeCode;
}) {
  const floatY = useSharedValue(0);
  const pulse = useSharedValue(0.65);

  useEffect(() => {
    floatY.value = withRepeat(
      withTiming(-6, { duration: 2200, easing: Easing.inOut(Easing.sin) }),
      -1,
      true
    );
    pulse.value = withRepeat(
      withTiming(1, { duration: 1800, easing: Easing.inOut(Easing.sin) }),
      -1,
      true
    );
    return () => {
      cancelAnimation(floatY);
      cancelAnimation(pulse);
    };
  }, [floatY, pulse]);

  const leftFloatStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: floatY.value }],
    opacity: pulse.value,
  }));

  const rightFloatStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: -floatY.value * 0.8 }],
    opacity: pulse.value,
  }));

  const isCrescentTheme = themeCode === 'eid_festive' || themeCode === 'ramadan_nights';

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {/* Subtle geometric rings */}
      <View style={[styles.decorRingLarge, { borderColor: 'rgba(255,255,255,0.16)' }]} />
      <View style={[styles.decorRingSmall, { borderColor: 'rgba(255,255,255,0.22)' }]} />

      {/* Gently animated floating festive stars / sparkles */}
      <Animated.View style={[styles.floatingStarLeft, leftFloatStyle]}>
        <Sparkles size={18} color="#FEF3C7" />
      </Animated.View>
      <Animated.View style={[styles.floatingStarRight, rightFloatStyle]}>
        {isCrescentTheme ? (
          <Star size={15} color={secondaryHex} fill="#FDE68A" />
        ) : (
          <Sparkles size={15} color="#FFFFFF" />
        )}
      </Animated.View>
      <Animated.View style={[styles.floatingDotLeft, rightFloatStyle]}>
        <View style={[styles.decorDot, { backgroundColor: '#FDE68A' }]} />
      </Animated.View>
      <Animated.View style={[styles.floatingDotRight, leftFloatStyle]}>
        <View style={[styles.decorDot, { backgroundColor: 'rgba(255,255,255,0.85)' }]} />
      </Animated.View>
    </View>
  );
}

function HeroIcon({
  type,
  themeCode,
}: {
  type: CampaignType;
  themeCode: CampaignThemeCode;
}) {
  if (themeCode === 'eid_festive' || themeCode === 'ramadan_nights') {
    return <MoonStar size={34} color="#FEF3C7" strokeWidth={1.9} />;
  }
  if (themeCode === 'royal_emerald') {
    return <ShieldCheck size={34} color="#FFFFFF" strokeWidth={1.9} />;
  }
  if (type === 'offer' || themeCode === 'gold_offer') {
    return <Crown size={34} color="#FEF3C7" strokeWidth={1.9} />;
  }
  if (type === 'occasion') {
    return <Gift size={34} color="#FFFFFF" strokeWidth={1.9} />;
  }
  return <Megaphone size={32} color="#FFFFFF" strokeWidth={1.9} />;
}

function getDefaultCtaLabel(action: CampaignCtaAction, language: 'ar' | 'en'): string {
  switch (action) {
    case 'open_plans':
      return language === 'ar' ? 'استكشف الباقات' : 'Explore Plans';
    case 'open_explore':
      return language === 'ar' ? 'افتح استكشف' : 'Open Explore';
    case 'open_verify':
      return language === 'ar' ? 'وثّق حسابك الآن' : 'Verify Account';
    case 'open_profile_edit':
      return language === 'ar' ? 'تحديث الملف الشخصي' : 'Edit Profile';
    case 'external_url':
      return language === 'ar' ? 'اعرف المزيد' : 'Learn More';
    default:
      return '';
  }
}

export function CampaignPopupModal() {
  const { language, isRTL } = useLanguage();
  const { colors, isDark } = useTheme();
  const { currentCampaign, remainingCount, totalCount, dismissCurrent, clickCurrent } =
    useActiveCampaigns();

  if (!currentCampaign) {
    return null;
  }

  const theme =
    CAMPAIGN_THEME_LOOKUPS[currentCampaign.themeCode] ?? CAMPAIGN_THEME_LOOKUPS.brand_coral;
  const isAr = language === 'ar';
  const isFestive =
    currentCampaign.type === 'occasion' ||
    currentCampaign.themeCode === 'eid_festive' ||
    currentCampaign.themeCode === 'ramadan_nights';

  const title = (isAr ? currentCampaign.titleAr : currentCampaign.titleEn).trim();
  const body = (isAr ? currentCampaign.bodyAr : currentCampaign.bodyEn).trim();
  const badge = (isAr ? currentCampaign.badgeAr : currentCampaign.badgeEn)?.trim() || '';

  const showCta = currentCampaign.ctaAction !== 'none';
  const ctaLabel =
    (isAr ? currentCampaign.ctaLabelAr : currentCampaign.ctaLabelEn)?.trim() ||
    getDefaultCtaLabel(currentCampaign.ctaAction, language);

  const dismissLabel =
    (isAr ? currentCampaign.dismissLabelAr : currentCampaign.dismissLabelEn)?.trim() ||
    (isAr ? 'تخطي' : 'Skip');

  const handleDismiss = () => {
    dismissCurrent();
  };

  const handleCtaPress = () => {
    const clicked = clickCurrent();
    if (!clicked) return;

    switch (clicked.ctaAction) {
      case 'open_plans':
        router.push('/(tabs)/plans');
        break;
      case 'open_explore':
        router.push('/(tabs)/explore');
        break;
      case 'open_verify':
        router.push('/verify');
        break;
      case 'open_profile_edit':
        router.push('/profile-edit');
        break;
      case 'external_url': {
        const url = clicked.ctaExternalUrl?.trim() ?? '';
        if (url.toLowerCase().startsWith('https://')) {
          void Linking.openURL(url).catch(() => {});
        }
        break;
      }
      default:
        break;
    }
  };

  return (
    <Modal
      visible
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={handleDismiss}
    >
      <View style={[styles.backdrop, { backgroundColor: colors.overlay }]}>
        {/* Backdrop tap dismisses cleanly */}
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={handleDismiss}
          accessibilityRole="button"
          accessibilityLabel={isAr ? 'إغلاق النافذة' : 'Dismiss popup'}
        />

        <Animated.View
          entering={
            Platform.OS === 'web'
              ? undefined
              : ZoomIn.springify().damping(18).stiffness(190).mass(0.85)
          }
          style={[
            styles.card,
            Shadows.card,
            {
              backgroundColor: colors.card,
              borderColor: isDark ? colors.borderStrong : colors.border,
            },
          ]}
        >
          {/* Always-visible Top Close Button (>= 40x40 touch target) */}
          <Pressable
            onPress={handleDismiss}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={isAr ? 'إغلاق' : 'Close'}
            style={[
              styles.closeBtn,
              isRTL ? { left: 12 } : { right: 12 },
            ]}
          >
            <X size={19} color="#FFFFFF" strokeWidth={2.4} />
          </Pressable>

          {/* Queue Step Counter (if > 1 queued campaign) */}
          {totalCount > 1 ? (
            <View
              style={[
                styles.queuePill,
                isRTL ? { right: 12 } : { left: 12 },
              ]}
            >
              <AppText latin size={10.5} weight="bold" color="#FFFFFF">
                {totalCount - remainingCount + 1} / {totalCount}
              </AppText>
            </View>
          ) : null}

          {/* Hero Section: Banner Image OR Themed Festive Header */}
          {currentCampaign.imageUrl ? (
            <View style={styles.heroImageWrap}>
              <Image
                source={{ uri: currentCampaign.imageUrl }}
                contentFit="cover"
                transition={200}
                style={styles.heroImage}
              />
              <LinearGradient
                colors={['rgba(15,23,42,0.12)', 'rgba(15,23,42,0.52)']}
                start={{ x: 0.5, y: 0 }}
                end={{ x: 0.5, y: 1 }}
                style={StyleSheet.absoluteFill}
              />
              {isFestive ? (
                <FestiveAccentLayer
                  secondaryHex={theme.secondaryHex}
                  themeCode={currentCampaign.themeCode}
                />
              ) : null}
              {badge ? (
                <View
                  style={[
                    styles.floatingBadge,
                    isRTL ? { right: 14 } : { left: 14 },
                    { backgroundColor: theme.badgeBg },
                  ]}
                >
                  <AppText size={11.5} weight="bold" color={theme.badgeText}>
                    {badge}
                  </AppText>
                </View>
              ) : null}
            </View>
          ) : (
            <LinearGradient
              colors={[theme.gradientFrom, theme.gradientTo]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.themedHero}
            >
              {isFestive ? (
                <FestiveAccentLayer
                  secondaryHex={theme.secondaryHex}
                  themeCode={currentCampaign.themeCode}
                />
              ) : null}
              <Animated.View
                entering={Platform.OS === 'web' ? undefined : FadeIn.delay(80)}
                style={styles.heroIconCircle}
              >
                <HeroIcon
                  type={currentCampaign.type}
                  themeCode={currentCampaign.themeCode}
                />
              </Animated.View>
            </LinearGradient>
          )}

          {/* Content Body */}
          <View style={styles.bodyWrap}>
            {badge && !currentCampaign.imageUrl ? (
              <View style={styles.badgeCenterWrap}>
                <View style={[styles.inlineBadge, { backgroundColor: theme.badgeBg }]}>
                  <AppText size={11.5} weight="bold" color={theme.badgeText}>
                    {badge}
                  </AppText>
                </View>
              </View>
            ) : null}

            <AppText
              weight="bold"
              size={20}
              color={colors.text}
              align="center"
              style={styles.titleText}
            >
              {title}
            </AppText>

            <ScrollView
              style={styles.bodyScroll}
              contentContainerStyle={styles.bodyScrollContent}
              showsVerticalScrollIndicator={false}
              bounces={false}
            >
              <AppText
                size={14}
                color={colors.textSecondary}
                align="center"
                style={styles.bodyText}
              >
                {body}
              </AppText>
            </ScrollView>

            {/* Primary CTA + Mandatory Clear Skip Button */}
            <View style={styles.actionsWrap}>
              {showCta ? (
                <Pressable
                  onPress={handleCtaPress}
                  accessibilityRole="button"
                  accessibilityLabel={ctaLabel}
                  style={({ pressed }) => [
                    styles.ctaOuter,
                    pressed && { opacity: 0.9, transform: [{ scale: 0.985 }] },
                  ]}
                >
                  <LinearGradient
                    colors={[theme.gradientFrom, theme.gradientTo]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={[
                      styles.ctaGradient,
                      { flexDirection: isRTL ? 'row-reverse' : 'row' },
                    ]}
                  >
                    <AppText weight="bold" size={15} color="#FFFFFF" align="center">
                      {ctaLabel}
                    </AppText>
                    {currentCampaign.ctaAction === 'external_url' ? (
                      <ExternalLink size={15} color="#FFFFFF" />
                    ) : null}
                  </LinearGradient>
                </Pressable>
              ) : null}

              <Pressable
                onPress={handleDismiss}
                accessibilityRole="button"
                accessibilityLabel={dismissLabel}
                style={({ pressed }) => [
                  styles.dismissBtn,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                  },
                  pressed && { opacity: 0.78 },
                ]}
              >
                <AppText size={14} weight="semibold" color={colors.textSecondary} align="center">
                  {dismissLabel}
                </AppText>
              </Pressable>
            </View>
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
    paddingHorizontal: 20,
    paddingVertical: 28,
  },
  card: {
    width: '100%',
    maxWidth: 390,
    maxHeight: '86%',
    borderRadius: 28,
    borderWidth: 1,
    overflow: 'hidden',
  },
  closeBtn: {
    position: 'absolute',
    top: 12,
    zIndex: 20,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  queuePill: {
    position: 'absolute',
    top: 16,
    zIndex: 20,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
  },
  heroImageWrap: {
    width: '100%',
    aspectRatio: 16 / 9,
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: '#1E293B',
  },
  heroImage: {
    width: '100%',
    height: '100%',
  },
  floatingBadge: {
    position: 'absolute',
    bottom: 12,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
  },
  themedHero: {
    width: '100%',
    height: 138,
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
    overflow: 'hidden',
  },
  heroIconCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.32)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  decorRingLarge: {
    position: 'absolute',
    width: 170,
    height: 170,
    borderRadius: 85,
    borderWidth: 1,
    top: -40,
    right: -35,
  },
  decorRingSmall: {
    position: 'absolute',
    width: 110,
    height: 110,
    borderRadius: 55,
    borderWidth: 1,
    bottom: -30,
    left: -20,
  },
  floatingStarLeft: {
    position: 'absolute',
    top: 26,
    left: 34,
  },
  floatingStarRight: {
    position: 'absolute',
    bottom: 24,
    right: 40,
  },
  floatingDotLeft: {
    position: 'absolute',
    bottom: 34,
    left: 68,
  },
  floatingDotRight: {
    position: 'absolute',
    top: 32,
    right: 76,
  },
  decorDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  bodyWrap: {
    paddingHorizontal: 22,
    paddingTop: 18,
    paddingBottom: 20,
  },
  badgeCenterWrap: {
    alignItems: 'center',
    marginBottom: 10,
  },
  inlineBadge: {
    paddingHorizontal: 12,
    paddingVertical: 4.5,
    borderRadius: RADIUS.pill,
  },
  titleText: {
    lineHeight: 28,
  },
  bodyScroll: {
    maxHeight: 165,
    marginTop: 10,
  },
  bodyScrollContent: {
    paddingBottom: 4,
  },
  bodyText: {
    lineHeight: 22,
  },
  actionsWrap: {
    marginTop: 18,
    gap: 10,
  },
  ctaOuter: {
    borderRadius: RADIUS.lg,
    overflow: 'hidden',
  },
  ctaGradient: {
    minHeight: 48,
    paddingHorizontal: 18,
    paddingVertical: 12,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
  },
  dismissBtn: {
    minHeight: 44,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
