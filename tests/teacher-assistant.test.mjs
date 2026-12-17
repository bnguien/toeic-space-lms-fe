import assert from "node:assert/strict";
import test from "node:test";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { JSDOM } from "jsdom";
import { createServer } from "vite";

import {
  formatVnDateTime,
  localizeDates,
  pageContext,
  readApproval,
  readApprovals,
  readLink,
  readOptions,
  readTable,
  splitTeacherAnswer,
  teacherPath,
} from "../src/modules/teacher/assistant/utils/teacherBlocks.ts";
import {
  AssistantSession,
  MESSAGES,
} from "../src/modules/teacher/assistant/utils/assistantSession.ts";
import { traceLabel } from "../src/modules/teacher/assistant/utils/answerTrace.ts";

const CLASS = "3f2a7c1e-1b2c-4d5e-8f90-0a1b2c3d4e5f";
const ASSIGNMENT = "9b8a7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d";
const SESSION = "11111111-2222-4333-8444-555555555555";
const STUDENT = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";

/* ---------- page context ---------- */

test("page context: route params, query ids and the path without query", () => {
  assert.deepEqual(
    pageContext(
      `/teacher/classes/${CLASS}/assignments/${ASSIGNMENT}/grading`,
      `?student=${STUDENT}`,
    ),
    {
      path: `/teacher/classes/${CLASS}/assignments/${ASSIGNMENT}/grading`,
      classId: CLASS,
      assignmentId: ASSIGNMENT,
      studentId: STUDENT,
    },
  );
  assert.deepEqual(pageContext(`/teacher/classes/${CLASS}/gradebook`), {
    path: `/teacher/classes/${CLASS}/gradebook`,
    classId: CLASS,
  });
  assert.deepEqual(
    pageContext("/teacher/classes", `?class=${CLASS.toUpperCase()}&session=${SESSION}`),
    {
      path: "/teacher/classes",
      classId: CLASS,
      sessionId: SESSION,
    },
  );
  assert.deepEqual(pageContext("/teacher/practice-sets/create"), {
    path: "/teacher/practice-sets/create",
  });
  // Not ids: words and injection attempts are left out.
  assert.deepEqual(
    pageContext("/teacher/classes", "?class=create&student=%22%7D%2C%7B&session=a%20b"),
    {
      path: "/teacher/classes",
    },
  );
});

/* ---------- block readers ---------- */

test("table: columns, cells by key, per-row actions sending a follow-up message", () => {
  const table = readTable({
    title: "Học sinh cần chú ý",
    columns: [
      { key: "name", label: "Học sinh" },
      { key: "reason", label: "Lý do" },
    ],
    rows: [
      {
        name: "Nam",
        reason: "Part 7: 9/24 đúng (38%)",
        actions: [{ label: "Nhắn tin", message: "Nhắn tin cho Nam" }, "Giao bài bổ trợ"],
      },
      ["Linh", "Vắng 2 buổi"],
      { cells: ["<b>Hà</b>", 5] },
      42,
    ],
  });
  assert.equal(table.title, "Học sinh cần chú ý");
  assert.deepEqual(table.columns, ["Học sinh", "Lý do"]);
  assert.deepEqual(table.rows[0], {
    cells: ["Nam", "Part 7: 9/24 đúng (38%)"],
    actions: [
      { label: "Nhắn tin", message: "Nhắn tin cho Nam" },
      { label: "Giao bài bổ trợ", message: "Giao bài bổ trợ" },
    ],
  });
  assert.deepEqual(table.rows[1].cells, ["Linh", "Vắng 2 buổi"]);
  assert.deepEqual(table.rows[2].cells, ["Hà", "5"]);
  assert.equal(table.rows.length, 3);
  assert.equal(readTable({ rows: [] }), null);
  assert.equal(readTable("nope"), null);
});

