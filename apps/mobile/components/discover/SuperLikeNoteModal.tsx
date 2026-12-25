import { AlertCircle, BadgeCheck, Star, X } from 'lucide-react-native';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { AppText } from '@/components/AppText';
import { BlurredPortrait } from '@/components/BlurredPortrait';
import { KeyboardSafeModal } from '@/components/KeyboardSafeView';
import { Fonts, RADIUS } from '@/constants/theme';
import { useLanguage } from '@/providers/LanguageProvider';
import { useTheme } from '@/providers/ThemeProvider';
import type { ProposalItem } from '@/services/api/discovery.api';

const MAX_NOTE_LEN = 140;

export interface SuperLikeNoteModalProps {
  profile: ProposalItem | null;
  visible: boolean;
  submitting: boolean;
  errorText: string | null;
  remainingSuperLikes: number;
  onClearError: () => void;
  onSubmit: (note?: string) => void;
  onClose: () => void;
}

function SuperLikeNoteBody({
  profile,
  submitting,
  errorText,
  remainingSuperLikes,
  onClearError,
  onSubmit,
  onClose,
}: Omit<SuperLikeNoteModalProps, 'visible' | 'profile'> & { profile: ProposalItem }) {
  const { language, isRTL } = useLanguage();
  const { colors } = useTheme();
  const [note, setNote] = useState('');

  const photo = profile.photos.find((ph) => ph.isPrimary) ?? profile.photos[0] ?? null;
  const targetName = profile.firstName ?? (language === 'ar' ? 'عضو سولا' : 'Sola Member');
  const trimmed = note.trim();
  const nearLimit = note.length >= MAX_NOTE_LEN - 15;

  return (
      <View style={styles.container}>
        {/* Header */}
        <View style={[styles.headerRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
          <View style={[styles.identityRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
            <View style={styles.avatarWrap}>
              <BlurredPortrait
                blurredUrl={photo?.blurredUrl ?? null}
                originalUrl={photo?.originalUrl ?? null}
                isBlurred={profile.isBlurred}
                compact
                showPrivacyBadge={false}
                borderRadius={24}
                style={styles.miniAvatar}
              />
              <View style={[styles.miniStarBadge, { backgroundColor: colors.superLike }]}>
                <Star size={10} color="#FFFFFF" fill="#FFFFFF" />
              </View>
            </View>

            <View style={{ flex: 1, gap: 2 }}>
              <View style={[styles.inline, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                <AppText weight="bold" size={16.5} color={colors.text} numberOfLines={1}>
                  {targetName}
                  {profile.age ? `، ${profile.age}` : ''}
                </AppText>
                {profile.idVerified ? (
                  <BadgeCheck size={15} color={colors.verified} />
                ) : null}
              </View>
              <AppText size={11.5} color={colors.superLike} weight="semibold">
                {language === 'ar'
                  ? `إعجاب مميز (Super Like) • المتبقي: ${remainingSuperLikes}`
                  : `Priority Super Like • Remaining: ${remainingSuperLikes}`}
              </AppText>
            </View>
          </View>

          <Pressable
            disabled={submitting}
            onPress={onClose}
            style={[
              styles.closeBtn,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
            accessibilityLabel="Close"
          >
            <X size={17} color={colors.textSecondary} />
          </Pressable>
        </View>

        {/* Description */}
        <AppText size={13} color={colors.textSecondary} lineHeight={20}>
          {language === 'ar'
            ? 'أضف تعليقاً قصيراً محترماً يظهر في صدارة صندوق الطرف الآخر مع إعجابك المميز (اختياري، بدون أرقام تواصل).'
            : 'Attach a short respectful note shown at the top of their inbox with your Super Like (optional, no contact info).'}
        </AppText>

        {/* Inline 422 / Content Filter Error Banner (keeps modal & card intact for editing!) */}
        {errorText ? (
          <View
            style={[
              styles.errorBox,
              {
                backgroundColor: colors.dangerSoft,
                borderColor: colors.dangerBorder,
                flexDirection: isRTL ? 'row-reverse' : 'row',
              },
            ]}
          >
            <AlertCircle size={16} color={colors.danger} />
            <AppText size={12.5} weight="semibold" color={colors.danger} style={{ flex: 1 }}>
              {errorText}
            </AppText>
          </View>
        ) : null}

        {/* Optional Respectful Note Input */}
        <View style={{ gap: 6 }}>
          <TextInput
            value={note}
            onChangeText={(value) => {
              if (errorText) onClearError();
              setNote(value.slice(0, MAX_NOTE_LEN));
            }}
            multiline
            maxLength={MAX_NOTE_LEN}
            editable={!submitting}
            placeholder={
              language === 'ar'
                ? 'مثال: أعجبني وضوحك وجديتك للزواج، أتمنى لك التوفيق...'
                : 'e.g. I appreciated your thoughtful profile & serious intent...'
            }
            placeholderTextColor={colors.textMuted}
            style={[
              styles.input,
              {
                backgroundColor: colors.inputBg,
                borderColor: errorText ? colors.danger : colors.borderStrong,
                color: colors.text,
                textAlign: isRTL ? 'right' : 'left',
                fontFamily: language === 'ar' ? Fonts.ar.regular : Fonts.en.regular,
              },
            ]}
          />

          <View style={[styles.counterRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
            <AppText size={11} color={colors.textMuted}>
              {language === 'ar' ? 'يُفحص تلقائياً بفلتر الآداب' : 'Auto-checked by etiquette filter'}
            </AppText>
            <AppText
              latin
              size={11.5}
              weight="bold"
              color={nearLimit ? colors.brand : colors.textMuted}
            >
              {note.length}/{MAX_NOTE_LEN}
            </AppText>
          </View>
        </View>

        {/* Primary Action */}
        <Pressable
          disabled={submitting}
          onPress={() => onSubmit(trimmed.length > 0 ? trimmed : undefined)}
          style={[
            styles.primaryBtn,
            {
              backgroundColor: colors.superLike,
              opacity: submitting ? 0.65 : 1,
              flexDirection: isRTL ? 'row-reverse' : 'row',
            },
          ]}
          accessibilityRole="button"
        >
          {submitting ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <>
              <Star size={16} color="#FFFFFF" fill="#FFFFFF" />
              <AppText size={14.5} weight="bold" color="#FFFFFF">
                {language === 'ar' ? 'إرسال Super Like' : 'Send Super Like'}
              </AppText>
            </>
          )}
        </Pressable>

        {/* Secondary Quick Row: Send Without Note / Cancel */}
        <View style={[styles.secondaryRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
          <Pressable
            disabled={submitting}
            onPress={() => onSubmit(undefined)}
            style={[
              styles.secondaryBtn,
              { backgroundColor: colors.verifiedSoft, borderColor: colors.verifiedBorder },
            ]}
          >
            <AppText size={12.5} weight="bold" color={colors.superLike}>
              {language === 'ar' ? 'إرسال بدون تعليق' : 'Send Without Note'}
            </AppText>
          </Pressable>

          <Pressable
            disabled={submitting}
            onPress={onClose}
            style={[
              styles.cancelBtn,
              { backgroundColor: colors.surface, borderColor: colors.borderStrong },
            ]}
          >
            <AppText size={12.5} weight="bold" color={colors.textSecondary}>
              {language === 'ar' ? 'إلغاء' : 'Cancel'}
            </AppText>
          </Pressable>
        </View>
      </View>
  );
}

export function SuperLikeNoteModal({
  profile,
  visible,
  submitting,
  onClose,
  ...rest
}: SuperLikeNoteModalProps) {
  return (
    <KeyboardSafeModal
      visible={visible && Boolean(profile)}
      onClose={() => {
        if (!submitting) onClose();
      }}
      variant="center"
      maxHeight="88%"
      backdropClosable={!submitting}
    >
      {visible && profile ? (
        <SuperLikeNoteBody
          key={profile.userId}
          profile={profile}
          submitting={submitting}
          onClose={onClose}
          {...rest}
        />
      ) : null}
    </KeyboardSafeModal>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 20,
    gap: 13,
  },
  headerRow: {
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  identityRow: {
    flex: 1,
    alignItems: 'center',
    gap: 11,
  },
  avatarWrap: {
    position: 'relative',
    width: 48,
    height: 48,
  },
  miniAvatar: {
    width: 48,
    height: 48,
  },
  miniStarBadge: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    width: 20,
    height: 20,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  inline: {
    alignItems: 'center',
    gap: 5,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  errorBox: {
    alignItems: 'center',
    gap: 8,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: 10,
  },
  input: {
    minHeight: 88,
    maxHeight: 120,
    borderRadius: RADIUS.md,
    borderWidth: 1.2,
    paddingHorizontal: 13,
    paddingVertical: 11,
    fontSize: 14,
    textAlignVertical: 'top',
  },
  counterRow: {
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  primaryBtn: {
    height: 48,
    borderRadius: RADIUS.pill,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
  },
  secondaryRow: {
    gap: 9,
  },
  secondaryBtn: {
    flex: 1.4,
    height: 42,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 12,
  },
  cancelBtn: {
    flex: 1,
    height: 42,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 12,
  },
});
