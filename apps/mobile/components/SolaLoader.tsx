import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { Gradients, RADIUS } from '@/constants/theme';
import { useTheme } from '@/providers/ThemeProvider';
import { AppText } from './AppText';
import { SolaLogo } from './SolaLogo';

interface SolaLoaderProps {
  label?: string;
}

export function SolaLoader({ label }: SolaLoaderProps) {
  const { colors } = useTheme();
  const pulse = useSharedValue(0.95);
  const slideX = useSharedValue(-1);

  useEffect(() => {
    pulse.set(
      withRepeat(
        withSequence(
          withTiming(1.04, { duration: 750, easing: Easing.inOut(Easing.ease) }),
          withTiming(0.95, { duration: 750, easing: Easing.inOut(Easing.ease) })
        ),
        -1,
        true
      )
    );
    slideX.set(
      withRepeat(
        withTiming(1, { duration: 1050, easing: Easing.inOut(Easing.ease) }),
        -1,
        false
      )
    );
    return () => {
      cancelAnimation(pulse);
      cancelAnimation(slideX);
    };
  }, [pulse, slideX]);

  const logoStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pulse.value }],
  }));

  const barStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: slideX.value * 96 }],
  }));

  return (
    <View style={[styles.root, { backgroundColor: colors.bg }]}>
      <Animated.View style={logoStyle}>
        <SolaLogo size={60} />
      </Animated.View>

      <AppText latin weight="bold" size={21} color={colors.text} align="center" style={styles.brand}>
        sola
      </AppText>

      <View style={[styles.track, { backgroundColor: colors.surface }]}>
        <Animated.View style={[styles.runnerWrap, barStyle]}>
          <LinearGradient
            colors={Gradients.brand}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.runner}
          />
        </Animated.View>
      </View>

      {label ? (
        <AppText size={12.5} color={colors.textMuted} align="center">
          {label}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 12,
    padding: 24,
  },
  brand: {
    letterSpacing: 0.6,
  },
  track: {
    width: 136,
    height: 4,
    borderRadius: RADIUS.pill,
    overflow: 'hidden',
    marginTop: 4,
  },
  runnerWrap: {
    width: 64,
    height: '100%',
  },
  runner: {
    flex: 1,
    borderRadius: RADIUS.pill,
  },
});
