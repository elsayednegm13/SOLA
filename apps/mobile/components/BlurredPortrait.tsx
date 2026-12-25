import { Image } from 'expo-image';
import { BadgeCheck, Eye, Lock, ShieldCheck, User, Zap } from 'lucide-react-native';
import React, { useState } from 'react';
import { Pressable, StyleSheet, View, ViewStyle } from 'react-native';
import { Strings, tText } from '@/constants/i18n';
import { RADIUS } from '@/constants/theme';
import { useLanguage } from '@/providers/LanguageProvider';
import { useTheme } from '@/providers/ThemeProvider';
import { AppText } from './AppText';

interface BlurredPortraitProps {
  /** Server-blurred URL from sola-public-blurred */
  blurredUrl?: string | null;
  /** Short-lived Signed URL from sola-private-media (only rendered when isBlurred === false) */
  originalUrl?: string | null;
  /** Server-driven blur flag from PhotoAccessService */
  isBlurred?: boolean;
  style?: ViewStyle;
  compact?: boolean;
  borderRadius?: number;
  showPrivacyBadge?: boolean;
  isVerified?: boolean;
  isOnlineNow?: boolean;
  isBoosted?: boolean;
  onRequestReveal?: () => void;
  revealRequestLabel?: string;
}

export const BlurredPortrait = React.memo(function BlurredPortrait({
  blurredUrl,
  originalUrl,
  isBlurred,
  style,
  compact = false,
  borderRadius = RADIUS.lg,
  showPrivacyBadge = true,
  isVerified = false,
  isOnlineNow = false,
  isBoosted = false,
  onRequestReveal,
  revealRequestLabel,
}: BlurredPortraitProps) {
  const { language, isRTL } = useLanguage();
  const { colors } = useTheme();
  const [failedUri, setFailedUri] = useState<string | null>(null);

  const effectiveBlurred = isBlurred ?? !originalUrl;

  // SECURITY INVARIANT:
  // When effectiveBlurred is true OR originalUrl is absent, NEVER pass originalUrl to <Image>.
  // Render strictly the server-side irreversible blurred image from sola-public-blurred.
  const activeUri =
    effectiveBlurred || !originalUrl ? blurredUrl ?? null : originalUrl;

  const showFallback = !activeUri || failedUri === activeUri;

  return (
    <View
      style={[
        styles.wrap,
        {
          borderRadius,
          backgroundColor: colors.surface,
          borderColor: colors.border,
        },
        style,
      ]}
    >
      {!showFallback ? (
        <Image
          source={{ uri: activeUri }}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          contentPosition="top"
          priority="high"
          transition={180}
          onError={() => setFailedUri(activeUri)}
        />
      ) : (
        <View style={[StyleSheet.absoluteFill, styles.placeholder, { backgroundColor: colors.surface }]}>
          <User size={compact ? 22 : 38} color={colors.textMuted} />
        </View>
      )}

      {/* Subtle status corner badges (Online / Verified / Boosted) */}
      {(isOnlineNow || isVerified || isBoosted) && (
        <View
          pointerEvents="none"
          style={[
            styles.topBadges,
            { flexDirection: isRTL ? 'row-reverse' : 'row' },
          ]}
        >
          {isOnlineNow ? (
            <View style={[styles.onlineDot, { borderColor: colors.card, backgroundColor: colors.like }]} />
          ) : null}
          {isVerified ? (
            <View style={[styles.miniPill, { backgroundColor: 'rgba(255, 255, 255, 0.92)' }]}>
              <BadgeCheck size={compact ? 12 : 14} color={colors.verified} />
            </View>
          ) : null}
          {isBoosted ? (
            <View style={[styles.miniPill, { backgroundColor: 'rgba(255, 255, 255, 0.92)' }]}>
              <Zap size={compact ? 11 : 13} color={colors.boost} fill={colors.boost} />
            </View>
          ) : null}
        </View>
      )}

      {effectiveBlurred && (
        <View style={[StyleSheet.absoluteFill, styles.blurOverlay]}>
          {showPrivacyBadge && !compact && (
            <View style={styles.lockCard}>
              <View style={styles.lockIcon}>
                <Lock size={18} color="#FFFFFF" />
              </View>
              <AppText weight="bold" size={13} align="center" color="#FFFFFF">
                {tText(Strings.common.lockedPhoto, language)}
              </AppText>
              <AppText size={11} align="center" color="rgba(255,255,255,0.82)">
                {tText(Strings.common.lockedPhotoHint, language)}
              </AppText>
              <View style={[styles.shieldPill, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                <ShieldCheck size={12} color={colors.like} />
                <AppText size={10.5} color="#FFFFFF" weight="semibold">
                  {language === 'ar' ? 'تمويه سيرفري محمي' : 'Server-Blurred Guard'}
                </AppText>
              </View>
              {onRequestReveal ? (
                <Pressable
                  onPress={onRequestReveal}
                  style={[
                    styles.revealBtn,
                    {
                      backgroundColor: colors.brand,
                      flexDirection: isRTL ? 'row-reverse' : 'row',
                    },
                  ]}
                >
                  <Eye size={13} color="#FFFFFF" />
                  <AppText size={11.5} weight="bold" color="#FFFFFF">
                    {revealRequestLabel ||
                      (language === 'ar' ? 'طلب إظهار الصورة' : 'Request Photo Reveal')}
                  </AppText>
                </Pressable>
              ) : null}
            </View>
          )}
          {showPrivacyBadge && compact && (
            <View style={styles.compactLock}>
              <Lock size={13} color="#FFFFFF" />
            </View>
          )}
        </View>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  wrap: {
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
  },
  placeholder: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  topBadges: {
    position: 'absolute',
    top: 8,
    left: 8,
    right: 8,
    alignItems: 'center',
    gap: 5,
    zIndex: 5,
  },
  onlineDot: {
    width: 11,
    height: 11,
    borderRadius: 6,
    borderWidth: 2,
  },
  miniPill: {
    width: 22,
    height: 22,
    borderRadius: 11,
    justifyContent: 'center',
    alignItems: 'center',
  },
  blurOverlay: {
    backgroundColor: 'rgba(15, 23, 42, 0.24)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 14,
  },
  lockCard: {
    backgroundColor: 'rgba(17, 20, 24, 0.72)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.18)',
    borderRadius: RADIUS.lg,
    paddingVertical: 13,
    paddingHorizontal: 16,
    alignItems: 'center',
    gap: 5,
    maxWidth: 236,
  },
  lockIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(254, 60, 114, 0.85)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 2,
  },
  shieldPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(0, 195, 137, 0.22)',
    borderRadius: RADIUS.pill,
    paddingHorizontal: 10,
    paddingVertical: 3,
    marginTop: 3,
  },
  revealBtn: {
    marginTop: 7,
    alignItems: 'center',
    gap: 6,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  compactLock: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: 'rgba(17, 20, 24, 0.6)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.24)',
    justifyContent: 'center',
    alignItems: 'center',
  },
});
