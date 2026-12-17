import assert from "node:assert/strict";
import test from "node:test";
import { createServer } from "vite";
import { JSDOM } from "jsdom";
import { act, createElement as h } from "react";

const TEACHER = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const STUDENT = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const OTHER = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const C1 = "11111111-1111-4111-8111-111111111111";
const C2 = "22222222-2222-4222-8222-222222222222";

const sleep = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));
const flush = () => sleep(0);

const problem = (status, code) =>
  Object.assign(new Error(`HTTP ${status}`), {
    isAxiosError: true,
    response: { status, data: code ? { status, code } : "" },
  });

const at = (minutes) => new Date(Date.UTC(2026, 11, 15, 8, minutes)).toISOString();

const dto = (
  sequence,
  senderId,
  content = `m${sequence}`,
  conversationId = C1,
  minutes = sequence,
) => ({
  id: `msg-${conversationId.slice(0, 2)}-${sequence}`,
  conversationId,
  senderId,
  content,
  sequence,
  createdAt: at(minutes),
});

const conversation = (id, overrides = {}) => ({
  id,
  counterpart: { id: STUDENT, name: "Học viên Ân", avatarUrl: null, role: "Student" },
  lastMessage: null,
  unreadCount: 0,
  lastReadAt: null,
  counterpartLastReadAt: null,
  canSend: true,
  createdAt: at(0),
  updatedAt: at(0),
  ...overrides,
});

/** Controllable stand-in for messagingApi: every call is recorded; responses can be held or failed. */
class FakeApi {
  calls = [];
  list = [];
  pages = {};
  unreadValue = { conversations: 0, messages: 0 };
  contactsValue = [];
  sequence = 100;
  failSend = 0;
  held = null;
  conversations = async () => {
    this.calls.push("conversations");
    return structuredClone(this.list);
  };
  unread = async () => {
    this.calls.push("unread");
    return { ...this.unreadValue };
  };
  messages = async (id, before) => {
    this.calls.push(`messages:${id}:${before ?? ""}`);
    const key = `${id}:${before ?? ""}`;
    return structuredClone(
      this.pages[key] ?? {
        items: [],
        hasMore: false,
        nextBefore: null,
        counterpartLastReadAt: null,
      },
    );
  };
  read = async (id) => {
    this.calls.push(`read:${id}`);
  };
  send = async (id, content) => {
    this.calls.push(`send:${id}:${content}`);
    if (this.held) await this.held;
    if (this.failSend > 0) {
      this.failSend -= 1;
      throw problem(503);
    }
    this.sequence += 1;
    return dto(this.sequence, TEACHER, content, id, 30);
  };
  start = async (userId) => {
    this.calls.push(`start:${userId}`);
    return conversation(C2, {
      counterpart: { id: userId, name: "Học viên Bình", avatarUrl: null, role: "Student" },
    });
  };
  conversation = async (id) => {
    this.calls.push(`conversation:${id}`);
    return conversation(id, {
      counterpart: { id: TEACHER, name: "Cô Lan", avatarUrl: null, role: "Teacher" },
    });
  };
  contacts = async () => {
    this.calls.push("contacts");
    return structuredClone(this.contactsValue);
  };
}

/** Minimal HubConnection stand-in for MessagingHubClient. */
class FakeHub {
  state = "Disconnected";
  handlers = {};
  starts = 0;
  stops = 0;
  failStart = 0;
  constructor(token) {
    this.token = token;
  }
  async start() {
    this.starts += 1;
    if (this.failStart > 0) {
      this.failStart -= 1;
      throw new Error("offline");
    }
    this.state = "Connected";
  }
  async stop() {
    this.stops += 1;
    this.state = "Disconnected";
  }
  on(name, handler) {
    this.handlers[name] = handler;
  }
  onreconnecting(handler) {
    this.reconnecting = handler;
  }
  onreconnected(handler) {
    this.reconnected = handler;
  }
  onclose(handler) {
    this.closed = handler;
  }
  emit(name, change) {
    this.handlers[name](change);
  }
}

