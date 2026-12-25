import {
  INTEREST_CODES,
  INTEREST_LOOKUPS,
  PROFILE_LIMITS,
  PROMPT_TEMPLATE_CODES,
  PROMPT_TEMPLATE_LOOKUPS,
  type InterestCode,
  type PromptTemplateCode,
} from '@sola/shared';
import { Check, Heart, MessageSquareQuote, Plus, Trash2, X } from 'lucide-react-native';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { AppText } from '@/components/AppText';
import { KeyboardSafeModal } from '@/components/KeyboardSafeView';
import { tText } from '@/constants/i18n';
import { Fonts, RADIUS } from '@/constants/theme';
import { useLanguage } from '@/providers/LanguageProvider';
import { useTheme } from '@/providers/ThemeProvider';
import type { ProfilePromptItem } from '@/services/api/profile.api';

export interface ProfileInterestsPromptsSectionProps {
  interests: InterestCode[];
  prompts: ProfilePromptItem[];
  promptPickerOpen: boolean;
  onToggleInterest: (code: InterestCode) => void;
  onOpenPromptPicker: () => void;
  onClosePromptPicker: () => void;
  onAddPrompt: (code: PromptTemplateCode) => void;
  onUpdatePromptAnswer: (code: PromptTemplateCode, answer: string) => void;
  onRemovePrompt: (code: PromptTemplateCode) => void;
}

