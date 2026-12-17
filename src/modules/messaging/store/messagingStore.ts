import { createStore } from "zustand/vanilla";
import type {
  ConversationDto,
  MessagingApi,
  MessagingChange,
  MessagingContact,
  MessagingUnread,
} from "../api/messaging.api";
import type { MessagingEvent, MessagingHubStatus, MessagingListener } from "../api/messagingHub";
import {
  applyIncoming,
  applyPage,
  applyRead,
  draftProblem,
  emptyRoom,
  latest,
  markReadLocally,
  mergeMessages,
  messagingError,
  optimistic,
  reconcile,
  setStatus,
  toView,
  unreadTotals,
  upsertConversation,
  type Room,
} from "../model/messagingModel";

type Status = "idle" | "loading" | "ready" | "error";

export type MessagingState = {
  meId: string | null;
  conversations: ConversationDto[];
  listStatus: Status;
  listError: string | null;
  /** Totals for the navbar badge (from the inbox once it is loaded, otherwise from /unread). */
  unread: MessagingUnread;
  activeId: string | null;
  rooms: Record<string, Room>;
  contacts: MessagingContact[];
  contactsStatus: Status;
  hubStatus: MessagingHubStatus;
};

export type MessagingActions = {
  /** Starts the session of a signed-in user: unread badge + realtime. Idempotent per user. */
  start(meId: string): void;
  /** Sign-out / user change: forgets everything. */
  stop(): void;
  loadConversations(): Promise<void>;
  refreshUnread(): Promise<void>;
  open(conversationId: string | null): Promise<void>;
  loadOlder(conversationId: string): Promise<void>;
  /** Returns false (and sends nothing) when the draft is empty or too long. */
  send(conversationId: string, text: string): Promise<boolean>;
  retry(conversationId: string, localId: string): Promise<void>;
  discard(conversationId: string, localId: string): void;
  startWith(userId: string): Promise<ConversationDto>;
  loadContacts(): Promise<void>;
  /** Marks every conversation with unread messages as read ("Đánh dấu đã đọc tất cả"). */
  markAllRead(): Promise<void>;
  /** Called by the realtime client and by tests. */
  receive(name: MessagingEvent, change: MessagingChange): void;
  /** Re-read REST after a realtime gap. */
  resync(): Promise<void>;
  /** The page became visible again (tab focus): mark the open conversation read. */
  visible(): void;
};

export type MessagingStore = MessagingState & MessagingActions;

export type HubPort = {
  connect(userId: string, listener: MessagingListener): void;
  dispose(): void;
};

export type MessagingDeps = {
  api: MessagingApi;
  hub?: HubPort | null;
  /** Whether the user can see the open conversation right now (tab visible). */
  isVisible?: () => boolean;
  /** Debounce of inbox reloads triggered by unknown conversations. */
  reloadDelayMs?: number;
};

const initial = (): MessagingState => ({
  meId: null,
  conversations: [],
  listStatus: "idle",
  listError: null,
  unread: { conversations: 0, messages: 0 },
  activeId: null,
  rooms: {},
  contacts: [],
  contactsStatus: "idle",
  hubStatus: "disconnected",
});

