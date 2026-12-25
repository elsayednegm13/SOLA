import * as SplashScreen from 'expo-splash-screen';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Image,
  Platform,
  StyleSheet,
  View,
} from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { AppText } from '@/components/AppText';
import { useLanguage } from '@/providers/LanguageProvider';

const BRAND_CORAL = '#E11D48';
const SPLASH_BG = '#FFFFFF';
const MIN_DISPLAY_MS = 860;
const HARD_TIMEOUT_MS = 1750;
const REDUCE_MOTION_MIN_MS = 120;
const REDUCE_MOTION_CAP_MS = 700;
const EXIT_DURATION_MS = 260;

const SPLASH_ICON = require('../assets/images/splash-icon.png');

export interface SolaLaunchSplashProps {
  /** True once custom fonts and initial auth token hydration are both ready. */
  isReady: boolean;
  /** True once custom fonts have finished loading (used to safely render typography). */
  fontsLoaded: boolean;
}

/**
 * 60/120fps Reanimated UI-thread launch splash overlay.
 * - Starts on pure #FFFFFF matching native app.json splash-icon.png for zero-flash handoff.
 * - Calls SplashScreen.hideAsync() inside onLayout on the very first rendered frame.
 * - Runs a ~1.15s sequence (hard-capped at 1.8s) and unmounts cleanly (returns null).
 * - Respects AccessibilityInfo.isReduceMotionEnabled() with a 250ms fade fallback.
 */
