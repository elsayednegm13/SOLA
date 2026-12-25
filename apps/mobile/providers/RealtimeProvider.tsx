import type { ChatStage } from '@sola/shared';
import { useQueryClient } from '@tanstack/react-query';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type {
  ChatMessageReaction,
  ConversationMessagesResponse,
} from '@/services/api/chat.api';
import type { MutualMatchPartnerPreview } from '@/services/api/discovery.api';
import { QueryKeys } from '@/services/query-keys';
import { connectSolaSocket, disconnectSolaSocket } from '@/services/socket';
import { useAuth } from './AuthProvider';

export interface MutualMatchEventPayload {
  conversationId: string;
  stage: ChatStage;
  isSuperLike?: boolean;
  compatibilityScore?: number;
  partnerPreview: MutualMatchPartnerPreview;
}

interface RealtimeContextValue {
  pendingMutualMatch: MutualMatchEventPayload | null;
  setPendingMutualMatch: (payload: MutualMatchEventPayload | null) => void;
  clearPendingMutualMatch: () => void;
}

const RealtimeContext = createContext<RealtimeContextValue>({
  pendingMutualMatch: null,
  setPendingMutualMatch: () => {},
  clearPendingMutualMatch: () => {},
});

export function RealtimeProvider({ children }: { children: React.ReactNode }) {
  const { accessToken, isAuthenticated } = useAuth();
  const queryClient = useQueryClient();
  const [pendingMutualMatch, setPendingMutualMatch] =
    useState<MutualMatchEventPayload | null>(null);

  const clearPendingMutualMatch = useCallback(() => {
    setPendingMutualMatch(null);
  }, []);

  useEffect(() => {
    if (!isAuthenticated || !accessToken) {
      disconnectSolaSocket();
      return;
    }

    const socket = connectSolaSocket(accessToken);

    const onVerificationUpdated = () => {
      void queryClient.invalidateQueries({ queryKey: QueryKeys.me });
      void queryClient.invalidateQueries({ queryKey: QueryKeys.verificationStatus });
    };

    const onPhotoRevealUpdated = () => {
      void queryClient.invalidateQueries({ queryKey: QueryKeys.revealPermissions });
      void queryClient.invalidateQueries({ queryKey: QueryKeys.proposals });
      void queryClient.invalidateQueries({ queryKey: QueryKeys.conversations });
    };

    const onIncomingRequest = () => {
      void queryClient.invalidateQueries({ queryKey: QueryKeys.incomingRequests });
      void queryClient.invalidateQueries({ queryKey: QueryKeys.admirers });
    };

    const onMutualMatch = (payload?: MutualMatchEventPayload) => {
      if (payload?.conversationId && payload?.partnerPreview) {
        setPendingMutualMatch(payload);
      }
      void queryClient.invalidateQueries({ queryKey: QueryKeys.conversations });
      void queryClient.invalidateQueries({ queryKey: QueryKeys.proposals });
      void queryClient.invalidateQueries({ queryKey: QueryKeys.incomingRequests });
      void queryClient.invalidateQueries({ queryKey: QueryKeys.admirers });
      void queryClient.invalidateQueries({ queryKey: QueryKeys.exploreCategories });
    };

    const onIcebreakerRevealed = (payload?: { conversationId?: string }) => {
      void queryClient.invalidateQueries({ queryKey: QueryKeys.conversations });
      if (payload?.conversationId) {
        void queryClient.invalidateQueries({
          queryKey: QueryKeys.conversationIcebreaker(payload.conversationId),
        });
      }
    };

    const onChatUpdate = (payload?: { conversationId?: string }) => {
      void queryClient.invalidateQueries({ queryKey: QueryKeys.conversations });
      if (payload?.conversationId) {
        void queryClient.invalidateQueries({
          queryKey: QueryKeys.conversationMessages(payload.conversationId),
        });
      }
    };

    const onChatMessageRead = (payload?: {
      conversationId?: string;
      readerId?: string;
      readAt?: string;
    }) => {
      void queryClient.invalidateQueries({ queryKey: QueryKeys.conversations });
      if (!payload?.conversationId || !payload.readAt) return;
      const readAt = payload.readAt;
      const readerId = payload.readerId;
      queryClient.setQueryData<ConversationMessagesResponse>(
        QueryKeys.conversationMessages(payload.conversationId),
        (prev) => {
          if (!prev) return prev;
          let changed = false;
          const nextMessages = prev.messages.map((msg) => {
            if (
              msg.senderType === 'user' &&
              msg.senderId &&
              msg.senderId !== readerId &&
              !msg.readAt
            ) {
              changed = true;
              return { ...msg, readAt };
            }
            return msg;
          });
          return changed ? { ...prev, messages: nextMessages } : prev;
        }
      );
    };

    const onChatMessageReaction = (payload?: {
      conversationId?: string;
      messageId?: string;
      reactions?: ChatMessageReaction[];
    }) => {
      if (!payload?.conversationId || !payload.messageId || !Array.isArray(payload.reactions)) {
        return;
      }
      const { conversationId, messageId, reactions } = payload;
      queryClient.setQueryData<ConversationMessagesResponse>(
        QueryKeys.conversationMessages(conversationId),
        (prev) => {
          if (!prev) return prev;
          let changed = false;
          const nextMessages = prev.messages.map((msg) => {
            if (msg.id === messageId) {
              changed = true;
              return { ...msg, reactions };
            }
            return msg;
          });
          return changed ? { ...prev, messages: nextMessages } : prev;
        }
      );
    };

    const onFamilyStepUpdate = (payload?: { conversationId?: string }) => {
      void queryClient.invalidateQueries({ queryKey: QueryKeys.conversations });
      if (payload?.conversationId) {
        void queryClient.invalidateQueries({
          queryKey: QueryKeys.conversationFamilyStep(payload.conversationId),
        });
        void queryClient.invalidateQueries({
          queryKey: QueryKeys.conversationMessages(payload.conversationId),
        });
      }
    };

    const onSubscriptionUpdated = () => {
      void queryClient.invalidateQueries({ queryKey: QueryKeys.me });
      void queryClient.invalidateQueries({ queryKey: QueryKeys.subscription });
      void queryClient.invalidateQueries({ queryKey: QueryKeys.manualTransfers });
      void queryClient.invalidateQueries({ queryKey: QueryKeys.proposals });
      void queryClient.invalidateQueries({ queryKey: QueryKeys.shortlist });
      void queryClient.invalidateQueries({ queryKey: QueryKeys.admirers });
      void queryClient.invalidateQueries({ queryKey: QueryKeys.boostStatus });
    };

    const onSupportUpdate = (payload?: { ticketId?: string }) => {
      void queryClient.invalidateQueries({ queryKey: QueryKeys.supportTickets });
      if (payload?.ticketId) {
        void queryClient.invalidateQueries({
          queryKey: QueryKeys.supportTicketDetail(payload.ticketId),
        });
      }
    };

    socket.on('verification:updated', onVerificationUpdated);
    socket.on('photo:reveal.updated', onPhotoRevealUpdated);
    socket.on('request:incoming', onIncomingRequest);
    socket.on('match:mutual', onMutualMatch);
    socket.on('icebreaker:revealed', onIcebreakerRevealed);
    socket.on('chat:message.new', onChatUpdate);
    socket.on('chat:message.read', onChatMessageRead);
    socket.on('chat:message.reaction', onChatMessageReaction);
    socket.on('chat:image.revealed', onChatUpdate);
    socket.on('chat:closed', onChatUpdate);
    socket.on('safety:screenshot.alert', onChatUpdate);
    socket.on('seriousness:updated', onFamilyStepUpdate);
    socket.on('family_step:unlocked', onFamilyStepUpdate);
    socket.on('subscription:updated', onSubscriptionUpdated);
    socket.on('support:message.new', onSupportUpdate);
    socket.on('support:ticket.updated', onSupportUpdate);

    return () => {
      socket.off('verification:updated', onVerificationUpdated);
      socket.off('photo:reveal.updated', onPhotoRevealUpdated);
      socket.off('request:incoming', onIncomingRequest);
      socket.off('match:mutual', onMutualMatch);
      socket.off('icebreaker:revealed', onIcebreakerRevealed);
      socket.off('chat:message.new', onChatUpdate);
      socket.off('chat:message.read', onChatMessageRead);
      socket.off('chat:message.reaction', onChatMessageReaction);
      socket.off('chat:image.revealed', onChatUpdate);
      socket.off('chat:closed', onChatUpdate);
      socket.off('safety:screenshot.alert', onChatUpdate);
      socket.off('seriousness:updated', onFamilyStepUpdate);
      socket.off('family_step:unlocked', onFamilyStepUpdate);
      socket.off('subscription:updated', onSubscriptionUpdated);
      socket.off('support:message.new', onSupportUpdate);
      socket.off('support:ticket.updated', onSupportUpdate);
    };
  }, [accessToken, isAuthenticated, queryClient]);

  const value = useMemo(
    () => ({
      pendingMutualMatch: isAuthenticated ? pendingMutualMatch : null,
      setPendingMutualMatch,
      clearPendingMutualMatch,
    }),
    [isAuthenticated, pendingMutualMatch, clearPendingMutualMatch]
  );

  return <RealtimeContext.Provider value={value}>{children}</RealtimeContext.Provider>;
}

export function useRealtime(): RealtimeContextValue {
  return useContext(RealtimeContext);
}