test("options and links: chips send the option text; only /teacher paths become links", () => {
  assert.deepEqual(
    readOptions({
      question: "Lớp nào?",
      options: ["TOEIC 600", { label: "TOEIC 750", message: "lớp 750 tối thứ 3" }],
    }),
    {
      question: "Lớp nào?",
      options: [
        { label: "TOEIC 600", message: "TOEIC 600" },
        { label: "TOEIC 750", message: "lớp 750 tối thứ 3" },
      ],
    },
  );
  assert.equal(readOptions({ options: [] }), null);
  assert.deepEqual(readLink({ label: "Mở sổ điểm", href: `/teacher/classes/${CLASS}/gradebook` }), {
    label: "Mở sổ điểm",
    href: `/teacher/classes/${CLASS}/gradebook`,
  });
  for (const href of [
    "/admin/users",
    "https://evil.example/teacher",
    "//evil/teacher",
    "/teacher/../admin",
    "javascript:alert(1)",
    "/teachers",
  ]) {
    assert.equal(teacherPath(href), null, href);
    assert.equal(readLink({ label: "x", href }), null, href);
  }
});

test("dates are shown in Asia/Ho_Chi_Minh as dd/MM/yyyy HH:mm", () => {
  assert.equal(formatVnDateTime("2026-12-20T14:00:00Z"), "20/12/2026 21:00");
  assert.equal(formatVnDateTime("2026-12-31T17:30:00Z"), "01/01/2027 00:30");
  assert.equal(formatVnDateTime("2026-12-20T21:00:00+07:00"), "20/12/2026 21:00");
  assert.equal(formatVnDateTime("2026-12-20"), "20/12/2026");
  assert.equal(
    localizeDates("Hạn nộp 2026-12-20T14:00:00Z, mở 2026-12-18 08:00"),
    "Hạn nộp 20/12/2026 21:00, mở 18/12/2026 08:00",
  );
});

test("approval: tolerant fields, draft flag, rows, dates in Vietnam time", () => {
  const approval = readApproval({
    id: "ap-7",
    taskId: 12,
    preview: {
      title: "Chấm và nhận xét 2 bài",
      summary: "Lớp TOEIC 600 · Bài viết tuần 3",
      rows: [{ label: "Nam", value: "8/10 — Bài viết rõ ý" }, "Linh: 7/10"],
      fields: { "Hạn nộp": "2026-12-20T14:00:00Z" },
    },
    aiDraft: true,
    createdAt: "2026-12-15T02:05:00Z",
  });
  assert.equal(approval.id, "ap-7");
  assert.equal(approval.taskId, "12");
  assert.equal(approval.title, "Chấm và nhận xét 2 bài");
  assert.equal(approval.draft, true);
  assert.deepEqual(approval.rows, ["Nam: 8/10 — Bài viết rõ ý", "Linh: 7/10"]);
  assert.deepEqual(approval.fields, [{ label: "Hạn nộp", value: "20/12/2026 21:00" }]);
  assert.equal(approval.createdAt, "15/12/2026 09:05");

  const list = readApprovals({
    approvals: [
      { id: "a1", preview: "Tạo bài tập Part 5" },
      { id: "a2", status: "approved", preview: "x" },
      { preview: "no id" },
    ],
  });
  assert.deepEqual(
    list.map((a) => a.id),
    ["a1"],
  );
  assert.equal(list[0].summary, "Tạo bài tập Part 5");
  assert.equal(list[0].draft, false);
});

