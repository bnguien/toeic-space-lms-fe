import assert from "node:assert/strict";
import test from "node:test";
import { createServer } from "vite";

const TEACHER = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const AN = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const BINH = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const CHI = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const DUNG = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
const C1 = "11111111-1111-4111-8111-111111111111";
const C2 = "22222222-2222-4222-8222-222222222222";

const at = (minutes) => new Date(Date.UTC(2026, 11, 15, 8, minutes)).toISOString();
const sleep = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));

const conversation = (id, userId, name, overrides = {}) => ({
  id,
  counterpart: { id: userId, name, avatarUrl: null, role: "Student" },
  lastMessage: null,
  unreadCount: 0,
  lastReadAt: null,
  counterpartLastReadAt: null,
  canSend: true,
  createdAt: at(0),
  updatedAt: at(0),
  ...overrides,
});

const contact = (id, name, classes, conversationId = null) => ({
  id,
  name,
  avatarUrl: null,
  role: "Student",
  classes,
  conversationId,
});

test("messaging inbox: every contact listed, filters, and mark all read", async (t) => {
  const server = await createServer({
    cacheDir: "node_modules/.vite-messaging-inbox-tests",
    server: { middlewareMode: true, ws: false, watch: null },
    appType: "custom",
  });
  try {
    const model = await server.ssrLoadModule("/src/modules/messaging/model/messagingModel.ts");
    const { createMessagingStore } = await server.ssrLoadModule(
      "/src/modules/messaging/store/messagingStore.ts",
    );

    const conversations = [
      conversation(C1, AN, "Nguyễn An", {
        updatedAt: at(5),
        unreadCount: 2,
        lastMessage: { content: "Em nộp bài rồi ạ", createdAt: at(5), senderId: AN, sequence: 3 },
      }),
      // Dũng's class ended: no longer a contact, the conversation stays listed.
      conversation(C2, DUNG, "Trần Dũng", { updatedAt: at(9) }),
    ];
    const contacts = [
      contact(AN, "Nguyễn An", ["TOEIC 650+ Tối 2-4-6"], C1),
      contact(CHI, "Lê Chi", ["Lớp E2E 192851"]),
      contact(BINH, "Đỗ Bình", ["Lớp E2E 192851", "TOEIC 650+ Tối 2-4-6"]),
    ];

    await t.test("rows: conversations by activity, then the other contacts by name", () => {
      const rows = model.inboxRows(conversations, contacts);
      assert.deepEqual(
        rows.map((r) => [r.name, r.conversation?.id ?? null, r.unread, r.classes.length]),
        [
          ["Trần Dũng", C2, 0, 0],
          ["Nguyễn An", C1, 2, 1],
          ["Đỗ Bình", null, 0, 2],
          ["Lê Chi", null, 0, 1],
        ],
      );
      assert.deepEqual(model.classNamesOf(contacts), ["Lớp E2E 192851", "TOEIC 650+ Tối 2-4-6"]);
    });

    await t.test(
      "filters: class, then a search that ignores accents and reads the last message",
      () => {
        const rows = model.inboxRows(conversations, contacts);
        const names = (list) => list.map((r) => r.name);
        assert.deepEqual(names(model.filterRows(rows, "Lớp E2E 192851", "")), [
          "Đỗ Bình",
          "Lê Chi",
        ]);
        assert.deepEqual(names(model.filterRows(rows, "", "do binh")), ["Đỗ Bình"]);
        assert.deepEqual(names(model.filterRows(rows, "", "nop bai")), ["Nguyễn An"]);
        assert.deepEqual(names(model.filterRows(rows, "", "650")), ["Nguyễn An", "Đỗ Bình"]);
        assert.deepEqual(names(model.filterRows(rows, "", "")), names(rows));
      },
    );

    await t.test(
      "mark all read: badges clear at once, one PUT per unread conversation",
      async () => {
        const calls = [];
        let failRead = false;
        const list = [
          conversation(C1, AN, "Nguyễn An", { unreadCount: 2 }),
          conversation(C2, DUNG, "Trần Dũng", { unreadCount: 1 }),
        ];
        const api = {
          conversations: async () => {
            calls.push("conversations");
            return structuredClone(list);
          },
          unread: async () => ({ conversations: 2, messages: 3 }),
          read: async (id) => {
            calls.push(`read:${id}`);
            if (failRead) throw new Error("offline");
          },
          contacts: async () => [],
        };
        const store = createMessagingStore({ api });
        store.getState().start(TEACHER);
        await store.getState().loadConversations();
        assert.deepEqual(store.getState().unread, { conversations: 2, messages: 3 });

        calls.length = 0;
        await store.getState().markAllRead();
        assert.deepEqual(calls.sort(), [`read:${C1}`, `read:${C2}`]);
        assert.deepEqual(
          store.getState().conversations.map((c) => c.unreadCount),
          [0, 0],
        );
        assert.deepEqual(store.getState().unread, { conversations: 0, messages: 0 });

        // Nothing unread: no requests.
        calls.length = 0;
        await store.getState().markAllRead();
        assert.deepEqual(calls, []);

        // A failed PUT reloads the list, so the badge the server still counts comes back.
        list[0].unreadCount = 4;
        await store.getState().loadConversations();
        failRead = true;
        calls.length = 0;
        await store.getState().markAllRead();
        await sleep(0);
        assert.ok(calls.includes("conversations"));
        assert.equal(store.getState().conversations.find((c) => c.id === C1).unreadCount, 4);
        store.getState().stop?.();
      },
    );
  } finally {
    await server.close();
  }
});
