import { IBMPlexSansArabic_400Regular } from '@expo-google-fonts/ibm-plex-sans-arabic/400Regular';
import { IBMPlexSansArabic_500Medium } from '@expo-google-fonts/ibm-plex-sans-arabic/500Medium';
import { IBMPlexSansArabic_600SemiBold } from '@expo-google-fonts/ibm-plex-sans-arabic/600SemiBold';
import { IBMPlexSansArabic_700Bold } from '@expo-google-fonts/ibm-plex-sans-arabic/700Bold';
import { Poppins_400Regular } from '@expo-google-fonts/poppins/400Regular';
import { Poppins_500Medium } from '@expo-google-fonts/poppins/500Medium';
import { Poppins_600SemiBold } from '@expo-google-fonts/poppins/600SemiBold';
import { Poppins_700Bold } from '@expo-google-fonts/poppins/700Bold';
import { useFonts } from 'expo-font';
import { NavigationBar } from 'expo-navigation-bar';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider as NavThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import React, { Suspense, useEffect, useMemo } from 'react';
import { I18nManager, LogBox, Platform } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import 'react-native-reanimated';
import { MutualMatchModal } from '@/components/MutualMatchModal';
import { SolaLaunchSplash } from '@/components/SolaLaunchSplash';
import { SolaLoader } from '@/components/SolaLoader';
import { UpdateAvailableModal } from '@/components/UpdateAvailableModal';
import { AppProviders } from '@/providers/AppProviders';
import { useAuth } from '@/providers/AuthProvider';
import { useTheme } from '@/providers/ThemeProvider';
import { ToastViewport } from '@/providers/ToastProvider';

export { ErrorBoundary } from 'expo-router';

// Disable native system RTL auto-flip so Sola's instant runtime AR/EN layout
// (isRTL ? 'row-reverse' : 'row') never double-mirrors on Arabic OS devices.
if (Platform.OS !== 'web') {
  I18nManager.allowRTL(false);
  if (I18nManager.isRTL) {
    I18nManager.forceRTL(false);
  }
}

SplashScreen.preventAutoHideAsync().catch(() => {});
LogBox.ignoreLogs(["ScrollView doesn't take rejection well"]);

function RootNavigator({ fontsLoaded }: { fontsLoaded: boolean }) {
  const { colors, isDark } = useTheme();
  const { isReady: isAuthReady } = useAuth();

  const navTheme = useMemo(() => {
    const base = isDark ? DarkTheme : DefaultTheme;
    return {
      ...base,
      colors: {
        ...base.colors,
        background: colors.bg,
        card: colors.card,
        text: colors.text,
        border: colors.border,
        primary: colors.brand,
      },
    };
  }, [colors, isDark]);

  return (
    <NavThemeProvider value={navTheme}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      {Platform.OS === 'android' && (
        <NavigationBar style={isDark ? 'light' : 'dark'} />
      )}
      {fontsLoaded ? (
        <>
          <UpdateAvailableModal />
          <MutualMatchModal />
          <Suspense fallback={<SolaLoader />}>
            <Stack
              screenOptions={{
                headerShown: false,
                contentStyle: { backgroundColor: colors.bg },
                animation: Platform.OS === 'web' ? 'none' : 'fade',
                animationDuration: 160,
              }}
            >
              <Stack.Screen name="welcome" options={{ animation: 'fade' }} />
              <Stack.Screen name="onboarding" />
              <Stack.Screen name="(tabs)" options={{ animation: 'none' }} />
              <Stack.Screen name="icebreaker/[id]" />
              <Stack.Screen name="chat/[id]" />
              <Stack.Screen name="verify" options={{ presentation: 'modal' }} />
              <Stack.Screen name="checkout" options={{ presentation: 'modal' }} />
              <Stack.Screen name="profile-edit" />
              <Stack.Screen name="privacy" />
              <Stack.Screen name="support/index" />
              <Stack.Screen name="support/[id]" />
            </Stack>
          </Suspense>
        </>
      ) : null}
      <ToastViewport />
      <SolaLaunchSplash
        isReady={fontsLoaded && isAuthReady}
        fontsLoaded={fontsLoaded}
      />
    </NavThemeProvider>
  );
}

export default function RootLayout() {
  const [loaded, error] = useFonts({
    IBMPlexSansArabic_400Regular,
    IBMPlexSansArabic_500Medium,
    IBMPlexSansArabic_600SemiBold,
    IBMPlexSansArabic_700Bold,
    Poppins_400Regular,
    Poppins_500Medium,
    Poppins_600SemiBold,
    Poppins_700Bold,
  });

  useEffect(() => {
    if (error) throw error;
  }, [error]);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <AppProviders>
        <RootNavigator fontsLoaded={loaded} />
      </AppProviders>
    </GestureHandlerRootView>
  );
}
