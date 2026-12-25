import { AlertCircle, Download, RefreshCw, X } from 'lucide-react-native';
import React from 'react';
import { ActivityIndicator, Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, ZoomIn } from 'react-native-reanimated';
import { AppText } from '@/components/AppText';
import { RADIUS, Shadows } from '@/constants/theme';
import { useAppUpdates } from '@/hooks/useAppUpdates';
import { useLanguage } from '@/providers/LanguageProvider';
import { useTheme } from '@/providers/ThemeProvider';

/**
 * Clean centered OTA update modal (replacing the old top status-bar-overlapping banner).
 * Matches AppConfirmModal's visual system (`borderRadius: 24`, light/dark, RTL/LTR),
 * is always dismissible for the current session, and leaves a subtle badge on the Profile tab.
 */
export function UpdateAvailableModal() {
  const { language, isRTL } = useLanguage();
  const { colors } = useTheme();
  const {
    isUpdateModalVisible,
    isReloading,
    reloadError,
    applyUpdate,
    dismissUpdatePrompt,
  } = useAppUpdates({
    autoCheck: true,
  });

  if (!isUpdateModalVisible) {
    return null;
  }

  const hasError = Boolean(reloadError);
  const isAr = language === 'ar';

  const handleClose = () => {
    if (!isReloading) {
      dismissUpdatePrompt();
    }
  };

  return (
    <Modal
      visible
      transparent
      statusBarTranslucent
      animationType="fade"
      onRequestClose={handleClose}
    >
      <Animated.View
        entering={Platform.OS === 'web' ? undefined : FadeIn.duration(150)}
        style={[styles.backdrop, { backgroundColor: colors.overlay }]}
      >
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={handleClose}
          accessibilityRole="button"
          accessibilityLabel={isAr ? 'إغلاق نافذة التحديث' : 'Close update dialog'}
        />

        <Animated.View
          entering={Platform.OS === 'web' ? undefined : ZoomIn.duration(180)}
          style={[
            styles.card,
            Shadows.card,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          {/* Top-corner Close X button */}
          {!isReloading ? (
            <Pressable
              onPress={handleClose}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={isAr ? 'إغلاق' : 'Close'}
              style={[
                styles.closeBtn,
                { backgroundColor: colors.surface, borderColor: colors.border },
                isRTL ? { left: 14 } : { right: 14 },
              ]}
            >
              <X size={16} color={colors.textSecondary} />
            </Pressable>
          ) : null}

          {/* Calm Brand / Error Icon */}
          <View
            style={[
              styles.iconCircle,
              {
                backgroundColor: hasError ? colors.dangerSoft : colors.brandSoft,
                borderColor: hasError ? colors.dangerBorder : colors.brandBorder,
              },
            ]}
          >
            {hasError ? (
              <AlertCircle size={26} color={colors.danger} />
            ) : (
              <Download size={25} color={colors.brand} />
            )}
          </View>

          <AppText weight="bold" size={18.5} color={colors.text} align="center">
            {hasError
              ? isAr
                ? 'تعذّر تطبيق التحديث'
                : 'Could Not Apply Update'
              : isAr
              ? 'يتوفر تحديث جديد لسولا'
              : 'A New Sola Update Is Ready'}
          </AppText>

          <AppText
            size={13.5}
            color={colors.textSecondary}
            align="center"
            lineHeight={21}
          >
            {hasError
              ? reloadError
              : isAr
              ? 'تحسينات في الأداء والاستقرار جاهزة للتطبيق خلال ثوانٍ.'
              : 'Performance and stability improvements are ready to apply in seconds.'}
          </AppText>

          <View style={styles.actionsCol}>
            <Pressable
              disabled={isReloading}
              onPress={() => void applyUpdate()}
              accessibilityRole="button"
              style={[
                styles.primaryBtn,
                {
                  backgroundColor: hasError ? colors.danger : colors.brand,
                  opacity: isReloading ? 0.7 : 1,
                  flexDirection: isRTL ? 'row-reverse' : 'row',
                },
              ]}
            >
              {isReloading ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : hasError ? (
                <RefreshCw size={16} color="#FFFFFF" />
              ) : (
                <Download size={16} color="#FFFFFF" />
              )}
              <AppText size={14} weight="bold" color="#FFFFFF">
                {isReloading
                  ? isAr
                    ? 'جاري تحديث التطبيق...'
                    : 'Updating app...'
                  : hasError
                  ? isAr
                    ? 'إعادة المحاولة الآن'
                    : 'Retry Now'
                  : isAr
                  ? 'تحديث التطبيق الآن'
                  : 'Update Now'}
              </AppText>
            </Pressable>

            <Pressable
              disabled={isReloading}
              onPress={handleClose}
              accessibilityRole="button"
              style={[
                styles.secondaryBtn,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.borderStrong,
                  opacity: isReloading ? 0.5 : 1,
                },
              ]}
            >
              <AppText size={13.5} weight="semibold" color={colors.textSecondary}>
                {isAr ? 'تجاهل / لاحقاً' : 'Maybe Later'}
              </AppText>
            </Pressable>
          </View>
        </Animated.View>
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 22,
  },
  card: {
    width: '100%',
    maxWidth: 360,
    borderRadius: 24,
    borderWidth: 1,
    paddingHorizontal: 22,
    paddingTop: 26,
    paddingBottom: 20,
    alignItems: 'center',
    gap: 11,
    position: 'relative',
  },
  closeBtn: {
    position: 'absolute',
    top: 14,
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  iconCircle: {
    width: 58,
    height: 58,
    borderRadius: 29,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 2,
  },
  actionsCol: {
    width: '100%',
    gap: 9,
    marginTop: 8,
  },
  primaryBtn: {
    width: '100%',
    height: 46,
    borderRadius: RADIUS.pill,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
  },
  secondaryBtn: {
    width: '100%',
    height: 44,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 16,
  },
});
