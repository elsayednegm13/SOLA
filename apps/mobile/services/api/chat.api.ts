import type { ChatStage, CityCode, MessageReactionEmoji } from '@sola/shared';
import { apiRequest, appendFileToFormData } from '../api-client';
import type { UserPhotoItem } from './media.api';

export interface ChatMessageReaction {
  emoji: MessageReactionEmoji;
  count: number;
  reactedByMe: boolean;
}

export interface ChatMessageItem {
  id: string;
  conversationId: string;
  senderId: string | null;
  senderType: 'user' | 'system';
  content: string | null;
  isDailyAnswer: boolean;
  hasMedia: boolean;
  mediaRevealed: boolean;
  mediaBlurredUrl: string | null;
  mediaOriginalUrl: string | null;
  readAt: string | null;
  reactions?: ChatMessageReaction[];
  createdAt: string;
}

export interface SetMessageReactionResponse {
  conversationId: string;
  messageId: string;
  emoji: MessageReactionEmoji | null;
  reactions: ChatMessageReaction[];
}

export interface ConversationPartnerSummary {
  userId: string;
  firstName: string | null;
  age: number | null;
  cityCode: CityCode | null;
  selfieVerified: boolean;
  idVerified: boolean;
  seriousnessScore: number;
  isOnlineNow?: boolean;
  recentlyActive?: boolean;
  isBoosted?: boolean;
  isBlurred: boolean;
  photos: UserPhotoItem[];
}

export interface ConversationSummaryItem {
  conversationId: string;
  stage: ChatStage;
  lastMessage: ChatMessageItem | null;
  unreadCount: number;
  waliModeActive: boolean;
  dailyQuestionPending: boolean;
  mySeriousConfirmed: boolean;
  theirSeriousConfirmed: boolean;
  familyStepUnlocked: boolean;
  waliContactShared: boolean;
  lastMessageAt: string | null;
  createdAt: string;
  partner: ConversationPartnerSummary;
}

export interface ConversationsListResponse {
  conversations: ConversationSummaryItem[];
}

export interface DailyQuestionState {
  id: string;
  code: string;
  index: number;
  category: { ar: string; en: string };
  text: { ar: string; en: string };
  myAnswered: boolean;
  partnerAnswered: boolean;
}

export interface ConversationMessagesResponse {
  conversationId: string;
  stage: ChatStage;
  dailyQuestion: DailyQuestionState | null;
  nextCursor: string | null;
  hasMore: boolean;
  messages: ChatMessageItem[];
}

export interface ConfirmSeriousnessResponse {
  conversationId: string;
  stage: ChatStage;
  maleSeriousConfirmed: boolean;
  femaleSeriousConfirmed: boolean;
  seriousConfirmedAt: string | null;
  familyStepUnlocked: boolean;
  familyStepUnlockedAt: string | null;
  newlyUnlocked: boolean;
}

export interface FamilyStepResponse {
  conversationId: string;
  stage: ChatStage;
  familyStepUnlocked: boolean;
  familyStepUnlockedAt: string | null;
  waliModeEnabled: boolean;
  waliConfigured?: boolean;
  waliContactShared: boolean;
  waliContactSharedAt: string | null;
  waliContact: { name: string | null; phone: string } | null;
  waliPreview?: { name: string | null; phone: string } | null;
}

export const ChatApi = {
  listConversations(
    filter: 'all' | 'icebreaker' | 'chat' | 'serious' = 'all'
  ): Promise<ConversationsListResponse> {
    return apiRequest<ConversationsListResponse>(`/conversations?filter=${filter}`);
  },

  getMessages(
    conversationId: string,
    params?: { cursor?: string; limit?: number }
  ): Promise<ConversationMessagesResponse> {
    const qs = new URLSearchParams();
    if (params?.cursor) qs.set('cursor', params.cursor);
    if (params?.limit) qs.set('limit', String(params.limit));
    const q = qs.toString();
    return apiRequest<ConversationMessagesResponse>(
      `/conversations/${conversationId}/messages${q ? `?${q}` : ''}`
    );
  },

  sendMessage(
    conversationId: string,
    text: string,
    isDailyAnswer = false
  ): Promise<{ message: ChatMessageItem; dailyQuestionRotated: boolean }> {
    return apiRequest(`/conversations/${conversationId}/messages`, {
      method: 'POST',
      json: { text, isDailyAnswer },
    });
  },

  async sendImageMessage(
    conversationId: string,
    uri: string,
    mimeType = 'image/jpeg'
  ): Promise<{ message: ChatMessageItem }> {
    const formData = new FormData();
    const ext = mimeType.includes('png') ? 'png' : mimeType.includes('webp') ? 'webp' : 'jpg';
    await appendFileToFormData(formData, 'image', uri, `chat_${Date.now()}.${ext}`, mimeType);
    return apiRequest(`/conversations/${conversationId}/messages/image`, {
      method: 'POST',
      formData,
    });
  },

  revealImage(
    conversationId: string,
    messageId: string
  ): Promise<{
    conversationId: string;
    messageId: string;
    revealedBy: string;
    mediaRevealed: boolean;
    mediaBlurredUrl: string | null;
    mediaOriginalUrl: string;
  }> {
    return apiRequest(`/conversations/${conversationId}/messages/${messageId}/reveal`, {
      method: 'POST',
    });
  },

  reactToMessage(
    conversationId: string,
    messageId: string,
    emoji: MessageReactionEmoji | null
  ): Promise<SetMessageReactionResponse> {
    return apiRequest<SetMessageReactionResponse>(
      `/conversations/${conversationId}/messages/${messageId}/reaction`,
      {
        method: 'PUT',
        json: { emoji },
      }
    );
  },

  markAsRead(conversationId: string): Promise<{
    conversationId: string;
    readerId: string;
    readAt: string;
    updatedCount: number;
  }> {
    return apiRequest(`/conversations/${conversationId}/read`, { method: 'POST' });
  },

  closeConversation(conversationId: string): Promise<{
    conversationId: string;
    stage: ChatStage;
    closedBy?: string;
    closedAt?: string;
    alreadyClosed?: boolean;
  }> {
    return apiRequest(`/conversations/${conversationId}/close`, { method: 'POST' });
  },

  confirmSeriousness(conversationId: string): Promise<ConfirmSeriousnessResponse> {
    return apiRequest<ConfirmSeriousnessResponse>(
      `/conversations/${conversationId}/seriousness/confirm`,
      { method: 'POST' }
    );
  },

  shareWaliContact(conversationId: string): Promise<{
    conversationId: string;
    waliContactShared: boolean;
    waliContactSharedAt: string;
  }> {
    return apiRequest(`/conversations/${conversationId}/wali-contact/share`, { method: 'POST' });
  },

  getFamilyStep(conversationId: string): Promise<FamilyStepResponse> {
    return apiRequest<FamilyStepResponse>(`/conversations/${conversationId}/family-step`);
  },

  submitBehaviorRating(
    conversationId: string,
    stars: number
  ): Promise<{ rated: boolean; conversationId: string }> {
    return apiRequest(`/conversations/${conversationId}/behavior-rating`, {
      method: 'POST',
      json: { stars },
    });
  },

  recordScreenshotEvent(conversationId: string): Promise<{
    recorded: boolean;
    conversationId: string;
    seriousnessScore: number;
    detectedAt: string;
  }> {
    return apiRequest(`/conversations/${conversationId}/screenshot-event`, { method: 'POST' });
  },
};
