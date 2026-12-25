import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { RefreshCw, ShieldAlert } from 'lucide-react-native';
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText } from '@/components/AppText';
import { GradientButton } from '@/components/GradientButton';
import { ScreenShell } from '@/components/ScreenShell';
import { SolaLogo } from '@/components/SolaLogo';
import { RADIUS, Shadows } from '@/constants/theme';
import { ConfigApi } from '@/services/api/config.api';
import { QueryKeys } from '@/services/query-keys';
import { AuthProvider } from '@/providers/AuthProvider';
import { LanguageProvider, useLanguage } from '@/providers/LanguageProvider';
import { RealtimeProvider } from '@/providers/RealtimeProvider';
import { ThemeProvider, useTheme } from '@/providers/ThemeProvider';
import { ToastProvider } from '@/providers/ToastProvider';

function MaintenanceGate({ children }: { children: React.ReactNode }) {
  const { language } = useLanguage();
  const { colors } = useTheme();
  const bootstrapQuery = useQuery({
    queryKey: QueryKeys.bootstrap,
    queryFn: () => ConfigApi.getBootstrap(),
    staleTime: 60_000,
    retry: 1,
  });

  const isMaintenance = bootstrapQuery.data?.remoteConfig?.maintenance_mode === true;

  if (isMaintenance) {
    return (
      <ScreenShell intensity="high">
        <View style={styles.maintenanceWrap}>
          <SolaLogo size={46} showWordmark wordmarkSize={28} />
          <View
            style={[
              styles.maintenanceCard,
              Shadows.card,
              {
                backgroundColor: colors.card,
                borderColor: colors.border,
              },
            ]}
          >
            <View
              style={[
                styles.iconCircle,
                { backgroundColor: colors.brandSoft, borderColor: colors.brandBorder },
              ]}
            >
              <ShieldAlert size={28} color={colors.brand} />
            </View>
            <AppText weight="bold" size={20} align="center" color={colors.text}>
              {language === 'ar'
                ? 'المنصة في وضع الصيانة المجدولة'
                : 'Sola is Under Scheduled Maintenance'}
            </AppText>
            <AppText size={13.5} align="center" color={colors.textSecondary} lineHeight={22}>
              {language === 'ar'
                ? 'نعمل حالياً على تحسين جودة وأمان سولا وسنعود للعمل خلال دقائق بإذن الله.'
                : 'We are improving Sola safety and performance. Please check back shortly.'}
            </AppText>
            <GradientButton
              title={language === 'ar' ? 'إعادة التحقق' : 'Check Again'}
              variant="primary"
              size="md"
              icon={<RefreshCw size={16} color="#FFFFFF" />}
              onPress={() => void bootstrapQuery.refetch()}
            />
          </View>
        </View>
      </ScreenShell>
    );
  }

  return <>{children}</>;
}

export function AppProviders({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30_000,
            gcTime: 10 * 60_000,
            retry: 1,
            refetchOnWindowFocus: false,
          },
        },
      })
  );

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <LanguageProvider>
          <ToastProvider>
            <AuthProvider>
              <RealtimeProvider>
                <MaintenanceGate>{children}</MaintenanceGate>
              </RealtimeProvider>
            </AuthProvider>
          </ToastProvider>
        </LanguageProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

const styles = StyleSheet.create({
  maintenanceWrap: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
    gap: 24,
  },
  maintenanceCard: {
    width: '100%',
    maxWidth: 380,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    padding: 24,
    alignItems: 'center',
    gap: 14,
  },
  iconCircle: {
    width: 62,
    height: 62,
    borderRadius: 31,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
