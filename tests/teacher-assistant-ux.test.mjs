import assert from "node:assert/strict";
import test from "node:test";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { createServer } from "vite";

import {
  actionProblems,
  decidedLine,
  decisionBody,
  fieldProblem,
  followedClose,
  formatFriendlyDateTime,
  fromLocalInput,
  friendlyVnText,
  isChanged,
  legacySummary,
  readActions,
  runCount,
  questionsParts,
  questionsRow,
  tagWithCount,
  toLocalInput,
} from "../src/modules/teacher/assistant/utils/approvalModel.ts";
import { highlightPieces, tidyAnswer } from "../src/modules/teacher/assistant/utils/teacherText.ts";
import {
  PANEL_DEFAULT,
  PANEL_MAX,
  PANEL_MIN,
  PANEL_WIDTH_KEY,
  clampPanelWidth,
  panelMax,
  readPanelWidth,
  savePanelWidth,
} from "../src/modules/teacher/assistant/utils/panelWidth.ts";
import {
  readApproval,
  readChanges,
  splitTeacherAnswer,
} from "../src/modules/teacher/assistant/utils/teacherBlocks.ts";
import { AssistantSession } from "../src/modules/teacher/assistant/utils/assistantSession.ts";
import {
  contentSummary,
  partNumber,
  readQuestionContent,
} from "../src/modules/teacher/utils/assignmentQuestions.ts";

const CLASS = "73929c5b-b918-466e-94b9-01e87bf01289";
const STUDENT_A = "9b8c63c3-a400-443d-88b9-c2fa8f2efb47";
const STUDENT_B = "211e24b1-a245-461d-9b94-67e412b28586";
const ASSIGNMENT = "931df8e5-0a29-4539-97cc-a7f18ee50106";
const SET = "4e7d2c1b-0a9f-4e8d-9c7b-6a5f4e3d2c1b";
const NOW = new Date("2026-12-16T03:00:00+07:00");

/** What the live server sends for "giao bài luyện Part 5, 15 câu" (scratchpad live-assign-approval.json). */
const LIVE_ASSIGN = {
  id: "01M9XMS4BVPREKJWE8FRW88ZES",
  taskId: "01M9XMRGMSNYK6AJKMSHRM2R0Q",
  status: "requested",
  title: "Giao bài tập",
  summary:
    "Tạo bài tập «Part 5 – Từ loại & Ngữ pháp (15 câu)» cho Lớp E2E 192851 — Loại: bài luyện; Hạn nộp: Thứ Sáu 18/12 · 21:00",
  draft: false,
  editable: true,
  actions: [
    {
      key: "a1",
      tool: "create_assignment",
      kind: "assignment",
      label: "Tạo bài tập",
      target: { kind: "class", id: CLASS, name: "Lớp E2E 192851" },
      skippable: false,
      fields: [
        {
          key: "title",
          label: "Tên bài",
          type: "text",
          value: "Part 5 – Từ loại & Ngữ pháp (15 câu)",
          editable: true,
          max: 200,
        },
        {
          key: "questions",
          label: "Câu hỏi",
          type: "tag",
          value: "15 câu · Part 5 · Level 1–2 · bốc ngẫu nhiên từ ngân hàng chung",
          editable: true,
        },
        {
          key: "count",
          label: "Số câu",
          type: "number",
          value: 15,
          editable: true,
          min: 5,
          max: 50,
        },
        {
          key: "dueAt",
          label: "Hạn nộp",
          type: "datetime",
          value: "2026-12-18T21:00:00+07:00",
          editable: true,
        },
        {
          key: "closeAt",
          label: "Khoá bài",
          type: "datetime",
          value: "2026-12-19T21:00:00+07:00",
          editable: true,
        },
        {
          key: "maxAttempts",
          label: "Số lần làm",
          type: "number",
          value: 3,
          editable: true,
          min: 1,
          max: 10,
        },
      ],
      preview: { kind: "practicePool", part: 5, levels: [1, 2], count: 15 },
    },
  ],
};

