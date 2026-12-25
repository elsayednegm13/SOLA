import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useTheme } from '@/providers/ThemeProvider';

interface AmbientBackdropProps {
  intensity?: 'low' | 'medium' | 'high';
}

/**
 * Clean, human Crisp Light-First / Pure Charcoal canvas backdrop.
 * Zero neon violet glow blobs.
 */
export const AmbientBackdrop = React.memo(function AmbientBackdrop({
  intensity = 'low',
}: AmbientBackdropProps) {
  const { colors, isDark } = useTheme();

  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: colors.bg }]}>
      {intensity === 'high' && !isDark ? (
        <LinearGradient
          colors={['rgba(254, 60, 114, 0.05)', 'rgba(255, 255, 255, 0)']}
          start={{ x: 0.5, y: 0 }}
          end={{ x: 0.5, y: 1 }}
          style={styles.topWash}
        />
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  topWash: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 180,
  },
});
