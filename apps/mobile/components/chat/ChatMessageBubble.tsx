import type { MessageReactionEmoji } from '@sola/shared';
import { Eye, Lock } from 'lucide-react-native';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/AppText';
import { BlurredPortrait } from '@/components/BlurredPortrait';
import { RADIUS } from '@/constants/theme';
import { useLanguage } from '@/providers/LanguageProvider';
import { useTheme } from '@/providers/ThemeProvider';
import type { ChatMessageItem, ChatMessageReaction } from '@/services/api/chat.api';

export interface ChatMessageBubbleProps {
  message: ChatMessageItem;
  isMe: boolean;
  recipientBubbleBg: string;
  revealingImage: boolean;
  reactions?: ChatMessageReaction[];
  onRevealImage: (messageId: string) => void;
  onLongPress?: (message: ChatMessageItem) => void;
  onToggleReaction?: (message: ChatMessageItem, emoji: MessageReactionEmoji) => void;
}

function formatMessageTime(iso: string, lang: 'ar' | 'en'): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString(lang === 'ar' ? 'ar-QA' : 'en-US', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const ChatMessageBubble = React.memo(function ChatMessageBubble({
  message,
  isMe,
  recipientBubbleBg,
  revealingImage,
  reactions,
  onRevealImage,
  onLongPress,
  onToggleReaction,
}: ChatMessageBubbleProps) {
  const { language, isRTL } = useLanguage();
  const { colors } = useTheme();

  if (message.senderType === 'system') {
    return (
      <View
        style={[
          styles.sysMsg,
          {
            backgroundColor: colors.surface,
            borderColor: colors.border,
            flexDirection: isRTL ? 'row-reverse' : 'row',
          },
        ]}
      >
        <Lock size={11} color={colors.textMuted} />
        <AppText size={11.5} color={colors.textSecondary} align="center" style={{ flex: 1 }}>
          {message.content}
        </AppText>
      </View>
    );
  }

  const imageBlurredForMe = message.hasMedia && !message.mediaRevealed && !isMe;
  const effectiveReactions = reactions ?? message.reactions ?? [];

  return (
    <View
      style={[
        styles.bubbleWrap,
        {
          alignItems: isMe
            ? isRTL
              ? 'flex-start'
              : 'flex-end'
            : isRTL
            ? 'flex-end'
            : 'flex-start',
        },
      ]}
    >
      <Pressable
        delayLongPress={260}
        onLongPress={onLongPress ? () => onLongPress(message) : undefined}
        style={[
          styles.bubble,
          isMe
            ? [
                { backgroundColor: colors.brand },
                isRTL
                  ? { borderBottomLeftRadius: 6, borderBottomRightRadius: 20 }
                  : { borderBottomRightRadius: 6, borderBottomLeftRadius: 20 },
              ]
            : [
                {
                  backgroundColor: recipientBubbleBg,
                  borderWidth: StyleSheet.hairlineWidth,
                  borderColor: colors.border,
                },
                isRTL
                  ? { borderBottomRightRadius: 6, borderBottomLeftRadius: 20 }
                  : { borderBottomLeftRadius: 6, borderBottomRightRadius: 20 },
              ],
        ]}
      >
        {message.isDailyAnswer ? (
          <AppText
            size={10.5}
            weight="bold"
            color={isMe ? '#FEF08A' : colors.goldDeep}
            style={{ marginBottom: 3 }}
          >
            {language === 'ar' ? '★ إجابة سؤال اليوم' : '★ Daily Question Reply'}
          </AppText>
        ) : null}

        {message.hasMedia ? (
          <View style={{ marginBottom: message.content ? 6 : 2, gap: 6 }}>
            <BlurredPortrait
              blurredUrl={message.mediaBlurredUrl}
              originalUrl={message.mediaOriginalUrl}
              isBlurred={imageBlurredForMe}
              compact
              showPrivacyBadge={imageBlurredForMe}
              borderRadius={14}
              style={{ width: 210, height: 160 }}
            />
            {imageBlurredForMe ? (
              <Pressable
                disabled={revealingImage}
                onPress={() => onRevealImage(message.id)}
                style={[
                  styles.unblurBtn,
                  {
                    backgroundColor: colors.brand,
                    flexDirection: isRTL ? 'row-reverse' : 'row',
                  },
                ]}
              >
                <Eye size={13} color="#FFFFFF" />
                <AppText size={11} weight="bold" color="#FFFFFF">
                  {language === 'ar' ? 'إظهار الصورة' : 'Approve & Reveal'}
                </AppText>
              </Pressable>
            ) : isMe && !message.mediaRevealed ? (
              <AppText size={10.5} color="rgba(255,255,255,0.82)">
                {language === 'ar'
                  ? 'تصل مموّهة حتى يوافق المستلم على إظهارها'
                  : 'Delivered blurred until recipient chooses to reveal'}
              </AppText>
            ) : null}
          </View>
        ) : null}

        {message.content ? (
          <AppText size={14.5} color={isMe ? '#FFFFFF' : colors.text} lineHeight={22}>
            {message.content}
          </AppText>
        ) : null}

        <View
          style={[
            styles.metaFooterRow,
            { flexDirection: isRTL ? 'row-reverse' : 'row' },
          ]}
        >
          <AppText
            latin
            size={10}
            color={isMe ? 'rgba(255,255,255,0.78)' : colors.textMuted}
          >
            {formatMessageTime(message.createdAt, language)}
          </AppText>
          {isMe ? (
            <AppText
              latin
              size={10.5}
              weight={message.readAt ? 'bold' : 'medium'}
              color={message.readAt ? '#BAE6FD' : 'rgba(255,255,255,0.68)'}
              accessibilityLabel={
                message.readAt
                  ? language === 'ar'
                    ? 'تمت القراءة'
                    : 'Read'
                  : language === 'ar'
                  ? 'تم الإرسال'
                  : 'Sent'
              }
            >
              {message.readAt ? '✓✓' : '✓'}
            </AppText>
          ) : null}
        </View>
      </Pressable>

      {effectiveReactions.length > 0 ? (
        <View
          style={[
            styles.reactionsRow,
            { flexDirection: isRTL ? 'row-reverse' : 'row' },
          ]}
        >
          {effectiveReactions.map((r) => (
            <Pressable
              key={r.emoji}
              disabled={!onToggleReaction}
              onPress={
                onToggleReaction ? () => onToggleReaction(message, r.emoji) : undefined
              }
              style={[
                styles.reactionPill,
                {
                  backgroundColor: r.reactedByMe ? colors.brandSoft : colors.card,
                  borderColor: r.reactedByMe ? colors.brandBorder : colors.border,
                },
              ]}
            >
              <AppText size={12}>{r.emoji}</AppText>
              {r.count > 1 ? (
                <AppText
                  latin
                  size={10}
                  weight="bold"
                  color={r.reactedByMe ? colors.brand : colors.textSecondary}
                >
                  {r.count}
                </AppText>
              ) : null}
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  sysMsg: {
    alignSelf: 'center',
    alignItems: 'center',
    gap: 6,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    paddingHorizontal: 13,
    paddingVertical: 7,
    maxWidth: '92%',
  },
  bubbleWrap: {
    width: '100%',
  },
  bubble: {
    maxWidth: '82%',
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  unblurBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: RADIUS.pill,
    paddingVertical: 7,
    paddingHorizontal: 12,
  },
  metaFooterRow: {
    alignItems: 'center',
    gap: 5,
    marginTop: 4,
  },
  reactionsRow: {
    gap: 4,
    marginTop: -6,
    marginHorizontal: 8,
  },
  reactionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
});