const message = (key, id, name, text) => ({
  key,
  tool: "send_message",
  kind: "message",
  label: "Nhắn riêng",
  target: { kind: "student", id, name },
  skippable: true,
  draft: true,
  fields: [
    { key: "message", label: "Nội dung", type: "longtext", value: text, editable: true, max: 2000 },
  ],
});

const LIVE_MESSAGES = {
  id: "01M9XMXC7CVA9Q60W6E50WRKQF",
  taskId: "01M9XMX8PB1AKSCQNFM925AGZE",
  status: "requested",
  title: "Gửi 2 tin nhắn",
  summary: "Xác nhận 2 thao tác: …",
  editable: true,
  actions: [
    message("a1", STUDENT_A, "Học viên E2E 192851", "Em nhớ làm bài Part 5\ntrước thứ Sáu nhé."),
    message("a2", STUDENT_B, "Võ Đức Thịnh", "Em nhớ làm bài Part 5 nhé."),
  ],
};

/* ---------- reading structured approvals ---------- */

test("structured approval: actions, fields, targets and preview from the live shape", () => {
  const view = readApproval(LIVE_ASSIGN);
  assert.equal(view.editable, true);
  assert.equal(view.actions.length, 1);
  const [action] = view.actions;
  assert.equal(action.kind, "assignment");
  assert.deepEqual(action.target, { kind: "class", id: CLASS, name: "Lớp E2E 192851" });
  // A single action is never skippable, and a "tag" is never an input even when marked editable.
  assert.equal(action.skippable, false);
  assert.equal(action.fields.find((f) => f.key === "questions").editable, false);
  assert.equal(action.fields.find((f) => f.key === "count").value, 15);
  assert.deepEqual(action.preview, { kind: "practicePool", part: 5, levels: [1, 2], count: 15 });
  assert.equal(action.draft, false);

  const messages = readApproval(LIVE_MESSAGES);
  assert.deepEqual(
    messages.actions.map((a) => [a.key, a.skippable, a.draft, a.target.name]),
    [
      ["a1", true, true, "Học viên E2E 192851"],
      ["a2", true, true, "Võ Đức Thịnh"],
    ],
  );
  // Messages keep their line breaks.
  assert.equal(messages.actions[0].fields[0].value, "Em nhớ làm bài Part 5\ntrước thứ Sáu nhé.");
});

test("structured approval: target read from the older placements too", () => {
  const bare = (extra) => ({
    key: "a1",
    kind: "message",
    label: "Nhắn riêng",
    fields: [],
    ...extra,
  });
  assert.equal(
    readActions([bare({ targetKind: "student", targetId: STUDENT_A, targetName: "An" })])[0].target
      .name,
    "An",
  );
  assert.equal(
    readActions([bare({})], { a1: { kind: "student", id: STUDENT_A, name: "Bình" } })[0].target
      .name,
    "Bình",
  );
  assert.equal(readActions([bare({})], [{ kind: "student", name: "Chi" }])[0].target.name, "Chi");
  const fromField = readActions([
    bare({
      fields: [
        { key: "target", label: "Gửi cho", type: "tag", value: "Dũng" },
        { key: "message", label: "Nội dung", type: "longtext", value: "Chào em" },
      ],
    }),
  ])[0];
  assert.equal(fromField.target.name, "Dũng");
  assert.deepEqual(
    fromField.fields.map((f) => f.key),
    ["message"],
  );
  assert.equal(readActions([bare({ target: "Lớp A" })])[0].target.name, "Lớp A");
  // Tags and markup are dropped from names; unknown ids become null.
  assert.deepEqual(
    readActions([bare({ target: { kind: "student", id: "x", name: "<b>Em</b>" } })])[0].target,
    {
      kind: "student",
      id: null,
      name: "Em",
    },
  );
});

