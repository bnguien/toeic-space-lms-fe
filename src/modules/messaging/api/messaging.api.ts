import { httpClient } from "@/services/http";

/** Wire types of Classroom's /api/v1/messaging (camelCase JSON). Timestamps are UTC ISO strings. */
export type MessagingRole = "Teacher" | "Student";

export type ConversationUser = {
  id: string;
  name: string;
  avatarUrl: string | null;
  role: MessagingRole;
};

export type MessageDto = {
  id: string;
  conversationId: string;
  senderId: string;
  content: string;
  sequence: number;
  createdAt: string;
};

export type ConversationDto = {
  id: string;
  counterpart: ConversationUser;
  lastMessage: MessageDto | null;
  unreadCount: number;
  lastReadAt: string | null;
  counterpartLastReadAt: string | null;
  /** False when the teacher/student relationship ended: history stays readable, sending is refused. */
  canSend: boolean;
  createdAt: string;
  updatedAt: string;
};

export type MessagePage = {
  items: MessageDto[];
  hasMore: boolean;
  nextBefore: number | null;
  counterpartLastReadAt: string | null;
};

export type MessagingContact = {
  id: string;
  name: string;
  avatarUrl: string | null;
  role: MessagingRole;
  classes: string[];
  conversationId: string | null;
};

export type MessagingUnread = { conversations: number; messages: number };

/** Server → client signal of MessagingHub. MessageCreated carries the message. */
export type MessagingChange = {
  eventId: string;
  conversationId: string;
  actorId: string;
  occurredAt: string;
  message: MessageDto | null;
};

export const MESSAGE_PAGE_SIZE = 30;

/** Everything the store needs from the network, so tests can pass a fake. */
export interface MessagingApi {
  conversations(): Promise<ConversationDto[]>;
  start(userId: string): Promise<ConversationDto>;
  conversation(conversationId: string): Promise<ConversationDto>;
  messages(conversationId: string, before?: number | null, limit?: number): Promise<MessagePage>;
  send(conversationId: string, content: string): Promise<MessageDto>;
  read(conversationId: string): Promise<void>;
  contacts(): Promise<MessagingContact[]>;
  unread(): Promise<MessagingUnread>;
}

// Always-on Classroom route (not part of the Posts preview gate): /classroom/api/v1/messaging/**.
const BASE = "/classroom/api/v1/messaging";

export const messagingApi: MessagingApi = {
  conversations: () =>
    httpClient.get<ConversationDto[]>(`${BASE}/conversations`).then((r) => r.data),
  start: (userId) =>
    httpClient.post<ConversationDto>(`${BASE}/conversations`, { userId }).then((r) => r.data),
  conversation: (conversationId) =>
    httpClient
      .get<ConversationDto>(`${BASE}/conversations/${encodeURIComponent(conversationId)}`)
      .then((r) => r.data),
  messages: (conversationId, before, limit = MESSAGE_PAGE_SIZE) =>
    httpClient
      .get<MessagePage>(`${BASE}/conversations/${encodeURIComponent(conversationId)}/messages`, {
        params: before ? { before, limit } : { limit },
      })
      .then((r) => r.data),
  send: (conversationId, content) =>
    httpClient
      .post<MessageDto>(`${BASE}/conversations/${encodeURIComponent(conversationId)}/messages`, {
        content,
      })
      .then((r) => r.data),
  read: (conversationId) =>
    httpClient
      .put(`${BASE}/conversations/${encodeURIComponent(conversationId)}/read`)
      .then(() => undefined),
  contacts: () => httpClient.get<MessagingContact[]>(`${BASE}/contacts`).then((r) => r.data),
  unread: () => httpClient.get<MessagingUnread>(`${BASE}/unread`).then((r) => r.data),
};
