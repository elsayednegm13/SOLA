import {
  MANUAL_PAYMENT_STATUS_LOOKUPS,
  SUPPORT_TICKET_CATEGORY_LOOKUPS,
  SUPPORT_TICKET_STATUS_LOOKUPS,
  type SupportTicketStatus,
} from '@sola/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router, useLocalSearchParams } from 'expo-router';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  ImagePlus,
  Lock,
  RefreshCw,
  Send,
  X,
} from 'lucide-react-native';
import React, { ComponentRef, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { AppText } from '@/components/AppText';
import { GradientButton } from '@/components/GradientButton';
import { KeyboardSafeContainer } from '@/components/KeyboardSafeView';
import { ScreenShell } from '@/components/ScreenShell';
import { tText } from '@/constants/i18n';
import { Fonts, RADIUS } from '@/constants/theme';
import { useAuth } from '@/providers/AuthProvider';
import { useLanguage } from '@/providers/LanguageProvider';
import { useTheme } from '@/providers/ThemeProvider';
import { translateApiError } from '@/services/api-client';
import { SupportApi } from '@/services/api/support.api';
import { QueryKeys } from '@/services/query-keys';

export default function SupportTicketDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const ticketId = typeof id === 'string' ? id : '';

  const queryClient = useQueryClient();
  const { language, isRTL } = useLanguage();
  const { colors } = useTheme();
  const { isAuthenticated } = useAuth();
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);

  const [replyText, setReplyText] = useState('');
  const [attachment, setAttachment] = useState<{
    uri: string;
    filename: string;
    mimeType: string;
  } | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);

  const detailQuery = useQuery({
    queryKey: QueryKeys.supportTicketDetail(ticketId),
    queryFn: () => SupportApi.getTicket(ticketId),
    enabled: isAuthenticated && Boolean(ticketId),
  });

  useEffect(() => {
    if (detailQuery.data) {
      void queryClient.invalidateQueries({ queryKey: QueryKeys.supportTickets });
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 120);
    }
  }, [detailQuery.data?.messages.length, detailQuery.data, queryClient]);

  const sendMutation = useMutation({
    mutationFn: () => {
      if (!replyText.trim()) {
        throw new Error(
          language === 'ar' ? 'اكتب رسالتك أولاً.' : 'Please type a message first.'
        );
      }
      return SupportApi.sendMessage(ticketId, {
        content: replyText.trim(),
        attachment,
      });
    },
    onSuccess: () => {
      setReplyText('');
      setAttachment(null);
      setSendError(null);
      void queryClient.invalidateQueries({
        queryKey: QueryKeys.supportTicketDetail(ticketId),
      });
      void queryClient.invalidateQueries({ queryKey: QueryKeys.supportTickets });
    },
    onError: (err) => {
      setSendError(translateApiError(err, language));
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
          filename: asset.fileName || `reply_${Date.now()}.jpg`,
          mimeType: asset.mimeType || 'image/jpeg',
        });
      }
    } catch {
      setSendError(
        language === 'ar' ? 'تعذّر فتح المعرض.' : 'Could not open photo library.'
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
  const ticket = detailQuery.data;
  const statusStyle = ticket ? getStatusStyle(ticket.status) : null;

  return (
    <ScreenShell edges={['top', 'bottom']}>
      <KeyboardSafeContainer>
        {/* Crisp Top Bar */}
        <View
          style={[
            styles.header,
            {
              backgroundColor: colors.card,
              borderBottomColor: colors.divider,
              flexDirection: isRTL ? 'row-reverse' : 'row',
            },
          ]}
        >
          <Pressable
            onPress={() => router.back()}
            style={[styles.backBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
          >
            <BackIcon size={19} color={colors.text} />
          </Pressable>
          <View style={{ flex: 1, gap: 2 }}>
            <View style={[styles.inline, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
              <AppText latin weight="bold" size={13} color={colors.verified}>
                {ticket?.ticketNumber || '...'}
              </AppText>
              {ticket && statusStyle ? (
                <View
                  style={[
                    styles.statusPill,
                    { borderColor: statusStyle.border, backgroundColor: statusStyle.bg },
                  ]}
                >
                  <AppText size={10.5} weight="bold" color={statusStyle.color}>
                    {tText(SUPPORT_TICKET_STATUS_LOOKUPS[ticket.status], language)}
                  </AppText>
                </View>
              ) : null}
            </View>
            <AppText weight="bold" size={14.5} color={colors.text} numberOfLines={1}>
              {ticket?.subject || (language === 'ar' ? 'تفاصيل التذكرة' : 'Support Ticket')}
            </AppText>
          </View>
        </View>

        {detailQuery.isLoading ? (
          <View style={styles.centerBox}>
            <ActivityIndicator size="large" color={colors.brand} />
          </View>
        ) : detailQuery.isError || !ticket ? (
          <View style={styles.centerBox}>
            <AlertCircle size={32} color={colors.danger} />
            <AppText size={14} color={colors.text} align="center">
              {translateApiError(detailQuery.error, language)}
            </AppText>
            <GradientButton
              title={language === 'ar' ? 'إعادة المحاولة' : 'Retry'}
              variant="primary"
              size="md"
              icon={<RefreshCw size={15} color="#FFFFFF" />}
              onPress={() => void detailQuery.refetch()}
            />
          </View>
        ) : (
          <>
            {/* Linked Manual Transfer Live Banner */}
            {ticket.manualPaymentRequest ? (
              <View
                style={[
                  styles.transferBanner,
                  {
                    backgroundColor:
                      ticket.manualPaymentRequest.status === 'approved'
                        ? colors.likeSoft
                        : colors.goldSoft,
                    borderColor:
                      ticket.manualPaymentRequest.status === 'approved'
                        ? colors.likeBorder
                        : colors.goldBorder,
                    flexDirection: isRTL ? 'row-reverse' : 'row',
                  },
                ]}
              >
                {ticket.manualPaymentRequest.status === 'approved' ? (
                  <CheckCircle2 size={18} color={colors.like} />
                ) : (
                  <Clock size={18} color={colors.goldDeep} />
                )}
                <View style={{ flex: 1, gap: 2 }}>
                  <AppText
                    weight="bold"
                    size={12.5}
                    color={
                      ticket.manualPaymentRequest.status === 'approved'
                        ? colors.like
                        : colors.goldDeep
                    }
                  >
                    {ticket.manualPaymentRequest.status === 'approved'
                      ? language === 'ar'
                        ? 'تم اعتماد التحويل وتفعيل الباقة لحظياً ✓'
                        : 'Transfer Approved & Plan Activated ✓'
                      : `${tText(ticket.manualPaymentRequest.channel.name, language)} • ${tText(
                          MANUAL_PAYMENT_STATUS_LOOKUPS[ticket.manualPaymentRequest.status],
                          language
                        )}`}
                  </AppText>
                  <AppText latin size={11.5} color={colors.textSecondary}>
                    Ref: {ticket.manualPaymentRequest.referenceNumber} •{' '}
                    {ticket.manualPaymentRequest.amount} {ticket.manualPaymentRequest.currencyCode}
                  </AppText>
                </View>
              </View>
            ) : null}

            {/* Category Sub-bar */}
            <View style={styles.catBar}>
              <AppText size={11.5} color={colors.textMuted}>
                {tText(SUPPORT_TICKET_CATEGORY_LOOKUPS[ticket.category], language)}
              </AppText>
            </View>

            {/* Messages Thread */}
            <ScrollView
              ref={scrollRef}
              style={{ flex: 1 }}
              contentContainerStyle={styles.messagesScroll}
              showsVerticalScrollIndicator={false}
            >
              {ticket.messages.map((msg) => {
                const isMe = msg.senderType === 'user';
                const isSystem = msg.senderType === 'system';

                if (isSystem) {
                  return (
                    <View
                      key={msg.id}
                      style={[
                        styles.systemBubble,
                        { backgroundColor: colors.likeSoft, borderColor: colors.likeBorder },
                      ]}
                    >
                      <AppText size={12.5} color={colors.like} align="center" weight="semibold">
                        {msg.content}
                      </AppText>
                    </View>
                  );
                }

                return (
                  <View
                    key={msg.id}
                    style={[
                      styles.bubbleWrap,
                      isMe
                        ? { alignSelf: isRTL ? 'flex-start' : 'flex-end' }
                        : { alignSelf: isRTL ? 'flex-end' : 'flex-start' },
                    ]}
                  >
                    <View
                      style={[
                        styles.bubble,
                        isMe
                          ? { backgroundColor: colors.brand, borderColor: colors.brand }
                          : { backgroundColor: colors.surface, borderColor: colors.border },
                      ]}
                    >
                      {!isMe ? (
                        <AppText size={11} weight="bold" color={colors.verified}>
                          {msg.senderName || (language === 'ar' ? 'فريق دعم سولا' : 'Sola Support')}
                        </AppText>
                      ) : null}
                      <AppText
                        size={13.5}
                        color={isMe ? '#FFFFFF' : colors.text}
                        lineHeight={21}
                      >
                        {msg.content}
                      </AppText>
                      {msg.attachmentUrl ? (
                        <Image
                          source={{ uri: msg.attachmentUrl }}
                          style={styles.msgImage}
                          contentFit="cover"
                        />
                      ) : null}
                      <AppText
                        latin
                        size={10}
                        color={isMe ? 'rgba(255,255,255,0.78)' : colors.textMuted}
                        style={{ marginTop: 2 }}
                      >
                        {new Date(msg.createdAt).toLocaleTimeString(
                          language === 'ar' ? 'ar-QA' : 'en-US',
                          { hour: '2-digit', minute: '2-digit' }
                        )}
                      </AppText>
                    </View>
                  </View>
                );
              })}
            </ScrollView>

            {/* Composer or Closed Lock Banner */}
            {ticket.status === 'closed' ? (
              <View
                style={[
                  styles.closedBar,
                  {
                    backgroundColor: colors.surface,
                    borderTopColor: colors.border,
                    flexDirection: isRTL ? 'row-reverse' : 'row',
                  },
                ]}
              >
                <Lock size={16} color={colors.textMuted} />
                <AppText size={12.5} color={colors.textSecondary} style={{ flex: 1 }}>
                  {language === 'ar'
                    ? 'تم إغلاق هذه التذكرة. يمكنك فتح تذكرة جديدة في أي وقت إذا احتجت مساعدة إضافية.'
                    : 'This ticket is closed. You can open a new ticket anytime if you need further help.'}
                </AppText>
              </View>
            ) : (
              <View
                style={[
                  styles.composerWrap,
                  { backgroundColor: colors.card, borderTopColor: colors.divider },
                ]}
              >
                {sendError ? (
                  <AppText size={11.5} color={colors.danger} style={{ marginBottom: 6 }}>
                    {sendError}
                  </AppText>
                ) : null}

                {attachment ? (
                  <View
                    style={[
                      styles.pendingAttach,
                      {
                        backgroundColor: colors.surface,
                        borderColor: colors.border,
                        flexDirection: isRTL ? 'row-reverse' : 'row',
                      },
                    ]}
                  >
                    <Image
                      source={{ uri: attachment.uri }}
                      style={styles.pendingThumb}
                      contentFit="cover"
                    />
                    <AppText
                      size={12}
                      color={colors.textSecondary}
                      style={{ flex: 1 }}
                      numberOfLines={1}
                    >
                      {attachment.filename}
                    </AppText>
                    <Pressable
                      onPress={() => setAttachment(null)}
                      style={[styles.removeChip, { backgroundColor: colors.danger }]}
                    >
                      <X size={14} color="#FFFFFF" />
                    </Pressable>
                  </View>
                ) : null}

                <View style={[styles.composerRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                  <Pressable
                    onPress={() => void handlePickAttachment()}
                    style={[
                      styles.iconBtn,
                      { backgroundColor: colors.surface, borderColor: colors.border },
                    ]}
                  >
                    <ImagePlus size={19} color={colors.textSecondary} />
                  </Pressable>
                  <TextInput
                    value={replyText}
                    onChangeText={(t) => {
                      setReplyText(t);
                      setSendError(null);
                    }}
                    placeholder={
                      language === 'ar' ? 'اكتب ردك لفريق سولا...' : 'Write a reply to Sola...'
                    }
                    placeholderTextColor={colors.textMuted}
                    multiline
                    style={[
                      styles.composerInput,
                      {
                        backgroundColor: colors.inputBg,
                        borderColor: colors.borderStrong,
                        color: colors.text,
                        fontFamily: language === 'ar' ? Fonts.ar.regular : Fonts.en.regular,
                        textAlign: isRTL ? 'right' : 'left',
                      },
                    ]}
                  />
                  <Pressable
                    disabled={sendMutation.isPending || !replyText.trim()}
                    onPress={() => sendMutation.mutate()}
                    style={[
                      styles.sendBtn,
                      { backgroundColor: colors.brand },
                      (!replyText.trim() || sendMutation.isPending) && { opacity: 0.45 },
                    ]}
                  >
                    {sendMutation.isPending ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <Send size={17} color="#FFFFFF" />
                    )}
                  </Pressable>
                </View>
              </View>
            )}
          </>
        )}
      </KeyboardSafeContainer>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  header: {
    paddingTop: 12,
    paddingHorizontal: 16,
    paddingBottom: 10,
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
  inline: {
    alignItems: 'center',
    gap: 7,
  },
  statusPill: {
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  centerBox: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
    gap: 14,
  },
  transferBanner: {
    marginHorizontal: 14,
    marginTop: 10,
    padding: 12,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    alignItems: 'center',
    gap: 10,
  },
  catBar: {
    paddingHorizontal: 16,
    paddingVertical: 6,
  },
  messagesScroll: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 10,
  },
  systemBubble: {
    alignSelf: 'center',
    borderWidth: 1,
    borderRadius: RADIUS.lg,
    paddingHorizontal: 14,
    paddingVertical: 9,
    marginVertical: 4,
    maxWidth: '92%',
  },
  bubbleWrap: {
    maxWidth: '84%',
  },
  bubble: {
    borderRadius: RADIUS.lg,
    paddingHorizontal: 13,
    paddingVertical: 10,
    gap: 5,
    borderWidth: 1,
  },
  msgImage: {
    width: 210,
    height: 160,
    borderRadius: RADIUS.md,
    marginTop: 4,
  },
  closedBar: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderTopWidth: 1,
    alignItems: 'center',
    gap: 10,
  },
  composerWrap: {
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: 16,
    borderTopWidth: 1,
  },
  pendingAttach: {
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
    padding: 8,
    borderRadius: RADIUS.md,
    borderWidth: 1,
  },
  pendingThumb: {
    width: 36,
    height: 36,
    borderRadius: 8,
  },
  removeChip: {
    width: 24,
    height: 24,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  composerRow: {
    alignItems: 'flex-end',
    gap: 8,
  },
  iconBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  composerInput: {
    flex: 1,
    minHeight: 42,
    maxHeight: 110,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    paddingHorizontal: 13,
    paddingVertical: 10,
    fontSize: 13.5,
  },
  sendBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
