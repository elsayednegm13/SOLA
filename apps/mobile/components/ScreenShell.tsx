import { StatusBar } from 'expo-status-bar';
import React from 'react';
import { Platform, StyleSheet, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '@/providers/ThemeProvider';
import { AmbientBackdrop } from './AmbientBackdrop';

interface ScreenShellProps {
  children: React.ReactNode;
  intensity?: 'low' | 'medium' | 'high';
  noBackdrop?: boolean;
  edges?: ('top' | 'bottom' | 'left' | 'right')[];
}

export const ScreenShell = React.memo(function ScreenShell({
  children,
  intensity = 'low',
  noBackdrop = false,
  edges = ['top'],
}: ScreenShellProps) {
  const { colors, isDark } = useTheme();
  const { width } = useWindowDimensions();
  const isWideWeb = Platform.OS === 'web' && width > 560;

  return (
    <View
      style={[
        styles.outer,
        { backgroundColor: isWideWeb ? colors.bgSubtle : colors.bg },
        isWideWeb && styles.webOuter,
      ]}
    >
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <SafeAreaView
        edges={Platform.OS === 'web' ? [] : edges}
        style={[
          styles.canvas,
          { backgroundColor: colors.bg },
          isWideWeb && [styles.webFrame, { borderColor: colors.border }],
        ]}
      >
        {!noBackdrop && <AmbientBackdrop intensity={intensity} />}
        {children}
      </SafeAreaView>
    </View>
  );
});

const styles = StyleSheet.create({
  outer: {
    flex: 1,
  },
  webOuter: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  canvas: {
    flex: 1,
    width: '100%',
    overflow: 'hidden',
  },
  webFrame: {
    maxWidth: 460,
    height: '100%',
    borderLeftWidth: 1,
    borderRightWidth: 1,
  },
});
