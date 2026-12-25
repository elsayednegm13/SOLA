import type { MessageReactionEmoji, ReportReasonCode } from '@sola/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as ImagePicker from 'expo-image-picker';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { ApiError, translateApiError } from '@/services/api-client';
import {
  ChatApi,
  type ChatMessageItem,
  type ChatMessageReaction,
  type ConversationMessagesResponse,
} from '@/services/api/chat.api';
import { PrivacyApi } from '@/services/api/privacy.api';
import { QueryKeys } from '@/services/query-keys';
import { getSolaSocket } from '@/services/socket';

function applyOptimisticReactions(
  current: ChatMessageReaction[] | undefined,
  nextEmoji: MessageReactionEmoji | null
): ChatMessageReaction[] {
  const list = (current ?? []).map((item) => ({ ...item }));

  // Remove user's previous reaction (single reaction per user per message)
  for (let i = list.length - 1; i >= 0; i -= 1) {
    if (list[i].reactedByMe) {
      list[i].count -= 1;
      list[i].reactedByMe = false;
      if (list[i].count <= 0) {
        list.splice(i, 1);
      }
    }
  }

  if (nextEmoji !== null) {
    const existing = list.find((item) => item.emoji === nextEmoji);
    if (existing) {
      existing.count += 1;
      existing.reactedByMe = true;
    } else {
      list.push({ emoji: nextEmoji, count: 1, reactedByMe: true });
    }
  }

  return list;
}

export interface UseChatRoomParams {
  conversationId: string;
  isAuthenticated: boolean;
  myUserId: string;
  language: 'ar' | 'en';
  selfieVerified: boolean;
  showFamilyModal: boolean;
  onRequireSelfie: () => void;
  onSeriousConfirmed?: (newlyUnlocked: boolean) => void;
  onWaliShared?: () => void;
  onRatedSuccess: (alreadyRated?: boolean) => void;
  onReportSuccess: () => void;
  onCloseSuccess: () => void;
  onCloseError?: () => void;
}