test("structured approval: a mock-test preview and unreadable input", () => {
  const [action] = readActions([
    {
      key: "a1",
      kind: "assignment",
      label: "Giao đề",
      fields: [],
      preview: { kind: "test", id: SET.toUpperCase() },
    },
  ]);
  assert.deepEqual(action.preview, { kind: "test", id: SET });
  assert.deepEqual(readActions("nope"), []);
  assert.deepEqual(
    readActions([{ key: "bad key!" }, null, { key: "a1" }, { key: "a1" }]).map((a) => a.key),
    ["a1"],
  );
  assert.equal(readActions([{ key: "a1", kind: "weird" }])[0].kind, "generic");
});

/* ---------- edits, validation and the decide body ---------- */

test("edits: only changed editable fields of actions that still run; numbers as numbers", () => {
  const [assign] = readApproval(LIVE_ASSIGN).actions;
  assert.deepEqual(decisionBody("approve", [assign]), { decision: "approve" });
  assert.deepEqual(
    decisionBody("approve", [assign], {
      a1: {
        dueAt: "2026-12-19T21:00:00+07:00",
        maxAttempts: "2",
        count: 15, // unchanged
        closeAt: "2026-12-19T14:00:00Z", // the same instant written differently
        questions: "30 câu", // not editable
      },
    }),
    { decision: "approve", edits: { a1: { dueAt: "2026-12-19T21:00:00+07:00", maxAttempts: 2 } } },
  );
  assert.deepEqual(decisionBody("reject", [assign], { a1: { maxAttempts: 2 } }), {
    decision: "reject",
  });

  const messages = readApproval(LIVE_MESSAGES).actions;
  assert.deepEqual(
    decisionBody(
      "approve",
      messages,
      { a1: { message: "Sửa tay" }, a2: { message: "bỏ qua" } },
      new Set(["a2"]),
    ),
    { decision: "approve", edits: { a1: { message: "Sửa tay" } }, skip: ["a2"] },
  );
  assert.equal(runCount(messages, new Set(["a2"])), 1);
  assert.equal(runCount([], new Set()), 1);
});

test("edits: Vietnamese problems mirror the server's limits", () => {
  const [assign] = readApproval(LIVE_ASSIGN).actions;
  const field = (key) => assign.fields.find((f) => f.key === key);
  assert.equal(fieldProblem(field("count"), 4), "Ít nhất 5.");
  assert.equal(fieldProblem(field("maxAttempts"), 12), "Nhiều nhất 10.");
  assert.equal(fieldProblem(field("maxAttempts"), "2.5"), "Nhập một số nguyên.");
  assert.equal(fieldProblem(field("dueAt"), "2026-12-19T21:00:00"), "Chọn ngày và giờ.");
  assert.equal(fieldProblem(field("dueAt"), "2026-12-19T21:00:00+07:00"), null);
  assert.equal(fieldProblem(field("title"), "   "), "Không được để trống.");
  assert.match(fieldProblem(field("title"), "x".repeat(201)), /Tối đa 200 ký tự/);
  assert.deepEqual(actionProblems(assign, { closeAt: "2026-12-18T20:00:00+07:00" }), {
    closeAt: "Khoá bài phải sau hạn nộp.",
  });
  assert.equal(isChanged(field("dueAt"), "2026-12-18T14:00:00Z"), false);
});

test("edits: an edited due date moves the close with it, as the server does", () => {
  const [assign] = readApproval(LIVE_ASSIGN).actions;
  assert.equal(followedClose(assign, {}), null);
  assert.equal(
    followedClose(assign, { dueAt: "2026-12-20T21:00:00+07:00" }),
    "2026-12-21T21:00:00+07:00",
  );
  // Moving the due date past the old close is fine: the close follows.
  assert.deepEqual(actionProblems(assign, { dueAt: "2026-12-20T21:00:00+07:00" }), {});
  // An explicit close is checked as typed.
  assert.equal(
    followedClose(assign, {
      dueAt: "2026-12-20T21:00:00+07:00",
      closeAt: "2026-12-20T08:00:00+07:00",
    }),
    null,
  );
  assert.equal(tagWithCount("15 câu · Part 5 · Level 1–2", 20), "20 câu · Part 5 · Level 1–2");
  assert.equal(tagWithCount("Part 5", 20), "Part 5");
});

