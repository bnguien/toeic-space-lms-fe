/**
 * Pure messaging rules (no network, no React): the store and the tests call these directly.
 *
 * Client invariants (ported from StudyChill's chatState):
 *  - Confirmed messages are ordered by their server `sequence`, never by arrival. Optimistic messages (no sequence)
 *    stay at the end in sending order.
 *  - One bubble per message: the REST acknowledgement and the realtime echo may arrive in any order; both carry the
 *    server id, so merging by id never duplicates.
 */
import type {
  ConversationDto,
  MessageDto,
  MessagingChange,
  MessagingRole,
} from "../api/messaging.api";

export const MESSAGE_MAX_LENGTH = 2000;
/** Two bubbles of one sender join a group when sent on the same day within this gap. */
export const GROUP_GAP_MS = 25 * 60 * 1000;

export type MessageStatus = "sending" | "sent" | "failed";

export type ViewMessage = {
  /** Server id, or `local:*` while sending. */
  id: string;
  sequence: number | null;
  senderId: string;
  mine: boolean;
  content: string;
  createdAt: string;
  status: MessageStatus;
};

export type Room = {
  messages: ViewMessage[];
  hasMore: boolean;
  nextBefore: number | null;
  loaded: boolean;
  loadingOlder: boolean;
  error: string | null;
  counterpartLastReadAt: string | null;
};

export const emptyRoom = (): Room => ({
  messages: [],
  hasMore: false,
  nextBefore: null,
  loaded: false,
  loadingOlder: false,
  error: null,
  counterpartLastReadAt: null,
});

// ── Drafts ──────────────────────────────────────────────────────────────────────────────────────

export type DraftProblem = "empty" | "too_long" | null;

/** Mirrors the Backend: trimmed, not empty, at most 2000 characters. */
export function draftProblem(text: string): DraftProblem {
  const value = text.trim();
  if (!value) return "empty";
  if (value.length > MESSAGE_MAX_LENGTH) return "too_long";
  return null;
}

// ── Messages ────────────────────────────────────────────────────────────────────────────────────

export function toView(dto: MessageDto, meId: string | null): ViewMessage {
  return {
    id: dto.id,
    sequence: dto.sequence,
    senderId: dto.senderId,
    mine: meId != null && dto.senderId.toLowerCase() === meId.toLowerCase(),
    content: dto.content,
    createdAt: dto.createdAt,
    status: "sent",
  };
}

let localCounter = 0;
export function optimistic(content: string, meId: string, now = new Date()): ViewMessage {
  localCounter += 1;
  return {
    id: `local:${now.getTime()}:${localCounter}`,
    sequence: null,
    senderId: meId,
    mine: true,
    content: content.trim(),
    createdAt: now.toISOString(),
    status: "sending",
  };
}

const confirmed = (m: ViewMessage) => typeof m.sequence === "number";

/** Merges messages (in any order, with duplicates) into a list: unique by id, by sequence, pending last. */
export function mergeMessages(list: ViewMessage[], incoming: ViewMessage[]): ViewMessage[] {
  const byId = new Map<string, ViewMessage>();
  for (const message of [...list, ...incoming]) {
    const previous = byId.get(message.id);
    // A confirmed copy always wins over a pending one with the same id.
    byId.set(
      message.id,
      previous && confirmed(previous) && !confirmed(message) ? previous : message,
    );
  }
  const all = [...byId.values()];
  const sent = all.filter(confirmed).sort((a, b) => a.sequence! - b.sequence!);
  const pending = all.filter((m) => !confirmed(m));
  return [...sent, ...pending];
}

/** Replaces an optimistic bubble with the server's message (which a realtime echo may have added already). */
export function reconcile(
  list: ViewMessage[],
  localId: string,
  message: ViewMessage,
): ViewMessage[] {
  return mergeMessages(
    list.filter((m) => m.id !== localId),
    [message],
  );
}

