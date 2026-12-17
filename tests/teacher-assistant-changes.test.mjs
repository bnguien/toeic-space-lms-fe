import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, createElement as h } from "react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { JSDOM } from "jsdom";
import { createServer } from "vite";

import {
  changesOf,
  readChange,
  readChanges,
  splitTeacherAnswer,
  teacherAnswerToPlainText,
} from "../src/modules/teacher/assistant/utils/teacherBlocks.ts";
import {
  EVENT_ONLY_ENTITIES,
  TEACHER_QUERY_KEYS as K,
  applyTeacherChanges,
  changeLabel,
  changeTarget,
  invalidationKeys,
  invalidationPlan,
  isCurrentPage,
} from "../src/modules/teacher/assistant/utils/teacherChanges.ts";
import { AssistantSession } from "../src/modules/teacher/assistant/utils/assistantSession.ts";
import {
  emitTeacherDataChanged,
  onTeacherDataChanged,
} from "../src/shared/utils/teacherDataChanged.ts";

const CLASS = "3f2a7c1e-1b2c-4d5e-8f90-0a1b2c3d4e5f";
const OTHER = "7d6c5b4a-3a2b-4c1d-8e0f-9a8b7c6d5e4f";
const ASSIGNMENT = "9b8a7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d";
const SESSION = "11111111-2222-4333-8444-555555555555";
const STUDENT = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const MATERIAL = "bbbbbbbb-cccc-4ddd-8eee-ffffffffffff";
const USER = "cccccccc-dddd-4eee-8fff-000000000000";

const change = (entity, action, extra = {}) => ({
  entity,
  action,
  id: null,
  classId: CLASS,
  link: null,
  ...extra,
});

/* ---------- [[changes:]] parsing ---------- */

test("changes block: entities, actions, ids and links are validated; bad items are dropped", () => {
  const block = readChanges({
    changes: [
      {
        entity: "assignment",
        action: "created",
        id: ASSIGNMENT.toUpperCase(),
        classId: CLASS,
        link: `/teacher/classes?class=${CLASS}`,
      },
      { entity: "session", action: "canceled", id: SESSION },
      { entity: "Practice-Set", action: "Created", link: "https://evil.example/teacher" },
      { entity: "grades", action: "created" },
      { entity: "post", action: "deleted" },
      { entity: "message", action: "sent", id: "<script>", link: "/teacher/../admin" },
      "assignment",
    ],
  });
  assert.deepEqual(block.changes, [
    {
      entity: "assignment",
      action: "created",
      id: ASSIGNMENT,
      classId: CLASS,
      link: `/teacher/classes?class=${CLASS}`,
    },
    { entity: "session", action: "cancelled", id: SESSION, classId: null, link: null },
    { entity: "practice_set", action: "created", id: null, classId: null, link: null },
    { entity: "message", action: "sent", id: null, classId: null, link: null },
  ]);
  assert.equal(readChanges({ changes: [{ entity: "x", action: "y" }] }), null);
  assert.equal(readChanges("nope"), null);
  assert.equal(readChange(null), null);
  // A bare array is accepted too.
  assert.equal(readChanges([{ entity: "post", action: "created" }]).changes.length, 1);
});