test("the question tag and its count read as ONE editable row", () => {
  const [assign] = readActions(LIVE_ASSIGN.actions);
  const row = questionsRow(assign);
  assert.equal(row.tag.key, "questions");
  assert.equal(row.count.key, "count");
  assert.equal(row.count.editable, true);
  assert.deepEqual(questionsParts(row.tag.value, row.count.value), {
    count: "15 câu",
    rest: "Part 5 · Level 1–2 · ngẫu nhiên từ ngân hàng chung",
  });
  assert.deepEqual(questionsParts(row.tag.value, 20).count, "20 câu");
  assert.deepEqual(questionsParts("Part 5 · Level 1–2", 20), {
    count: "20 câu",
    rest: "Part 5 · Level 1–2",
  });
  // The edit still goes out under the `count` key.
  assert.deepEqual(decisionBody("approve", [assign], { a1: { count: "20" } }).edits, {
    a1: { count: 20 },
  });
  assert.equal(
    questionsRow({ ...assign, fields: assign.fields.filter((f) => f.key !== "count") }),
    null,
  );
});

test("dates read the way a teacher says them", () => {
  // The shared vocabulary of the spaces (spec §4), in Vietnam time.
  assert.equal(formatFriendlyDateTime("2026-12-18T21:00:00+07:00", NOW), "21:00 · T6 18/12");
  assert.equal(formatFriendlyDateTime("2026-12-16T18:30:00+07:00", NOW), "18:30 · Hôm nay");
  assert.equal(formatFriendlyDateTime("2027-01-03T14:00:00Z", NOW), "21:00 · CN 03/01/2027");
  assert.equal(friendlyVnText("18/12/2026 21:00", NOW), "21:00 · T6 18/12");
  assert.equal(friendlyVnText("18/12/2026", NOW), "T6 18/12");
  assert.equal(toLocalInput("2026-12-18T14:00:00Z"), "2026-12-18T21:00");
  assert.equal(fromLocalInput("2026-12-18T21:00"), "2026-12-18T21:00:00+07:00");
  assert.equal(fromLocalInput("2026-12-18"), "");
});

/* ---------- older approvals ---------- */

test("legacy summary: one blob becomes a title and label/value rows, without noise", () => {
  const legacy = legacySummary(
    "Tạo bài tập «Part 5 – Luyện tập (20 câu)» cho lớp (chưa đọc được tên) — Loại: bài luyện; Bốc câu: Part 5, level 1, 2, 20 câu; Mở: 16/12/2026 00:55; Hạn nộp: 18/12/2026 21:00; Số lần làm: 3; Trạng thái: giao ngay",
    [],
    NOW,
  );
  assert.equal(legacy.lead, "");
  assert.equal(legacy.items.length, 1);
  const [item] = legacy.items;
  assert.equal(item.title, "Tạo bài tập «Part 5 – Luyện tập (20 câu)»");
  assert.deepEqual(item.pairs, [
    { label: "Loại", value: "bài luyện" },
    { label: "Bốc câu", value: "Part 5, level 1, 2, 20 câu" },
    { label: "Hạn nộp", value: "21:00 · T6 18/12" },
    { label: "Số lần làm", value: "3" },
  ]);
});