export const ProfileInterestsPromptsSection = React.memo(
  function ProfileInterestsPromptsSection({
    interests,
    prompts,
    promptPickerOpen,
    onToggleInterest,
    onOpenPromptPicker,
    onClosePromptPicker,
    onAddPrompt,
    onUpdatePromptAnswer,
    onRemovePrompt,
  }: ProfileInterestsPromptsSectionProps) {
    const { language, isRTL } = useLanguage();
    const { colors } = useTheme();

    const unusedTemplates = PROMPT_TEMPLATE_CODES.filter(
      (code) => !prompts.some((item) => item.promptCode === code)
    );

    return (
      <>
        {/* Interests (Up to 8 of 24) */}
        <View
          style={[
            styles.sectionCard,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <View
            style={[
              styles.sectionHead,
              {
                borderBottomColor: colors.divider,
                flexDirection: isRTL ? 'row-reverse' : 'row',
              },
            ]}
          >
            <Heart size={16} color={colors.brand} />
            <AppText weight="bold" size={15} color={colors.text} style={{ flex: 1 }}>
              {language === 'ar' ? 'اهتماماتي' : 'My Interests'}
            </AppText>
            <View style={[styles.countChip, { backgroundColor: colors.brandSoft }]}>
              <AppText latin size={11.5} weight="bold" color={colors.brand}>
                {interests.length} / {PROFILE_LIMITS.MAX_INTERESTS}
              </AppText>
            </View>
          </View>

          <AppText size={12} color={colors.textSecondary}>
            {language === 'ar'
              ? 'اختر حتى 8 اهتمامات تبرز شخصيتك وتساعد في رفع جودة التوافق.'
              : 'Pick up to 8 interests that reflect your lifestyle and improve compatibility.'}
          </AppText>

          <View style={[styles.chipsWrap, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
            {INTEREST_CODES.map((code) => {
              const active = interests.includes(code);
              const lookup = INTEREST_LOOKUPS[code];
              return (
                <Pressable
                  key={code}
                  onPress={() => onToggleInterest(code)}
                  style={[
                    styles.interestChip,
                    {
                      backgroundColor: active ? colors.brandSoft : colors.surface,
                      borderColor: active ? colors.brand : colors.border,
                      flexDirection: isRTL ? 'row-reverse' : 'row',
                    },
                  ]}
                >
                  {active ? <Check size={12} color={colors.brand} strokeWidth={2.8} /> : null}
                  <AppText
                    size={12.5}
                    weight={active ? 'bold' : 'medium'}
                    color={active ? colors.brand : colors.textSecondary}
                  >
                    {tText(lookup.label, language)}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Profile Prompts (Up to 3 of 10) */}
        <View
          style={[
            styles.sectionCard,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <View
            style={[
              styles.sectionHead,
              {
                borderBottomColor: colors.divider,
                flexDirection: isRTL ? 'row-reverse' : 'row',
              },
            ]}
          >
            <MessageSquareQuote size={16} color={colors.verified} />
            <AppText weight="bold" size={15} color={colors.text} style={{ flex: 1 }}>
              {language === 'ar' ? 'إجابات تعرّف بك (Prompts)' : 'Profile Prompts'}
            </AppText>
            <View style={[styles.countChip, { backgroundColor: colors.verifiedSoft }]}>
              <AppText latin size={11.5} weight="bold" color={colors.verified}>
                {prompts.length} / {PROFILE_LIMITS.MAX_PROMPTS}
              </AppText>
            </View>
          </View>

          <AppText size={12} color={colors.textSecondary}>
            {language === 'ar'
              ? 'اختر حتى 3 أسئلة قصيرة وأجب عنها بصدق (4 إلى 180 حرفاً — مفلترة ضد أرقام التواصل).'
              : 'Add up to 3 short conversation prompts (4–180 chars, contact-number filtered).'}
          </AppText>

          {prompts.map((item) => {
            const tpl = PROMPT_TEMPLATE_LOOKUPS[item.promptCode];
            return (
              <View
                key={item.promptCode}
                style={[
                  styles.promptCard,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
              >
                <View
                  style={[
                    styles.rowBetween,
                    { flexDirection: isRTL ? 'row-reverse' : 'row' },
                  ]}
                >
                  <AppText weight="bold" size={13} color={colors.text} style={{ flex: 1 }}>
                    {tText(tpl.prompt, language)}
                  </AppText>
                  <Pressable
                    onPress={() => onRemovePrompt(item.promptCode)}
                    style={[styles.trashMini, { backgroundColor: colors.dangerSoft }]}
                  >
                    <Trash2 size={13} color={colors.danger} />
                  </Pressable>
                </View>
                <TextInput
                  value={item.answer}
                  onChangeText={(v) => onUpdatePromptAnswer(item.promptCode, v)}
                  multiline
                  maxLength={PROFILE_LIMITS.MAX_PROMPT_ANSWER_LENGTH}
                  placeholder={
                    language === 'ar'
                      ? 'اكتب إجابتك القصيرة هنا...'
                      : 'Write your short answer here...'
                  }
                  placeholderTextColor={colors.textMuted}
                  style={[
                    styles.promptInput,
                    {
                      backgroundColor: colors.card,
                      borderColor: colors.borderStrong,
                      color: colors.text,
                      textAlign: isRTL ? 'right' : 'left',
                      fontFamily: language === 'ar' ? Fonts.ar.regular : Fonts.en.regular,
                    },
                  ]}
                />
                <AppText latin size={11} color={colors.textMuted}>
                  {item.answer.trim().length} / {PROFILE_LIMITS.MAX_PROMPT_ANSWER_LENGTH}
                </AppText>
              </View>
            );
          })}

          {prompts.length < PROFILE_LIMITS.MAX_PROMPTS && unusedTemplates.length > 0 && (
            <Pressable
              onPress={onOpenPromptPicker}
              style={[
                styles.addPromptBtn,
                {
                  borderColor: colors.brandBorder,
                  backgroundColor: colors.brandSoft,
                  flexDirection: isRTL ? 'row-reverse' : 'row',
                },
              ]}
            >
              <Plus size={16} color={colors.brand} />
              <AppText size={13} weight="bold" color={colors.brand}>
                {language === 'ar' ? 'إضافة سؤال تعريفي' : 'Add a Profile Prompt'}
              </AppText>
            </Pressable>
          )}
        </View>

        {/* Prompt Template Picker Modal */}
        <KeyboardSafeModal
          visible={promptPickerOpen}
          onClose={onClosePromptPicker}
          variant="sheet"
          maxHeight="78%"
        >
          <View style={styles.modalSheet}>
            <View
              style={[styles.rowBetween, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}
            >
              <AppText weight="bold" size={17} color={colors.text}>
                {language === 'ar' ? 'اختر سؤالاً تعريفياً' : 'Choose a Prompt'}
              </AppText>
              <Pressable
                onPress={onClosePromptPicker}
                style={[
                  styles.iconBtn,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
              >
                <X size={18} color={colors.text} />
              </Pressable>
            </View>

            <ScrollView contentContainerStyle={{ gap: 8, paddingBottom: 18 }}>
              {unusedTemplates.map((code) => (
                <Pressable
                  key={code}
                  onPress={() => onAddPrompt(code)}
                  style={[
                    styles.templateRow,
                    {
                      backgroundColor: colors.surface,
                      borderColor: colors.border,
                      flexDirection: isRTL ? 'row-reverse' : 'row',
                    },
                  ]}
                >
                  <AppText size={13.5} weight="semibold" color={colors.text} style={{ flex: 1 }}>
                    {tText(PROMPT_TEMPLATE_LOOKUPS[code].prompt, language)}
                  </AppText>
                  <Plus size={16} color={colors.brand} />
                </Pressable>
              ))}
            </ScrollView>
          </View>
        </KeyboardSafeModal>
      </>
    );
  }
);

const styles = StyleSheet.create({
  sectionCard: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: 15,
    gap: 12,
  },
  sectionHead: {
    alignItems: 'center',
    gap: 8,
    paddingBottom: 8,
    borderBottomWidth: 1,
  },
  countChip: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
  },
  chipsWrap: {
    flexWrap: 'wrap',
    gap: 8,
  },
  interestChip: {
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
    borderWidth: 1.2,
  },
  promptCard: {
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: 12,
    gap: 8,
  },
  rowBetween: {
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  trashMini: {
    width: 28,
    height: 28,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  promptInput: {
    minHeight: 74,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 9,
    fontSize: 13.5,
    textAlignVertical: 'top',
  },
  addPromptBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    height: 44,
    borderRadius: RADIUS.pill,
    borderWidth: 1.2,
    borderStyle: 'dashed',
  },
  modalSheet: {
    maxHeight: '100%',
    padding: 18,
    gap: 14,
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  templateRow: {
    alignItems: 'center',
    gap: 10,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 13,
  },
});
