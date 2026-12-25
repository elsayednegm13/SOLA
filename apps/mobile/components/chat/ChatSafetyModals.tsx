import {
  REPORT_REASON_CODES,
  REPORT_REASON_LOOKUPS,
  type ReportReasonCode,
} from '@sola/shared';
import {
  Camera,
  CheckCircle2,
  Lock,
  PhoneCall,
  ShieldCheck,
  Star,
  Users,
  X,
} from 'lucide-react-native';
import React from 'react';
import {
  ActivityIndicator,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { AppConfirmModal } from '@/components/AppConfirmModal';
import { AppText } from '@/components/AppText';
import { GradientButton } from '@/components/GradientButton';
import { KeyboardSafeModal } from '@/components/KeyboardSafeView';
import { tText } from '@/constants/i18n';
import { Fonts, RADIUS, Shadows } from '@/constants/theme';
import { useLanguage } from '@/providers/LanguageProvider';
import { useTheme } from '@/providers/ThemeProvider';
import type { ChatApi } from '@/services/api/chat.api';

type FamilyStepData = Awaited<ReturnType<typeof ChatApi.getFamilyStep>>;

export interface ChatSafetyModalsProps {
  isFemale: boolean;
  // Verify Gate
  showVerifyGate: boolean;
  onCloseVerifyGate: () => void;
  onOpenVerify: () => void;
  // Report & Block
  showReportModal: boolean;
  reportReason: ReportReasonCode;
  reportDetails: string;
  submittingReport: boolean;
  onChangeReportReason: (code: ReportReasonCode) => void;
  onChangeReportDetails: (val: string) => void;
  onCloseReportModal: () => void;
  onSubmitReport: () => void;
  // Behavior Rating
  showRateModal: boolean;
  selectedStars: number;
  submittingRating: boolean;
  onSelectStars: (stars: number) => void;
  onCloseRateModal: () => void;
  onSubmitRating: () => void;
  // Family & Wali Step
  showFamilyModal: boolean;
  familyStepLoading: boolean;
  familyStepErrorText: string | null;
  familyStepData?: FamilyStepData;
  sharingWali: boolean;
  onCloseFamilyModal: () => void;
  onRetryFamilyStep: () => void;
  onConfigureWali: () => void;
  onShareWali: () => void;
  // Close Conversation
  showCloseModal: boolean;
  closingConversation: boolean;
  onCloseCloseModal: () => void;
  onConfirmCloseConversation: () => void;
}

export const ChatSafetyModals = React.memo(function ChatSafetyModals({
  isFemale,
  showVerifyGate,
  onCloseVerifyGate,
  onOpenVerify,
  showReportModal,
  reportReason,
  reportDetails,
  submittingReport,
  onChangeReportReason,
  onChangeReportDetails,
  onCloseReportModal,
  onSubmitReport,
  showRateModal,
  selectedStars,
  submittingRating,
  onSelectStars,
  onCloseRateModal,
  onSubmitRating,
  showFamilyModal,
  familyStepLoading,
  familyStepErrorText,
  familyStepData,
  sharingWali,
  onCloseFamilyModal,
  onRetryFamilyStep,
  onConfigureWali,
  onShareWali,
  showCloseModal,
  closingConversation,
  onCloseCloseModal,
  onConfirmCloseConversation,
}: ChatSafetyModalsProps) {
  const { language, isRTL } = useLanguage();
  const { colors } = useTheme();

  return (
    <>
      {/* First-Message Live Selfie Gate Modal */}
      <Modal
        visible={showVerifyGate}
        transparent
        animationType="fade"
        onRequestClose={onCloseVerifyGate}
      >
        <View style={[styles.modalBg, { backgroundColor: colors.overlay }]}>
          <View
            style={[
              styles.modalCard,
              Shadows.card,
              { backgroundColor: colors.card, borderColor: colors.border, alignItems: 'center' },
            ]}
          >
            <View
              style={[
                styles.camIcon,
                { backgroundColor: colors.brandSoft, borderColor: colors.brandBorder },
              ]}
            >
              <Camera size={28} color={colors.brand} />
            </View>
            <AppText weight="bold" size={20} color={colors.text} align="center">
              {language === 'ar' ? 'توثيق سريع بصورة حيّة' : 'Quick Live Selfie Check'}
            </AppText>
            <AppText size={13.5} color={colors.textSecondary} align="center">
              {language === 'ar'
                ? 'قبل إرسال أي رسالة أو تأكيد الجدية، نطلب توثيقاً سريعاً بصورة حيّة لضمان أمان وجدية جميع الحسابات.'
                : 'Before sending messages or confirming seriousness, a quick live selfie ensures every account is genuine.'}
            </AppText>
            <GradientButton
              title={language === 'ar' ? 'إجراء التوثيق الآن (ثوانٍ)' : 'Verify Now (Seconds)'}
              variant="primary"
              onPress={onOpenVerify}
            />
            <GradientButton
              title={language === 'ar' ? 'لاحقاً' : 'Later'}
              variant="ghost"
              size="sm"
              onPress={onCloseVerifyGate}
            />
          </View>
        </View>
      </Modal>

      {/* One-Tap Report & Block Modal */}
      <KeyboardSafeModal
        visible={showReportModal}
        onClose={onCloseReportModal}
        variant="center"
        maxHeight="86%"
      >
        <ScrollView
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.reportScrollCard}
        >
          <View style={[styles.rowBetween, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
            <AppText weight="bold" size={18} color={colors.text}>
              {language === 'ar' ? 'الإبلاغ والحظر الفوري' : 'Instant Report & Block'}
            </AppText>
            <Pressable onPress={onCloseReportModal}>
              <X size={20} color={colors.textMuted} />
            </Pressable>
          </View>

          <View
            style={[
              styles.modInfo,
              {
                backgroundColor: colors.likeSoft,
                borderColor: colors.likeBorder,
                flexDirection: isRTL ? 'row-reverse' : 'row',
              },
            ]}
          >
            <ShieldCheck size={16} color={colors.like} />
            <AppText size={12} color={colors.like} style={{ flex: 1 }}>
              {isFemale
                ? language === 'ar'
                  ? 'تراجع بلاغات الفتيات مشرفات نسائيات حصراً بسرعة وسرية تامة.'
                  : 'Women’s reports are reviewed exclusively by female moderators.'
                : language === 'ar'
                ? 'تُراجع البلاغات بسرعة لضمان بيئة زواج آمنة للجميع.'
                : 'Reports are reviewed rapidly to keep Sola safe for everyone.'}
            </AppText>
          </View>

          {REPORT_REASON_CODES.map((code) => {
            const active = reportReason === code;
            return (
              <Pressable
                key={code}
                onPress={() => onChangeReportReason(code)}
                style={[
                  styles.reasonRow,
                  {
                    backgroundColor: active ? colors.dangerSoft : colors.surface,
                    borderColor: active ? colors.danger : colors.border,
                  },
                ]}
              >
                <AppText
                  size={13}
                  weight={active ? 'bold' : 'medium'}
                  color={active ? colors.danger : colors.textSecondary}
                >
                  {tText(REPORT_REASON_LOOKUPS[code], language)}
                </AppText>
              </Pressable>
            );
          })}

          <TextInput
            value={reportDetails}
            onChangeText={onChangeReportDetails}
            placeholder={
              language === 'ar'
                ? 'تفاصيل إضافية (اختياري)...'
                : 'Additional details (optional)...'
            }
            placeholderTextColor={colors.textMuted}
            multiline
            maxLength={400}
            style={[
              styles.reportInput,
              {
                backgroundColor: colors.inputBg,
                borderColor: colors.borderStrong,
                color: colors.text,
                textAlign: isRTL ? 'right' : 'left',
                fontFamily: language === 'ar' ? Fonts.ar.regular : Fonts.en.regular,
              },
            ]}
          />

          <GradientButton
            title={language === 'ar' ? 'تأكيد الإبلاغ والحظر' : 'Confirm Report & Block'}
            variant="danger"
            loading={submittingReport}
            onPress={onSubmitReport}
          />
        </ScrollView>
      </KeyboardSafeModal>

      {/* Confidential Behavior Rating Modal */}
      <Modal
        visible={showRateModal}
        transparent
        animationType="fade"
        onRequestClose={onCloseRateModal}
      >
        <View style={[styles.modalBg, { backgroundColor: colors.overlay }]}>
          <View
            style={[
              styles.modalCard,
              Shadows.card,
              { backgroundColor: colors.card, borderColor: colors.border, alignItems: 'center' },
            ]}
          >
            <CheckCircle2 size={28} color={colors.verified} />
            <AppText weight="bold" size={18} color={colors.text} align="center">
              {language === 'ar' ? 'تقييم سرّي للسلوك' : 'Private Behavior Rating'}
            </AppText>
            <AppText size={12.5} color={colors.textSecondary} align="center">
              {language === 'ar'
                ? 'لا يظهر للطرف الآخر أبداً، ويساعد في ترتيب الوارد للفتيات لاحقاً.'
                : 'Never shown to the other party; helps prioritize respectful members.'}
            </AppText>
            <View style={styles.starsRow}>
              {[1, 2, 3, 4, 5].map((n) => (
                <Pressable key={n} onPress={() => onSelectStars(n)}>
                  <Star
                    size={30}
                    color={n <= selectedStars ? colors.gold : colors.borderStrong}
                    fill={n <= selectedStars ? colors.gold : 'transparent'}
                  />
                </Pressable>
              ))}
            </View>
            <GradientButton
              title={language === 'ar' ? 'حفظ التقييم السري' : 'Save Private Rating'}
              variant="primary"
              loading={submittingRating}
              onPress={onSubmitRating}
            />
          </View>
        </View>
      </Modal>

      {/* Mutual Family Step & Explicit Wali Contact Modal */}
      <Modal
        visible={showFamilyModal}
        transparent
        animationType="fade"
        onRequestClose={onCloseFamilyModal}
      >
        <View style={[styles.modalBg, { backgroundColor: colors.overlay }]}>
          <View
            style={[
              styles.modalCard,
              Shadows.card,
              { backgroundColor: colors.card, borderColor: colors.border, alignItems: 'center' },
            ]}
          >
            <View
              style={[
                styles.camIcon,
                { backgroundColor: colors.likeSoft, borderColor: colors.likeBorder },
              ]}
            >
              <Users size={28} color={colors.like} />
            </View>
            <AppText weight="bold" size={20} color={colors.text} align="center">
              {language === 'ar' ? 'خطوة الأهل وولي الأمر' : 'Family & Wali Step'}
            </AppText>

            {familyStepLoading ? (
              <View style={{ paddingVertical: 20 }}>
                <ActivityIndicator color={colors.like} />
              </View>
            ) : familyStepErrorText ? (
              <View style={{ gap: 10, width: '100%' }}>
                <AppText size={13} color={colors.danger} align="center">
                  {familyStepErrorText}
                </AppText>
                <GradientButton
                  title={language === 'ar' ? 'إعادة المحاولة' : 'Retry'}
                  variant="primary"
                  size="sm"
                  onPress={onRetryFamilyStep}
                />
              </View>
            ) : familyStepData ? (
              isFemale ? (
                <View style={{ width: '100%', gap: 12 }}>
                  <AppText size={13} color={colors.textSecondary} align="center">
                    {language === 'ar'
                      ? 'تم تأكيد جديتكما معاً. مشاركة بيانات ولي الأمر قرار حصري لكِ وبموافقتك الصريحة فقط.'
                      : 'Mutual seriousness confirmed. Sharing Wali details is strictly your explicit choice.'}
                  </AppText>

                  {familyStepData.waliConfigured && familyStepData.waliPreview ? (
                    <View
                      style={[
                        styles.waliCard,
                        { backgroundColor: colors.surface, borderColor: colors.border },
                      ]}
                    >
                      <AppText size={12} color={colors.textMuted}>
                        {language === 'ar' ? 'معاينة بيانات ولي الأمر:' : 'Your saved Wali details:'}
                      </AppText>
                      <AppText weight="bold" size={15} color={colors.text}>
                        {familyStepData.waliPreview.name ??
                          (language === 'ar' ? 'ولي الأمر' : 'Guardian')}
                      </AppText>
                      <AppText latin weight="semibold" size={14} color={colors.like}>
                        {familyStepData.waliPreview.phone}
                      </AppText>
                    </View>
                  ) : (
                    <View
                      style={[
                        styles.waliCard,
                        { backgroundColor: colors.surface, borderColor: colors.border },
                      ]}
                    >
                      <AppText size={12.5} color={colors.textSecondary} align="center">
                        {language === 'ar'
                          ? 'لم تقومي بإضافة بيانات ولي الأمر في إعدادات الخصوصية بعد.'
                          : 'You have not configured Wali details in Privacy settings yet.'}
                      </AppText>
                      <GradientButton
                        title={
                          language === 'ar'
                            ? 'إضافة بيانات ولي الأمر'
                            : 'Configure Wali Details'
                        }
                        variant="secondary"
                        size="sm"
                        onPress={onConfigureWali}
                      />
                    </View>
                  )}

                  {familyStepData.waliContactShared ? (
                    <View
                      style={[
                        styles.modInfo,
                        {
                          backgroundColor: colors.likeSoft,
                          borderColor: colors.likeBorder,
                          flexDirection: isRTL ? 'row-reverse' : 'row',
                        },
                      ]}
                    >
                      <CheckCircle2 size={16} color={colors.like} />
                      <AppText size={12.5} color={colors.like} style={{ flex: 1 }}>
                        {language === 'ar'
                          ? 'تمت مشاركة بيانات ولي الأمر بموافقتك الصريحة ✓'
                          : 'Wali contact has been shared with your explicit consent ✓'}
                      </AppText>
                    </View>
                  ) : familyStepData.waliConfigured ? (
                    <GradientButton
                      title={
                        language === 'ar'
                          ? 'مشاركة بيانات ولي الأمر مع الطرف الآخر'
                          : 'Share Wali Contact Explicitly'
                      }
                      variant="emerald"
                      loading={sharingWali}
                      onPress={onShareWali}
                    />
                  ) : null}
                </View>
              ) : (
                <View style={{ width: '100%', gap: 12 }}>
                  {familyStepData.waliContactShared && familyStepData.waliContact ? (
                    <>
                      <AppText size={13} color={colors.textSecondary} align="center">
                        {language === 'ar'
                          ? 'وافقت الفتاة بصراحة على مشاركة بيانات ولي الأمر للتواصل العائلي المحترم:'
                          : 'The sister explicitly shared Wali contact details for respectful family outreach:'}
                      </AppText>
                      <View
                        style={[
                          styles.waliCard,
                          { backgroundColor: colors.surface, borderColor: colors.likeBorder },
                        ]}
                      >
                        <AppText weight="bold" size={16} color={colors.text}>
                          {familyStepData.waliContact.name ??
                            (language === 'ar' ? 'ولي الأمر' : 'Guardian')}
                        </AppText>
                        <AppText latin weight="bold" size={16} color={colors.like}>
                          {familyStepData.waliContact.phone}
                        </AppText>
                      </View>
                      <GradientButton
                        title={language === 'ar' ? 'الاتصال بولي الأمر' : 'Call Guardian'}
                        variant="emerald"
                        icon={<PhoneCall size={16} color="#FFFFFF" />}
                        onPress={() => {
                          const phone = familyStepData.waliContact?.phone;
                          if (phone) {
                            void Linking.openURL(`tel:${phone.replace(/\s+/g, '')}`);
                          }
                        }}
                      />
                    </>
                  ) : (
                    <View
                      style={[
                        styles.waliCard,
                        { backgroundColor: colors.surface, borderColor: colors.border },
                      ]}
                    >
                      <Lock size={22} color={colors.goldDeep} style={{ alignSelf: 'center' }} />
                      <AppText size={13} color={colors.textSecondary} align="center">
                        {language === 'ar'
                          ? 'تم تأكيد جديتكما معاً! بانتظار موافقة الفتاة الصريحة على مشاركة بيانات ولي الأمر.'
                          : 'Mutual seriousness confirmed! Waiting for the sister’s explicit consent to share Wali details.'}
                      </AppText>
                    </View>
                  )}
                </View>
              )
            ) : null}

            <GradientButton
              title={language === 'ar' ? 'إغلاق والعودة للمحادثة' : 'Close & Return'}
              variant="ghost"
              size="sm"
              onPress={onCloseFamilyModal}
            />
          </View>
        </View>
      </Modal>

      {/* Respectful Close Conversation Modal */}
      <AppConfirmModal
        visible={showCloseModal}
        tone="warning"
        title={language === 'ar' ? 'إغلاق المحادثة باحترام' : 'Close Conversation Respectfully'}
        description={
          language === 'ar'
            ? 'سيتم إنهاء هذه المحادثة برسالة لطيفة ولن يمكن إرسال رسائل جديدة بعدها، مما يحرّر خانة من سقف المحادثات الجادة النشطة.'
            : 'This thread will close with a respectful system note, freeing one slot in your active serious conversations cap.'
        }
        confirmLabel={language === 'ar' ? 'تأكيد إغلاق المحادثة' : 'Confirm Close'}
        loading={closingConversation}
        onCancel={onCloseCloseModal}
        onConfirm={onConfirmCloseConversation}
      />
    </>
  );
});

const styles = StyleSheet.create({
  rowBetween: {
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  modalBg: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 18,
  },
  modalCard: {
    width: '100%',
    maxWidth: 390,
    borderRadius: 24,
    borderWidth: 1,
    padding: 20,
    gap: 12,
  },
  reportScrollCard: {
    padding: 20,
    gap: 12,
  },
  camIcon: {
    width: 60,
    height: 60,
    borderRadius: 30,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  modInfo: {
    alignItems: 'center',
    gap: 8,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: 10,
    width: '100%',
  },
  reasonRow: {
    borderRadius: RADIUS.md,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  reportInput: {
    minHeight: 74,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13.5,
    textAlignVertical: 'top',
  },
  starsRow: {
    flexDirection: 'row',
    gap: 10,
    paddingVertical: 8,
  },
  waliCard: {
    width: '100%',
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: 14,
    gap: 6,
    alignItems: 'center',
  },
});
