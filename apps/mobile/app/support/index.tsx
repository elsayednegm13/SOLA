import {
  MANUAL_PAYMENT_STATUS_LOOKUPS,
  SUPPORT_TICKET_CATEGORIES,
  SUPPORT_TICKET_CATEGORY_LOOKUPS,
  SUPPORT_TICKET_STATUS_LOOKUPS,
  type SupportTicketCategory,
  type SupportTicketStatus,
} from '@sola/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Headphones,
  ImagePlus,
  MessageSquarePlus,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react-native';
import React, { useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { AppText } from '@/components/AppText';
import { GradientButton } from '@/components/GradientButton';
import { KeyboardSafeModal } from '@/components/KeyboardSafeView';
import { ScreenShell } from '@/components/ScreenShell';
import { SupportListSkeleton } from '@/components/Skeleton';
import { tText } from '@/constants/i18n';
import { Fonts, RADIUS, Shadows } from '@/constants/theme';
import { useAuth } from '@/providers/AuthProvider';
import { useLanguage } from '@/providers/LanguageProvider';
import { useTheme } from '@/providers/ThemeProvider';
import { useToast } from '@/providers/ToastProvider';
import { translateApiError } from '@/services/api-client';
import { SupportApi } from '@/services/api/support.api';
import { QueryKeys } from '@/services/query-keys';

export default function SupportCenterScreen() {
  const queryClient = useQueryClient();
  const { language, isRTL } = useLanguage();
  const { colors } = useTheme();
  const { isAuthenticated } = useAuth();
  const toast = useToast();

  const [createOpen, setCreateOpen] = useState(false);
  const [category, setCategory] = useState<SupportTicketCategory>('billing_activation');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [attachment, setAttachment] = useState<{
    uri: string;
    filename: string;
    mimeType: string;
  } | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const ticketsQuery = useQuery({
    queryKey: QueryKeys.supportTickets,
    queryFn: () => SupportApi.listMyTickets(),
    enabled: isAuthenticated,
  });

  const createMutation = useMutation({
    mutationFn: () => {
      if (subject.trim().length < 3) {
        throw new Error(
          language === 'ar'
            ? 'يرجى كتابة عنوان واضح للتذكرة (3 أحرف فأكثر).'
            : 'Please enter a clear subject (at least 3 characters).'
        );
      }
      if (message.trim().length < 3) {
        throw new Error(
          language === 'ar'
            ? 'يرجى توضيح تفاصيل المشكلة أو الاستفسار.'
            : 'Please describe your issue or question.'
        );
      }
      return SupportApi.createTicket({
        category,
        subject: subject.trim(),
        message: message.trim(),
        attachment,
      });
    },
    onSuccess: (created) => {
      setFormError(null);
      setSubject('');
      setMessage('');
      setAttachment(null);
      setCreateOpen(false);
      toast.success(
        language === 'ar'
          ? 'تم فتح تذكرة الدعم بنجاح'
          : 'Support ticket opened successfully'
      );
      void queryClient.invalidateQueries({ queryKey: QueryKeys.supportTickets });
      router.push({ pathname: '/support/[id]', params: { id: created.id } });
    },
    onError: (err) => {
      setFormError(translateApiError(err, language));
    },
  });

  const handlePickAttachment = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: false,
        quality: 0.85,
      });
      if (!result.canceled && result.assets[0]) {
        const asset = result.assets[0];
        setAttachment({
          uri: asset.uri,
          filename: asset.fileName || `support_${Date.now()}.jpg`,
          mimeType: asset.mimeType || 'image/jpeg',
        });
      }
    } catch {
      setFormError(
        language === 'ar' ? 'تعذّر اختيار الصورة من المعرض.' : 'Unable to open photo library.'
      );
    }
  };

  const getStatusStyle = (status: SupportTicketStatus) => {
    if (status === 'open') {
      return { color: colors.brand, bg: colors.brandSoft, border: colors.brandBorder };
    }
    if (status === 'in_progress') {
      return { color: colors.verified, bg: colors.verifiedSoft, border: colors.verifiedBorder };
    }
    if (status === 'waiting_user') {
      return { color: colors.goldDeep, bg: colors.goldSoft, border: colors.goldBorder };
    }
    if (status === 'resolved') {
      return { color: colors.like, bg: colors.likeSoft, border: colors.likeBorder };
    }
    return { color: colors.textMuted, bg: colors.surface, border: colors.border };
  };

  const BackIcon = isRTL ? ArrowRight : ArrowLeft;
  const Chevron = isRTL ? ChevronLeft : ChevronRight;
  const tickets = ticketsQuery.data?.tickets ?? [];

  return (
    <ScreenShell edges={['top', 'bottom']}>
      {/* Clean Header */}
      <View
        style={[
          styles.header,
          { borderBottomColor: colors.divider, flexDirection: isRTL ? 'row-reverse' : 'row' },
        ]}
      >
        <Pressable
          onPress={() => router.back()}
          style={[styles.backBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
        >
          <BackIcon size={19} color={colors.text} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <AppText weight="bold" size={18.5} color={colors.text}>
            {language === 'ar' ? 'الدعم الفني وخدمة العملاء' : 'Support & Help Center'}
          </AppText>
          <AppText size={12} color={colors.textSecondary}>
            {language === 'ar'
              ? 'فريق سولا معك للمساعدة وتفعيل الاشتراكات لحظياً'
              : 'Sola care team is here for instant help & activation'}
          </AppText>
        </View>
      </View>

      {/* Primary CTA */}
      <View style={styles.topAction}>
        <GradientButton
          title={
            language === 'ar'
              ? 'فتح تذكرة جديدة / تواصل مع خدمة العملاء'
              : 'Open New Ticket / Contact Support'
          }
          variant="primary"
          size="md"
          icon={<MessageSquarePlus size={17} color="#FFFFFF" />}
          onPress={() => {
            setFormError(null);
            setCreateOpen(true);
          }}
        />
      </View>

      {ticketsQuery.isLoading ? (
        <SupportListSkeleton />
      ) : ticketsQuery.isError ? (
        <View style={styles.centerBox}>
          <AlertCircle size={34} color={colors.danger} />
          <AppText size={14} color={colors.text} align="center">
            {translateApiError(ticketsQuery.error, language)}
          </AppText>
          <GradientButton
            title={language === 'ar' ? 'إعادة المحاولة' : 'Retry'}
            variant="primary"
            size="md"
            icon={<RefreshCw size={15} color="#FFFFFF" />}
            onPress={() => void ticketsQuery.refetch()}
          />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.scroll}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={ticketsQuery.isRefetching}
              onRefresh={() => void ticketsQuery.refetch()}
              tintColor={colors.brand}
            />
          }
        >
          {tickets.length === 0 ? (
            <View
              style={[
                styles.emptyCard,
                Shadows.soft,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <View style={[styles.emptyIcon, { backgroundColor: colors.brandSoft }]}>
                <Headphones size={32} color={colors.brand} />
              </View>
              <AppText weight="bold" size={17} color={colors.text} align="center">
                {language === 'ar' ? 'لا توجد تذاكر دعم حالياً' : 'No Support Tickets Yet'}
              </AppText>
              <AppText size={13} color={colors.textSecondary} align="center" lineHeight={21}>
                {language === 'ar'
                  ? 'هل تحتاج مساعدة في الاشتراك أو التوثيق أو الخصوصية؟ افتح تذكرة جديدة وسيرد عليك فريق سولا في أقرب وقت.'
                  : 'Need assistance with billing, verification, or privacy? Open a ticket and our care team will reply directly here.'}
              </AppText>
            </View>
          ) : (
            tickets.map((ticket) => {
              const st = getStatusStyle(ticket.status);
              return (
                <Pressable
                  key={ticket.id}
                  onPress={() =>
                    router.push({ pathname: '/support/[id]', params: { id: ticket.id } })
                  }
                  style={[
                    styles.ticketCard,
                    Shadows.soft,
                    { backgroundColor: colors.card, borderColor: colors.border },
                  ]}
                >
                  <View
                    style={[styles.rowBetween, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}
                  >
                    <View style={[styles.inline, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                      <AppText latin size={12} weight="bold" color={colors.verified}>
                        {ticket.ticketNumber}
                      </AppText>
                      {ticket.unreadByUser > 0 ? (
                        <View style={[styles.unreadBadge, { backgroundColor: colors.brand }]}>
                          <AppText size={10.5} weight="bold" color="#FFFFFF">
                            {language === 'ar'
                              ? `${ticket.unreadByUser} جديد`
                              : `${ticket.unreadByUser} new`}
                          </AppText>
                        </View>
                      ) : null}
                    </View>
                    <View
                      style={[
                        styles.statusChip,
                        { borderColor: st.border, backgroundColor: st.bg },
                      ]}
                    >
                      <AppText size={11} weight="bold" color={st.color}>
                        {tText(SUPPORT_TICKET_STATUS_LOOKUPS[ticket.status], language)}
                      </AppText>
                    </View>
                  </View>

                  <AppText weight="bold" size={14.5} color={colors.text} numberOfLines={2}>
                    {ticket.subject}
                  </AppText>

                  {ticket.lastMessage ? (
                    <AppText size={12.5} color={colors.textSecondary} numberOfLines={2}>
                      {ticket.lastMessage.content}
                    </AppText>
                  ) : null}

                  {ticket.manualPaymentRequest ? (
                    <View
                      style={[
                        styles.transferTag,
                        { backgroundColor: colors.goldSoft, borderColor: colors.goldBorder },
                      ]}
                    >
                      <AppText size={11.5} color={colors.goldDeep} weight="semibold">
                        {language === 'ar'
                          ? `تحويل ${ticket.manualPaymentRequest.referenceNumber} • ${tText(
                              MANUAL_PAYMENT_STATUS_LOOKUPS[ticket.manualPaymentRequest.status],
                              language
                            )}`
                          : `Transfer ${ticket.manualPaymentRequest.referenceNumber} • ${tText(
                              MANUAL_PAYMENT_STATUS_LOOKUPS[ticket.manualPaymentRequest.status],
                              language
                            )}`}
                      </AppText>
                    </View>
                  ) : null}

                  <View
                    style={[styles.rowBetween, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}
                  >
                    <AppText size={11.5} color={colors.textMuted}>
                      {tText(SUPPORT_TICKET_CATEGORY_LOOKUPS[ticket.category], language)} •{' '}
                      {new Date(ticket.lastMessageAt).toLocaleDateString(
                        language === 'ar' ? 'ar-QA' : 'en-US'
                      )}
                    </AppText>
                    <Chevron size={16} color={colors.textMuted} />
                  </View>
                </Pressable>
              );
            })
          )}
        </ScrollView>
      )}

      {/* Create Ticket Modal */}
      <KeyboardSafeModal
        visible={createOpen}
        onClose={() => setCreateOpen(false)}
        variant="sheet"
        maxHeight="88%"
      >
        <View style={styles.modalSheet}>
          <View style={[styles.rowBetween, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
            <AppText weight="bold" size={17} color={colors.text}>
              {language === 'ar' ? 'فتح تذكرة دعم جديدة' : 'New Support Ticket'}
            </AppText>
            <Pressable
              onPress={() => setCreateOpen(false)}
              style={[styles.closeBtn, { backgroundColor: colors.surface }]}
            >
              <X size={18} color={colors.text} />
            </Pressable>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ gap: 12, paddingBottom: 18 }}
          >
              {/* Category Chips */}
              <View style={{ gap: 7 }}>
                <AppText size={12.5} weight="semibold" color={colors.textSecondary}>
                  {language === 'ar' ? 'اختر تصنيف التذكرة:' : 'Select Category:'}
                </AppText>
                <View style={[styles.catWrap, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                  {SUPPORT_TICKET_CATEGORIES.map((cat) => {
                    const active = category === cat;
                    return (
                      <Pressable
                        key={cat}
                        onPress={() => setCategory(cat)}
                        style={[
                          styles.catChip,
                          {
                            backgroundColor: active ? colors.brandSoft : colors.surface,
                            borderColor: active ? colors.brand : colors.border,
                          },
                        ]}
                      >
                        <AppText
                          size={12}
                          weight={active ? 'bold' : 'medium'}
                          color={active ? colors.brand : colors.textSecondary}
                        >
                          {tText(SUPPORT_TICKET_CATEGORY_LOOKUPS[cat], language)}
                        </AppText>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              {/* Subject */}
              <View style={{ gap: 6 }}>
                <AppText size={12.5} weight="semibold" color={colors.textSecondary}>
                  {language === 'ar' ? 'عنوان التذكرة *' : 'Subject *'}
                </AppText>
                <TextInput
                  value={subject}
                  onChangeText={(t) => {
                    setSubject(t);
                    setFormError(null);
                  }}
                  placeholder={
                    language === 'ar'
                      ? 'مثلاً: استفسار حول تفعيل الباقة الذهبية'
                      : 'e.g. Question about Gold activation'
                  }
                  placeholderTextColor={colors.textMuted}
                  style={[
                    styles.input,
                    {
                      backgroundColor: colors.inputBg,
                      borderColor: colors.borderStrong,
                      color: colors.text,
                      fontFamily: language === 'ar' ? Fonts.ar.regular : Fonts.en.regular,
                      textAlign: isRTL ? 'right' : 'left',
                    },
                  ]}
                />
              </View>

              {/* Details */}
              <View style={{ gap: 6 }}>
                <AppText size={12.5} weight="semibold" color={colors.textSecondary}>
                  {language === 'ar' ? 'تفاصيل الرسالة *' : 'Details *'}
                </AppText>
                <TextInput
                  value={message}
                  onChangeText={(t) => {
                    setMessage(t);
                    setFormError(null);
                  }}
                  multiline
                  numberOfLines={4}
                  placeholder={
                    language === 'ar'
                      ? 'اشرح مشكلتك أو استفسارك بوضوح ليتمكن الفريق من مساعدتك سريعاً...'
                      : 'Explain your issue clearly so our team can help you quickly...'
                  }
                  placeholderTextColor={colors.textMuted}
                  style={[
                    styles.textArea,
                    {
                      backgroundColor: colors.inputBg,
                      borderColor: colors.borderStrong,
                      color: colors.text,
                      fontFamily: language === 'ar' ? Fonts.ar.regular : Fonts.en.regular,
                      textAlign: isRTL ? 'right' : 'left',
                    },
                  ]}
                />
              </View>

              {/* Attachment */}
              <View style={{ gap: 8 }}>
                <Pressable
                  onPress={() => void handlePickAttachment()}
                  style={[
                    styles.uploadBtn,
                    {
                      borderColor: colors.brandBorder,
                      backgroundColor: colors.brandSoft,
                      flexDirection: isRTL ? 'row-reverse' : 'row',
                    },
                  ]}
                >
                  <ImagePlus size={17} color={colors.brand} />
                  <AppText size={12.5} weight="bold" color={colors.brand}>
                    {attachment
                      ? language === 'ar'
                        ? 'تغيير الصورة المرفقة'
                        : 'Change Attached Image'
                      : language === 'ar'
                      ? 'إرفاق صورة أو لقطة شاشة (اختياري)'
                      : 'Attach Screenshot / Receipt (Optional)'}
                  </AppText>
                </Pressable>
                {attachment ? (
                  <View style={styles.attachWrap}>
                    <Image
                      source={{ uri: attachment.uri }}
                      style={styles.attachPreview}
                      contentFit="cover"
                    />
                    <Pressable
                      onPress={() => setAttachment(null)}
                      style={[styles.removeAttachBtn, { backgroundColor: colors.danger }]}
                    >
                      <Trash2 size={14} color="#FFFFFF" />
                    </Pressable>
                  </View>
                ) : null}
              </View>

              {formError ? (
                <View
                  style={[
                    styles.errBox,
                    {
                      backgroundColor: colors.dangerSoft,
                      borderColor: colors.dangerBorder,
                      flexDirection: isRTL ? 'row-reverse' : 'row',
                    },
                  ]}
                >
                  <AlertCircle size={15} color={colors.danger} />
                  <AppText size={12} color={colors.danger} style={{ flex: 1 }}>
                    {formError}
                  </AppText>
                </View>
              ) : null}

              <GradientButton
                title={language === 'ar' ? 'إرسال التذكرة الآن' : 'Submit Ticket'}
                variant="primary"
                loading={createMutation.isPending}
                onPress={() => createMutation.mutate()}
              />
          </ScrollView>
        </View>
      </KeyboardSafeModal>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  header: {
    paddingTop: 12,
    paddingHorizontal: 16,
    paddingBottom: 12,
    alignItems: 'center',
    gap: 12,
    borderBottomWidth: 1,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  topAction: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 10,
  },
  centerBox: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
    gap: 14,
  },
  scroll: {
    paddingHorizontal: 16,
    paddingBottom: 40,
    gap: 12,
  },
  emptyCard: {
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    padding: 24,
    alignItems: 'center',
    gap: 12,
    marginTop: 10,
  },
  emptyIcon: {
    width: 64,
    height: 64,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
  },
  ticketCard: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: 15,
    gap: 8,
  },
  rowBetween: {
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  inline: {
    alignItems: 'center',
    gap: 7,
  },
  unreadBadge: {
    borderRadius: RADIUS.pill,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  statusChip: {
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  transferTag: {
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  modalSheet: {
    maxHeight: '100%',
    padding: 18,
    gap: 14,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    justifyContent: 'center',
    alignItems: 'center',
  },
  catWrap: {
    flexWrap: 'wrap',
    gap: 7,
  },
  catChip: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
    borderWidth: 1.2,
  },
  input: {
    height: 44,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 13.5,
  },
  textArea: {
    minHeight: 96,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13.5,
    textAlignVertical: 'top',
  },
  uploadBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 11,
    borderRadius: RADIUS.md,
    borderWidth: 1.2,
    borderStyle: 'dashed',
  },
  attachWrap: {
    position: 'relative',
  },
  attachPreview: {
    width: '100%',
    height: 140,
    borderRadius: RADIUS.md,
  },
  removeAttachBtn: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 28,
    height: 28,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  errBox: {
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    padding: 10,
  },
});