export function setStatus(list: ViewMessage[], id: string, status: MessageStatus): ViewMessage[] {
  return list.map((m) => (m.id === id ? { ...m, status } : m));
}

/** Applies a page of older (or the newest) messages from REST. */
export function applyPage(
  room: Room,
  page: {
    items: MessageDto[];
    hasMore: boolean;
    nextBefore: number | null;
    counterpartLastReadAt: string | null;
  },
  meId: string | null,
  older: boolean,
): Room {
  const messages = mergeMessages(
    room.messages,
    page.items.map((m) => toView(m, meId)),
  );
  return {
    ...room,
    messages,
    // The newest page must not reset how far back the user already scrolled.
    hasMore: older || !room.loaded ? page.hasMore : room.hasMore,
    nextBefore: older || !room.loaded ? page.nextBefore : room.nextBefore,
    loaded: true,
    loadingOlder: false,
    error: null,
    counterpartLastReadAt: latest(room.counterpartLastReadAt, page.counterpartLastReadAt),
  };
}

export function latest(a: string | null, b: string | null): string | null {
  if (!a) return b;
  if (!b) return a;
  return Date.parse(a) >= Date.parse(b) ? a : b;
}

/** Id of my newest message the other participant has read ("Đã xem"). */
export function seenMessageId(
  messages: ViewMessage[],
  counterpartLastReadAt: string | null,
): string | null {
  if (!counterpartLastReadAt) return null;
  const readAt = Date.parse(counterpartLastReadAt);
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const m = messages[i];
    if (m.mine && m.status === "sent" && Date.parse(m.createdAt) <= readAt) return m.id;
  }
  return null;
}

// ── Thread layout ───────────────────────────────────────────────────────────────────────────────

export function sameDay(a: string, b: string) {
  return new Date(a).toDateString() === new Date(b).toDateString();
}

export function canGroup(previous: ViewMessage | undefined, message: ViewMessage) {
  if (!previous || previous.senderId.toLowerCase() !== message.senderId.toLowerCase()) return false;
  const gap = Date.parse(message.createdAt) - Date.parse(previous.createdAt);
  return sameDay(previous.createdAt, message.createdAt) && gap >= 0 && gap <= GROUP_GAP_MS;
}

export type ThreadItem =
  | { kind: "day"; key: string; label: string }
  | { kind: "group"; key: string; mine: boolean; senderId: string; messages: ViewMessage[] };

/** Day separators and bubbles grouped by sender (consecutive, same day, short gap). */
export function threadItems(messages: ViewMessage[], now = new Date()): ThreadItem[] {
  const items: ThreadItem[] = [];
  let group: Extract<ThreadItem, { kind: "group" }> | null = null;
  messages.forEach((message, index) => {
    const previous = messages[index - 1];
    if (!previous || !sameDay(previous.createdAt, message.createdAt)) {
      items.push({
        kind: "day",
        key: `day:${message.id}`,
        label: dayLabel(message.createdAt, now),
      });
      group = null;
    }
    if (group && canGroup(previous, message)) group.messages.push(message);
    else {
      group = {
        kind: "group",
        key: `group:${message.id}`,
        mine: message.mine,
        senderId: message.senderId,
        messages: [message],
      };
      items.push(group);
    }
  });
  return items;
}

const pad = (n: number) => String(n).padStart(2, "0");