test("messaging model, store and realtime client", async (t) => {
  const server = await createServer({
    cacheDir: "node_modules/.vite-messaging-tests",
    server: { middlewareMode: true, ws: false, watch: null },
    appType: "custom",
  });
  const load = (path) => server.ssrLoadModule(path);
  try {
    const model = await load("/src/modules/messaging/model/messagingModel.ts");
    const { createMessagingStore } = await load("/src/modules/messaging/store/messagingStore.ts");
    const { MessagingHubClient } = await load("/src/modules/messaging/api/messagingHub.ts");

    await t.test("drafts mirror the Backend: trimmed, not empty, at most 2000 characters", () => {
      assert.equal(model.draftProblem(""), "empty");
      assert.equal(model.draftProblem(" \n\t "), "empty");
      assert.equal(model.draftProblem("  " + "a".repeat(2000) + "\n"), null);
      assert.equal(model.draftProblem("a".repeat(2001)), "too_long");
      assert.equal(model.optimistic("  Chào cô  ", TEACHER).content, "Chào cô");
    });

    await t.test(
      "merging orders by sequence, dedupes echoes and keeps pending messages last",
      () => {
        const view = (n, sender = TEACHER) => model.toView(dto(n, sender), TEACHER);
        const pending = model.optimistic("đang gửi", TEACHER);
        let list = model.mergeMessages([], [view(3), pending, view(1)]);
        list = model.mergeMessages(list, [view(2, STUDENT), view(3)]);
        assert.deepEqual(
          list.map((m) => m.sequence),
          [1, 2, 3, null],
        );
        assert.equal(list[1].mine, false);
        assert.equal(list[0].mine, true);
        // The realtime echo arrived before the acknowledgement: reconcile leaves a single bubble.
        const ack = view(4);
        list = model.mergeMessages(list, [ack]);
        list = model.reconcile(list, pending.id, ack);
        assert.deepEqual(
          list.map((m) => m.id),
          [view(1).id, view(2).id, view(3).id, ack.id],
        );
        assert.equal(model.setStatus([pending], pending.id, "failed")[0].status, "failed");
      },
    );

    await t.test("thread items group bubbles by sender and separate days", () => {
      const now = new Date("2026-12-15T12:00:00");
      const local = (iso, sequence, sender) => ({
        id: `x${sequence}`,
        sequence,
        senderId: sender,
        mine: sender === TEACHER,
        content: "x",
        createdAt: new Date(iso).toISOString(),
        status: "sent",
      });
      const messages = [
        local("2026-12-14T09:00:00", 1, STUDENT),
        local("2026-12-15T08:00:00", 2, STUDENT),
        local("2026-12-15T08:05:00", 3, STUDENT),
        local("2026-12-15T08:06:00", 4, TEACHER),
        local("2026-12-15T09:00:00", 5, TEACHER),
      ];
      const items = model.threadItems(messages, now);
      assert.deepEqual(
        items.map((item) =>
          item.kind === "day" ? item.label : item.messages.map((m) => m.sequence).join(","),
        ),
        ["Hôm qua", "1", "Hôm nay", "2,3", "4", "5"],
      );
      assert.equal(items[4].mine, true);
      assert.equal(
        model.dayLabel(new Date("2026-12-01T10:00:00").toISOString(), now),
        "Thứ Ba, 01/12",
      );
      assert.equal(
        model.listTimeLabel(new Date("2026-12-15T07:05:00").toISOString(), now),
        "07:05",
      );
      assert.equal(
        model.listTimeLabel(new Date("2026-12-14T23:00:00").toISOString(), now),
        "Hôm qua",
      );
      assert.equal(model.listTimeLabel(new Date("2026-12-11T10:00:00").toISOString(), now), "T6");
      assert.equal(
        model.listTimeLabel(new Date("2026-11-02T10:00:00").toISOString(), now),
        "02/11",
      );
      assert.equal(
        model.listTimeLabel(new Date("2025-11-02T10:00:00").toISOString(), now),
        "02/11/2025",
      );
    });

    await t.test("'Đã xem' marks my newest message the other side has read", () => {
      const list = [1, 2, 3].map((n) => model.toView(dto(n, n === 2 ? STUDENT : TEACHER), TEACHER));
      assert.equal(model.seenMessageId(list, null), null);
      assert.equal(model.seenMessageId(list, at(2)), list[0].id);
      assert.equal(model.seenMessageId(list, at(3)), list[2].id);
    });

    await t.test("inbox folds new messages and read receipts into unread counts", () => {
      const list = [conversation(C1, { updatedAt: at(1) }), conversation(C2, { updatedAt: at(5) })];
      let result = model.applyIncoming(list, dto(1, STUDENT, "Cô ơi", C1, 10), TEACHER, null);
      assert.equal(result.known, true);
      assert.deepEqual(
        result.list.map((c) => [c.id, c.unreadCount]),
        [
          [C1, 1],
          [C2, 0],
        ],
      );
      assert.equal(model.preview(result.list[0], TEACHER), "Cô ơi");
      // Duplicate delivery, my own message and the conversation being read never raise the count.
      result = model.applyIncoming(result.list, dto(1, STUDENT, "Cô ơi", C1, 10), TEACHER, null);
      result = model.applyIncoming(result.list, dto(2, TEACHER, "Ừ", C1, 11), TEACHER, null);
      assert.equal(model.preview(result.list[0], TEACHER), "Bạn: Ừ");
      result = model.applyIncoming(result.list, dto(3, STUDENT, "Dạ", C1, 12), TEACHER, C1);
      assert.equal(result.list[0].unreadCount, 1);
      assert.deepEqual(model.unreadTotals(result.list), { conversations: 1, messages: 1 });
      assert.equal(
        model.applyIncoming(result.list, dto(1, STUDENT, "?", OTHER), TEACHER, null).known,
        false,
      );

      const mine = model.applyRead(
        result.list,
        { conversationId: C1, actorId: TEACHER, occurredAt: at(12) },
        TEACHER,
      );
      assert.equal(mine[0].unreadCount, 0);
      const theirs = model.applyRead(
        mine,
        { conversationId: C1, actorId: STUDENT, occurredAt: at(11) },
        TEACHER,
      );
      assert.equal(theirs[0].counterpartLastReadAt, at(11));
    });

    await t.test("search ignores accents and case; errors map to Vietnamese messages", () => {
      const list = [
        conversation(C1, {
          counterpart: { id: STUDENT, name: "Nguyễn Văn Dũng", avatarUrl: null, role: "Student" },
        }),
        conversation(C2, {
          counterpart: { id: OTHER, name: "Unknown", avatarUrl: null, role: "Teacher" },
        }),
      ];
      assert.deepEqual(
        model.filterConversations(list, "dung").map((c) => c.id),
        [C1],
      );
      assert.deepEqual(
        model.filterConversations(list, "GIÁO viên").map((c) => c.id),
        [C2],
      );
      assert.equal(model.displayName(list[1].counterpart), "Giáo viên");
      assert.equal(
        model.filterContacts([{ name: "Lan", role: "Teacher", classes: ["TOEIC 650+"] }], "650")
          .length,
        1,
      );
      assert.match(model.messagingError(problem(403, "forbidden_message")), /không còn chung lớp/);
      assert.match(model.messagingError(problem(404, "conversation_not_found")), /không tồn tại/);
      assert.match(model.messagingError(new Error("Network Error")), /Không kết nối/);
    });

    await t.test(
      "store opens a conversation, marks it read and keeps the badge in step",
      async () => {
        const api = new FakeApi();
        api.unreadValue = { conversations: 1, messages: 2 };
        api.list = [
          conversation(C1, { unreadCount: 2, lastMessage: dto(2, STUDENT), updatedAt: at(2) }),
        ];
        api.pages[`${C1}:`] = {
          items: [dto(1, TEACHER), dto(2, STUDENT)],
          hasMore: true,
          nextBefore: 1,
          counterpartLastReadAt: at(1),
        };
        api.pages[`${C1}:1`] = {
          items: [dto(0, STUDENT)],
          hasMore: false,
          nextBefore: null,
          counterpartLastReadAt: null,
        };
        const store = createMessagingStore({ api });
        store.getState().start(TEACHER);
        await flush();
        assert.deepEqual(store.getState().unread, { conversations: 1, messages: 2 });

        await store.getState().loadConversations();
        await store.getState().open(C1);
        await flush();
        const state = store.getState();
        assert.ok(api.calls.includes(`read:${C1}`));
        assert.equal(state.conversations[0].unreadCount, 0);
        assert.deepEqual(state.unread, { conversations: 0, messages: 0 });
        assert.deepEqual(
          state.rooms[C1].messages.map((m) => m.sequence),
          [1, 2],
        );
        assert.equal(state.rooms[C1].counterpartLastReadAt, at(1));

        await store.getState().loadOlder(C1);
        assert.deepEqual(
          store.getState().rooms[C1].messages.map((m) => m.sequence),
          [0, 1, 2],
        );
        assert.equal(store.getState().rooms[C1].hasMore, false);
        // Re-reading the newest page (resync) must not reset how far back the user scrolled.
        await store.getState().open(C1);
        assert.equal(store.getState().rooms[C1].hasMore, false);
        assert.equal(store.getState().rooms[C1].messages.length, 3);
      },
    );

    await t.test(
      "store sends optimistically and reconciles the echo, failures and retries",
      async () => {
        const api = new FakeApi();
        api.list = [conversation(C1)];
        const store = createMessagingStore({ api });
        store.getState().start(TEACHER);
        await store.getState().loadConversations();
        await store.getState().open(C1);

        assert.equal(await store.getState().send(C1, "   "), false);
        assert.ok(!api.calls.some((c) => c.startsWith("send:")));

        let release;
        api.held = new Promise((resolve) => (release = resolve));
        const sending = store.getState().send(C1, "  Chào em \n");
        await flush();
        let messages = store.getState().rooms[C1].messages;
        assert.equal(messages.length, 1);
        assert.equal(messages[0].status, "sending");
        assert.equal(messages[0].content, "Chào em");
        // The realtime echo of the same message wins the race against the HTTP acknowledgement.
        store.getState().receive("MessageCreated", {
          eventId: "msg-11-101",
          conversationId: C1,
          actorId: TEACHER,
          occurredAt: at(30),
          message: dto(101, TEACHER, "Chào em", C1, 30),
        });
        release();
        api.held = null;
        await sending;
        messages = store.getState().rooms[C1].messages;
        assert.deepEqual(
          messages.map((m) => [m.id, m.status]),
          [["msg-11-101", "sent"]],
        );
        assert.equal(store.getState().conversations[0].lastMessage.content, "Chào em");
        assert.equal(store.getState().conversations[0].unreadCount, 0);

        api.failSend = 1;
        await store.getState().send(C1, "lần 2");
        let failed = store.getState().rooms[C1].messages.at(-1);
        assert.equal(failed.status, "failed");
        assert.match(store.getState().rooms[C1].error, /Máy chủ/);
        await store.getState().retry(C1, failed.id);
        assert.deepEqual(
          store.getState().rooms[C1].messages.map((m) => [m.content, m.status]),
          [
            ["Chào em", "sent"],
            ["lần 2", "sent"],
          ],
        );
        api.failSend = 1;
        await store.getState().send(C1, "bỏ");
        failed = store.getState().rooms[C1].messages.at(-1);
        store.getState().discard(C1, failed.id);
        assert.equal(store.getState().rooms[C1].messages.length, 2);
      },
    );

    await t.test(
      "store applies realtime events to the inbox, the open thread and read receipts",
      async () => {
        const api = new FakeApi();
        api.list = [conversation(C1), conversation(C2, { updatedAt: at(1) })];
        let visible = true;
        const store = createMessagingStore({ api, isVisible: () => visible, reloadDelayMs: 5 });
        store.getState().start(TEACHER);
        await store.getState().loadConversations();
        await store.getState().open(C1);
        api.calls.length = 0;

        const event = (message) => ({
          eventId: message.id,
          conversationId: message.conversationId,
          actorId: message.senderId,
          occurredAt: message.createdAt,
          message,
        });
        // Another conversation: unread rises and it moves to the top.
        store.getState().receive("MessageCreated", event(dto(1, STUDENT, "hi", C2, 20)));
        assert.equal(store.getState().conversations[0].id, C2);
        assert.deepEqual(store.getState().unread, { conversations: 1, messages: 1 });
        // The open conversation while visible: shown, not counted, and marked read on the server.
        store.getState().receive("MessageCreated", event(dto(1, STUDENT, "đang đọc", C1, 21)));
        await flush();
        assert.equal(store.getState().rooms[C1].messages.at(-1).content, "đang đọc");
        assert.equal(store.getState().conversations.find((c) => c.id === C1).unreadCount, 0);
        assert.ok(api.calls.includes(`read:${C1}`));
        // Hidden tab: counted until the page is visible again.
        visible = false;
        store.getState().receive("MessageCreated", event(dto(2, STUDENT, "ẩn", C1, 22)));
        assert.equal(store.getState().conversations[0].unreadCount, 1);
        visible = true;
        store.getState().visible();
        await flush();
        assert.equal(store.getState().conversations[0].unreadCount, 0);

        store.getState().receive("ConversationRead", {
          eventId: "r1",
          conversationId: C1,
          actorId: STUDENT,
          occurredAt: at(30),
          message: null,
        });
        assert.equal(store.getState().rooms[C1].counterpartLastReadAt, at(30));
        assert.equal(store.getState().conversations[0].counterpartLastReadAt, at(30));

        // An unknown conversation reloads the inbox (debounced).
        api.calls.length = 0;
        store.getState().receive("MessageCreated", event(dto(1, STUDENT, "mới", OTHER, 40)));
        store.getState().receive("MessageCreated", event(dto(2, STUDENT, "mới 2", OTHER, 41)));
        await sleep(20);
        assert.deepEqual(
          api.calls.filter((c) => c === "conversations"),
          ["conversations"],
        );
      },
    );

    await t.test(
      "store starts conversations from contacts and forgets everything on sign-out",
      async () => {
        const api = new FakeApi();
        api.contactsValue = [
          {
            id: OTHER,
            name: "Học viên Bình",
            avatarUrl: null,
            role: "Student",
            classes: ["A"],
            conversationId: null,
          },
        ];
        const store = createMessagingStore({ api });
        store.getState().start(TEACHER);
        await store.getState().loadContacts();
        const started = await store.getState().startWith(OTHER);
        assert.equal(started.id, C2);
        assert.equal(store.getState().contacts[0].conversationId, C2);
        assert.equal(store.getState().conversations[0].id, C2);

        // A deep link to a conversation missing from the inbox reads it directly.
        await store.getState().open(C1);
        assert.ok(api.calls.includes(`conversation:${C1}`));
        assert.ok(store.getState().conversations.some((c) => c.id === C1));
        api.calls.length = 0;
        await store.getState().open(C1);
        assert.ok(!api.calls.includes(`conversation:${C1}`));

        let release;
        api.held = new Promise((resolve) => (release = resolve));
        await store.getState().open(C2);
        const pending = store.getState().send(C2, "late");
        store.getState().stop();
        release();
        await pending;
        const state = store.getState();
        assert.equal(state.meId, null);
        assert.deepEqual(state.rooms, {});
        assert.deepEqual(state.conversations, []);
        // Events after sign-out are ignored.
        state.receive("MessageCreated", {
          eventId: "e",
          conversationId: C2,
          actorId: OTHER,
          occurredAt: at(1),
          message: dto(1, OTHER, "x", C2),
        });
        assert.deepEqual(store.getState().unread, { conversations: 0, messages: 0 });
      },
    );

    await t.test(
      "realtime client: one connection per user, deduped events, resync after a gap",
      async () => {
        const hubs = [];
        let auth = { userId: TEACHER, accessToken: "teacher-token" };
        const client = new MessagingHubClient(
          (token) => {
            const hub = new FakeHub(token);
            hubs.push(hub);
            return hub;
          },
          () => auth,
        );
        const events = [];
        const statuses = [];
        let resyncs = 0;
        const listener = {
          onEvent: (name, change) => events.push(`${name}:${change.eventId}`),
          onStatus: (status) => statuses.push(status),
          onResync: () => (resyncs += 1),
        };
        client.connect(TEACHER, listener);
        await flush();
        assert.equal(hubs.length, 1);
        assert.equal(hubs[0].starts, 1);
        assert.equal(statuses.at(-1), "connected");
        assert.equal(hubs[0].token(), "teacher-token");

        const change = {
          eventId: "e1",
          conversationId: C1,
          actorId: STUDENT,
          occurredAt: at(1),
          message: null,
        };
        hubs[0].emit("MessageCreated", change);
        hubs[0].emit("MessageCreated", change);
        hubs[0].emit("ConversationRead", change);
        hubs[0].emit("MessageCreated", { eventId: "", conversationId: C1 });
        assert.deepEqual(events, ["MessageCreated:e1", "ConversationRead:e1"]);

        // Connecting again for the same user reuses the connection.
        client.connect(TEACHER, listener);
        assert.equal(hubs.length, 1);

        hubs[0].reconnecting();
        assert.equal(statuses.at(-1), "reconnecting");
        hubs[0].reconnected();
        assert.equal(resyncs, 1);

        // Another account never receives this account's token, and gets a fresh connection.
        auth = { userId: STUDENT, accessToken: "student-token" };
        assert.equal(hubs[0].token(), "");
        client.connect(STUDENT, listener);
        await flush();
        assert.equal(hubs[0].stops, 1);
        assert.equal(hubs.length, 2);
        hubs[0].emit("MessageCreated", { ...change, eventId: "stale" });
        assert.ok(!events.includes("MessageCreated:stale"));

        client.dispose();
        assert.equal(hubs[1].stops, 1);
        assert.equal(client.status, "disconnected");
      },
    );
  } finally {
    await server.close();
  }
});

