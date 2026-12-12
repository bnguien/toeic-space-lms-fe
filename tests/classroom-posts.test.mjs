import assert from "node:assert/strict";
import test from "node:test";
import { act, createElement as h } from "react";
import { JSDOM } from "jsdom";
import { createServer } from "vite";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { destination, isPostNotice } from "../src/modules/notifications/destination.ts";

const CLASS_A = "11111111-1111-4111-8111-111111111111";
const CLASS_B = "22222222-2222-4222-8222-222222222222";
const TEACHER = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const STUDENT = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const OTHER = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

const problem = (status, code) =>
  Object.assign(new Error(`HTTP ${status}`), {
    isAxiosError: true,
    response: { status, data: code ? { status, code } : "" },
  });

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Minimal HubConnection stand-in recording every call. */
class FakeHub {
  state = "Disconnected";
  handlers = {};
  calls = [];
  starts = 0;
  stops = 0;
  deny = new Set();
  constructor(token) {
    this.token = token;
  }
  async start() {
    this.starts += 1;
    this.state = "Connected";
  }
  async stop() {
    this.stops += 1;
    this.state = "Disconnected";
  }
  async invoke(name, classId) {
    this.calls.push(`${name}:${classId}`);
    if (name === "JoinClassroom" && this.deny.has(classId))
      throw new Error("Failed to invoke 'JoinClassroom'. HubException: classroom_access_denied");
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

const change = (classId, postId, eventId = crypto.randomUUID(), replyId = null) => ({
  eventId,
  classId,
  postId,
  replyId,
  occurredAt: "2026-12-12T08:00:00Z",
});

test("notification deep links for classroom posts stay inside the recipient's workspace", () => {
  const studentPath = `/my-classes/${CLASS_A}?tab=posts&postId=p1&postType=Announcement`;
  const teacherPath = `/teacher/classes?class=${CLASS_A}&view=posts&postId=p1&postType=Discussion&replyId=r1`;
  assert.ok(isPostNotice("ClassPostCreated") && isPostNotice("ClassPostReplyCreated"));
  assert.equal(destination("ClassPostCreated", studentPath, "User", "p1"), studentPath);
  assert.equal(destination("ClassPostReplyCreated", teacherPath, "Teacher", "p1"), teacherPath);
  // Another role's path, foreign keys, encoded or absolute paths fall back to the class list.
  assert.equal(destination("ClassPostCreated", studentPath, "Teacher", "p1"), "/teacher/classes");
  assert.equal(destination("ClassPostCreated", `${studentPath}&next=/x`, "User"), "/my-classes");
  assert.equal(destination("ClassPostCreated", "//evil.test/my-classes/x", "User"), "/my-classes");
  assert.equal(
    destination("ClassPostCreated", `/my-classes/${CLASS_A}?tab=posts`, "User"),
    "/my-classes",
  );
  assert.equal(
    destination(
      "ClassPostReplyCreated",
      `/admin/classes/list/${CLASS_A}?tab=posts&postId=p1`,
      "Admin",
    ),
    `/admin/classes/list/${CLASS_A}`,
  );
});

test("classroom posts: rules, ClassroomHub lifecycle and the shared feed", async (t) => {
  const dom = new JSDOM('<div id="root"></div>', { url: "http://localhost/" });
  const { window } = dom;
  const { document } = window;
  for (const name of [
    "window",
    "document",
    "navigator",
    "HTMLElement",
    "Event",
    "File",
    "FormData",
  ])
    Object.defineProperty(globalThis, name, {
      configurable: true,
      value: name === "window" ? window : window[name],
    });
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  window.HTMLElement.prototype.scrollIntoView = () => {};
  window.HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  window.HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  const server = await createServer({
    cacheDir: "node_modules/.vite-classroom-posts-tests",
    server: { middlewareMode: true, ws: false, watch: null },
    appType: "custom",
  });
  const load = (path) => server.ssrLoadModule(path);
  try {
    const rules = await load("/src/modules/classroom/utils/posts.ts");
    const { ClassroomHubClient } = await load("/src/modules/classroom/api/classroomHub.ts");

    await t.test("file, text and permission rules mirror the Backend contract", () => {
      const file = (name, size = 10, type = "") =>
        new window.File(["x".repeat(size)], name, { type });
      assert.equal(rules.postFileError(file("de-thi.pdf")), null);
      assert.match(rules.postFileError(file("virus.exe")), /không thuộc định dạng/);
      assert.match(rules.postFileError(file("rong.pdf", 0)), /tệp rỗng/);
      assert.match(rules.postFileError(file(`${"a".repeat(252)}.pdf`)), /255/);
      const big = file("big.mp4");
      Object.defineProperty(big, "size", { value: rules.POST_FILE_MAX_BYTES + 1 });
      assert.match(rules.postFileError(big), /50 MB/);
      assert.equal(rules.withPostFileType(file("nghe.m4a", 3, "audio/x-m4a")).type, "audio/mp4");
      assert.equal(
        rules.withPostFileType(file("bai.docx")).type.endsWith("wordprocessingml.document"),
        true,
      );
      assert.equal(rules.textError("Xin chào\nlớp\tA", 100, "Nội dung"), null);
      assert.match(rules.textError("<b>x</b>", 100, "Nội dung"), /“<”/);
      assert.match(rules.textError("a\u0007", 100, "Nội dung"), /điều khiển/);
      assert.match(rules.textError("a".repeat(201), 200, "Tiêu đề"), /200/);

      const post = (extra) => ({
        postType: "Discussion",
        authorId: STUDENT,
        allowReplies: true,
        ...extra,
      });
      const student = { id: STUDENT, role: "User" };
      const teacher = { id: TEACHER, role: "Teacher" };
      assert.deepEqual(rules.postPermissions(post(), student), {
        edit: true,
        remove: true,
        moderate: false,
        reply: true,
      });
      assert.deepEqual(rules.postPermissions(post({ authorId: OTHER }), student), {
        edit: false,
        remove: false,
        moderate: false,
        reply: true,
      });
      // Staff moderate (delete, pin, lock) but never rewrite another member's post.
      assert.deepEqual(rules.postPermissions(post(), teacher), {
        edit: false,
        remove: true,
        moderate: true,
        reply: true,
      });
      assert.equal(
        rules.postPermissions(post({ postType: "Announcement", authorId: TEACHER }), teacher).edit,
        true,
      );
      assert.equal(
        rules.postPermissions(post({ postType: "Assignment", authorId: TEACHER }), teacher).edit,
        false,
      );
      assert.equal(
        rules.postPermissions(post({ postType: "Material", authorId: null }), student).remove,
        false,
      );
      assert.deepEqual(rules.replyPermissions({ authorId: OTHER }, teacher), {
        edit: false,
        remove: true,
      });
      assert.deepEqual(rules.replyPermissions({ authorId: OTHER }, student), {
        edit: false,
        remove: false,
      });

      assert.equal(
        rules.isEdited({ createdAt: "2026-12-12T08:00:00Z", updatedAt: "2026-12-12T08:00:00Z" }),
        false,
      );
      assert.equal(
        rules.isEdited({ createdAt: "2026-12-12T08:00:00Z", updatedAt: "2026-12-12T08:05:00Z" }),
        true,
      );
      assert.equal(rules.isFeatureUnavailable(problem(404)), true);
      assert.equal(rules.isFeatureUnavailable(problem(404, "post_not_found")), false);
      assert.equal(rules.isClassAccessLost(problem(404, "class_not_found")), true);
      assert.equal(rules.isClassAccessLost(problem(403, "forbidden_class")), true);
      assert.equal(
        rules.postErrorMessage(problem(409, "replies_disabled"), "x"),
        "Bài đăng này đã tắt phản hồi.",
      );
      assert.equal(
        rules.postErrorMessage(new Error("stack trace"), "Không tải được."),
        "Không tải được.",
      );

      const assignment = { postType: "Assignment", classId: CLASS_A, referenceId: "as1" };
      assert.equal(
        rules.resourceLink(assignment, "student").to,
        `/my-classes/${CLASS_A}/assignments/as1`,
      );
      assert.equal(
        rules.resourceLink(assignment, "teacher").to,
        `/teacher/classes?class=${CLASS_A}&view=assignments&assignment=as1`,
      );
      assert.equal(
        rules.resourceLink({ postType: "Material", classId: CLASS_A }, "student").label,
        "Xem tài liệu",
      );
      assert.equal(
        rules.resourceLink(
          {
            postType: "Session",
            classId: CLASS_A,
            resource: { kind: "session", classSessionId: "s1" },
          },
          "student",
        ).to,
        "/my-classes/sessions/s1",
      );
      assert.equal(
        rules.resourceLink(
          { postType: "Session", classId: CLASS_A, resource: { kind: "room" } },
          "teacher",
        ),
        null,
      );
    });

    await t.test(
      "ClassroomHub: one connection, join/leave, isolation, dedupe, reconnect, denial, sign-out",
      async () => {
        const hubs = [];
        let auth = { userId: TEACHER, accessToken: "token-1" };
        const client = new ClassroomHubClient(
          (token) => {
            const hub = new FakeHub(token);
            hubs.push(hub);
            return hub;
          },
          () => auth,
        );
        const subscriber = () => {
          const log = { events: [], joined: [], denied: 0, status: [] };
          return {
            log,
            onEvent: (name, change) => log.events.push(`${name}:${change.postId}`),
            onJoined: (rejoined) => log.joined.push(rejoined),
            onDenied: () => (log.denied += 1),
            onStatus: (status) => log.status.push(status),
          };
        };
        // Strict Mode mounts, unmounts and mounts again: still one connection, joined once more.
        const first = subscriber();
        client.subscribe(TEACHER, CLASS_A, first)();
        const a = subscriber();
        const leaveA = client.subscribe(TEACHER, CLASS_A, a);
        await sleep(5);
        assert.equal(hubs.length, 1);
        assert.equal(hubs[0].starts, 1);
        assert.equal(hubs[0].token(), "token-1");
        assert.deepEqual(a.log.joined, [false]);
        assert.ok(a.log.status.includes("connected"));

        hubs[0].emit("PostCreated", change(CLASS_A, "p1", "e1"));
        hubs[0].emit("PostCreated", change(CLASS_A, "p1", "e1"));
        // Same id, different event (PostCreated uses the post id, PostReplyCreated the reply id).
        hubs[0].emit("PostReplyCreated", change(CLASS_A, "p1", "e1", "e1"));
        hubs[0].emit("PostHeartChanged", change(CLASS_B, "p9"));
        assert.deepEqual(a.log.events, ["PostCreated:p1", "PostReplyCreated:p1"]);
        assert.deepEqual(first.log.events, [], "an unsubscribed view never receives events");

        // Switching classes leaves the old group and joins the new one.
        leaveA();
        const b = subscriber();
        const leaveB = client.subscribe(TEACHER, CLASS_B, b);
        await sleep(5);
        assert.ok(hubs[0].calls.includes(`LeaveClassroom:${CLASS_A}`));
        assert.ok(hubs[0].calls.includes(`JoinClassroom:${CLASS_B}`));
        hubs[0].emit("PostUpdated", change(CLASS_A, "p1"));
        hubs[0].emit("PostUpdated", change(CLASS_B, "p2"));
        assert.deepEqual(b.log.events, ["PostUpdated:p2"]);

        // Membership does not survive a reconnect: join again and ask the view to resync.
        hubs[0].reconnecting();
        assert.equal(b.log.status.at(-1), "reconnecting");
        hubs[0].reconnected();
        await sleep(5);
        assert.equal(hubs[0].calls.filter((call) => call === `JoinClassroom:${CLASS_B}`).length, 2);
        assert.deepEqual(b.log.joined, [false, true]);

        // The event history is bounded.
        for (let index = 0; index < 700; index += 1)
          hubs[0].emit("PostHeartChanged", change(CLASS_B, "p2"));
        assert.ok(client.seen.size <= 500);

        // Revoked access is reported to the view.
        hubs[0].deny.add(CLASS_A);
        const denied = subscriber();
        client.subscribe(TEACHER, CLASS_A, denied);
        await sleep(5);
        assert.equal(denied.log.denied, 1);

        // Another account (or sign-out) never reuses the previous user's connection or token.
        auth = { userId: STUDENT, accessToken: "token-2" };
        leaveB();
        const student = subscriber();
        const leaveStudent = client.subscribe(STUDENT, CLASS_A, student);
        await sleep(5);
        assert.equal(hubs.length, 2);
        assert.equal(hubs[0].stops, 1);
        assert.equal(hubs[0].token(), "", "the old connection cannot obtain the new user's token");
        assert.equal(hubs[1].token(), "token-2");
        hubs[0].handlers.PostCreated?.(change(CLASS_A, "p1"));
        assert.deepEqual(student.log.events, []);

        // The last view leaving stops the connection after a short grace period.
        leaveStudent();
        assert.equal(hubs[1].stops, 0);
        await sleep(1600);
        assert.equal(hubs[1].stops, 1);
      },
    );

    // ── Feed UI against an in-memory Backend ──
    const { ClassroomPosts } = await load(
      "/src/modules/classroom/components/posts/ClassroomPosts.tsx",
    );
    const { postsApi, postKeys } = await load("/src/modules/classroom/api/posts.api.ts");
    const { classroomHub } = await load("/src/modules/classroom/hooks/usePostsRealtime.ts");
    const { useAuthStore } = await load("/src/modules/auth/store/auth.store.ts");
    const { useToastStore } = await load("/src/shared/components/ui/Toast/toast-store.ts");

    const hubs = [];
    classroomHub.factory = (token) => {
      const hub = new FakeHub(token);
      hubs.push(hub);
      return hub;
    };
    const hub = () => hubs.at(-1);

    let clock = 0;
    const stamp = () => new Date(Date.UTC(2026, 11, 1, 0, 0, clock++)).toISOString();
    const db = new Map();
    const replies = new Map();
    const calls = [];
    const make = (classId, extra = {}) => {
      const createdAt = stamp();
      const post = {
        id: crypto.randomUUID(),
        classId,
        postType: "Discussion",
        authorId: STUDENT,
        authorName: "Minh",
        avatarUrl: null,
        title: null,
        content: "Nội dung",
        createdAt,
        updatedAt: createdAt,
        isPinned: false,
        pinnedAt: null,
        allowReplies: true,
        referenceId: null,
        replyCount: 0,
        heartCount: 0,
        hearts: new Set(),
        attachments: [],
        ...extra,
      };
      db.set(post.id, post);
      return post;
    };
    let me = TEACHER;
    const view = ({ hearts, ...post }) => ({
      ...post,
      heartCount: hearts.size,
      isHeartedByMe: hearts.has(me),
      replyCount: (replies.get(post.id) ?? []).length,
    });
    const ordered = (classId) =>
      [...db.values()]
        .filter((post) => post.classId === classId)
        .sort(
          (a, b) =>
            Number(b.isPinned) - Number(a.isPinned) ||
            (b.pinnedAt ?? "").localeCompare(a.pinnedAt ?? "") ||
            b.createdAt.localeCompare(a.createdAt),
        );
    let listFailure = null;
    const gate = { heart: null, upload: null };
    postsApi.list = async (classId, page) => {
      calls.push(`list:${classId}:${page}`);
      if (listFailure) throw listFailure;
      const all = ordered(classId);
      return {
        items: all.slice((page - 1) * 20, page * 20).map(view),
        page,
        pageSize: 20,
        totalCount: all.length,
      };
    };
    postsApi.get = async (classId, postId) => {
      calls.push(`get:${postId}`);
      const post = db.get(postId);
      if (!post || post.classId !== classId) throw problem(404, "post_not_found");
      return view(post);
    };
    let createFailure = null;
    postsApi.create = async (classId, input) => {
      calls.push(`create:${input.postType}:${input.attachmentIds.length}`);
      if (createFailure) {
        const failure = createFailure;
        createFailure = null;
        throw failure;
      }
      const post = make(classId, {
        ...input,
        authorId: me,
        authorName: me === TEACHER ? "Cô Lan" : "Minh",
      });
      return { id: post.id };
    };
    postsApi.update = async (_, postId, input) => {
      calls.push(`update:${postId}`);
      Object.assign(db.get(postId), input, { updatedAt: stamp() });
    };
    postsApi.remove = async (_, postId) => {
      calls.push(`remove:${postId}`);
      db.delete(postId);
    };
    postsApi.setPinned = async (_, postId, isPinned) => {
      calls.push(`pin:${isPinned}`);
      Object.assign(db.get(postId), { isPinned, pinnedAt: isPinned ? stamp() : null });
    };
    postsApi.setAllowReplies = async (_, postId, allow) => {
      calls.push(`replies:${allow}`);
      db.get(postId).allowReplies = allow;
    };
    postsApi.heart = async (_, postId, on) => {
      calls.push(`heart:${on}`);
      if (gate.heart) await gate.heart.promise;
      if (gate.heartFailure) throw gate.heartFailure;
      const post = db.get(postId);
      post.hearts[on ? "add" : "delete"](me);
      return { postId, heartCount: post.hearts.size, isHeartedByMe: on };
    };
    postsApi.replies = async (_, postId, page) => {
      calls.push(`replies-list:${postId}`);
      const items = replies.get(postId) ?? [];
      return {
        items: items.slice((page - 1) * 20, page * 20),
        page,
        pageSize: 20,
        totalCount: items.length,
      };
    };
    postsApi.createReply = async (_, postId, content) => {
      calls.push(`reply:${content}`);
      if (!db.get(postId).allowReplies) throw problem(409, "replies_disabled");
      const at = stamp();
      const reply = {
        id: crypto.randomUUID(),
        postId,
        authorId: me,
        authorName: "Cô Lan",
        avatarUrl: null,
        content,
        createdAt: at,
        updatedAt: at,
      };
      replies.set(postId, [...(replies.get(postId) ?? []), reply]);
      return { id: reply.id };
    };
    postsApi.upload = async (_, file, { onProgress, signal }) => {
      calls.push(`upload:${file.name}:${file.type}`);
      onProgress?.(0.5);
      if (gate.upload) await gate.upload.promise;
      if (signal?.aborted) throw new Error("aborted");
      if (file.name.startsWith("loi")) {
        if (!gate.uploadFailures) gate.uploadFailures = 0;
        gate.uploadFailures += 1;
        if (gate.uploadFailures === 1) throw problem(500);
      }
      return {
        id: crypto.randomUUID(),
        fileName: file.name,
        contentType: file.type,
        sizeBytes: file.size,
      };
    };
    postsApi.discardUpload = async (_, id) => {
      calls.push(`discard:${id}`);
    };
    let downloads = 0;
    postsApi.downloadUrl = async () => {
      downloads += 1;
      return `https://r2.example/signed-${downloads}`;
    };
    const opened = [];
    window.open = () => {
      const tab = { location: { href: "" }, close() {} };
      opened.push(tab);
      return tab;
    };

    const deferred = () => {
      let resolve;
      const promise = new Promise((done) => (resolve = done));
      return { promise, resolve };
    };
    const signIn = (id, role) => {
      me = id;
      useAuthStore.setState({
        status: "authenticated",
        user: { id, role, fullName: id, email: "" },
        accessToken: `t-${id}`,
      });
    };
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const root = (await import("react-dom/client")).createRoot(document.getElementById("root"));
    const render = (classId, space, url = "/") =>
      act(async () => {
        root.render(
          h(
            MemoryRouter,
            { key: url, initialEntries: [url] },
            h(QueryClientProvider, { client }, h(ClassroomPosts, { classId, space })),
          ),
        );
      });
    const reach = async (condition, message) => {
      for (let attempt = 0; attempt < 150 && !condition(); attempt += 1)
        await act(async () => {
          await sleep(10);
        });
      assert.ok(condition(), message);
    };
    const text = () => document.body.textContent;
    const buttons = (scope = document.body) => [...scope.querySelectorAll("button")];
    const button = (label, scope) =>
      buttons(scope).find(
        (item) => item.textContent.trim() === label || item.getAttribute("aria-label") === label,
      );
    const card = (post) => document.getElementById(`post-${post.id}`);
    const openMenu = async (post) => {
      await act(async () =>
        card(post).querySelector('button[aria-label="Thao tác bài đăng"]').click(),
      );
      return [...document.querySelectorAll('[role="menuitem"]')].map((item) =>
        item.textContent.trim(),
      );
    };
    const closeMenu = () =>
      act(async () =>
        document.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Escape" })),
      );
    const menuItem = (label) =>
      [...document.querySelectorAll('[role="menuitem"]')].find(
        (item) => item.textContent.trim() === label,
      );
    const type = (element, value) => {
      assert.ok(element, "input or Tiptap editor exists");
      if (element.matches('.tiptap[role="textbox"]')) {
        element.editor.commands.setContent({
          type: "doc",
          content: value.split("\n").map((line) => ({
            type: "paragraph",
            content: line ? [{ type: "text", text: line }] : [],
          })),
        });
        return;
      }
      const proto =
        element.tagName === "TEXTAREA" ? window.HTMLTextAreaElement : window.HTMLInputElement;
      Object.getOwnPropertyDescriptor(proto.prototype, "value").set.call(element, value);
      element.dispatchEvent(new window.Event("input", { bubbles: true }));
    };
    const pick = (input, files) =>
      act(async () => {
        Object.defineProperty(input, "files", { configurable: true, value: files });
        input.dispatchEvent(new window.Event("change", { bubbles: true }));
      });

    // An older pinned announcement, 21 discussions and a newer assignment post.
    const pinned = make(CLASS_A, {
      postType: "Announcement",
      authorId: TEACHER,
      authorName: "Cô Lan",
      title: "Lịch thi",
      content: "Thi thử thứ Bảy",
      isPinned: true,
      pinnedAt: stamp(),
    });
    const discussions = Array.from({ length: 21 }, (_, index) =>
      make(CLASS_A, { content: `Thảo luận ${index + 1}\nDòng hai` }),
    );
    const assignment = make(CLASS_A, {
      postType: "Assignment",
      authorId: TEACHER,
      authorName: "Cô Lan",
      title: "Practice Set — Reading Part 5",
      content: "PracticeSet · Mở: 2026-12-01",
      referenceId: "as-1",
      resource: {
        kind: "PracticeSet",
        availableFrom: "2026-12-01T00:00:00Z",
        dueAt: "2026-12-15T16:59:00Z",
      },
    });
    const oldest = discussions[0];
    const withFile = discussions[20];
    withFile.attachments = [
      {
        id: "f1",
        fileName: "TOEIC Part 5.pdf",
        contentType: "application/pdf",
        sizeBytes: 2_516_582,
      },
    ];
    const classBPost = make(CLASS_B, { content: "Chỉ thuộc lớp B" });

    try {
      await t.test(
        "teacher feed: skeleton, server order, pinned post, system card, pagination",
        async () => {
          signIn(TEACHER, "Teacher");
          const slow = deferred();
          const list = postsApi.list;
          postsApi.list = async (...args) => {
            await slow.promise;
            return list(...args);
          };
          await render(CLASS_A, "teacher");
          assert.ok(document.querySelector('[aria-label="Đang tải bài đăng"]'), "loading skeleton");
          slow.resolve();
          postsApi.list = list;
          await reach(() => card(pinned));
          const order = [...document.querySelectorAll("article")].map((item) => item.id);
          assert.equal(
            order[0],
            `post-${pinned.id}`,
            "pinned post first, as the server ordered it",
          );
          assert.match(card(pinned).textContent, /Đã ghim/);
          assert.match(card(pinned).textContent, /Lịch thi/);
          assert.equal(order.length, 20);
          assert.equal(card(oldest), null, "only the first page is loaded");
          assert.match(
            card(withFile).querySelector("p").textContent,
            /Thảo luận 21\nDòng hai/,
            "line breaks kept as text",
          );
          assert.match(card(assignment).textContent, /Bài tập mới/);
          assert.match(card(assignment).textContent, /Hạn nộp/);
          const open = [...card(assignment).querySelectorAll("a")].find(
            (link) => link.textContent === "Xem bài tập",
          );
          assert.equal(
            open.getAttribute("href"),
            `/teacher/classes?class=${CLASS_A}&view=assignments&assignment=as-1`,
          );
          assert.equal(
            await openMenu(assignment).then((items) => items.includes("Chỉnh sửa")),
            false,
            "system posts are never edited by hand",
          );
          await closeMenu();

          // A new post between page requests shifts offsets: the overlap must not render twice.
          make(CLASS_A, { content: "Bài mới chen giữa" });
          await act(async () => button("Tải thêm bài đăng").click());
          await reach(() => card(oldest));
          const ids = [...document.querySelectorAll("article")].map((item) => item.id);
          assert.equal(new Set(ids).size, ids.length, "no duplicate posts");
          assert.equal(button("Tải thêm bài đăng"), undefined);
        },
      );

      await t.test(
        "teacher creates an announcement; validation and failures keep the draft",
        async () => {
          await act(async () => button("Đăng bài").click());
          const dialog = () => document.querySelector("dialog[open]");
          assert.ok(dialog());
          assert.equal(
            button("Thông báo", dialog()).getAttribute("aria-pressed"),
            "true",
            "staff default to announcements",
          );
          assert.ok(button("Thảo luận", dialog()));
          const submit = () => [...dialog().querySelectorAll('button[type="submit"]')][0];
          await act(async () => submit().click());
          assert.match(dialog().textContent, /Nhập nội dung hoặc đính kèm tệp/);
          await reach(() => dialog().querySelector('.tiptap[role="textbox"]'));
          const content = dialog().querySelector('.tiptap[role="textbox"]');
          await act(async () => type(content, "Xem <script>"));
          assert.equal(
            content.editor.getMarkdown().includes("<"),
            false,
            "Tiptap escapes HTML-like text before sending Markdown",
          );
          await act(async () => type(content, "x".repeat(10_001)));
          await act(async () => submit().click());
          assert.match(dialog().textContent, /Nội dung tối đa 10\.000 ký tự/);
          await act(async () => type(content, "Các bạn ôn Part 5 nhé.\nCảm ơn."));
          await act(async () => content.editor.chain().selectAll().toggleBold().run());
          assert.match(
            content.editor.getMarkdown(),
            /\*\*Các bạn ôn Part 5 nhé\.\*\*/,
            "formatting is serialized as Markdown",
          );
          createFailure = problem(500);
          await act(async () => submit().click());
          await reach(() => /Không thể đăng bài/.test(dialog()?.textContent ?? ""));
          assert.equal(
            dialog()
              .querySelector('.tiptap[role="textbox"]')
              .editor.getText({ blockSeparator: "\n" }),
            "Các bạn ôn Part 5 nhé.\nCảm ơn.",
            "draft preserved",
          );
          await act(async () => submit().click());
          await reach(() => !dialog());
          assert.equal(calls.filter((call) => call.startsWith("create:")).length, 2);
          assert.ok(calls.includes("create:Announcement:0"));
          await reach(() => text().includes("Các bạn ôn Part 5 nhé."));
          await reach(() =>
            [...document.querySelectorAll("article .tiptap strong")].some(
              (node) => node.textContent === "Các bạn ôn Part 5 nhé.",
            ),
          );
        },
      );

      await t.test(
        "attachments: rejection, progress, failure and retry, removal, authorized download",
        async () => {
          await act(async () => button("Đăng bài").click());
          const dialog = document.querySelector("dialog[open]");
          const input = dialog.querySelector('input[type="file"]');
          await pick(input, [
            new window.File(["x"], "setup.exe", { type: "application/x-msdownload" }),
          ]);
          assert.match(dialog.textContent, /không thuộc định dạng/);
          assert.equal(
            calls.some((call) => call.startsWith("upload:setup")),
            false,
            "invalid files are never uploaded",
          );

          gate.upload = deferred();
          await pick(input, [
            new window.File(["pdf"], "de.pdf", { type: "application/pdf" }),
            new window.File(["audio"], "loi.m4a", { type: "audio/x-m4a" }),
          ]);
          await reach(() => /Đang tải 50%/.test(dialog.textContent));
          assert.ok(dialog.querySelector('[role="progressbar"]'));
          assert.ok(calls.includes("upload:loi.m4a:audio/mp4"), "canonical MIME declared");
          const submit = dialog.querySelector('button[type="submit"]');
          assert.equal(submit.disabled, true, "cannot post while uploading");
          gate.upload.resolve();
          gate.upload = null;
          await reach(
            () =>
              /Đã tải lên/.test(dialog.textContent) &&
              /Tải tệp thất bại|HTTP|thử lại/i.test(dialog.textContent),
          );
          await act(async () => button("Tải lại loi.m4a", dialog).click());
          await reach(() => dialog.textContent.split("Đã tải lên").length === 3);
          await act(async () => button("Gỡ loi.m4a", dialog).click());
          assert.ok(
            calls.some((call) => call.startsWith("discard:")),
            "removed upload is discarded",
          );
          await reach(() => dialog.querySelector('.tiptap[role="textbox"]'));
          await act(async () =>
            type(dialog.querySelector('.tiptap[role="textbox"]'), "Tài liệu kèm theo"),
          );
          await act(async () => dialog.querySelector('button[type="submit"]').click());
          await reach(() => !document.querySelector("dialog[open]"));
          assert.ok(
            calls.includes("create:Discussion:1") || calls.includes("create:Announcement:1"),
          );

          // Every open asks for a fresh signed URL, so an expired one is never reused.
          const file = card(withFile).querySelector(
            'button[aria-label="Mở hoặc tải TOEIC Part 5.pdf"]',
          );
          assert.match(card(withFile).textContent, /PDF · 2\.4 MB/);
          await act(async () => file.click());
          await reach(() => opened.length === 1 && opened[0].location.href);
          await act(async () => file.click());
          await reach(() => opened.length === 2 && opened[1].location.href);
          assert.equal(downloads, 2);
          assert.notEqual(opened[0].location.href, opened[1].location.href);
        },
      );

      await t.test("hearts: optimistic toggle, repeated clicks, failure rollback", async () => {
        const heart = () => card(oldest).querySelector("button[aria-pressed]");
        assert.equal(heart().getAttribute("aria-pressed"), "false");
        gate.heart = deferred();
        await act(async () => heart().click());
        await reach(() => heart().getAttribute("aria-pressed") === "true", "optimistic heart");
        assert.equal(heart().getAttribute("aria-busy"), "true");
        assert.equal(heart().textContent, "1");
        await act(async () => heart().click());
        await act(async () => heart().click());
        assert.equal(
          calls.filter((call) => call.startsWith("heart:")).length,
          1,
          "clicks during a request are ignored",
        );
        gate.heart.resolve();
        gate.heart = null;
        await reach(() => heart().getAttribute("aria-busy") === null);
        assert.equal(oldest.hearts.has(TEACHER), true);
        gate.heartFailure = problem(500);
        await act(async () => heart().click());
        await reach(() => /Không thể cập nhật lượt thả tim/.test(card(oldest).textContent));
        assert.equal(
          heart().getAttribute("aria-pressed"),
          "true",
          "rolled back to the server state",
        );
        assert.equal(heart().textContent, "1");
        gate.heartFailure = null;
      });

      await t.test(
        "moderation: menus follow permissions, pin reorders, replies lock and delete",
        async () => {
          const items = await openMenu(oldest);
          assert.deepEqual(
            items,
            ["Ghim bài đăng", "Tắt phản hồi", "Xóa bài đăng"],
            "staff moderate but do not edit others' posts",
          );
          await act(async () => menuItem("Ghim bài đăng").click());
          await reach(
            () => document.querySelector("article")?.id === `post-${oldest.id}`,
            "pinned post moves to the top",
          );
          assert.match(card(oldest).textContent, /Đã ghim/);

          await openMenu(oldest);
          await act(async () => menuItem("Tắt phản hồi").click());
          await reach(() => /đã tắt phản hồi/.test(card(oldest).textContent));
          await act(async () =>
            buttons(card(oldest))
              .find((item) => item.textContent.trim().startsWith("Trả lời"))
              .click(),
          );
          await reach(() =>
            /Bạn vẫn xem được các phản hồi trước đó/.test(card(oldest).textContent),
          );
          assert.equal(
            card(oldest).querySelector("textarea"),
            null,
            "reply composer hidden while locked",
          );

          await openMenu(oldest);
          await act(async () => menuItem("Bật phản hồi").click());
          await reach(() => card(oldest).querySelector("textarea"));
          const box = card(oldest).querySelector("textarea");
          await act(async () => type(box, "Đã nhận"));
          await act(async () => button("Gửi", card(oldest)).click());
          await reach(() => /Đã nhận/.test(card(oldest).querySelector("ul")?.textContent ?? ""));
          assert.equal(
            card(oldest).querySelector("textarea").value,
            "",
            "reply box cleared after success",
          );
          await reach(() => /1 phản hồi/.test(card(oldest).textContent));

          await openMenu(oldest);
          await act(async () => menuItem("Xóa bài đăng").click());
          const confirm = document.querySelector("dialog[open]");
          assert.match(confirm.textContent, /Xóa bài đăng\?/);
          await act(async () => button("Xóa bài đăng", confirm).click());
          await reach(() => !card(oldest));
          assert.ok(calls.includes(`remove:${oldest.id}`));
        },
      );

      await t.test("ClassroomHub events refresh REST state without toasts", async () => {
        await reach(() => hub()?.calls.includes(`JoinClassroom:${CLASS_A}`));
        useToastStore.setState({ items: [] });
        const target = discussions[5];
        target.hearts.add(STUDENT);
        calls.length = 0;
        for (let index = 0; index < 5; index += 1)
          hub().emit("PostHeartChanged", change(CLASS_A, target.id));
        hub().emit("PostHeartChanged", change(CLASS_B, classBPost.id));
        await reach(() => card(target).querySelector("button[aria-pressed]").textContent === "1");
        assert.equal(
          calls.filter((call) => call === `get:${target.id}`).length,
          1,
          "a burst is coalesced into one read",
        );
        assert.equal(
          calls.some((call) => call.includes(classBPost.id)),
          false,
          "other classes are ignored",
        );
        assert.equal(
          card(target).querySelector("button[aria-pressed]").getAttribute("aria-pressed"),
          "false",
          "personal state comes from REST",
        );

        const created = make(CLASS_A, { content: "Đăng từ phiên khác" });
        hub().emit("PostCreated", change(CLASS_A, created.id, created.id));
        hub().emit("PostCreated", change(CLASS_A, created.id, created.id));
        await reach(() => card(created));
        db.delete(discussions[6].id);
        hub().emit("PostDeleted", change(CLASS_A, discussions[6].id));
        await reach(() => !card(discussions[6]));

        // Reconnect: join again and read the class from REST.
        const lists = calls.filter((call) => call.startsWith("list:")).length;
        hub().reconnected();
        await reach(() => calls.filter((call) => call.startsWith("list:")).length > lists);
        assert.equal(hub().calls.filter((call) => call === `JoinClassroom:${CLASS_A}`).length, 2);
        assert.deepEqual(useToastStore.getState().items, [], "ClassroomHub never raises toasts");
      });

      await t.test("switching classes shows no stale posts and moves the group", async () => {
        const slow = deferred();
        const list = postsApi.list;
        postsApi.list = async (...args) => {
          if (args[0] === CLASS_B) await slow.promise;
          return list(...args);
        };
        await render(CLASS_B, "teacher");
        assert.equal(card(pinned), null, "class A posts are gone while class B loads");
        slow.resolve();
        postsApi.list = list;
        await reach(() => card(classBPost));
        await reach(
          () =>
            hub().calls.includes(`LeaveClassroom:${CLASS_A}`) &&
            hub().calls.includes(`JoinClassroom:${CLASS_B}`),
        );
        calls.length = 0;
        hub().emit("PostCreated", change(CLASS_A, "x"));
        await sleep(400);
        assert.equal(calls.length, 0, "events of the previous class do nothing");
      });

      await t.test(
        "student: discussions only, own-post actions, deep link outside the first page",
        async () => {
          // Signing out ends the session and drops account-bound queries (auth endSession).
          client.removeQueries();
          signIn(STUDENT, "User");
          const own = discussions[1];
          await render(
            CLASS_A,
            "student",
            `/my-classes/${CLASS_A}?tab=posts&postId=${own.id}&postType=Discussion`,
          );
          await reach(() => /Bài đăng từ thông báo/.test(text()));
          assert.ok(calls.includes(`get:${own.id}`), "target read through the detail endpoint");
          assert.equal(
            calls.filter((call) => call.startsWith(`list:${CLASS_A}`)).length >= 1,
            true,
          );
          assert.equal(
            calls.some((call) => call === `list:${CLASS_A}:2`),
            false,
            "no paging to find the post",
          );
          assert.equal(document.querySelectorAll(`#post-${own.id}`).length, 1);
          assert.deepEqual(await openMenu(own), ["Chỉnh sửa", "Xóa bài đăng"]);
          await closeMenu();
          assert.equal(
            card(pinned).querySelector('button[aria-label="Thao tác bài đăng"]'),
            null,
            "no staff actions for students",
          );
          const link = [...card(assignment).querySelectorAll("a")].find(
            (item) => item.textContent === "Xem bài tập",
          );
          assert.equal(link.getAttribute("href"), `/my-classes/${CLASS_A}/assignments/as-1`);

          await act(async () => button("Đăng bài").click());
          const dialog = document.querySelector("dialog[open]");
          assert.equal(button("Thông báo", dialog), undefined, "students cannot announce");
          await reach(() => dialog.querySelector('.tiptap[role="textbox"]'));
          await act(async () =>
            type(dialog.querySelector('.tiptap[role="textbox"]'), "Em hỏi về Part 7"),
          );
          await act(async () => dialog.querySelector('button[type="submit"]').click());
          await reach(() => !document.querySelector("dialog[open]"));
          assert.ok(calls.includes("create:Discussion:0"));
        },
      );

      await t.test("deleted deep-link targets, revoked access and a disabled feature", async () => {
        await render(CLASS_A, "student", `/my-classes/${CLASS_A}?tab=posts&postId=missing-post`);
        await reach(() => /không còn khả dụng/.test(text()));

        listFailure = problem(404, "class_not_found");
        await client.resetQueries({ queryKey: postKeys.all(CLASS_B) });
        await render(CLASS_B, "student");
        await reach(() => /Không thể truy cập lớp học/.test(text()));
        assert.equal(
          client.getQueryData(postKeys.feed(CLASS_B)),
          undefined,
          "inaccessible data is dropped",
        );

        listFailure = problem(404);
        await client.resetQueries();
        await render(CLASS_A, "student");
        await reach(() => /chưa được bật/.test(text()));

        listFailure = problem(500);
        await client.resetQueries();
        await render(CLASS_B, "student");
        await reach(() => button("Thử lại"));
        listFailure = null;
        await act(async () => button("Thử lại").click());
        await reach(() => card(classBPost));

        hub().deny.add(CLASS_A);
        await render(CLASS_A, "student");
        await reach(
          () => /Không thể truy cập lớp học/.test(text()),
          "join refused while the page is open",
        );
      });

      await t.test("sign-out stops the connection", async () => {
        const current = hub();
        act(() => root.unmount());
        useAuthStore.setState({ status: "anonymous", user: null, accessToken: null });
        await sleep(20);
        assert.ok(current.stops >= 1);
        assert.equal(current.token(), "");
      });
    } finally {
      try {
        act(() => root.unmount());
      } catch {
        // Already unmounted.
      }
      classroomHub.dispose();
      client.clear();
    }
  } finally {
    await server.close();
    dom.window.close();
  }
});