test("legacy summary: bullets of private messages become recipients; quotes keep their separators", () => {
  const legacy = legacySummary(
    "Xác nhận 2 thao tác:\n• Nhắn riêng cho An: «Em ơi; nhớ làm bài – nhé»\n• Nhắn riêng cho Bình: «Chào em»",
  );
  assert.equal(legacy.lead, "");
  assert.deepEqual(
    legacy.items.map((item) => item.recipient),
    [
      { name: "An", message: "Em ơi; nhớ làm bài – nhé" },
      { name: "Bình", message: "Chào em" },
    ],
  );
  assert.equal(legacySummary("", ["Điểm danh Nam: vắng"]).items[0].title, "");
});

test("folded card line", () => {
  const [assign] = readApproval(LIVE_ASSIGN).actions;
  const messages = readApproval(LIVE_MESSAGES).actions;
  assert.equal(
    decidedLine("approved", "Giao bài tập", [assign]),
    "Đã giao «Part 5 – Từ loại & Ngữ pháp (15 câu)»",
  );
  assert.equal(decidedLine("approved", "", messages), "Đã gửi 2 tin nhắn");
  assert.equal(
    decidedLine("approved", "", messages, new Set(["a2"])),
    "Đã gửi tin nhắn cho Học viên E2E 192851",
  );
  assert.equal(decidedLine("rejected", "Giao bài tập", [assign]), "Đã huỷ «Giao bài tập»");
});

/* ---------- changes block items ---------- */

test("changes block: items next to changes, read tolerantly", () => {
  const block = readChanges({
    changes: [{ entity: "assignment", action: "created", id: ASSIGNMENT, classId: CLASS }],
    items: [
      {
        kind: "assignment",
        id: ASSIGNMENT,
        classId: CLASS,
        title: "Part 5 – Luyện tập",
        questionCount: 20,
      },
      { kind: "message", studentId: STUDENT_A, name: "An" },
      { kind: "attendance", sessionId: ASSIGNMENT, status: "absent" },
      { kind: "assignment", id: "not-a-guid" },
    ],
  });
  assert.equal(block.changes.length, 1);
  assert.deepEqual(block.items, [
    {
      kind: "assignment",
      id: ASSIGNMENT,
      classId: CLASS,
      title: "Part 5 – Luyện tập",
      questionCount: 20,
    },
    { kind: "message", studentId: STUDENT_A, name: "An" },
  ]);
  const segments = splitTeacherAnswer(
    `Xong.\n[[changes:${JSON.stringify({ changes: [], items: [{ kind: "message", studentId: STUDENT_B, name: "Bình" }] })}]]`,
  );
  const changes = segments.find((s) => s.kind === "changes");
  assert.equal(changes.items[0].name, "Bình");
});

/* ---------- text: highlights and tidy ---------- */

test("highlights: dates, times and counts; the pieces give back the text", () => {
  const text =
    "5 học sinh chưa nộp, hạn Thứ Sáu 18/12/2026 21:00; buổi tới hôm nay 18h30, 3/5 em trên 70%.";
  const pieces = highlightPieces(text);
  assert.equal(pieces.map((p) => p.text).join(""), text);
  const marked = pieces.filter((p) => p.kind !== "text").map((p) => [p.kind, p.text]);
  assert.deepEqual(marked, [
    ["count", "5 học sinh"],
    ["date", "Thứ Sáu"],
    ["date", "18/12/2026 21:00"],
    ["date", "hôm nay"],
    ["date", "18h30"],
    ["count", "3/5 em"],
    ["count", "70%"],
  ]);
  // Not inside words or longer numbers.
  assert.deepEqual(highlightPieces("Part5 ID 1234567"), [
    { kind: "text", text: "Part5 ID 1234567" },
  ]);
});

test("tidy answer: inline bullets become lines, doubled class word goes, blocks stay", () => {
  assert.equal(
    tidyAnswer(
      'Gợi ý: • Nhắc 5 em • Mở sổ điểm\nĐã giao cho lớp Lớp E2E.\n[[link:{"label":"a • b"}]]',
    ),
    'Gợi ý:\n- Nhắc 5 em\n- Mở sổ điểm\nĐã giao cho Lớp E2E.\n[[link:{"label":"a • b"}]]',
  );
});

