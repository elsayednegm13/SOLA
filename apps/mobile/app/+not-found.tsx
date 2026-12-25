import { Link } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { AppText } from '@/components/AppText';
import { ScreenShell } from '@/components/ScreenShell';
import { RADIUS } from '@/constants/theme';
import { useTheme } from '@/providers/ThemeProvider';

export default function NotFoundScreen() {
  const { colors } = useTheme();

  return (
    <ScreenShell>
      <View style={styles.container}>
        <AppText weight="bold" size={22} color={colors.text} align="center">
          الصفحة غير موجودة
        </AppText>
        <AppText size={14} color={colors.textSecondary} align="center">
          Page not found
        </AppText>
        <Link href="/" style={[styles.link, { backgroundColor: colors.brand }]}>
          <AppText weight="bold" size={14} color={colors.white} align="center">
            العودة إلى سولا
          </AppText>
        </Link>
      </View>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 10,
  },
  link: {
    marginTop: 12,
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: RADIUS.pill,
  },
});