export function useChatRoom({
  conversationId,
  isAuthenticated,
  myUserId,
  language,
  selfieVerified,
  showFamilyModal,
  onRequireSelfie,
  onSeriousConfirmed,
  onWaliShared,
  onRatedSuccess,
  onReportSuccess,
  onCloseSuccess,
  onCloseError,
}: UseChatRoomParams) {
  const queryClient = useQueryClient();

  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const partnerTypingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isLocalTypingRef = useRef(false);

  const [filterWarn, setFilterWarn] = useState<string | null>(null);
  const [screenshotBanner, setScreenshotBanner] = useState<string | null>(null);
  const [partnerTyping, setPartnerTyping] = useState(false);
  const [olderMessages, setOlderMessages] = useState<ChatMessageItem[]>([]);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [olderCursor, setOlderCursor] = useState<string | null | undefined>(undefined);
  const [hasMoreOlder, setHasMoreOlder] = useState<boolean | undefined>(undefined);

  useEffect(() => {
    setOlderMessages([]);
    setOlderCursor(undefined);
    setHasMoreOlder(undefined);
    setPartnerTyping(false);
  }, [conversationId]);

  const conversationsQuery = useQuery({
    queryKey: [...QueryKeys.conversations, 'all'],
    queryFn: () => ChatApi.listConversations('all'),
    enabled: isAuthenticated && Boolean(conversationId),
  });

  const messagesQuery = useQuery({
    queryKey: QueryKeys.conversationMessages(conversationId),
    queryFn: () => ChatApi.getMessages(conversationId, { limit: 30 }),
    enabled: isAuthenticated && Boolean(conversationId),
  });

  const convSummary = useMemo(
    () =>
      conversationsQuery.data?.conversations.find(
        (c) => c.conversationId === conversationId
      ) ?? null,
    [conversationsQuery.data, conversationId]
  );

  const stage = messagesQuery.data?.stage ?? convSummary?.stage ?? 'chat';
  const isClosed = stage === 'closed';
  const isSeriousConfirmed = stage === 'serious_confirmed';

  const familyStepQuery = useQuery({
    queryKey: QueryKeys.conversationFamilyStep(conversationId),
    queryFn: () => ChatApi.getFamilyStep(conversationId),
    enabled:
      isAuthenticated && Boolean(conversationId) && showFamilyModal && isSeriousConfirmed,
  });

  const allMessages = useMemo(() => {
    const latest = messagesQuery.data?.messages ?? [];
    if (olderMessages.length === 0) return latest;
    const seen = new Set<string>();
    const combined: ChatMessageItem[] = [];
    for (const m of [...olderMessages, ...latest]) {
      if (!seen.has(m.id)) {
        seen.add(m.id);
        combined.push(m);
      }
    }
    return combined;
  }, [olderMessages, messagesQuery.data?.messages]);

  const effectiveCursor =
    olderCursor !== undefined ? olderCursor : (messagesQuery.data?.nextCursor ?? null);
  const effectiveHasMore =
    hasMoreOlder !== undefined ? hasMoreOlder : Boolean(messagesQuery.data?.hasMore);

  useEffect(() => {
    if (!isAuthenticated || !conversationId) return;

    void ChatApi.markAsRead(conversationId)
      .then(() => {
        void queryClient.invalidateQueries({ queryKey: QueryKeys.conversations });
      })
      .catch(() => {});

    const socket = getSolaSocket();
    if (!socket) return;

    const joinRoom = () => {
      socket.emit('chat:join', { conversationId });
    };

    if (socket.connected) {
      joinRoom();
    }
    socket.on('connect', joinRoom);

    const onTyping = (payload?: {
      conversationId?: string;
      userId?: string;
      isTyping?: boolean;
    }) => {
      if (payload?.conversationId !== conversationId || payload.userId === myUserId) return;
      setPartnerTyping(Boolean(payload.isTyping));
      if (partnerTypingTimeoutRef.current) clearTimeout(partnerTypingTimeoutRef.current);
      if (payload.isTyping) {
        partnerTypingTimeoutRef.current = setTimeout(() => {
          setPartnerTyping(false);
        }, 4000);
      }
    };

    const onScreenshotAlert = (payload?: {
      conversationId?: string;
      message?: { ar?: string; en?: string };
    }) => {
      if (payload?.conversationId !== conversationId) return;
      const msg =
        language === 'ar'
          ? payload.message?.ar ??
            'تنبيه أمان: قام الطرف الآخر بمحاولة التقاط لقطة شاشة داخل المحادثة.'
          : payload.message?.en ??
            'Safety Alert: The other participant attempted to capture a screenshot.';
      setScreenshotBanner(msg);
      void queryClient.invalidateQueries({
        queryKey: QueryKeys.conversationMessages(conversationId),
      });
    };

    const onIncomingMsg = (payload?: {
      conversationId?: string;
      message?: { senderId?: string | null };
    }) => {
      if (payload?.conversationId !== conversationId) return;
      if (payload.message?.senderId && payload.message.senderId !== myUserId) {
        void ChatApi.markAsRead(conversationId).catch(() => {});
      }
    };

    const onMessageReadOlder = (payload?: {
      conversationId?: string;
      readerId?: string;
      readAt?: string;
    }) => {
      if (payload?.conversationId !== conversationId || !payload.readAt) return;
      const readAt = payload.readAt;
      const readerId = payload.readerId;
      setOlderMessages((prev) => {
        if (prev.length === 0) return prev;
        let changed = false;
        const next = prev.map((m) => {
          if (m.senderType === 'user' && m.senderId && m.senderId !== readerId && !m.readAt) {
            changed = true;
            return { ...m, readAt };
          }
          return m;
        });
        return changed ? next : prev;
      });
    };

    const onMessageReactionOlder = (payload?: {
      conversationId?: string;
      messageId?: string;
      reactions?: ChatMessageReaction[];
    }) => {
      if (
        payload?.conversationId !== conversationId ||
        !payload.messageId ||
        !Array.isArray(payload.reactions)
      ) {
        return;
      }
      const { messageId, reactions } = payload;
      setOlderMessages((prev) => {
        if (prev.length === 0) return prev;
        let changed = false;
        const next = prev.map((m) => {
          if (m.id === messageId) {
            changed = true;
            return { ...m, reactions };
          }
          return m;
        });
        return changed ? next : prev;
      });
    };

    socket.on('chat:typing', onTyping);
    socket.on('safety:screenshot.alert', onScreenshotAlert);
    socket.on('chat:message.new', onIncomingMsg);
    socket.on('chat:message.read', onMessageReadOlder);
    socket.on('chat:message.reaction', onMessageReactionOlder);

    return () => {
      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current);
        typingTimeoutRef.current = null;
      }
      if (partnerTypingTimeoutRef.current) {
        clearTimeout(partnerTypingTimeoutRef.current);
        partnerTypingTimeoutRef.current = null;
      }
      if (isLocalTypingRef.current) {
        socket.emit('chat:typing', { conversationId, isTyping: false });
        isLocalTypingRef.current = false;
      }
      socket.emit('chat:leave', { conversationId });
      socket.off('connect', joinRoom);
      socket.off('chat:typing', onTyping);
      socket.off('safety:screenshot.alert', onScreenshotAlert);
      socket.off('chat:message.new', onIncomingMsg);
      socket.off('chat:message.read', onMessageReadOlder);
      socket.off('chat:message.reaction', onMessageReactionOlder);
    };
  }, [isAuthenticated, conversationId, myUserId, language, queryClient]);

  const emitTypingState = useCallback(
    (typing: boolean) => {
      const socket = getSolaSocket();
      if (!socket || !socket.connected || !conversationId || isClosed) return;
      if (isLocalTypingRef.current !== typing) {
        socket.emit('chat:typing', { conversationId, isTyping: typing });
        isLocalTypingRef.current = typing;
      }
    },
    [conversationId, isClosed]
  );

  const notifyDraftTyping = useCallback(
    (value: string) => {
      if (value.trim().length > 0) {
        emitTypingState(true);
        if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
        typingTimeoutRef.current = setTimeout(() => {
          emitTypingState(false);
        }, 2200);
      } else {
        emitTypingState(false);
      }
    },
    [emitTypingState]
  );

  const loadOlderMessages = useCallback(async () => {
    if (!effectiveCursor || loadingOlder) return;
    setLoadingOlder(true);
    try {
      const olderPage = await ChatApi.getMessages(conversationId, {
        cursor: effectiveCursor,
        limit: 30,
      });
      setOlderMessages((prev) => [...olderPage.messages, ...prev]);
      setOlderCursor(olderPage.nextCursor);
      setHasMoreOlder(olderPage.hasMore);
    } catch (err) {
      setFilterWarn(translateApiError(err, language));
    } finally {
      setLoadingOlder(false);
    }
  }, [conversationId, effectiveCursor, language, loadingOlder]);

  const sendMessageMutation = useMutation({
    mutationFn: ({ text, isDaily }: { text: string; isDaily: boolean }) =>
      ChatApi.sendMessage(conversationId, text, isDaily),
    onSuccess: () => {
      setFilterWarn(null);
      emitTypingState(false);
      void queryClient.invalidateQueries({
        queryKey: QueryKeys.conversationMessages(conversationId),
      });
      void queryClient.invalidateQueries({ queryKey: QueryKeys.conversations });
    },
    onError: (err) => {
      if (err instanceof ApiError && err.code === 'SELFIE_VERIFICATION_REQUIRED') {
        onRequireSelfie();
        return;
      }
      setFilterWarn(translateApiError(err, language));
    },
  });

  const sendImageMutation = useMutation({
    mutationFn: ({ uri, mimeType }: { uri: string; mimeType?: string }) =>
      ChatApi.sendImageMessage(conversationId, uri, mimeType),
    onSuccess: () => {
      setFilterWarn(null);
      void queryClient.invalidateQueries({
        queryKey: QueryKeys.conversationMessages(conversationId),
      });
      void queryClient.invalidateQueries({ queryKey: QueryKeys.conversations });
    },
    onError: (err) => {
      if (err instanceof ApiError && err.code === 'SELFIE_VERIFICATION_REQUIRED') {
        onRequireSelfie();
        return;
      }
      setFilterWarn(translateApiError(err, language));
    },
  });

  const revealImageMutation = useMutation({
    mutationFn: (messageId: string) => ChatApi.revealImage(conversationId, messageId),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: QueryKeys.conversationMessages(conversationId),
      });
    },
    onError: (err) => {
      setFilterWarn(translateApiError(err, language));
    },
  });

  const reactToMessageMutation = useMutation({
    mutationFn: ({
      messageId,
      emoji,
    }: {
      messageId: string;
      emoji: MessageReactionEmoji | null;
    }) => ChatApi.reactToMessage(conversationId, messageId, emoji),
    onMutate: async ({ messageId, emoji }) => {
      const qKey = QueryKeys.conversationMessages(conversationId);
      const prevCache = queryClient.getQueryData<ConversationMessagesResponse>(qKey);
      let prevOlderSnapshot: ChatMessageItem[] | null = null;

      if (prevCache) {
        queryClient.setQueryData<ConversationMessagesResponse>(qKey, {
          ...prevCache,
          messages: prevCache.messages.map((m) =>
            m.id === messageId
              ? { ...m, reactions: applyOptimisticReactions(m.reactions, emoji) }
              : m
          ),
        });
      }

      setOlderMessages((prev) => {
        if (!prev.some((m) => m.id === messageId)) return prev;
        prevOlderSnapshot = prev;
        return prev.map((m) =>
          m.id === messageId
            ? { ...m, reactions: applyOptimisticReactions(m.reactions, emoji) }
            : m
        );
      });

      return { prevCache, prevOlderSnapshot };
    },
    onSuccess: (res) => {
      const qKey = QueryKeys.conversationMessages(conversationId);
      queryClient.setQueryData<ConversationMessagesResponse>(qKey, (prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          messages: prev.messages.map((m) =>
            m.id === res.messageId ? { ...m, reactions: res.reactions } : m
          ),
        };
      });
      setOlderMessages((prev) =>
        prev.some((m) => m.id === res.messageId)
          ? prev.map((m) => (m.id === res.messageId ? { ...m, reactions: res.reactions } : m))
          : prev
      );
    },
    onError: (err, _vars, ctx) => {
      if (ctx?.prevCache) {
        queryClient.setQueryData(QueryKeys.conversationMessages(conversationId), ctx.prevCache);
      }
      if (ctx?.prevOlderSnapshot) {
        setOlderMessages(ctx.prevOlderSnapshot);
      }
      setFilterWarn(translateApiError(err, language));
    },
  });

  const confirmSeriousMutation = useMutation({
    mutationFn: () => ChatApi.confirmSeriousness(conversationId),
    onSuccess: (res) => {
      setFilterWarn(null);
      onSeriousConfirmed?.(Boolean(res.familyStepUnlocked || res.newlyUnlocked));
      void queryClient.invalidateQueries({ queryKey: QueryKeys.conversations });
      void queryClient.invalidateQueries({
        queryKey: QueryKeys.conversationMessages(conversationId),
      });
      void queryClient.invalidateQueries({
        queryKey: QueryKeys.conversationFamilyStep(conversationId),
      });
    },
    onError: (err) => {
      if (err instanceof ApiError && err.code === 'SELFIE_VERIFICATION_REQUIRED') {
        onRequireSelfie();
        return;
      }
      setFilterWarn(translateApiError(err, language));
    },
  });

  const shareWaliMutation = useMutation({
    mutationFn: () => ChatApi.shareWaliContact(conversationId),
    onSuccess: () => {
      onWaliShared?.();
      void queryClient.invalidateQueries({
        queryKey: QueryKeys.conversationFamilyStep(conversationId),
      });
      void queryClient.invalidateQueries({ queryKey: QueryKeys.conversations });
      void queryClient.invalidateQueries({
        queryKey: QueryKeys.conversationMessages(conversationId),
      });
    },
    onError: (err) => {
      setFilterWarn(translateApiError(err, language));
    },
  });

  const rateBehaviorMutation = useMutation({
    mutationFn: (stars: number) => ChatApi.submitBehaviorRating(conversationId, stars),
    onSuccess: () => {
      onRatedSuccess(false);
    },
    onError: (err) => {
      if (err instanceof ApiError && err.code === 'ALREADY_RATED') {
        onRatedSuccess(true);
        return;
      }
      setFilterWarn(translateApiError(err, language));
    },
  });

  const blockReportMutation = useMutation({
    mutationFn: ({
      targetUserId,
      reasonCode,
      details,
    }: {
      targetUserId: string;
      reasonCode: ReportReasonCode;
      details?: string;
    }) =>
      PrivacyApi.blockUser({
        targetUserId,
        reasonCode,
        details,
        conversationId,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: QueryKeys.conversations });
      void queryClient.invalidateQueries({ queryKey: QueryKeys.proposals });
      void queryClient.invalidateQueries({ queryKey: QueryKeys.blockedUsers });
      onReportSuccess();
    },
    onError: (err) => {
      setFilterWarn(translateApiError(err, language));
    },
  });

  const closeConversationMutation = useMutation({
    mutationFn: () => ChatApi.closeConversation(conversationId),
    onSuccess: () => {
      onCloseSuccess();
      void queryClient.invalidateQueries({ queryKey: QueryKeys.conversations });
      void queryClient.invalidateQueries({
        queryKey: QueryKeys.conversationMessages(conversationId),
      });
    },
    onError: (err) => {
      onCloseError?.();
      setFilterWarn(translateApiError(err, language));
    },
  });

  const pickAndSendBlurredPhoto = useCallback(async () => {
    if (isClosed) return;
    if (!selfieVerified) {
      onRequireSelfie();
      return;
    }
    try {
      if (Platform.OS !== 'web') {
        const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!perm.granted) return;
      }
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 0.78,
      });
      if (!res.canceled && res.assets?.[0]?.uri) {
        const asset = res.assets[0];
        sendImageMutation.mutate({
          uri: asset.uri,
          mimeType: asset.mimeType ?? 'image/jpeg',
        });
      }
    } catch {
      // picker cancelled
    }
  }, [isClosed, onRequireSelfie, selfieVerified, sendImageMutation]);

  return {
    messagesQuery,
    familyStepQuery,
    convSummary,
    stage,
    isClosed,
    isSeriousConfirmed,
    allMessages,
    effectiveCursor,
    effectiveHasMore,
    loadingOlder,
    loadOlderMessages,
    partnerTyping,
    filterWarn,
    setFilterWarn,
    screenshotBanner,
    setScreenshotBanner,
    notifyDraftTyping,
    pickAndSendBlurredPhoto,
    sendMessageMutation,
    sendImageMutation,
    revealImageMutation,
    reactToMessageMutation,
    confirmSeriousMutation,
    shareWaliMutation,
    rateBehaviorMutation,
    blockReportMutation,
    closeConversationMutation,
  };
}
