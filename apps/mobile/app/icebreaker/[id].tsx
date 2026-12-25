import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Clock,
  Lock,
  MessageCircleHeart,
  MessageSquareQuote,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Unlock,
} from 'lucide-react-native';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { AppText } from '@/components/AppText';
import { BlurredPortrait } from '@/components/BlurredPortrait';
import { GradientButton } from '@/components/GradientButton';
import { KeyboardSafeScrollView } from '@/components/KeyboardSafeView';
import { ScreenShell } from '@/components/ScreenShell';
import { tText } from '@/constants/i18n';
import { Fonts, RADIUS, Shadows } from '@/constants/theme';
import { useScreenProtection } from '@/hooks/useScreenProtection';
import { useAuth } from '@/providers/AuthProvider';
import { useLanguage } from '@/providers/LanguageProvider';
import { useTheme } from '@/providers/ThemeProvider';
import { translateApiError } from '@/services/api-client';
import { IcebreakerApi } from '@/services/api/icebreaker.api';
import { QueryKeys } from '@/services/query-keys';

export default function IcebreakerScreen() {
  useScreenProtection({ screenKey: 'sola-icebreaker' });

  const { id } = useLocalSearchParams<{ id: string }>();
  const conversationId = typeof id === 'string' ? id : '';
  const queryClient = useQueryClient();
  const { language, isRTL } = useLanguage();
  const { colors } = useTheme();
  const { isAuthenticated } = useAuth();

  const [answer, setAnswer] = useState('');
  const [error, setError] = useState<string | null>(null);

  const vaultQuery = useQuery({
    queryKey: QueryKeys.conversationIcebreaker(conversationId),
    queryFn: () => IcebreakerApi.getVault(conversationId),
    enabled: isAuthenticated && Boolean(conversationId),
  });

  const submitMutation = useMutation({
    mutationFn: (trimmed: string) => IcebreakerApi.submitAnswer(conversationId, trimmed),
    onSuccess: () => {
      setError(null);
      void queryClient.invalidateQueries({
        queryKey: QueryKeys.conversationIcebreaker(conversationId),
      });
      void queryClient.invalidateQueries({ queryKey: QueryKeys.conversations });
    },
    onError: (err) => {
      setError(translateApiError(err, language));
    },
  });

  const handleSubmit = () => {
    const trimmed = answer.trim();
    if (trimmed.length < 8 || trimmed.length > 320) {
      setError(
        language === 'ar'
          ? 'اكتب إجابة صادقة بين 8 و 320 حرفاً.'
          : 'Please share a thoughtful answer (8–320 characters).'
      );
      return;
    }
    setError(null);
    submitMutation.mutate(trimmed);
  };

  if (!conversationId) {
    return (
      <ScreenShell edges={['top', 'bottom']}>
        <View style={styles.missing}>
          <AppText weight="bold" size={18} color={colors.text}>
            {language === 'ar' ? 'المطابقة غير موجودة' : 'Match not found'}
          </AppText>
          <GradientButton
            title={language === 'ar' ? 'رجوع' : 'Go Back'}
            variant="primary"
            onPress={() => router.back()}
          />
        </View>
      </ScreenShell>
    );
  }

  const vault = vaultQuery.data;
  const partnerPhoto =
    vault?.partner.photos.find((ph) => ph.isPrimary) ?? vault?.partner.photos[0] ?? null;
  const partnerName = vault?.partner.firstName ?? (language === 'ar' ? 'الطرف الآخر' : 'Partner');

  const answeredCount = (vault?.myAnswer ? 1 : 0) + (vault?.partnerHasAnswered ? 1 : 0);

  return (
    <ScreenShell edges={['top', 'bottom']}>
      {/* Top Bar */}
      <View
        style={[
          styles.header,
          { borderBottomColor: colors.divider, flexDirection: isRTL ? 'row-reverse' : 'row' },
        ]}
      >
        <Pressable
          onPress={() => router.back()}
          style={[styles.iconBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
        >
          {isRTL ? (
            <ArrowRight size={19} color={colors.text} />
          ) : (
            <ArrowLeft size={19} color={colors.text} />
          )}
        </Pressable>
        <AppText weight="bold" size={16.5} color={colors.text}>
          {language === 'ar' ? 'خزنة سؤال البداية المشترك' : 'Shared Starter Vault'}
        </AppText>
        <View
          style={[
            styles.stepPill,
            { backgroundColor: colors.brandSoft, borderColor: colors.brandBorder },
          ]}
        >
          <AppText latin size={11.5} weight="bold" color={colors.brand}>
            {vault ? `${answeredCount}/2` : '—'}
          </AppText>
        </View>
      </View>

      {vaultQuery.isLoading ? (
        <View style={styles.missing}>
          <ActivityIndicator size="large" color={colors.brand} />
          <AppText size={13.5} color={colors.textSecondary}>
            {language === 'ar' ? 'جاري فتح خزنة سؤال البداية...' : 'Loading Starter Vault...'}
          </AppText>
        </View>
      ) : vaultQuery.isError || !vault ? (
        <View style={styles.missing}>
          <AlertCircle size={32} color={colors.danger} />
          <AppText size={14} color={colors.text} align="center">
            {translateApiError(vaultQuery.error, language)}
          </AppText>
          <GradientButton
            title={language === 'ar' ? 'إعادة المحاولة' : 'Retry'}
            variant="primary"
            size="md"
            icon={<RefreshCw size={16} color="#FFFFFF" />}
            onPress={() => void vaultQuery.refetch()}
          />
        </View>
      ) : (
        <KeyboardSafeScrollView
          contentContainerStyle={styles.scroll}
          showsVerticalScrollIndicator={false}
          footer={
            <View
              style={[
                styles.footer,
                { backgroundColor: colors.bg, borderTopColor: colors.divider },
              ]}
            >
              {vault.isRevealed ? (
                <GradientButton
                  title={language === 'ar' ? 'ابدأ المحادثة الآمنة' : 'Open Protected Chat'}
                  variant="primary"
                  icon={<MessageCircleHeart size={18} color="#FFFFFF" />}
                  onPress={() =>
                    router.replace({
                      pathname: '/chat/[id]',
                      params: { id: vault.conversationId },
                    })
                  }
                />
              ) : vault.myAnswer ? (
                <GradientButton
                  title={language === 'ar' ? 'تحديث حالة الخزنة' : 'Refresh Vault Status'}
                  variant="secondary"
                  icon={<RefreshCw size={16} color={colors.text} />}
                  onPress={() => void vaultQuery.refetch()}
                />
              ) : (
                <GradientButton
                  title={
                    vault.partnerHasAnswered
                      ? language === 'ar'
                        ? 'إرسال إجابتي وكشف الإجابتين'
                        : 'Submit & Reveal Both'
                      : language === 'ar'
                      ? 'إرسال إجابتي إلى الخزنة'
                      : 'Submit Answer to Vault'
                  }
                  variant="primary"
                  loading={submitMutation.isPending}
                  onPress={handleSubmit}
                />
              )}
            </View>
          }
        >
              {/* Partner Header Strip */}
              <View
                style={[
                  styles.partnerRow,
                  Shadows.soft,
                  {
                    backgroundColor: colors.card,
                    borderColor: colors.border,
                    flexDirection: isRTL ? 'row-reverse' : 'row',
                  },
                ]}
              >
                <BlurredPortrait
                  blurredUrl={partnerPhoto?.blurredUrl ?? null}
                  originalUrl={partnerPhoto?.originalUrl ?? null}
                  isBlurred={vault.partner.isBlurred}
                  compact
                  borderRadius={26}
                  style={{ width: 52, height: 52 }}
                />
                <View style={{ flex: 1, gap: 2 }}>
                  <View style={[styles.inline, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                    <AppText weight="bold" size={16} color={colors.text}>
                      {partnerName}
                      {vault.partner.age ? `، ${vault.partner.age}` : ''}
                    </AppText>
                    {vault.partner.idVerified ? (
                      <BadgeCheck size={15} color={colors.verified} />
                    ) : null}
                  </View>
                  <AppText size={12.5} color={colors.textSecondary}>
                    {language === 'ar'
                      ? 'إجاباتكما مخفية في السيرفر ولا تُكشف إلا بعد مشاركتكما معاً'
                      : 'Both answers stay locked server-side until both submit privately'}
                  </AppText>
                </View>
              </View>

              {/* Editorial Shared Question Hero Card */}
              <View
                style={[
                  styles.questionCard,
                  Shadows.soft,
                  { backgroundColor: colors.brandSoft, borderColor: colors.brandBorder },
                ]}
              >
                <View
                  style={[
                    styles.qTag,
                    {
                      backgroundColor: colors.card,
                      alignSelf: isRTL ? 'flex-end' : 'flex-start',
                      flexDirection: isRTL ? 'row-reverse' : 'row',
                    },
                  ]}
                >
                  <MessageSquareQuote size={14} color={colors.brand} />
                  <AppText size={12} weight="bold" color={colors.brand}>
                    {tText(vault.question.category, language)}
                  </AppText>
                </View>
                <AppText weight="bold" size={20.5} color={colors.text} lineHeight={32}>
                  {tText(vault.question.text, language)}
                </AppText>
              </View>

              {/* Server-Sealed Partner Vault */}
              <Animated.View
                entering={Platform.OS === 'web' ? undefined : FadeInDown.duration(240)}
                style={[
                  styles.vaultCard,
                  Shadows.soft,
                  {
                    backgroundColor: colors.card,
                    borderColor: vault.isRevealed ? colors.likeBorder : colors.border,
                  },
                ]}
              >
                <View style={[styles.vaultHead, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                  <View style={[styles.inline, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                    {vault.isRevealed ? (
                      <Unlock size={16} color={colors.like} />
                    ) : (
                      <Lock size={16} color={colors.verified} />
                    )}
                    <AppText
                      weight="bold"
                      size={14}
                      color={vault.isRevealed ? colors.like : colors.verified}
                    >
                      {language === 'ar' ? `إجابة ${partnerName}` : `${partnerName}’s Answer`}
                    </AppText>
                  </View>
                  <AppText size={11.5} color={colors.textMuted}>
                    {vault.isRevealed
                      ? language === 'ar'
                        ? 'تم الكشف'
                        : 'Revealed'
                      : vault.partnerHasAnswered
                      ? language === 'ar'
                        ? 'جاهزة ومخفية'
                        : 'Ready & hidden'
                      : language === 'ar'
                      ? 'بانتظار الإجابة'
                      : 'Awaiting reply'}
                  </AppText>
                </View>

                {vault.isRevealed && vault.partnerAnswer ? (
                  <AppText size={14.5} color={colors.text} lineHeight={24}>
                    “{vault.partnerAnswer}”
                  </AppText>
                ) : (
                  <View
                    style={[
                      styles.hiddenVault,
                      {
                        backgroundColor: colors.surface,
                        borderColor: vault.partnerHasAnswered
                          ? colors.verifiedBorder
                          : colors.borderStrong,
                      },
                    ]}
                  >
                    {vault.partnerHasAnswered ? (
                      <Lock size={22} color={colors.verified} />
                    ) : (
                      <Clock size={22} color={colors.textMuted} />
                    )}
                    <AppText size={13} color={colors.textSecondary} align="center">
                      {vault.partnerHasAnswered
                        ? language === 'ar'
                          ? 'إجابة الطرف الآخر جاهزة ومخفية في الخزنة. ستظهر فور إرسال إجابتك!'
                          : 'Partner answer is submitted and sealed. Reveals the moment you submit!'
                        : language === 'ar'
                        ? 'بانتظار إجابة الطرف الآخر. أرسل إجابتك الآن وسيتم الكشف تلقائياً بمجرد إجابته.'
                        : 'Awaiting partner answer. Submit yours now and both reveal automatically once answered.'}
                    </AppText>
                  </View>
                )}
              </Animated.View>

              {/* My Answer Card / Input */}
              {vault.myAnswer ? (
                <Animated.View
                  entering={
                    Platform.OS === 'web' ? undefined : FadeInDown.delay(70).duration(260)
                  }
                  style={[
                    styles.myRevealCard,
                    { backgroundColor: colors.brandSoft, borderColor: colors.brandBorder },
                  ]}
                >
                  <View style={[styles.inline, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                    <Sparkles size={15} color={colors.brand} />
                    <AppText weight="bold" size={14} color={colors.brand}>
                      {language === 'ar' ? 'إجابتك المحفوظة' : 'Your Submitted Answer'}
                    </AppText>
                  </View>
                  <AppText size={14.5} color={colors.text} lineHeight={24}>
                    “{vault.myAnswer}”
                  </AppText>
                  {!vault.isRevealed && (
                    <AppText size={12} color={colors.textSecondary}>
                      {language === 'ar'
                        ? 'تم حفظ إجابتك في الخزنة — سيتم إشعارك وفتح المحادثة لحظياً فور إجابة الطرف الآخر.'
                        : 'Saved in the vault — unlocks live the moment your partner submits.'}
                    </AppText>
                  )}
                </Animated.View>
              ) : (
                <View style={{ gap: 10 }}>
                  <AppText weight="bold" size={14.5} color={colors.text}>
                    {language === 'ar' ? 'إجابتك الصادقة:' : 'Your sincere answer:'}
                  </AppText>
                  <TextInput
                    value={answer}
                    onChangeText={(t) => {
                      setAnswer(t);
                      setError(null);
                    }}
                    multiline
                    maxLength={320}
                    placeholder={
                      language === 'ar'
                        ? 'اكتب ما يشعرك بالراحة والطمأنينة في الزواج...'
                        : 'Share thoughtfully in your own words...'
                    }
                    placeholderTextColor={colors.textMuted}
                    style={[
                      styles.answerInput,
                      {
                        backgroundColor: colors.inputBg,
                        borderColor: colors.borderStrong,
                        color: colors.text,
                        textAlign: isRTL ? 'right' : 'left',
                        fontFamily: language === 'ar' ? Fonts.ar.regular : Fonts.en.regular,
                      },
                    ]}
                  />
                  <AppText latin size={11} color={colors.textMuted}>
                    {answer.trim().length}/320
                  </AppText>
                  {error && (
                    <AppText size={12.5} color={colors.danger} weight="semibold">
                      {error}
                    </AppText>
                  )}
                  <View style={[styles.safeNote, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                    <ShieldCheck size={15} color={colors.like} />
                    <AppText size={12} color={colors.textMuted} style={{ flex: 1 }}>
                      {language === 'ar'
                        ? 'فحص سيرفري تلقائي للغة المحترمة ومنع مشاركة أرقام التواصل.'
                        : 'Server-side screening for respectful language and privacy.'}
                    </AppText>
                  </View>
                </View>
              )}
        </KeyboardSafeScrollView>
      )}
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  header: {
    paddingTop: 12,
    paddingHorizontal: 16,
    paddingBottom: 10,
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
  },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  stepPill: {
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  scroll: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 24,
    gap: 14,
  },
  partnerRow: {
    alignItems: 'center',
    gap: 12,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: 12,
  },
  questionCard: {
    borderRadius: RADIUS.xl,
    borderWidth: 1.2,
    padding: 18,
    gap: 11,
  },
  qTag: {
    alignItems: 'center',
    gap: 6,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 11,
    paddingVertical: 5,
  },
  vaultCard: {
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    padding: 16,
    gap: 10,
  },
  vaultHead: {
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  inline: {
    alignItems: 'center',
    gap: 6,
  },
  hiddenVault: {
    borderRadius: RADIUS.lg,
    borderWidth: 1.2,
    borderStyle: 'dashed',
    padding: 20,
    alignItems: 'center',
    gap: 8,
  },
  myRevealCard: {
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    padding: 16,
    gap: 8,
  },
  answerInput: {
    minHeight: 120,
    borderRadius: RADIUS.lg,
    borderWidth: 1.2,
    padding: 14,
    fontSize: 14.5,
    lineHeight: 23,
    textAlignVertical: 'top',
  },
  safeNote: {
    alignItems: 'center',
    gap: 7,
  },
  footer: {
    paddingHorizontal: 16,
    paddingBottom: 18,
    paddingTop: 10,
    borderTopWidth: 1,
  },
  missing: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
    gap: 16,
  },
});