/* ---------- panel width ---------- */

test("panel width: clamp, remember and forget", () => {
  assert.equal(panelMax(1600), PANEL_MAX);
  assert.equal(panelMax(1000), 700);
  assert.equal(panelMax(400), PANEL_MIN);
  assert.equal(clampPanelWidth(100, 1600), PANEL_MIN);
  assert.equal(clampPanelWidth(5000, 1600), PANEL_MAX);
  assert.equal(clampPanelWidth(Number.NaN, 1600), PANEL_DEFAULT);
  assert.equal(clampPanelWidth(800.4, 1000), 700);

  const store = new Map();
  const storage = {
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => store.set(k, v),
    removeItem: (k) => store.delete(k),
  };
  assert.equal(readPanelWidth(storage, 1600), PANEL_DEFAULT);
  savePanelWidth(storage, 612.6);
  assert.equal(store.get(PANEL_WIDTH_KEY), "613");
  assert.equal(readPanelWidth(storage, 1600), 613);
  assert.equal(readPanelWidth(storage, 800), 560);
  savePanelWidth(storage, null);
  assert.equal(store.has(PANEL_WIDTH_KEY), false);
  store.set(PANEL_WIDTH_KEY, "abc");
  assert.equal(readPanelWidth(storage, 1600), PANEL_DEFAULT);
  const broken = {
    getItem: () => {
      throw new Error("blocked");
    },
    setItem: () => {
      throw new Error("blocked");
    },
  };
  assert.equal(readPanelWidth(broken, 1600), PANEL_DEFAULT);
  assert.doesNotThrow(() => savePanelWidth(broken, 500));
});

/* ---------- question content ---------- */

test("question content: practice-set and test responses flatten in order with the key", () => {
  const content = readQuestionContent({
    includesAnswers: true,
    parts: [
      {
        part: "Part6",
        passages: [
          {
            id: "p1",
            title: "Email",
            content: "<p>Dear team</p>",
            questions: [
              {
                id: "q2",
                orderIndex: 2,
                questionText: "Q2",
                optionA: "a",
                optionB: "b",
                optionC: "c",
                optionD: "d",
                correctAnswer: "d",
              },
              {
                id: "q1",
                orderIndex: 1,
                questionText: "Q1",
                optionA: "a",
                optionB: "b",
                optionC: "c",
                optionD: "",
                correctAnswer: "B",
              },
            ],
          },
        ],
        standaloneQuestions: [],
      },
      {
        part: 5,
        standaloneQuestions: [
          {
            id: "q3",
            orderIndex: 0,
            questionText: "Q3",
            optionA: "x",
            optionB: "y",
            optionC: "z",
            optionD: "w",
            correctAnswer: "E",
          },
        ],
      },
    ],
  });
  assert.equal(content.includesAnswers, true);
  assert.deepEqual(
    content.questions.map((q) => [
      q.number,
      q.id,
      q.part,
      q.correct,
      q.options.length,
      q.firstOfPassage,
    ]),
    [
      [1, "q1", 6, "B", 3, true],
      [2, "q2", 6, "D", 4, false],
      [3, "q3", 5, null, 4, false],
    ],
  );
  assert.equal(content.questions[0].passage.title, "Email");
  assert.equal(contentSummary(content.questions), "Part 5, 6 · 3 câu");
  assert.equal(partNumber("PART 7"), 7);
  assert.deepEqual(readQuestionContent(null), { questions: [], includesAnswers: false });
});

/* ---------- session: an approval decided elsewhere ---------- */