export function createMessagingStore({
  api,
  hub = null,
  isVisible = () => true,
  reloadDelayMs = 300,
}: MessagingDeps) {
  // Every async result checks it still belongs to the same session (user), never leaking into the next one.
  let session = 0;
  let reloadTimer: ReturnType<typeof setTimeout> | undefined;
  const reading = new Set<string>();
  // A message arrived while its conversation was being marked read: mark again afterwards.
  const again = new Set<string>();

  return createStore<MessagingStore>()((set, get) => {
    const room = (id: string) => get().rooms[id] ?? emptyRoom();
    const setRoom = (id: string, update: (room: Room) => Room) =>
      set((s) => ({ rooms: { ...s.rooms, [id]: update(s.rooms[id] ?? emptyRoom()) } }));
    const setConversations = (conversations: ConversationDto[]) =>
      set((s) => ({
        conversations,
        unread: s.listStatus === "ready" ? unreadTotals(conversations) : s.unread,
      }));
    const alive = (token: number) => token === session && get().meId !== null;

    const scheduleReload = () => {
      clearTimeout(reloadTimer);
      reloadTimer = setTimeout(() => void get().loadConversations(), reloadDelayMs);
    };

    /** `force`: a message just arrived in the open conversation (the inbox count was never raised for it). */
    const markRead = async (id: string, force = false) => {
      const state = get();
      const conversation = state.conversations.find((c) => c.id === id);
      if (state.activeId !== id || !isVisible()) return;
      if (reading.has(id)) {
        if (force) again.add(id);
        return;
      }
      if (!force && conversation && conversation.unreadCount === 0 && state.listStatus === "ready")
        return;
      const token = session;
      reading.add(id);
      setConversations(markReadLocally(get().conversations, id));
      try {
        await api.read(id);
      } catch {
        // The badge comes back on the next inbox read; nothing else depends on it.
      } finally {
        reading.delete(id);
      }
      if (again.delete(id) && alive(token)) {
        void markRead(id, true);
        return;
      }
      if (alive(token) && get().listStatus !== "ready") void get().refreshUnread();
    };

    const deliver = async (conversationId: string, localId: string, content: string) => {
      const token = session;
      try {
        const sent = await api.send(conversationId, content);
        if (!alive(token)) return;
        const view = toView(sent, get().meId);
        setRoom(conversationId, (r) => ({ ...r, messages: reconcile(r.messages, localId, view) }));
        const { list, known } = applyIncoming(
          get().conversations,
          sent,
          get().meId,
          conversationId,
        );
        if (known) setConversations(list);
        else scheduleReload();
      } catch (cause) {
        if (!alive(token)) return;
        setRoom(conversationId, (r) => ({
          ...r,
          messages: setStatus(r.messages, localId, "failed"),
          error: messagingError(cause),
        }));
      }
    };

    return {
      ...initial(),

      start(meId) {
        if (get().meId === meId) return;
        get().stop();
        session += 1;
        set({ meId });
        void get().refreshUnread();
        hub?.connect(meId, {
          onEvent: (name, change) => get().receive(name, change),
          onStatus: (hubStatus) => set({ hubStatus }),
          onResync: () => void get().resync(),
        });
      },

      stop() {
        session += 1;
        clearTimeout(reloadTimer);
        reading.clear();
        again.clear();
        hub?.dispose();
        set(initial());
      },

      async loadConversations() {
        const token = session;
        if (get().listStatus !== "ready") set({ listStatus: "loading", listError: null });
        try {
          const list = await api.conversations();
          if (!alive(token)) return;
          // Keep a conversation opened from a contact even if it has no message yet.
          const active = get().conversations.find((c) => c.id === get().activeId);
          const merged =
            active && !list.some((c) => c.id === active.id)
              ? upsertConversation(list, active)
              : list;
          set({ listStatus: "ready", listError: null });
          setConversations(merged);
        } catch (cause) {
          if (!alive(token)) return;
          if (get().listStatus !== "ready")
            set({ listStatus: "error", listError: messagingError(cause) });
        }
      },

      async refreshUnread() {
        const token = session;
        try {
          const unread = await api.unread();
          if (alive(token) && get().listStatus !== "ready") set({ unread });
        } catch {
          // The badge is best effort.
        }
      },

      async open(conversationId) {
        set({ activeId: conversationId });
        if (!conversationId) return;
        const token = session;
        try {
          const page = await api.messages(conversationId);
          if (!alive(token)) return;
          setRoom(conversationId, (r) => applyPage(r, page, get().meId, false));
          void markRead(conversationId);
          // A deep link may point at a conversation the inbox does not list (empty, opened by the other side).
          if (!get().conversations.some((c) => c.id === conversationId)) {
            const conversation = await api.conversation(conversationId);
            if (alive(token))
              setConversations(upsertConversation(get().conversations, conversation));
          }
        } catch (cause) {
          if (!alive(token)) return;
          setRoom(conversationId, (r) => ({ ...r, loaded: true, error: messagingError(cause) }));
        }
      },

      async loadOlder(conversationId) {
        const current = room(conversationId);
        if (!current.hasMore || current.loadingOlder || current.nextBefore == null) return;
        const token = session;
        setRoom(conversationId, (r) => ({ ...r, loadingOlder: true }));
        try {
          const page = await api.messages(conversationId, current.nextBefore);
          if (!alive(token)) return;
          setRoom(conversationId, (r) => applyPage(r, page, get().meId, true));
        } catch (cause) {
          if (!alive(token)) return;
          setRoom(conversationId, (r) => ({
            ...r,
            loadingOlder: false,
            error: messagingError(cause),
          }));
        }
      },

      async send(conversationId, text) {
        const meId = get().meId;
        if (!meId || draftProblem(text)) return false;
        const local = optimistic(text, meId);
        setRoom(conversationId, (r) => ({
          ...r,
          error: null,
          messages: mergeMessages(r.messages, [local]),
        }));
        await deliver(conversationId, local.id, local.content);
        return true;
      },

      async retry(conversationId, localId) {
        const message = room(conversationId).messages.find((m) => m.id === localId);
        if (!message || message.status !== "failed") return;
        setRoom(conversationId, (r) => ({
          ...r,
          error: null,
          messages: setStatus(r.messages, localId, "sending"),
        }));
        await deliver(conversationId, localId, message.content);
      },

      discard(conversationId, localId) {
        setRoom(conversationId, (r) => ({
          ...r,
          messages: r.messages.filter((m) => m.id !== localId),
        }));
      },

      async startWith(userId) {
        const token = session;
        const conversation = await api.start(userId);
        if (alive(token)) {
          setConversations(upsertConversation(get().conversations, conversation));
          set((s) => ({
            contacts: s.contacts.map((c) =>
              c.id === userId ? { ...c, conversationId: conversation.id } : c,
            ),
          }));
        }
        return conversation;
      },

      async markAllRead() {
        const token = session;
        const unread = get().conversations.filter((c) => c.unreadCount > 0);
        if (!unread.length) return;
        setConversations(
          unread.reduce((list, c) => markReadLocally(list, c.id), get().conversations),
        );
        // One PUT per conversation (there is no bulk endpoint); a failure only brings that badge back on reload.
        const results = await Promise.allSettled(unread.map((c) => api.read(c.id)));
        if (alive(token) && results.some((result) => result.status === "rejected"))
          void get().loadConversations();
      },

      async loadContacts() {
        const token = session;
        set({ contactsStatus: "loading" });
        try {
          const contacts = await api.contacts();
          if (alive(token)) set({ contacts, contactsStatus: "ready" });
        } catch {
          if (alive(token)) set({ contactsStatus: "error" });
        }
      },

      receive(name, change) {
        const { meId, activeId } = get();
        if (!meId) return;
        if (name === "MessageCreated" && change.message) {
          const message = change.message;
          const id = message.conversationId;
          if (get().rooms[id]?.loaded)
            setRoom(id, (r) => ({
              ...r,
              messages: mergeMessages(r.messages, [toView(message, meId)]),
            }));
          const readingNow = activeId === id && isVisible();
          if (get().listStatus === "ready") {
            const { list, known } = applyIncoming(
              get().conversations,
              message,
              meId,
              readingNow ? id : null,
            );
            if (known) setConversations(list);
            else scheduleReload();
          } else if (message.senderId.toLowerCase() !== meId.toLowerCase() && !readingNow) {
            set((s) => ({
              unread: {
                conversations: s.unread.conversations + (s.unread.messages === 0 ? 1 : 0),
                messages: s.unread.messages + 1,
              },
            }));
            void get().refreshUnread();
          }
          if (readingNow && message.senderId.toLowerCase() !== meId.toLowerCase())
            void markRead(id, true);
        } else if (name === "ConversationRead") {
          setConversations(applyRead(get().conversations, change, meId));
          if (change.actorId.toLowerCase() !== meId.toLowerCase()) {
            const id = change.conversationId;
            if (get().rooms[id])
              setRoom(id, (r) => ({
                ...r,
                counterpartLastReadAt: latest(r.counterpartLastReadAt, change.occurredAt),
              }));
          } else if (get().listStatus !== "ready") void get().refreshUnread();
        }
      },

      async resync() {
        const { listStatus, activeId } = get();
        if (listStatus === "ready") await get().loadConversations();
        else await get().refreshUnread();
        if (activeId) await get().open(activeId);
      },

      visible() {
        const { activeId } = get();
        if (activeId) void markRead(activeId);
      },
    };
  });
}

export type MessagingStoreApi = ReturnType<typeof createMessagingStore>;