test("an answer splits into markup and teacher blocks in order; bad tokens are dropped", () => {
  const segments = splitTeacherAnswer(
    [
      "Lớp TOEIC 600 có 2 em cần chú ý.",
      '[[stat:{"label":"Tỉ lệ nộp","value":82,"unit":"%"}]]',
      '[[table:{"columns":["Học sinh","Lý do"],"rows":[["Nam","Vắng 2 buổi"]]}]]',
      '[[link:{"label":"Mở sổ điểm",',
      `⁠"href":"/teacher/classes/${CLASS}/gradebook"}]]`,
      '[[options:{"options":["Nhắn tin cho Nam"]}]] [[link:{"label":"x","href":"/admin"}]]',
      "[[table:{broken json]]",
      "Còn gì nữa không?",
    ].join("\n"),
  );
  assert.deepEqual(
    segments.map((segment) => segment.kind),
    ["markup", "table", "link", "options", "markup"],
  );
  assert.match(segments[0].text, /\[\[stat:/);
  assert.equal(segments[2].link.href, `/teacher/classes/${CLASS}/gradebook`);
});

/* ---------- conversation, polling and approvals ---------- */

function fakeTimers() {
  const queue = [];
  let now = 0;
  return {
    now: () => now,
    setTimer: (callback, ms) => {
      const handle = { callback, ms };
      queue.push(handle);
      return handle;
    },
    clearTimer: (handle) => {
      const index = queue.indexOf(handle);
      if (index >= 0) queue.splice(index, 1);
    },
    delays: () => queue.map((item) => item.ms),
    async runNext() {
      const next = queue.shift();
      assert.ok(next, "a poll should be scheduled");
      now += next.ms;
      next.callback();
      await new Promise((resolve) => setImmediate(resolve));
    },
    advance(ms) {
      now += ms;
    },
    pending: () => queue.length,
  };
}

const settle = () => new Promise((resolve) => setImmediate(resolve));

test("follow-ups carry this widget's last answered turns, blocks stripped, capped at 6", async () => {
  const timers = fakeTimers();
  const sent = [];
  let n = 0;
  const api = {
    ask: async (text, context, history) => {
      sent.push(history);
      n += 1;
      return {
        taskId: "",
        reply: `Trả lời ${n}\n[[stat:{"label":"Sĩ số","value":"5"}]]`,
        route: "chat",
        question: "",
        options: [],
      };
    },
    task: async () => ({ status: "done", resultLines: [] }),
    approvals: async () => [],
    decide: async () => {},
  };
  const session = new AssistantSession({ api, describeError: () => "lỗi", ...timers });
  const context = { path: "/teacher" };
  for (const text of ["câu 1", "câu 2", "câu 3", "câu 4", "câu 5"]) {
    await session.send(text, context);
    await settle();
  }
  assert.deepEqual(sent[0], [], "the first question has no history");
  assert.deepEqual(sent[1], [
    { role: "user", text: "câu 1" },
    { role: "assistant", text: "Trả lời 1" },
  ]);
  assert.equal(sent[4].length, 6);
  assert.deepEqual(sent[4][0], { role: "user", text: "câu 2" });
  assert.ok(sent[4].every((turn) => !turn.text.includes("[[")));
});

test("approval flow: task waits for confirmation, decide approves, polling resumes until done", async () => {
  const timers = fakeTimers();
  const calls = [];
  let status = "running";
  let approvals = [];
  const api = {
    ask: async (text, context) => {
      calls.push(["ask", text, context]);
      return { taskId: "t-1", reply: "", route: "", question: "", options: [] };
    },
    task: async (id) => {
      calls.push(["task", id]);
      return status === "done"
        ? {
            status: "done",
            resultLines: [
              "Đã tạo bài tập.",
              `[[link:{"label":"Mở bài","href":"/teacher/classes/${CLASS}/gradebook"}]]`,
            ],
          }
        : { status, resultLines: [] };
    },
    approvals: async () => approvals,
    decide: async (id, decision) => {
      calls.push(["decide", id, decision]);
      approvals = [];
      status = "running";
    },
  };
  const session = new AssistantSession({ api, describeError: () => "lỗi", ...timers });
  const context = { path: `/teacher/classes/${CLASS}`, classId: CLASS };

  await session.send("giao bài Part 5 30 câu", context);
  await settle();
  assert.deepEqual(calls[0], ["ask", "giao bài Part 5 30 câu", context]);
  assert.equal(session.getState().busy, true);
  assert.deepEqual(timers.delays(), [700]);

  await timers.runNext();
  await timers.runNext();
  assert.deepEqual(timers.delays(), [1093.75], "backoff grows by 1.25x");

  status = "awaiting_approval";
  approvals = [
    readApproval({
      id: "ap-1",
      taskId: "t-1",
      title: "Tạo bài tập",
      summary: "Part 5 · 30 câu",
      aiDraft: true,
    }),
  ];
  await timers.runNext();
  await settle();
  let state = session.getState();
  assert.equal(timers.pending(), 0, "no polling while waiting for the teacher");
  assert.equal(state.busy, false);
  assert.equal(state.messages[1].status, "waiting");
  assert.equal(state.approvals[0].state, "pending");

  await session.decide("ap-1", "approve");
  await settle();
  assert.deepEqual(
    calls.find((call) => call[0] === "decide"),
    ["decide", "ap-1", "approve"],
  );
  state = session.getState();
  assert.equal(state.approvals[0].state, "approved");
  assert.equal(state.messages[1].text, MESSAGES.approved);
  assert.equal(state.busy, true);
  assert.deepEqual(timers.delays(), [700], "backoff restarts after the decision");

  status = "done";
  await timers.runNext();
  await settle();
  state = session.getState();
  assert.equal(state.messages[1].status, "done");
  assert.match(state.messages[1].text, /Đã tạo bài tập/);
  assert.equal(state.busy, false);
  assert.equal(timers.pending(), 0);
});

test("reject, decide errors, clarify options, timeout and cancel", async () => {
  const timers = fakeTimers();
  let fail = true;
  let listed = [];
  const api = {
    ask: async (text) =>
      text === "lớp nào?"
        ? {
            taskId: null,
            reply: "",
            route: "clarify",
            question: "Thầy/cô muốn lớp nào?",
            options: ["TOEIC 600", "TOEIC 750"],
          }
        : { taskId: "t-2", reply: "", route: "", question: "", options: [] },
    task: async () => ({ status: "running", resultLines: [] }),
    approvals: async () => listed,
    decide: async () => {
      if (fail) throw new Error("boom");
    },
  };
  const session = new AssistantSession({
    api,
    describeError: () => "Không gửi được.",
    timing: { limitMs: 5000 },
    ...timers,
  });

  await session.send("lớp nào?", { path: "/teacher/classes" });
  let state = session.getState();
  assert.equal(state.messages[1].status, "clarify");
  assert.deepEqual(state.messages[1].options, ["TOEIC 600", "TOEIC 750"]);

  await session.send("tạo bài", { path: "/teacher/classes" });
  await settle();
  while (session.getState().messages[3].status === "pending") await timers.runNext();
  state = session.getState();
  assert.equal(state.messages[3].status, "timeout");
  assert.equal(state.busy, false);
  assert.ok(session.canResume(state.messages[3].id));

  session.resume();
  await settle();
  assert.equal(session.getState().busy, true);
  session.cancel();
  state = session.getState();
  assert.equal(state.messages[3].status, "cancelled");
  assert.equal(state.busy, false);
  assert.equal(timers.pending(), 0);

  // A card loaded from the list: an error keeps it actionable, the retry can reject.
  listed = [readApproval({ id: "ap-9", title: "Điểm danh" })];
  await session.refreshApprovals();
  await session.decide("ap-9", "reject");
  assert.equal(session.getState().approvals[0].state, "error");
  assert.equal(session.getState().approvals[0].error, "Không gửi được.");
  fail = false;
  await session.decide("ap-9", "reject");
  assert.equal(session.getState().approvals[0].state, "rejected");
});

/* ---------- rendering ---------- */

const ANSWER = [
  "## Lớp TOEIC 600",
  '[[stat:{"label":"Tỉ lệ nộp","value":82,"unit":"%"}]]',
  '[[table:{"title":"Cần chú ý","columns":["Học sinh","Lý do"],"rows":[{"cells":["Nam","Vắng 2 buổi"],"actions":[{"label":"Nhắn tin","message":"Nhắn tin cho Nam"}]}]}]]',
  `[[link:{"label":"Mở sổ điểm","href":"/teacher/classes/${CLASS}/gradebook"}]]`,
  '[[options:{"question":"Làm gì tiếp?","options":["Giao bài bổ trợ"]}]]',
  '[[approval:{"id":"ap-3","title":"Giao bài Part 5","summary":"Hạn 2026-12-20T14:00:00Z","draft":true}]]',
].join("\n");

test("TeacherAnswer renders stat, table actions, router links, option chips and approval cards", async () => {
  const server = await createServer({
    cacheDir: "node_modules/.vite-teacher-assistant-ssr",
    server: { middlewareMode: true, ws: false, hmr: false, watch: null },
    appType: "custom",
  });
  try {
    const { TeacherAnswer } = await server.ssrLoadModule(
      "/src/modules/teacher/assistant/components/TeacherAnswer.tsx",
    );
    const approval = readApproval({
      id: "ap-3",
      title: "Giao bài Part 5",
      summary: "Hạn 2026-12-20T14:00:00Z",
      draft: true,
    });
    const html = renderToStaticMarkup(
      h(
        MemoryRouter,
        null,
        h(TeacherAnswer, {
          text: ANSWER,
          busy: false,
          approvals: [{ ...approval, id: "ap-3", state: "pending" }],
          onSend: () => {},
          onDecide: () => {},
        }),
      ),
    );
    assert.match(html, /Tỉ lệ nộp/);
    assert.match(html, /Cần chú ý/);
    assert.match(html, />Nhắn tin</);
    assert.match(html, new RegExp(`href="/teacher/classes/${CLASS}/gradebook"`));
    assert.match(html, />Giao bài bổ trợ</);
    assert.match(html, /Nháp do trợ lý soạn/);
    // Dates are wrapped in a highlight span; the text itself is unchanged.
    assert.match(html.replace(/<[^>]+>/g, ""), /Hạn 20\/12\/2026 21:00/);
    assert.match(html, /class="[^"]*hlDate[^"]*">20\/12\/2026 21:00</);
    assert.match(html, />Xác nhận</);
    assert.match(html, />Huỷ</);
    assert.doesNotMatch(html, /\[\[/);
  } finally {
    await server.close();
  }
});

test("widget: sends page context, option chips and table actions send messages, Xác nhận decides and polling continues", async () => {
  const dom = new JSDOM('<div id="root"></div>', { url: "http://localhost/" });
  const { window } = dom;
  for (const name of ["window", "document", "navigator", "HTMLElement", "Event", "KeyboardEvent"])
    Object.defineProperty(globalThis, name, {
      configurable: true,
      value: name === "window" ? window : window[name],
    });
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;

  const server = await createServer({
    cacheDir: "node_modules/.vite-teacher-assistant-dom",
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
  const body = () => window.document.body.textContent;

  const asked = [];
  const decided = [];
  let step = 0;
  let approvals = [];
  const api = {
    ask: async (text, context) => {
      asked.push({ text, context });
      if (text === "Tổng quan các lớp tôi đang dạy")
        return {
          taskId: null,
          reply: "",
          route: "clarify",
          question: "Lớp nào ạ?",
          options: ["TOEIC 600"],
        };
      if (text === "TOEIC 600")
        return {
          taskId: null,
          reply:
            '[[table:{"columns":["Học sinh"],"rows":[{"cells":["Nam"],"actions":[{"label":"Giao bài","message":"Giao bài bổ trợ cho Nam"}]}]}]]',
          route: "",
          question: "",
          options: [],
        };
      return { taskId: "t-9", reply: "", route: "", question: "", options: [] };
    },
    task: async () => {
      step += 1;
      if (decided.length) return { status: "done", resultLines: ["Đã giao bài cho Nam."] };
      if (step >= 2) {
        approvals = [
          readApproval({
            id: "ap-5",
            taskId: "t-9",
            title: "Giao bài bổ trợ",
            summary: "Part 5 · 15 câu",
            draft: true,
          }),
        ];
        return { status: "awaiting_approval", resultLines: [] };
      }
      return { status: "running", resultLines: [] };
    },
    approvals: async () => approvals,
    decide: async (id, decision) => {
      decided.push([id, decision]);
      approvals = [];
    },
  };

  try {
    const { TeacherAssistantWidget } = await server.ssrLoadModule(
      "/src/modules/teacher/assistant/components/TeacherAssistantWidget.tsx",
    );
    await act(async () =>
      root.render(
        h(
          QueryClientProvider,
          { client: new QueryClient() },
          h(
            MemoryRouter,
            {
              initialEntries: [
                `/teacher/classes/${CLASS}/assignments/${ASSIGNMENT}/grading?student=${STUDENT}`,
              ],
            },
            h(TeacherAssistantWidget, { api, timing: { firstDelayMs: 5, maxDelayMs: 10 } }),
          ),
        ),
      ),
    );
    await act(async () => button("Trợ lý").click());
    assert.match(body(), /Thầy\/cô cần trợ lý giúp gì hôm nay\?/);

    await act(async () => button("Tổng quan các lớp tôi đang dạy").click());
    await waitFor(() => button("TOEIC 600"), "clarify chips");
    assert.deepEqual(asked[0].context, {
      path: `/teacher/classes/${CLASS}/assignments/${ASSIGNMENT}/grading`,
      classId: CLASS,
      assignmentId: ASSIGNMENT,
      studentId: STUDENT,
    });

    await act(async () => button("TOEIC 600").click());
    await waitFor(() => button("Giao bài"), "table action");
    assert.equal(asked[1].text, "TOEIC 600");

    await act(async () => button("Giao bài").click());
    assert.equal(asked[2].text, "Giao bài bổ trợ cho Nam");
    await waitFor(() => button("Xác nhận"), "approval card");
    assert.match(body(), /Nháp do trợ lý soạn/);
    assert.match(body(), /xác nhận bên dưới/);

    await act(async () => button("Xác nhận").click());
    await waitFor(() => /Đã giao bài cho Nam/.test(body()), "the task result after the decision");
    assert.deepEqual(decided, [["ap-5", "approve"]]);
    assert.match(body(), /Đã xác nhận/);
    assert.doesNotMatch(body(), /Chờ xác nhận/, "a decided card is not listed as waiting");
  } finally {
    await act(async () => root.unmount());
    await server.close();
  }
});

test("a question asked back carries choice chips, live only on the newest turn", async () => {
  const { readChoices } = await import("../src/modules/teacher/assistant/utils/teacherBlocks.ts");
  const { choicesActive } =
    await import("../src/modules/teacher/assistant/utils/assistantSession.ts");
  const raw = [
    { label: "TOEIC 650 Tối", message: "giao bài cho lớp TOEIC 650 Tối" },
    { label: "L".repeat(70), message: "m2" },
    { label: "", message: "bỏ" },
    ...Array.from({ length: 6 }, (_, i) => ({ label: `Lớp ${i}`, message: `m-${i}` })),
  ];
  const choices = readChoices(raw);
  assert.equal(choices.length, 5, "at most five chips");
  assert.deepEqual(choices[0], raw[0]);
  assert.equal(choices[1].label.length, 40);
  assert.deepEqual(readChoices(undefined), [], "an older server sends none");

  const timers = fakeTimers();
  const asked = [];
  let turn = 0;
  const api = {
    ask: async (text) => {
      asked.push(text);
      turn += 1;
      return { taskId: `t-${turn}`, reply: "", route: "", question: "", options: [] };
    },
    task: async (id) =>
      id === "t-1"
        ? { status: "done", resultLines: ["Thầy/cô muốn giao bài cho lớp nào ạ?"], choices }
        : { status: "done", resultLines: ["Thầy/cô muốn giao phần nào ạ?"] },
    approvals: async () => [],
    decide: async () => {},
  };
  const session = new AssistantSession({ api, describeError: () => "lỗi", ...timers });
  await session.send("giao bài", { path: "/teacher" });
  if (timers.pending()) await timers.runNext();
  await settle();
  let { messages, busy } = session.getState();
  assert.equal(messages[1].text, "Thầy/cô muốn giao bài cho lớp nào ạ?");
  assert.deepEqual(messages[1].choices, choices);
  assert.equal(choicesActive(messages, messages[1].id, busy), true);
  assert.equal(choicesActive(messages, messages[1].id, true), false, "not while a request runs");

  await session.send(messages[1].choices[0].message, { path: "/teacher" });
  if (timers.pending()) await timers.runNext();
  await settle();
  ({ messages, busy } = session.getState());
  assert.equal(asked[1], "giao bài cho lớp TOEIC 650 Tối", "the chip's message is the next turn");
  assert.equal(choicesActive(messages, messages[1].id, busy), false, "a newer turn retires them");
  assert.equal(messages[3].choices, undefined);
});

test("a running task shows its steps and the early table, both gone once it answers", async () => {
  const timers = fakeTimers();
  const table =
    '[[table:{"title":"Học sinh","columns":[{"key":"c0","label":"Học sinh"}],"rows":[{"c0":"Lê An"}]}]]';
  let state = {
    status: "running",
    resultLines: [],
    steps: ["Đang xem các lớp của thầy/cô"],
    previewLines: [],
  };
  const api = {
    ask: async () => ({ taskId: "t-9", reply: "", route: "", question: "", options: [] }),
    task: async () => state,
    approvals: async () => [],
    decide: async () => {},
  };
  const session = new AssistantSession({ api, describeError: () => "lỗi", ...timers });
  await session.send("lớp 600 có bao nhiêu học sinh", {});
  await settle();
  let answer = session.getState().messages.at(-1);
  assert.deepEqual(answer.steps, ["Đang xem các lớp của thầy/cô"]);
  state = {
    status: "running",
    resultLines: [],
    steps: ["Đang xem các lớp của thầy/cô", "Đang đọc: Báo cáo một lớp", "Đang suy nghĩ"],
    previewLines: [table],
  };
  await timers.runNext();
  answer = session.getState().messages.at(-1);
  assert.equal(answer.status, "pending");
  assert.equal(answer.steps.at(-1), "Đang suy nghĩ");
  assert.equal(answer.preview, table);
  const trace = { tier: "cli", calls: 1, ms: 9800, inTok: 11000, outTok: 300 };
  state = {
    status: "done",
    resultLines: ["Dạ lớp có 1 học sinh ạ.", table],
    steps: [],
    previewLines: [],
    trace,
  };
  await timers.runNext();
  answer = session.getState().messages.at(-1);
  assert.equal(answer.status, "done");
  assert.equal(answer.steps, undefined);
  assert.equal(answer.preview, undefined);
  assert.deepEqual(answer.trace, trace, "the demo badge's facts ride on the answer");
});

test("the trace badge says 0 token for code answers and calls, time, tokens for model ones", () => {
  assert.equal(
    traceLabel({ tier: "recipe", calls: 0, ms: 140 }),
    "⚡ 0 token · 140 ms · công thức đã học",
  );
  assert.equal(
    traceLabel({ tier: "chip", calls: 0, ms: 1200 }),
    "⚡ 0 token · 1,2 s · chip hỏi tiếp",
  );
  assert.equal(
    traceLabel({ tier: "cli", calls: 1, ms: 9800, inTok: 12000, outTok: 300 }),
    "CLI · 1 lượt · 9,8 s · 12,3k token",
  );
  assert.equal(traceLabel({ tier: "api", calls: 2, ms: 5300 }), "API · 2 lượt · 5,3 s");
});
