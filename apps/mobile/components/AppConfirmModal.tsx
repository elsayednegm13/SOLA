import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Info,
} from 'lucide-react-native';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import Animated, { FadeIn, ZoomIn } from 'react-native-reanimated';
import { AppText } from '@/components/AppText';
import { RADIUS, Shadows } from '@/constants/theme';
import { useLanguage } from '@/providers/LanguageProvider';
import { useTheme } from '@/providers/ThemeProvider';

export type AppConfirmTone = 'danger' | 'warning' | 'primary' | 'info';

export interface AppConfirmModalProps {
  visible: boolean;
  tone?: AppConfirmTone;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel?: string;
  loading?: boolean;
  disabled?: boolean;
  icon?: React.ReactNode;
  requireCheckboxLabel?: string;
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
}

function AppConfirmDialogBody({
  tone = 'primary',
  title,
  description,
  confirmLabel,
  cancelLabel,
  loading = false,
  disabled = false,
  icon,
  requireCheckboxLabel,
  onConfirm,
  onCancel,
}: Omit<AppConfirmModalProps, 'visible'>) {
  const { language, isRTL } = useLanguage();
  const { colors } = useTheme();
  const [checked, setChecked] = useState(false);

  const tonePalette = (() => {
    switch (tone) {
      case 'danger':
        return {
          tintBg: colors.dangerSoft,
          tintBorder: colors.dangerBorder,
          iconColor: colors.danger,
          confirmBg: colors.danger,
        };
      case 'warning':
        return {
          tintBg: colors.warningSoft,
          tintBorder: colors.warningBorder,
          iconColor: colors.warning,
          confirmBg: colors.warning,
        };
      case 'info':
        return {
          tintBg: colors.verifiedSoft,
          tintBorder: colors.verifiedBorder,
          iconColor: colors.verified,
          confirmBg: colors.verified,
        };
      case 'primary':
      default:
        return {
          tintBg: colors.brandSoft,
          tintBorder: colors.brandBorder,
          iconColor: colors.brand,
          confirmBg: colors.brand,
        };
    }
  })();

  const defaultIcon = (() => {
    switch (tone) {
      case 'danger':
        return <AlertTriangle size={26} color={tonePalette.iconColor} />;
      case 'warning':
        return <AlertCircle size={26} color={tonePalette.iconColor} />;
      case 'info':
        return <Info size={26} color={tonePalette.iconColor} />;
      case 'primary':
      default:
        return <CheckCircle2 size={26} color={tonePalette.iconColor} />;
    }
  })();

  const resolvedCancel = cancelLabel ?? (language === 'ar' ? 'إلغاء' : 'Cancel');
  const confirmDisabled = loading || disabled || (Boolean(requireCheckboxLabel) && !checked);

  return (
    <Animated.View
      entering={Platform.OS === 'web' ? undefined : FadeIn.duration(150)}
      style={[styles.backdrop, { backgroundColor: colors.overlay }]}
    >
      <Pressable
        style={StyleSheet.absoluteFill}
        onPress={() => {
          if (!loading) onCancel();
        }}
      />

      <Animated.View
        entering={Platform.OS === 'web' ? undefined : ZoomIn.duration(180)}
        style={[
          styles.card,
          Shadows.card,
          { backgroundColor: colors.card, borderColor: colors.border },
        ]}
      >
        <View
          style={[
            styles.iconCircle,
            {
              backgroundColor: tonePalette.tintBg,
              borderColor: tonePalette.tintBorder,
            },
          ]}
        >
          {icon ?? defaultIcon}
        </View>

        <AppText weight="bold" size={18.5} color={colors.text} align="center">
          {title}
        </AppText>

        <AppText
          size={13.5}
          color={colors.textSecondary}
          align="center"
          lineHeight={21}
        >
          {description}
        </AppText>

        {requireCheckboxLabel ? (
          <Pressable
            onPress={() => setChecked((prev) => !prev)}
            style={[
              styles.checkboxRow,
              {
                backgroundColor: colors.surface,
                borderColor: checked ? tonePalette.tintBorder : colors.border,
                flexDirection: isRTL ? 'row-reverse' : 'row',
              },
            ]}
          >
            <View
              style={[
                styles.checkboxBox,
                {
                  borderColor: checked ? tonePalette.confirmBg : colors.borderStrong,
                  backgroundColor: checked ? tonePalette.confirmBg : 'transparent',
                },
              ]}
            >
              {checked ? <CheckCircle2 size={13} color="#FFFFFF" /> : null}
            </View>
            <AppText size={12.5} color={colors.text} style={{ flex: 1 }}>
              {requireCheckboxLabel}
            </AppText>
          </Pressable>
        ) : null}

        <View
          style={[
            styles.actionsRow,
            { flexDirection: isRTL ? 'row-reverse' : 'row' },
          ]}
        >
          <Pressable
            disabled={loading}
            onPress={onCancel}
            style={[
              styles.pillBtn,
              {
                backgroundColor: colors.surface,
                borderColor: colors.borderStrong,
                borderWidth: 1,
              },
            ]}
            accessibilityRole="button"
          >
            <AppText size={13.5} weight="bold" color={colors.text}>
              {resolvedCancel}
            </AppText>
          </Pressable>

          <Pressable
            disabled={confirmDisabled}
            onPress={() => void onConfirm()}
            style={[
              styles.pillBtn,
              {
                backgroundColor: tonePalette.confirmBg,
                opacity: confirmDisabled ? 0.45 : 1,
              },
            ]}
            accessibilityRole="button"
          >
            {loading ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <AppText size={13.5} weight="bold" color="#FFFFFF">
                {confirmLabel}
              </AppText>
            )}
          </Pressable>
        </View>
      </Animated.View>
    </Animated.View>
  );
}

export function AppConfirmModal({ visible, ...rest }: AppConfirmModalProps) {
  return (
    <Modal
      visible={visible}
      transparent
      statusBarTranslucent
      animationType="fade"
      onRequestClose={() => {
        if (!rest.loading) rest.onCancel();
      }}
    >
      {visible ? <AppConfirmDialogBody {...rest} /> : null}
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
    padding: 22,
    alignItems: 'center',
    gap: 12,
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
  checkboxRow: {
    width: '100%',
    alignItems: 'center',
    gap: 10,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: 11,
    marginTop: 2,
  },
  checkboxBox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    justifyContent: 'center',
    alignItems: 'center',
  },
  actionsRow: {
    width: '100%',
    gap: 10,
    marginTop: 6,
  },
  pillBtn: {
    flex: 1,
    height: 46,
    borderRadius: RADIUS.pill,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 14,
  },
});