export function SolaLaunchSplash({ isReady, fontsLoaded }: SolaLaunchSplashProps) {
  const { language } = useLanguage();
  const [unmounted, setUnmounted] = useState(false);
  const [reduceMotion, setReduceMotion] = useState<boolean | null>(null);
  const [minWindowPassed, setMinWindowPassed] = useState(false);
  const [hardCapReached, setHardCapReached] = useState(false);

  const nativeHiddenRef = useRef(false);
  const exitStartedRef = useRef(false);
  const unmountTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Shared values running purely on the Reanimated UI thread
  const logoScale = useSharedValue(0.88);
  const ring1Scale = useSharedValue(0.72);
  const ring1Opacity = useSharedValue(0);
  const ring2Scale = useSharedValue(0.72);
  const ring2Opacity = useSharedValue(0);
  const shimmerX = useSharedValue(-110);
  const textOpacity = useSharedValue(0);
  const textTranslateY = useSharedValue(14);
  const progressRatio = useSharedValue(0.18);
  const containerOpacity = useSharedValue(1);
  const containerScale = useSharedValue(1);

  const hideNativeSplashOnce = useCallback(() => {
    if (nativeHiddenRef.current) return;
    nativeHiddenRef.current = true;
    SplashScreen.hideAsync().catch(() => {});
  }, []);

  // Safety fallback in case onLayout does not fire promptly on web/headless
  useEffect(() => {
    const fallbackId = setTimeout(hideNativeSplashOnce, 180);
    return () => clearTimeout(fallbackId);
  }, [hideNativeSplashOnce]);

  // Query OS Reduce Motion accessibility preference
  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (active) setReduceMotion(Boolean(enabled));
      })
      .catch(() => {
        if (active) setReduceMotion(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Start entrance animation sequence & safety timers
  useEffect(() => {
    if (reduceMotion === null || unmounted) return;

    const minMs = reduceMotion ? REDUCE_MOTION_MIN_MS : MIN_DISPLAY_MS;
    const capMs = reduceMotion ? REDUCE_MOTION_CAP_MS : HARD_TIMEOUT_MS;

    const minTimer = setTimeout(() => setMinWindowPassed(true), minMs);
    const capTimer = setTimeout(() => setHardCapReached(true), capMs);

    if (reduceMotion) {
      logoScale.set(1);
      textOpacity.set(1);
      textTranslateY.set(0);
      progressRatio.set(0.85);
    } else {
      // 1. Elastic spring entrance for the Sola emblem (0.88 -> 1)
      logoScale.set(
        withSpring(1, {
          damping: 14,
          stiffness: 155,
          mass: 0.9,
        })
      );

      // 2. Two delicate coral rings expanding & fading softly behind the emblem
      ring1Opacity.set(0.34);
      ring1Scale.set(
        withTiming(1.9, {
          duration: 860,
          easing: Easing.out(Easing.cubic),
        })
      );
      ring1Opacity.set(
        withTiming(0, {
          duration: 860,
          easing: Easing.out(Easing.quad),
        })
      );

      ring2Opacity.set(withDelay(180, withTiming(0.24, { duration: 90 })));
      ring2Scale.set(
        withDelay(
          180,
          withTiming(2.15, {
            duration: 880,
            easing: Easing.out(Easing.cubic),
          })
        )
      );
      ring2Opacity.set(
        withDelay(
          270,
          withTiming(0, {
            duration: 790,
            easing: Easing.out(Easing.quad),
          })
        )
      );

      // 3. Soft diagonal light shimmer sweep across the emblem container
      shimmerX.set(
        withDelay(
          140,
          withTiming(130, {
            duration: 660,
            easing: Easing.inOut(Easing.ease),
          })
        )
      );

      // 4. Smooth upward slide for wordmark + tagline + progress track
      textOpacity.set(
        withDelay(
          150,
          withTiming(1, {
            duration: 360,
            easing: Easing.out(Easing.cubic),
          })
        )
      );
      textTranslateY.set(
        withDelay(
          150,
          withTiming(0, {
            duration: 380,
            easing: Easing.out(Easing.cubic),
          })
        )
      );
      progressRatio.set(
        withTiming(0.76, {
          duration: 760,
          easing: Easing.out(Easing.cubic),
        })
      );
    }

    return () => {
      clearTimeout(minTimer);
      clearTimeout(capTimer);
    };
  }, [
    reduceMotion,
    unmounted,
    logoScale,
    ring1Scale,
    ring1Opacity,
    ring2Scale,
    ring2Opacity,
    shimmerX,
    textOpacity,
    textTranslateY,
    progressRatio,
  ]);

  // Trigger cinematic reveal once ready + min window passed, OR hard safety timeout hits
  useEffect(() => {
    if (unmounted || reduceMotion === null || exitStartedRef.current) return;
    const shouldExit = (isReady && minWindowPassed) || hardCapReached;
    if (!shouldExit) return;

    exitStartedRef.current = true;
    const duration = reduceMotion ? 250 : EXIT_DURATION_MS;

    progressRatio.set(
      withTiming(1, {
        duration: reduceMotion ? 80 : 120,
        easing: Easing.out(Easing.cubic),
      })
    );

    if (!reduceMotion) {
      containerScale.set(
        withTiming(1.06, {
          duration,
          easing: Easing.out(Easing.cubic),
        })
      );
    }

    containerOpacity.set(
      withTiming(0, {
        duration,
        easing: Easing.out(Easing.cubic),
      })
    );

    unmountTimerRef.current = setTimeout(() => {
      setUnmounted(true);
    }, duration + 30);
  }, [
    isReady,
    minWindowPassed,
    hardCapReached,
    reduceMotion,
    unmounted,
    progressRatio,
    containerScale,
    containerOpacity,
  ]);

  // Full animation & timer cleanup on unmount
  useEffect(() => {
    return () => {
      if (unmountTimerRef.current) {
        clearTimeout(unmountTimerRef.current);
      }
      cancelAnimation(logoScale);
      cancelAnimation(ring1Scale);
      cancelAnimation(ring1Opacity);
      cancelAnimation(ring2Scale);
      cancelAnimation(ring2Opacity);
      cancelAnimation(shimmerX);
      cancelAnimation(textOpacity);
      cancelAnimation(textTranslateY);
      cancelAnimation(progressRatio);
      cancelAnimation(containerOpacity);
      cancelAnimation(containerScale);
    };
  }, [
    logoScale,
    ring1Scale,
    ring1Opacity,
    ring2Scale,
    ring2Opacity,
    shimmerX,
    textOpacity,
    textTranslateY,
    progressRatio,
    containerOpacity,
    containerScale,
  ]);

  const containerStyle = useAnimatedStyle(() => ({
    opacity: containerOpacity.value,
    transform: [{ scale: containerScale.value }],
  }));

  const logoAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: logoScale.value }],
  }));

  const ring1Style = useAnimatedStyle(() => ({
    opacity: ring1Opacity.value,
    transform: [{ scale: ring1Scale.value }],
  }));

  const ring2Style = useAnimatedStyle(() => ({
    opacity: ring2Opacity.value,
    transform: [{ scale: ring2Scale.value }],
  }));

  const shimmerStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: shimmerX.value }, { rotate: '22deg' }],
  }));

  const textStyle = useAnimatedStyle(() => ({
    opacity: textOpacity.value,
    transform: [{ translateY: textTranslateY.value }],
  }));

  const progressStyle = useAnimatedStyle(() => ({
    width: `${Math.round(Math.min(1, Math.max(0, progressRatio.value)) * 100)}%`,
  }));

  if (unmounted) {
    return null;
  }

  return (
    <Animated.View
      onLayout={hideNativeSplashOnce}
      pointerEvents="auto"
      style={[StyleSheet.absoluteFill, styles.overlay, containerStyle]}
    >
      <View style={styles.centerStage}>
        <View style={styles.emblemWrap}>
          {/* Expanding soft coral pulse rings */}
          <Animated.View style={[styles.pulseRing, ring1Style]} />
          <Animated.View style={[styles.pulseRing, ring2Style]} />

          {/* Main splash emblem matching native app.json splash-icon.png */}
          <Animated.View style={[styles.logoFrame, logoAnimStyle]}>
            <Image
              source={SPLASH_ICON}
              style={styles.logoImg}
              resizeMode="contain"
              fadeDuration={0}
            />
            {Platform.OS !== 'web' || !reduceMotion ? (
              <Animated.View pointerEvents="none" style={[styles.shimmerBeam, shimmerStyle]} />
            ) : null}
          </Animated.View>
        </View>

        <Animated.View style={[styles.textBlock, textStyle]}>
          {fontsLoaded ? (
            <>
              <AppText weight="bold" size={24} color="#111418" align="center">
                سولا • Sola
              </AppText>
              <AppText size={13} color="#64748B" weight="medium" align="center">
                {language === 'ar'
                  ? 'زواج شرعي بخصوصية وجدية'
                  : 'Serious Marriage with Privacy'}
              </AppText>
            </>
          ) : (
            <View style={styles.textPlaceholder} />
          )}

          <View style={styles.progressTrack}>
            <Animated.View style={[styles.progressFill, progressStyle]} />
          </View>
        </Animated.View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    zIndex: 9999,
    elevation: 9999,
    backgroundColor: SPLASH_BG,
    justifyContent: 'center',
    alignItems: 'center',
  },
  centerStage: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 20,
    paddingHorizontal: 32,
  },
  emblemWrap: {
    width: 148,
    height: 148,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pulseRing: {
    position: 'absolute',
    width: 112,
    height: 112,
    borderRadius: 56,
    borderWidth: 1.8,
    borderColor: BRAND_CORAL,
    backgroundColor: 'rgba(225, 29, 72, 0.05)',
  },
  logoFrame: {
    width: 112,
    height: 112,
    borderRadius: 28,
    backgroundColor: SPLASH_BG,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  logoImg: {
    width: 96,
    height: 96,
  },
  shimmerBeam: {
    position: 'absolute',
    top: -28,
    width: 34,
    height: 170,
    backgroundColor: 'rgba(255, 255, 255, 0.55)',
  },
  textBlock: {
    alignItems: 'center',
    gap: 6,
    minHeight: 74,
  },
  textPlaceholder: {
    height: 52,
  },
  progressTrack: {
    width: 124,
    height: 3,
    borderRadius: 2,
    backgroundColor: '#F1F5F9',
    overflow: 'hidden',
    marginTop: 8,
  },
  progressFill: {
    height: '100%',
    borderRadius: 2,
    backgroundColor: BRAND_CORAL,
  },
});
