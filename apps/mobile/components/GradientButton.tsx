import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleProp,
  StyleSheet,
  View,
  ViewStyle,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { Gradients, RADIUS, Shadows } from '@/constants/theme';
import { useLanguage } from '@/providers/LanguageProvider';
import { useTheme } from '@/providers/ThemeProvider';
import { AppText } from './AppText';

export type ButtonVariant =
  | 'primary'
  | 'secondary'
  | 'gold'
  | 'diamond'
  | 'danger'
  | 'ghost'
  // Backward-compatible aliases used by remaining Phase 9C screens
  | 'brand'
  | 'surface'
  | 'emerald'
  | 'violet';

interface GradientButtonProps {
  title: string;
  onPress: () => void;
  variant?: ButtonVariant;
  icon?: React.ReactNode;
  disabled?: boolean;
  loading?: boolean;
  size?: 'md' | 'lg' | 'sm';
  style?: StyleProp<ViewStyle>;
  fullWidth?: boolean;
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export function GradientButton({
  title,
  onPress,
  variant = 'primary',
  icon,
  disabled = false,
  loading = false,
  size = 'lg',
  style,
  fullWidth = true,
}: GradientButtonProps) {
  const { isRTL } = useLanguage();
  const { colors, isDark } = useTheme();
  const scale = useSharedValue(1);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const height = size === 'lg' ? 54 : size === 'md' ? 46 : 40;
  const fontSize = size === 'lg' ? 15.5 : size === 'md' ? 14 : 13;

  const handlePress = () => {
    if (disabled || loading) return;
    onPress();
  };

  const normalized =
    variant === 'brand'
      ? 'primary'
      : variant === 'surface'
      ? 'secondary'
      : variant;

  const textColor = (() => {
    if (normalized === 'gold') return '#111418';
    if (normalized === 'secondary' || normalized === 'ghost') return colors.text;
    if (normalized === 'diamond') return isDark ? '#111418' : '#FFFFFF';
    return '#FFFFFF';
  })();

  const content = (
    <View style={[styles.content, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
      {loading ? (
        <ActivityIndicator color={textColor} size="small" />
      ) : (
        <>
          {icon}
          <AppText weight="bold" size={fontSize} color={textColor} align="center" numberOfLines={1}>
            {title}
          </AppText>
        </>
      )}
    </View>
  );

  const isGradient =
    normalized === 'primary' ||
    normalized === 'gold' ||
    normalized === 'emerald' ||
    normalized === 'violet';

  const gradientColors =
    normalized === 'gold'
      ? Gradients.gold
      : normalized === 'emerald'
      ? Gradients.emerald
      : normalized === 'violet'
      ? Gradients.verified
      : Gradients.brand;

  const flatStyle: ViewStyle = (() => {
    if (normalized === 'diamond') {
      return {
        backgroundColor: colors.diamond,
      };
    }
    if (normalized === 'danger') {
      return {
        backgroundColor: colors.danger,
      };
    }
    if (normalized === 'secondary') {
      return {
        backgroundColor: colors.card,
        borderWidth: 1,
        borderColor: colors.borderStrong,
      };
    }
    return {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    };
  })();

  return (
    <AnimatedPressable
      onPress={handlePress}
      onPressIn={() => {
        scale.set(withSpring(0.97, { damping: 20, stiffness: 340 }));
      }}
      onPressOut={() => {
        scale.set(withSpring(1, { damping: 18, stiffness: 300 }));
      }}
      disabled={disabled || loading}
      style={[
        animatedStyle,
        fullWidth && styles.fullWidth,
        normalized === 'primary' && !disabled && Shadows.brandButton,
        disabled && styles.disabled,
        style,
      ]}
    >
      {isGradient ? (
        <LinearGradient
          colors={gradientColors}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={[styles.base, { height }]}
        >
          {content}
        </LinearGradient>
      ) : (
        <View style={[styles.base, { height }, flatStyle]}>{content}</View>
      )}
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  fullWidth: {
    width: '100%',
  },
  base: {
    borderRadius: RADIUS.pill,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 22,
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  disabled: {
    opacity: 0.45,
  },
});
