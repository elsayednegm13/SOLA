import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import { useTheme } from '@/providers/ThemeProvider';
import { AppText } from './AppText';

interface SolaLogoProps {
  size?: number;
  showWordmark?: boolean;
  wordmarkSize?: number;
  variant?: 'brand' | 'white' | 'dark';
  subtitle?: string;
}

export const SolaLogo = React.memo(function SolaLogo({
  size = 40,
  showWordmark = false,
  wordmarkSize = 26,
  variant = 'brand',
  subtitle,
}: SolaLogoProps) {
  const { colors } = useTheme();
  const gradId = `solaGrad_${variant}_${size}`;

  const wordColor =
    variant === 'white'
      ? '#FFFFFF'
      : variant === 'dark'
      ? '#111418'
      : colors.text;

  return (
    <View style={styles.row}>
      <Svg width={size} height={size} viewBox="0 0 100 100">
        <Defs>
          <LinearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop
              offset="0%"
              stopColor={variant === 'white' ? '#FFFFFF' : '#FE3C72'}
            />
            <Stop
              offset="100%"
              stopColor={variant === 'white' ? '#FFE4EC' : '#FF5864'}
            />
          </LinearGradient>
        </Defs>
        {/* Symmetrical 4-petal Sola harmony mark */}
        <Path
          d="M50 48 C40 34, 24 18, 28 12 C34 8, 46 22, 50 40 C54 22, 66 8, 72 12 C76 18, 60 34, 50 48 Z"
          fill={`url(#${gradId})`}
        />
        <Path
          d="M50 52 C60 66, 76 82, 72 88 C66 92, 54 78, 50 60 C46 78, 34 92, 28 88 C24 82, 40 66, 50 52 Z"
          fill={`url(#${gradId})`}
          opacity={0.94}
        />
        <Path
          d="M48 50 C34 40, 18 24, 12 28 C8 34, 22 46, 40 50 C22 54, 8 66, 12 72 C18 76, 34 60, 48 50 Z"
          fill={`url(#${gradId})`}
          opacity={0.86}
        />
        <Path
          d="M52 50 C66 40, 82 24, 88 28 C92 34, 78 46, 60 50 C78 54, 92 66, 88 72 C82 76, 66 60, 52 50 Z"
          fill={`url(#${gradId})`}
          opacity={0.86}
        />
        <Circle
          cx="50"
          cy="50"
          r="6"
          fill={variant === 'white' ? '#FE3C72' : colors.bg}
        />
      </Svg>

      {showWordmark && (
        <View style={styles.wordWrap}>
          <View style={styles.wordRow}>
            <AppText
              latin
              weight="bold"
              size={wordmarkSize}
              color={wordColor}
              style={styles.wordmark}
            >
              sola
            </AppText>
            <View
              style={[
                styles.dot,
                { backgroundColor: variant === 'white' ? '#FFFFFF' : colors.brand },
              ]}
            />
          </View>
          {subtitle ? (
            <AppText size={11} color={colors.textMuted} weight="medium">
              {subtitle}
            </AppText>
          ) : null}
        </View>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  wordWrap: {
    justifyContent: 'center',
  },
  wordRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 2,
  },
  wordmark: {
    letterSpacing: -0.7,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginBottom: 4,
  },
});
