import type {
  BillingCycle,
  ManualPaymentStatus,
  PlanTier,
  SupportTicketCategory,
  SupportTicketPriority,
  SupportTicketStatus,
} from '@sola/shared';
import { apiRequest, appendFileToFormData } from '../api-client';

export interface SupportTicketSummaryItem {
  id: string;
  ticketNumber: string;
  category: SupportTicketCategory;
  priority: SupportTicketPriority;
  status: SupportTicketStatus;
  subject: string;
  unreadByUser: number;
  messageCount: number;
  lastMessage: {
    content: string;
    senderType: 'user' | 'admin' | 'system';
    createdAt: string;
  } | null;
  manualPaymentRequest: {
    id: string;
    status: ManualPaymentStatus;
    tier: PlanTier;
    billingCycle: BillingCycle;
    amount: number;
    currencyCode: string;
    referenceNumber: string;
  } | null;
  lastMessageAt: string;
  closedAt: string | null;
  createdAt: string;
}

export interface SupportMessageDto {
  id: string;
  senderType: 'user' | 'admin' | 'system';
  senderName: string | null;
  content: string;
  attachmentUrl: string | null;
  createdAt: string;
}

export interface SupportTicketDetailResponse {
  id: string;
  ticketNumber: string;
  category: SupportTicketCategory;
  priority: SupportTicketPriority;
  status: SupportTicketStatus;
  subject: string;
  unreadByUser: number;
  lastMessageAt: string;
  closedAt: string | null;
  createdAt: string;
  manualPaymentRequest: {
    id: string;
    status: ManualPaymentStatus;
    tier: PlanTier;
    billingCycle: BillingCycle;
    amount: number;
    currencyCode: string;
    referenceNumber: string;
    reviewNote: string | null;
    channel: {
      code: string;
      name: { ar: string; en: string };
    };
    receiptUrl: string | null;
  } | null;
  messages: SupportMessageDto[];
}

export interface CreateSupportTicketResponse {
  id: string;
  ticketNumber: string;
  category: SupportTicketCategory;
  priority: SupportTicketPriority;
  status: SupportTicketStatus;
  subject: string;
  manualPaymentRequestId: string | null;
  unreadByUser: number;
  lastMessageAt: string;
  createdAt: string;
  firstMessage: {
    id: string;
    senderType: 'user';
    content: string;
    attachmentUrl: string | null;
    createdAt: string;
  };
}

export interface SendSupportMessageResponse {
  id: string;
  ticketId: string;
  ticketStatus: SupportTicketStatus;
  senderType: 'user';
  content: string;
  attachmentUrl: string | null;
  createdAt: string;
}

export const SupportApi = {
  async createTicket(payload: {
    category: SupportTicketCategory;
    subject: string;
    message: string;
    priority?: SupportTicketPriority;
    manualPaymentRequestId?: string;
    attachment?: { uri: string; filename?: string; mimeType?: string } | null;
  }): Promise<CreateSupportTicketResponse> {
    if (payload.attachment?.uri) {
      const formData = new FormData();
      formData.append('category', payload.category);
      formData.append('subject', payload.subject.trim());
      formData.append('message', payload.message.trim());
      if (payload.priority) formData.append('priority', payload.priority);
      if (payload.manualPaymentRequestId) {
        formData.append('manualPaymentRequestId', payload.manualPaymentRequestId);
      }
      await appendFileToFormData(
        formData,
        'attachment',
        payload.attachment.uri,
        payload.attachment.filename || 'support_attachment.jpg',
        payload.attachment.mimeType || 'image/jpeg'
      );
      return apiRequest<CreateSupportTicketResponse>('/support/tickets', {
        method: 'POST',
        formData,
      });
    }

    return apiRequest<CreateSupportTicketResponse>('/support/tickets', {
      method: 'POST',
      json: {
        category: payload.category,
        subject: payload.subject.trim(),
        message: payload.message.trim(),
        ...(payload.priority ? { priority: payload.priority } : {}),
        ...(payload.manualPaymentRequestId
          ? { manualPaymentRequestId: payload.manualPaymentRequestId }
          : {}),
      },
    });
  },

  listMyTickets(): Promise<{ tickets: SupportTicketSummaryItem[] }> {
    return apiRequest<{ tickets: SupportTicketSummaryItem[] }>('/support/tickets');
  },

  getTicket(ticketId: string): Promise<SupportTicketDetailResponse> {
    return apiRequest<SupportTicketDetailResponse>(`/support/tickets/${ticketId}`);
  },

  async sendMessage(
    ticketId: string,
    payload: {
      content: string;
      attachment?: { uri: string; filename?: string; mimeType?: string } | null;
    }
  ): Promise<SendSupportMessageResponse> {
    if (payload.attachment?.uri) {
      const formData = new FormData();
      formData.append('content', payload.content.trim());
      await appendFileToFormData(
        formData,
        'attachment',
        payload.attachment.uri,
        payload.attachment.filename || 'reply_attachment.jpg',
        payload.attachment.mimeType || 'image/jpeg'
      );
      return apiRequest<SendSupportMessageResponse>(`/support/tickets/${ticketId}/messages`, {
        method: 'POST',
        formData,
      });
    }

    return apiRequest<SendSupportMessageResponse>(`/support/tickets/${ticketId}/messages`, {
      method: 'POST',
      json: { content: payload.content.trim() },
    });
  },
};