export function dayLabel(timestamp: string, now = new Date()) {
  const date = new Date(timestamp);
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (sameDay(timestamp, now.toISOString())) return "Hôm nay";
  if (sameDay(timestamp, yesterday.toISOString())) return "Hôm qua";
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()}`;
}

export function timeLabel(timestamp: string) {
  const date = new Date(timestamp);
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

const WEEKDAYS = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];

/** Compact time of the inbox: 14:05, Hôm qua, T3 (this week), 08/12 or 08/12/2025. */
export function listTimeLabel(timestamp: string, now = new Date()) {
  const date = new Date(timestamp);
  if (sameDay(timestamp, now.toISOString())) return timeLabel(timestamp);
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const days = Math.ceil((startOfToday - date.getTime()) / 86_400_000);
  if (days <= 1) return "Hôm qua";
  if (days < 7) return WEEKDAYS[date.getDay()];
  const short = `${pad(date.getDate())}/${pad(date.getMonth() + 1)}`;
  return date.getFullYear() === now.getFullYear() ? short : `${short}/${date.getFullYear()}`;
}

// ── Inbox ───────────────────────────────────────────────────────────────────────────────────────

export const roleLabel = (role: MessagingRole) => (role === "Teacher" ? "Giáo viên" : "Học viên");

/** The Backend sends "Unknown" when Identity has not synchronized the profile yet. */
export function displayName(user: { name: string; role: MessagingRole }) {
  const name = user.name?.trim();
  return name && name !== "Unknown" ? name : roleLabel(user.role);
}

export function preview(conversation: ConversationDto, meId: string | null) {
  const last = conversation.lastMessage;
  if (!last) return "Chưa có tin nhắn";
  const text = last.content.replace(/\s+/g, " ").trim();
  return meId && last.senderId.toLowerCase() === meId.toLowerCase() ? `Bạn: ${text}` : text;
}

export function sortConversations(list: ConversationDto[]) {
  return [...list].sort(
    (a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt) || a.id.localeCompare(b.id),
  );
}

export function upsertConversation(list: ConversationDto[], conversation: ConversationDto) {
  return sortConversations([...list.filter((c) => c.id !== conversation.id), conversation]);
}

/** Folds a new message into the inbox. `known` is false when the conversation is not listed yet. */
export function applyIncoming(
  list: ConversationDto[],
  message: MessageDto,
  meId: string | null,
  readingId: string | null,
): { list: ConversationDto[]; known: boolean } {
  const current = list.find((c) => c.id === message.conversationId);
  if (!current) return { list, known: false };
  if (current.lastMessage && current.lastMessage.sequence >= message.sequence)
    return { list, known: true };
  const mine = meId != null && message.senderId.toLowerCase() === meId.toLowerCase();
  const reading = readingId === message.conversationId;
  return {
    list: upsertConversation(list, {
      ...current,
      lastMessage: message,
      updatedAt: message.createdAt,
      unreadCount: mine || reading ? current.unreadCount : current.unreadCount + 1,
    }),
    known: true,
  };
}

/** A read receipt: mine resets my unread count, theirs updates "Đã xem". */
export function applyRead(list: ConversationDto[], change: MessagingChange, meId: string | null) {
  const mine = meId != null && change.actorId.toLowerCase() === meId.toLowerCase();
  return list.map((c) =>
    c.id !== change.conversationId
      ? c
      : mine
        ? { ...c, unreadCount: 0, lastReadAt: latest(c.lastReadAt, change.occurredAt) }
        : { ...c, counterpartLastReadAt: latest(c.counterpartLastReadAt, change.occurredAt) },
  );
}

export function markReadLocally(list: ConversationDto[], conversationId: string) {
  return list.map((c) => (c.id === conversationId && c.unreadCount ? { ...c, unreadCount: 0 } : c));
}

export function unreadTotals(list: ConversationDto[]) {
  return list.reduce(
    (total, c) =>
      c.unreadCount > 0
        ? { conversations: total.conversations + 1, messages: total.messages + c.unreadCount }
        : total,
    { conversations: 0, messages: 0 },
  );
}

/** Accent- and case-insensitive ("lan" finds "Cô Lan", "dung" finds "Dũng"). */
export function fold(text: string) {
  return text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase();
}

export function filterConversations(list: ConversationDto[], query: string) {
  const q = fold(query.trim());
  if (!q) return list;
  return list.filter(
    (c) =>
      fold(displayName(c.counterpart)).includes(q) ||
      fold(c.lastMessage?.content ?? "").includes(q),
  );
}

export function filterContacts<T extends { name: string; role: MessagingRole; classes: string[] }>(
  list: T[],
  query: string,
) {
  const q = fold(query.trim());
  if (!q) return list;
  return list.filter(
    (c) => fold(displayName(c)).includes(q) || c.classes.some((name) => fold(name).includes(q)),
  );
}

// ── Sidebar: every contact, with or without a conversation ─────────────────────────────────────

export type InboxRow = {
  /** The counterpart's user id. */
  userId: string;
  name: string;
  avatarUrl: string | null;
  role: MessagingRole;
  /** Class names shared with this person (from contacts); [] when the relationship ended. */
  classes: string[];
  conversation: ConversationDto | null;
  unread: number;
};

/**
 * One row per person: conversations first (newest activity first), then contacts never written to (by name).
 * A conversation whose person is no longer a contact (the class ended) stays listed, read-only.
 */
export function inboxRows(
  conversations: ConversationDto[],
  contacts: {
    id: string;
    name: string;
    avatarUrl: string | null;
    role: MessagingRole;
    classes: string[];
    conversationId: string | null;
  }[],
): InboxRow[] {
  const byUser = new Map(contacts.map((c) => [c.id.toLowerCase(), c]));
  const listed = new Set<string>();
  const rows: InboxRow[] = sortConversations(conversations).map((conversation) => {
    const id = conversation.counterpart.id.toLowerCase();
    listed.add(id);
    const contact = byUser.get(id);
    return {
      userId: conversation.counterpart.id,
      name: displayName(conversation.counterpart),
      avatarUrl: conversation.counterpart.avatarUrl ?? contact?.avatarUrl ?? null,
      role: conversation.counterpart.role,
      classes: contact?.classes ?? [],
      conversation,
      unread: conversation.unreadCount,
    };
  });
  const rest = contacts
    .filter((c) => !listed.has(c.id.toLowerCase()))
    .map((contact) => ({
      userId: contact.id,
      name: displayName(contact),
      avatarUrl: contact.avatarUrl,
      role: contact.role,
      classes: contact.classes,
      conversation: null,
      unread: 0,
    }))
    .sort((a, b) => a.name.localeCompare(b.name, "vi"));
  return [...rows, ...rest];
}

/** Class names for the sidebar filter, sorted. */
export function classNamesOf(contacts: { classes: string[] }[]): string[] {
  return [...new Set(contacts.flatMap((c) => c.classes))].sort((a, b) => a.localeCompare(b, "vi"));
}

/** Rows of one class ("" = all) matching the search (name, class or last message; accents ignored). */
export function filterRows(rows: InboxRow[], className: string, query: string): InboxRow[] {
  const q = fold(query.trim());
  return rows.filter(
    (row) =>
      (!className || row.classes.includes(className)) &&
      (!q ||
        fold(row.name).includes(q) ||
        row.classes.some((name) => fold(name).includes(q)) ||
        fold(row.conversation?.lastMessage?.content ?? "").includes(q)),
  );
}

// ── Errors ──────────────────────────────────────────────────────────────────────────────────────

type ProblemLike = { response?: { status?: number; data?: unknown } };

export function problemCode(cause: unknown): string | null {
  const data = (cause as ProblemLike)?.response?.data;
  return data && typeof data === "object" && typeof (data as { code?: unknown }).code === "string"
    ? (data as { code: string }).code
    : null;
}

export function messagingError(cause: unknown) {
  switch (problemCode(cause)) {
    case "forbidden_message":
      return "Bạn không thể nhắn tin cho người này (không còn chung lớp học).";
    case "conversation_not_found":
      return "Cuộc trò chuyện không tồn tại hoặc bạn không có quyền xem.";
    case "validation_error":
      return "Tin nhắn không hợp lệ (trống hoặc quá 2000 ký tự).";
    default:
      return (cause as ProblemLike)?.response?.status
        ? "Máy chủ đang gặp sự cố. Vui lòng thử lại."
        : "Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.";
  }
}