test("changes block: never shown as text, merged across tokens, also when appended without a line break", () => {
  const answer =
    `Đã giao bài Part 5 cho lớp TOEIC 600. [[changes:{"changes":[{"entity":"assignment","action":"created","id":"${ASSIGNMENT}","classId":"${CLASS}","link":"/teacher/classes?class=${CLASS}&view=assignments"}]}]]\n` +
    '[[changes:{"changes":[{"entity":"message","action":"sent"}]}]]';
  const segments = splitTeacherAnswer(answer);
  assert.deepEqual(
    segments.map((segment) => segment.kind),
    ["markup", "changes", "changes"],
  );
  assert.doesNotMatch(segments[0].text, /\[\[/);
  assert.deepEqual(
    changesOf(answer).map((item) => `${item.entity}:${item.action}`),
    ["assignment:created", "message:sent"],
  );
  assert.equal(teacherAnswerToPlainText(answer), "Đã giao bài Part 5 cho lớp TOEIC 600.");
  assert.deepEqual(changesOf("Không có thay đổi."), []);
  assert.deepEqual(changesOf('[[changes:{"changes":[{"entity":"x"}]}]]'), []);
});

test("labels are short Vietnamese sentences", () => {
  assert.equal(changeLabel({ entity: "assignment", action: "created" }), "Đã tạo bài tập");
  assert.equal(
    changeLabel({ entity: "assignment_status", action: "published" }),
    "Đã giao bài tập",
  );
  assert.equal(changeLabel({ entity: "session", action: "cancelled" }), "Đã huỷ buổi học");
  assert.equal(changeLabel({ entity: "message", action: "sent" }), "Đã gửi tin nhắn");
  assert.equal(changeLabel({ entity: "practice_set", action: "created" }), "Đã tạo bộ luyện tập");
});

/* ---------- entity → invalidation ---------- */

test("entity → query key prefixes", () => {
  const keys = (entity, action, extra) => invalidationKeys(change(entity, action, extra));
  assert.deepEqual(keys("assignment", "created"), [
    ["assignments", "class", CLASS],
    ["teacher", "gradebook", "class", CLASS],
    ["teacher", "space"],
    ["assignments", "staff", CLASS],
  ]);
  assert.deepEqual(keys("assignment_status", "published"), [
    ["assignments", "class", CLASS],
    ["teacher", "gradebook", "class", CLASS],
    ["teacher", "space"],
  ]);
  assert.deepEqual(keys("post", "created"), [["class-posts", CLASS]]);
  for (const entity of ["submission_grade", "feedback", "gradebook_publication"])
    assert.deepEqual(keys(entity, "updated"), [
      ["assignments", "staff", CLASS],
      ["teacher", "gradebook", "class", CLASS],
      ["teacher", "space", "gradebook", CLASS],
    ]);
  assert.deepEqual(keys("attendance", "updated"), [
    ["teacher", "attendance"],
    ["teacher", "space", "roster"],
    ["teacher", "space", "stats"],
  ]);
  assert.deepEqual(keys("meeting", "created"), [["instant-meeting"], ["class-session-meet"]]);
  assert.deepEqual(keys("session", "cancelled"), [
    ["teacher", "space"],
    ["teacher", "session"],
    ["teacher", "class-session"],
    ["teacher", "class-sessions"],
    ["calendar", "class-sessions"],
    ["class-material-sessions"],
    ["class-material-session"],
    ["class-session-meet"],
  ]);
  assert.deepEqual(keys("material", "created"), [
    ["classroom-materials", CLASS],
    ["classroom-material", CLASS],
  ]);
  assert.deepEqual(keys("practice_set", "created", { classId: null }), [["practice-sets"]]);
  assert.deepEqual(keys("message", "sent"), []);
  assert.ok(EVENT_ONLY_ENTITIES.has("message"));
  // Without a class id the whole family is refreshed.
  assert.deepEqual(keys("post", "created", { classId: null }), [["class-posts"]]);
  assert.deepEqual(invalidationKeys(change("material", "created", { classId: null }))[0], [
    "classroom-materials",
  ]);
});

test("the plan drops duplicates and keys covered by a shorter prefix", () => {
  const plan = invalidationPlan([
    change("assignment", "created"),
    change("submission_grade", "updated"),
    change("session", "completed"),
    change("assignment", "updated"),
  ]);
  const text = plan.map((key) => key.join("/"));
  assert.equal(new Set(text).size, text.length);
  assert.ok(text.includes("teacher/space"));
  assert.ok(!text.includes(`teacher/space/gradebook/${CLASS}`), "covered by teacher/space");
  assert.ok(text.includes(`assignments/staff/${CLASS}`));
  assert.deepEqual(invalidationPlan([]), []);
});

test("the prefixes are the pages' real query keys", async () => {
  const server = await createServer({
    cacheDir: "node_modules/.vite-teacher-assistant-keys",
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    appType: "custom",
  });
  try {
    const load = (file) => server.ssrLoadModule(file);
    const { assignmentKeys } = await load("/src/modules/assignments/hooks/useClassAssignments.ts");
    const { gradebookKeys } = await load("/src/modules/teacher/hooks/useGradebook.ts");
    const { spaceKeys } = await load("/src/modules/teacher/hooks/useTeacherSpace.ts");
    const { postKeys } = await load("/src/modules/classroom/api/posts.api.ts");
    const { practiceKeys } = await load("/src/modules/practice/hooks/usePracticeSets.ts");
    const { meetingKey } = await load("/src/modules/classroom/api/instantMeetings.ts");
    const { googleMeetKeys } = await load("/src/modules/teacher/hooks/useGoogleMeet.ts");
    const prefix = (key, of) => assert.deepEqual(key.slice(0, of.length), [...of]);

    assert.deepEqual(K.classAssignments(CLASS), [...assignmentKeys.class(CLASS)]);
    prefix(assignmentKeys.roster(CLASS, ASSIGNMENT, 1, 20), K.assignmentStaff(CLASS));
    prefix(assignmentKeys.studentSubmissions(CLASS, ASSIGNMENT, STUDENT), K.assignmentStaff(CLASS));
    prefix(assignmentKeys.feedback("staff", CLASS, ASSIGNMENT, STUDENT), K.assignmentStaff(CLASS));
    prefix(assignmentKeys.attachments("staff", CLASS, ASSIGNMENT), K.assignmentStaff(CLASS));
    assert.deepEqual(K.gradebook(CLASS), [...gradebookKeys.class(CLASS)]);
    assert.deepEqual(K.gradebook(null), [...gradebookKeys.all]);
    assert.deepEqual(K.space, [...spaceKeys.all]);
    assert.deepEqual(K.spaceGradebook(CLASS), [...spaceKeys.gradebook(CLASS)]);
    prefix(spaceKeys.stats("week", null), K.spaceStats);
    prefix(spaceKeys.roster(SESSION), K.spaceRoster);
    assert.deepEqual(K.posts(CLASS), [...postKeys.all(CLASS)]);
    assert.deepEqual(K.practiceSets, [...practiceKeys.all]);
    prefix(meetingKey(USER, CLASS), K.instantMeeting);
    prefix(googleMeetKeys.sessionStatus(SESSION), K.sessionMeet);

    // Keys written inline in the components.
    const source = (file) => readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
    const inline = [
      [
        "src/modules/teacher/components/SessionAttendance.tsx",
        '["teacher", "attendance", sessionId',
      ],
      ["src/modules/teacher/pages/TeacherSchedulePage.tsx", '["teacher", "session", sessionId]'],
      [
        "src/modules/teacher/components/TeacherSessionDetail.tsx",
        '["teacher", "session", sessionId]',
      ],
      [
        "src/modules/teacher/components/ClassLearningRoom.tsx",
        '[role, "class-session", sessionId]',
      ],
      ["src/modules/teacher/components/ClassSessionList.tsx", '[audience, "class-sessions",'],
      [
        "src/modules/teacher/components/ClassScheduleCalendar.tsx",
        '["calendar", "class-sessions",',
      ],
      [
        "src/modules/classroom/components/ClassroomMaterials.tsx",
        '["classroom-materials", classId]',
      ],
      [
        "src/modules/classroom/components/MaterialViewer.tsx",
        '["classroom-material", item.classId',
      ],
      ["src/modules/classroom/components/MaterialEditor.tsx", '["class-material-sessions",'],
      ["src/modules/classroom/components/ClassroomMaterials.tsx", '["class-material-session",'],
    ];
    for (const [file, key] of inline) assert.ok(source(file).includes(key), `${file}: ${key}`);
  } finally {
    await server.close();
  }
});

test("applying changes invalidates exactly the open views they touch and emits teacherDataChanged", async () => {
  const seeded = {
    classAssignments: ["assignments", "class", CLASS],
    otherClassAssignments: ["assignments", "class", OTHER],
    roster: ["assignments", "staff", CLASS, ASSIGNMENT, "roster", 1, 20],
    gradebook: ["teacher", "gradebook", "class", CLASS, "board", { page: 1 }],
    otherGradebook: ["teacher", "gradebook", "class", OTHER, "board", { page: 1 }],
    summaries: ["teacher", "space", "summaries"],
    spaceGradebook: ["teacher", "space", "gradebook", CLASS],
    attendance: ["teacher", "attendance", SESSION, ""],
    sessionDetail: ["teacher", "session", SESSION],
    posts: ["class-posts", CLASS, "feed"],
    otherPosts: ["class-posts", OTHER, "feed"],
    materials: ["classroom-materials", CLASS],
    material: ["classroom-material", CLASS, MATERIAL],
    practice: ["practice-sets", "list", "authenticated", USER, "Teacher", {}],
    meeting: ["instant-meeting", USER, CLASS],
    classes: ["teacher", "classes", 1, 20],
  };
  const run = async (changes) => {
    const client = new QueryClient();
    for (const key of Object.values(seeded)) client.setQueryData(key, { ok: true });
    const emitted = [];
    await applyTeacherChanges(client, changes, (list) => emitted.push(list));
    const invalidated = Object.entries(seeded)
      .filter(([, key]) => client.getQueryState(key)?.isInvalidated)
      .map(([name]) => name)
      .sort();
    return { invalidated, emitted };
  };

  assert.deepEqual((await run([change("assignment", "created")])).invalidated, [
    "classAssignments",
    "gradebook",
    "roster",
    "spaceGradebook",
    "summaries",
  ]);
  assert.deepEqual((await run([change("submission_grade", "updated")])).invalidated, [
    "gradebook",
    "roster",
    "spaceGradebook",
  ]);
  assert.deepEqual((await run([change("post", "created")])).invalidated, ["posts"]);
  assert.deepEqual((await run([change("attendance", "updated")])).invalidated, ["attendance"]);
  assert.deepEqual((await run([change("session", "cancelled")])).invalidated, [
    "sessionDetail",
    "spaceGradebook",
    "summaries",
  ]);
  assert.deepEqual((await run([change("material", "created")])).invalidated, [
    "material",
    "materials",
  ]);
  assert.deepEqual((await run([change("meeting", "created")])).invalidated, ["meeting"]);
  assert.deepEqual((await run([change("practice_set", "created")])).invalidated, ["practice"]);

  const message = await run([change("message", "sent")]);
  assert.deepEqual(message.invalidated, []);
  assert.equal(message.emitted.length, 1);
  assert.equal(message.emitted[0][0].entity, "message");
  assert.deepEqual((await run([])).emitted, []);
});

test("teacherDataChanged: entities, isolation of failing listeners, unsubscribe", () => {
  const seen = [];
  const offBad = onTeacherDataChanged(() => {
    throw new Error("boom");
  });
  const off = onTeacherDataChanged((event) => seen.push(event.entities));
  emitTeacherDataChanged([
    change("message", "sent"),
    change("message", "sent"),
    change("post", "created"),
  ]);
  emitTeacherDataChanged([]);
  off();
  offBad();
  emitTeacherDataChanged([change("session", "created")]);
  assert.deepEqual(seen, [["message", "post"]]);
});

/* ---------- navigation ---------- */

test("same page → refresh only; another page → Mở", () => {
  const at = (url) => {
    const [pathname, search = ""] = url.split("?");
    return { pathname, search: search ? `?${search}` : "" };
  };
  const classPage = at(`/teacher/classes?class=${CLASS}&view=assignments&assignment=${ASSIGNMENT}`);
  assert.equal(isCurrentPage(`/teacher/classes?class=${CLASS}&view=assignments`, classPage), true);
  // view=assignments is the default view of a class.
  assert.equal(isCurrentPage(`/teacher/classes?class=${CLASS}`, classPage), true);
  assert.equal(
    isCurrentPage(`/teacher/classes?view=assignments&class=${CLASS.toUpperCase()}`, classPage),
    true,
  );
  assert.equal(isCurrentPage(`/teacher/classes?class=${CLASS}&view=posts`, classPage), false);
  assert.equal(isCurrentPage(`/teacher/classes?class=${OTHER}`, classPage), false);
  // The class grid is not the class page, and the other way round.
  assert.equal(isCurrentPage("/teacher/classes", classPage), false);
  assert.equal(isCurrentPage(`/teacher/classes?class=${CLASS}`, at("/teacher/classes")), false);
  assert.equal(isCurrentPage("/teacher/schedule", at("/teacher")), true);
  assert.equal(isCurrentPage("/teacher/schedule/", at("/teacher/schedule?day=2026-12-15")), true);
  assert.equal(
    isCurrentPage(`/teacher/schedule?session=${SESSION}`, at("/teacher/schedule?day=2026-12-15")),
    false,
  );
  assert.equal(
    isCurrentPage(
      `/teacher/classes/${CLASS}/assignments/${ASSIGNMENT}/grading`,
      at(`/teacher/classes/${CLASS}/assignments/${ASSIGNMENT}/grading?student=${STUDENT}`),
    ),
    true,
  );
  assert.equal(
    isCurrentPage(`/teacher/classes/${CLASS}/gradebook`, at("/teacher/practice-sets")),
    false,
  );

  assert.equal(changeTarget({ link: `/teacher/classes?class=${CLASS}` }, classPage), "current");
  assert.equal(changeTarget({ link: "/teacher/practice-sets" }, classPage), "open");
  assert.equal(changeTarget({ link: null }, classPage), "none");
});

/* ---------- session → onChanges, widget ---------- */

test("the session reports an answer's changes once, when the task finishes", async () => {
  const reported = [];
  let polls = 0;
  const session = new AssistantSession({
    api: {
      ask: async (text) =>
        text === "chat"
          ? { taskId: null, reply: "Chào thầy/cô.", route: "", question: "", options: [] }
          : { taskId: "t-1", reply: "", route: "", question: "", options: [] },
      task: async () => {
        polls += 1;
        return polls < 2
          ? { status: "running", resultLines: [] }
          : {
              status: "done",
              resultLines: [
                "Đã huỷ buổi học.",
                `[[changes:{"changes":[{"entity":"session","action":"cancelled","id":"${SESSION}","classId":"${CLASS}"}]}]]`,
              ],
            };
      },
      approvals: async () => [],
      decide: async () => {},
    },
    describeError: () => "lỗi",
    timing: { firstDelayMs: 1, maxDelayMs: 1 },
    onChanges: (changes) => reported.push(changes),
  });
  await session.send("chat", { path: "/teacher" });
  assert.deepEqual(reported, []);
  await session.send("Huỷ buổi học tối nay", { path: "/teacher" });
  for (let i = 0; i < 50 && session.getState().busy; i += 1)
    await new Promise((r) => setTimeout(r, 5));
  assert.equal(reported.length, 1);
  assert.deepEqual(
    reported[0].map((item) => `${item.entity}:${item.action}:${item.id}`),
    [`session:cancelled:${SESSION}`],
  );
  assert.match(session.getState().messages.at(-1).text, /Đã huỷ buổi học/);
});

test("widget: Đã thực hiện list, open views refreshed, Mở only for another page, no auto-navigation", async () => {
  const dom = new JSDOM('<div id="root"></div>', { url: "http://localhost/" });
  const { window } = dom;
  for (const name of [
    "window",
    "document",
    "navigator",
    "HTMLElement",
    "Event",
    "KeyboardEvent",
    "MouseEvent",
  ])
    Object.defineProperty(globalThis, name, {
      configurable: true,
      value: name === "window" ? window : window[name],
    });
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;

  const server = await createServer({
    cacheDir: "node_modules/.vite-teacher-assistant-changes",
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    appType: "custom",
  });
  const { createRoot } = await import("react-dom/client");
  const root = createRoot(window.document.getElementById("root"));
  const flush = () => act(() => new Promise((resolve) => setTimeout(resolve, 20)));
  const waitFor = async (predicate, label) => {
    for (let i = 0; i < 100; i += 1) {
      if (predicate()) return;
      await flush();
    }
    assert.fail(`timed out waiting for ${label}`);
  };
  const button = (text) =>
    [...window.document.querySelectorAll("button")].find((b) => b.textContent.trim() === text);
  const items = () =>
    [...window.document.querySelectorAll('section[aria-label="Đã thực hiện"] li')].map((li) => ({
      text: li.textContent,
      href: li.querySelector("a")?.getAttribute("href") ?? null,
    }));

  const classPage = `/teacher/classes?class=${CLASS}&view=assignments`;
  const postsPage = `/teacher/classes?class=${CLASS}&view=posts`;
  const reply = [
    "Đã giao bài và đăng thông báo cho lớp.",
    `[[changes:{"changes":[` +
      `{"entity":"assignment","action":"published","id":"${ASSIGNMENT}","classId":"${CLASS}","link":"${classPage}"},` +
      `{"entity":"post","action":"created","classId":"${CLASS}","link":"${postsPage}"},` +
      `{"entity":"message","action":"sent"}]}]]`,
  ].join("\n");
  const api = {
    ask: async () => ({ taskId: null, reply, route: "", question: "", options: [] }),
    task: async () => ({ status: "done", resultLines: [] }),
    approvals: async () => [],
    decide: async () => {},
  };
  const client = new QueryClient();
  client.setQueryData(["assignments", "class", CLASS], []);
  client.setQueryData(["class-posts", CLASS, "feed"], {});
  client.setQueryData(["teacher", "classes", 1, 20], {});

  try {
    const { TeacherAssistantWidget } = await server.ssrLoadModule(
      "/src/modules/teacher/assistant/components/TeacherAssistantWidget.tsx",
    );
    const bus = await server.ssrLoadModule("/src/shared/utils/teacherDataChanged.ts");
    const events = [];
    const off = bus.onTeacherDataChanged((event) => events.push(event.entities));
    let location = null;
    const Probe = () => {
      location = useLocation();
      return null;
    };
    await act(async () =>
      root.render(
        h(
          QueryClientProvider,
          { client },
          h(
            MemoryRouter,
            { initialEntries: [classPage] },
            h(Probe),
            h(TeacherAssistantWidget, { api, timing: { firstDelayMs: 5, maxDelayMs: 10 } }),
          ),
        ),
      ),
    );
    await act(async () => button("Trợ lý").click());
    await act(async () => button("Tổng quan các lớp tôi đang dạy").click());
    await waitFor(() => items().length === 3, "the Đã thực hiện list");

    assert.match(window.document.body.textContent, /Đã giao bài và đăng thông báo cho lớp/);
    assert.doesNotMatch(window.document.body.textContent, /\[\[changes/);
    assert.deepEqual(items(), [
      { text: "Đã giao bài tậpTrang này", href: null },
      { text: "Đã đăng bàiMở", href: postsPage },
      { text: "Đã gửi tin nhắn", href: null },
    ]);
    assert.equal(client.getQueryState(["assignments", "class", CLASS]).isInvalidated, true);
    assert.equal(client.getQueryState(["class-posts", CLASS, "feed"]).isInvalidated, true);
    assert.equal(client.getQueryState(["teacher", "classes", 1, 20]).isInvalidated, false);
    assert.deepEqual(events, [["assignment", "post", "message"]]);
    // Nothing navigated by itself.
    assert.equal(`${location.pathname}${location.search}`, classPage);

    const open = window.document.querySelector(
      `section[aria-label="Đã thực hiện"] a[href="${postsPage}"]`,
    );
    await act(async () =>
      open.dispatchEvent(
        new window.MouseEvent("click", { bubbles: true, cancelable: true, button: 0 }),
      ),
    );
    assert.equal(`${location.pathname}${location.search}`, postsPage);
    off();
  } finally {
    await act(async () => root.unmount());
    await server.close();
  }
});
