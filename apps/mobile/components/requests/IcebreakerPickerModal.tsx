import { Check, X } from 'lucide-react-native';
import React from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/AppText';
import { GradientButton } from '@/components/GradientButton';
import { KeyboardSafeModal } from '@/components/KeyboardSafeView';
import { tText } from '@/constants/i18n';
import { RADIUS } from '@/constants/theme';
import { useLanguage } from '@/providers/LanguageProvider';
import { useTheme } from '@/providers/ThemeProvider';

export interface IcebreakerQuestionOption {
  id: string;
  category: { ar: string; en: string };
  text: { ar: string; en: string };
}

export interface IcebreakerPickerModalProps {
  visible: boolean;
  questions: IcebreakerQuestionOption[];
  selectedQuestionId: string | null;
  isLoading: boolean;
  errorText: string | null;
  submitErrorText: string | null;
  isSubmitting: boolean;
  onSelectQuestion: (questionId: string) => void;
  onRetry: () => void;
  onConfirm: () => void;
  onClose: () => void;
}

export const IcebreakerPickerModal = React.memo(function IcebreakerPickerModal({
  visible,
  questions,
  selectedQuestionId,
  isLoading,
  errorText,
  submitErrorText,
  isSubmitting,
  onSelectQuestion,
  onRetry,
  onConfirm,
  onClose,
}: IcebreakerPickerModalProps) {
  const { language, isRTL } = useLanguage();
  const { colors } = useTheme();

  return (
    <KeyboardSafeModal
      visible={visible}
      onClose={onClose}
      variant="center"
      maxHeight="84%"
    >
      <View style={styles.modalCard}>
        <View style={[styles.rowBetween, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
          <AppText weight="bold" size={17} color={colors.text}>
            {language === 'ar' ? 'اختر سؤال البداية المشترك' : 'Choose Shared Icebreaker'}
          </AppText>
          <Pressable onPress={onClose}>
            <X size={20} color={colors.textMuted} />
          </Pressable>
        </View>
        <AppText size={12.5} color={colors.textSecondary}>
          {language === 'ar'
            ? 'سيجيب كلٌّ منكما بمعزل عن الآخر، ولا تظهر الإجابات إلا بعد مشاركتكما معاً.'
            : 'Both answer independently; answers stay hidden until both submit.'}
        </AppText>

        {isLoading ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator color={colors.brand} />
          </View>
        ) : errorText ? (
          <View style={styles.errorWrap}>
            <AppText size={12.5} color={colors.danger} align="center">
              {errorText}
            </AppText>
            <GradientButton
              title={language === 'ar' ? 'إعادة المحاولة' : 'Retry'}
              variant="primary"
              size="sm"
              onPress={onRetry}
            />
          </View>
        ) : (
          <ScrollView style={styles.listScroll} showsVerticalScrollIndicator={false}>
            <View style={{ gap: 8 }}>
              {questions.map((q) => {
                const active = q.id === selectedQuestionId;
                return (
                  <Pressable
                    key={q.id}
                    onPress={() => onSelectQuestion(q.id)}
                    style={[
                      styles.qOption,
                      {
                        backgroundColor: active ? colors.brandSoft : colors.surface,
                        borderColor: active ? colors.brand : colors.border,
                      },
                    ]}
                  >
                    <View
                      style={[
                        styles.rowBetween,
                        { flexDirection: isRTL ? 'row-reverse' : 'row' },
                      ]}
                    >
                      <AppText
                        size={11}
                        weight="bold"
                        color={active ? colors.brand : colors.verified}
                      >
                        {tText(q.category, language)}
                      </AppText>
                      {active ? <Check size={14} color={colors.brand} /> : null}
                    </View>
                    <AppText
                      size={13.5}
                      color={colors.text}
                      weight={active ? 'semibold' : 'regular'}
                    >
                      {tText(q.text, language)}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>
          </ScrollView>
        )}

        {submitErrorText ? (
          <AppText size={12} color={colors.danger}>
            {submitErrorText}
          </AppText>
        ) : null}

        <GradientButton
          title={language === 'ar' ? 'اعتماد السؤال وبدء المرحلة' : 'Confirm & Start'}
          variant="primary"
          disabled={!selectedQuestionId}
          loading={isSubmitting}
          onPress={onConfirm}
        />
      </View>
    </KeyboardSafeModal>
  );
});

const styles = StyleSheet.create({
  modalCard: {
    width: '100%',
    padding: 20,
    gap: 12,
  },
  rowBetween: {
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  loadingWrap: {
    paddingVertical: 28,
    alignItems: 'center',
  },
  errorWrap: {
    gap: 8,
    alignItems: 'center',
  },
  listScroll: {
    maxHeight: 280,
  },
  qOption: {
    borderRadius: RADIUS.md,
    borderWidth: 1.2,
    padding: 12,
    gap: 5,
  },
});