test("session: a 409 on decide folds the card instead of offering a retry", async () => {
  const conflict = Object.assign(new Error("HTTP 409"), { response: { status: 409 } });
  const decided = [];
  const api = {
    ask: async () => ({ taskId: "t1", reply: "", route: "" }),
    task: async () => ({ status: "awaiting_approval", resultLines: [] }),
    approvals: async () => [readApproval({ ...LIVE_ASSIGN, id: "ap1", taskId: "t1" })],
    decide: async (...args) => {
      decided.push(args);
      throw conflict;
    },
  };
  const session = new AssistantSession({
    api,
    describeError: () => "lỗi",
    isDecidedError: (error) => error?.response?.status === 409,
    setTimer: () => 0,
    clearTimer: () => {},
  });
  await session.refreshApprovals();
  assert.equal(session.getState().approvals[0].state, "pending");
  await session.decide("ap1", "approve", { edits: { a1: { count: 20 } } });
  assert.deepEqual(decided, [["ap1", "approve", { edits: { a1: { count: 20 } } }]]);
  const card = session.getState().approvals.find((a) => a.id === "ap1");
  assert.equal(card.state, "gone");
  assert.equal(card.error, undefined);
  session.dispose();
});

/* ---------- rendering (React escapes model text) ---------- */

test("rendering: approval card sections, recipients, errors and escaped model text", async () => {
  const server = await createServer({
    cacheDir: "node_modules/.vite-teacher-assistant-ux",
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    appType: "custom",
  });
  try {
    const { ApprovalCard } = await server.ssrLoadModule(
      "/src/modules/teacher/assistant/components/ApprovalCard.tsx",
    );
    const { TeacherAnswer } = await server.ssrLoadModule(
      "/src/modules/teacher/assistant/components/TeacherAnswer.tsx",
    );
    const api = await server.ssrLoadModule(
      "/src/modules/teacher/assistant/api/teacherAssistant.api.ts",
    );
    const render = (node) => renderToStaticMarkup(h(MemoryRouter, null, node));

    const card = render(
      h(ApprovalCard, {
        approval: readApproval(LIVE_ASSIGN),
        state: "pending",
        onDecide: () => {},
      }),
    );
    assert.match(card, /Tạo bài tập/);
    assert.match(card, />Lớp E2E 192851</);
    // relative to the real clock: "Ngày mai" / "Hôm nay" near the date, the weekday and date otherwise
    assert.match(card, /21:00 · (T6 18\/12|Hôm qua|Hôm nay|Ngày mai)/);
    assert.match(card, /aria-label="Sửa Hạn nộp"/);
    assert.doesNotMatch(card, /aria-label="Sửa Câu hỏi"/);
    // "Câu hỏi" and "Số câu" are one row; its pencil edits the count.
    assert.match(card, /15 câu<\/span> · Part 5 · Level 1–2 · ngẫu nhiên từ ngân hàng chung/);
    assert.doesNotMatch(card, /Số câu|bốc ngẫu nhiên/);
    assert.match(card, /aria-label="Sửa số câu"/);
    assert.match(card, />Xác nhận</);
    assert.doesNotMatch(card, /Xác nhận \(/);

    const refused = render(
      h(ApprovalCard, {
        approval: readApproval(LIVE_ASSIGN),
        state: "error",
        error: "Hạn nộp phải sau giờ mở bài.",
        onDecide: () => {},
      }),
    );
    assert.match(refused, /role="alert"[^>]*>Hạn nộp phải sau giờ mở bài\.</);

    const list = render(
      h(ApprovalCard, {
        approval: readApproval(LIVE_MESSAGES),
        state: "pending",
        onDecide: () => {},
      }),
    );
    assert.match(list, /Gửi tin nhắn riêng · 2\/2 học sinh/);
    assert.match(list, /aria-label="Gửi cho Võ Đức Thịnh"/);
    assert.match(list, /Xác nhận \(2\)/);
    assert.match(list, /Nháp do trợ lý soạn/);

    const gone = render(
      h(ApprovalCard, { approval: readApproval(LIVE_ASSIGN), state: "gone", onDecide: () => {} }),
    );
    assert.match(gone, /đã được xử lý trước đó/);
    assert.doesNotMatch(gone, />Xác nhận</);

    const old = render(
      h(ApprovalCard, {
        approval: readApproval({
          id: "o1",
          title: "",
          summary:
            "Xác nhận 2 thao tác:\n• Nhắn riêng cho An: «<img src=x onerror=alert(1)>»\n• Nhắn riêng cho Bình: «Chào em»",
        }),
        state: "pending",
        onDecide: () => {},
      }),
    );
    assert.match(old, /Gửi 2 tin nhắn riêng/);
    assert.doesNotMatch(old, /<img src=x/);

    const answer = render(
      h(TeacherAnswer, {
        text: 'Có **5 học sinh** chưa nộp <img src=x onerror="alert(1)">, hạn 18/12/2026 21:00.\n<script>alert(1)</script>\nĐiểm < 50 & "chưa đạt"',
        busy: false,
        approvals: [],
        onSend: () => {},
        onDecide: () => {},
      }),
    );
    assert.doesNotMatch(answer, /<img src=x|<script>/);
    // Markup from the model is dropped or escaped, never parsed.
    assert.match(answer, /Điểm &lt; 50 &amp; (&quot;|")chưa đạt(&quot;|")/);
    assert.match(answer, /<strong[^>]*>(<span[^>]*>)?5 học sinh/);
    assert.match(answer, /class="[^"]*hlDate[^"]*">18\/12\/2026 21:00</);

    const changes = render(
      h(TeacherAnswer, {
        text: `Xong.\n[[changes:${JSON.stringify({
          changes: [{ entity: "assignment", action: "created", id: ASSIGNMENT, classId: CLASS }],
          items: [
            {
              kind: "assignment",
              id: ASSIGNMENT,
              classId: CLASS,
              title: "Part 5 – Luyện tập",
              questionCount: 20,
            },
            { kind: "message", studentId: STUDENT_A, name: "An" },
          ],
        })}]]`,
        busy: false,
        approvals: [],
        onSend: () => {},
        onDecide: () => {},
      }),
    );
    assert.match(changes, /Part 5 – Luyện tập/);
    assert.match(changes, new RegExp(`href="/teacher/messages\\?with=${STUDENT_A}"`));

    // 422 edit_rejected: the Vietnamese reason is what the card shows; 409 folds the card.
    const axiosError = (status, data) =>
      Object.assign(new Error(`HTTP ${status}`), {
        isAxiosError: true,
        response: { status, data },
      });
    assert.equal(
      api.teacherAssistantError(
        axiosError(422, {
          code: "edit_rejected",
          message: "Không sửa được.",
          details: { reason: "Khoá bài phải sau hạn nộp." },
        }),
      ),
      "Khoá bài phải sau hạn nộp.",
    );
    assert.equal(
      api.teacherAssistantError(
        axiosError(422, { code: "edit_rejected", message: "Số câu từ 5 đến 50." }),
      ),
      "Số câu từ 5 đến 50.",
    );
    assert.equal(api.isAlreadyDecided(axiosError(409, { code: "approval_decided" })), true);
    assert.equal(api.isAlreadyDecided(axiosError(404, {})), false);
  } finally {
    await server.close();
  }
});

test("a page can dock the assistant entry in its bar; the floating button steps aside", async () => {
  const { useAssistantDock } =
    await import("../src/modules/teacher/assistant/hooks/assistantDock.ts");
  const dock = useAssistantDock.getState();
  assert.equal(dock.docks, 0);
  const undock = dock.dock();
  const undockAgain = useAssistantDock.getState().dock();
  assert.equal(useAssistantDock.getState().docks, 2);
  undock();
  undockAgain();
  undockAgain();
  assert.equal(useAssistantDock.getState().docks, 0);
  useAssistantDock.getState().publish({ pending: 2, busy: false });
  assert.equal(useAssistantDock.getState().pending, 2);
  useAssistantDock.getState().setOpen(true);
  assert.equal(useAssistantDock.getState().open, true);
  useAssistantDock.getState().setOpen(false);
});