test("composer: Enter sends the trimmed draft, Shift+Enter and empty drafts do not", async () => {
  const dom = new JSDOM('<div id="root"></div>', { url: "http://localhost/" });
  const { window } = dom;
  for (const name of ["window", "document", "navigator", "HTMLElement", "Event"])
    Object.defineProperty(globalThis, name, {
      configurable: true,
      value: name === "window" ? window : window[name],
    });
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  const server = await createServer({
    cacheDir: "node_modules/.vite-messaging-tests",
    server: { middlewareMode: true, ws: false, watch: null },
    appType: "custom",
  });
  try {
    const { Composer } = await server.ssrLoadModule(
      "/src/modules/messaging/components/Composer.tsx",
    );
    const { createRoot } = await import("react-dom/client");
    const sent = [];
    const root = createRoot(window.document.getElementById("root"));
    await act(async () =>
      root.render(h(Composer, { placeholder: "Nhắn tin", onSend: (text) => sent.push(text) })),
    );
    const area = window.document.querySelector("textarea");
    const button = window.document.querySelector("button[type=submit]");
    const type = (value) =>
      act(async () => {
        Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, "value").set.call(
          area,
          value,
        );
        area.dispatchEvent(new window.Event("input", { bubbles: true }));
      });
    const key = (init) =>
      act(async () => {
        area.dispatchEvent(
          new window.KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init }),
        );
      });

    assert.equal(button.disabled, true);
    await type("   ");
    await key({ key: "Enter" });
    assert.deepEqual(sent, []);

    await type("Dòng 1");
    await key({ key: "Enter", shiftKey: true });
    assert.deepEqual(sent, []);
    assert.equal(area.value, "Dòng 1");

    await type("  Dòng 1\nDòng 2  ");
    assert.equal(button.disabled, false);
    await key({ key: "Enter" });
    assert.deepEqual(sent, ["  Dòng 1\nDòng 2  "]);
    assert.equal(area.value, "");

    await type("a".repeat(2001));
    assert.equal(button.disabled, true);
    assert.equal(area.getAttribute("aria-invalid"), "true");
    assert.match(window.document.body.textContent, /2001\/2000/);
    await key({ key: "Enter" });
    assert.equal(sent.length, 1);
    await act(async () => root.unmount());
  } finally {
    await server.close();
  }
});

test("messaging code renders text only, never logs and never persists content", async () => {
  const { readdir, readFile } = await import("node:fs/promises");
  const { join } = await import("node:path");
  const root = "src/modules/messaging";
  const files = [];
  const walk = async (dir) => {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) await walk(path);
      else if (/\.(ts|tsx)$/.test(entry.name)) files.push(path);
    }
  };
  await walk(root);
  assert.ok(files.length > 5);
  for (const file of files) {
    const source = await readFile(file, "utf8");
    for (const forbidden of [
      /dangerouslySetInnerHTML/,
      /\.innerHTML\b/,
      /\bconsole\./,
      /\blocalStorage\b/,
      /\bsessionStorage\b/,
      /\beval\(/,
      /<a\s/,
    ])
      assert.doesNotMatch(source, forbidden, `${file} must not use ${forbidden}`);
  }
});
