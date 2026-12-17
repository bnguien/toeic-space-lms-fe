import assert from "node:assert/strict";
import test from "node:test";
import { createServer } from "vite";

const now = Date.parse("2026-12-10T10:00:00Z");
const assignment = {
  id: "a1",
  classId: "c1",
  title: "Bài tập tuần 1",
  instructions: null,
  kind: "Test",
  sourceId: "t1",
  sourceTitle: "ETS Test 1",
  questionCount: 200,
  durationMinutes: 120,
  availableFrom: "2026-12-05T00:00:00Z",
  dueAt: "2026-12-08T00:00:00Z",
  closeAt: null,
  maxAttempts: null,
  maxScore: null,
  hasSubmitted: false,
  availability: "Open",
  isOpen: true,
};
const attempt = (startTime, extra = {}) => ({
  sourceKind: "Test",
  sourceId: "t1",
  startTime,
  correct: 150,
  questionCount: 200,
  totalScaled: 735,
  ...extra,
});

test("assignment progress follows the gradebook window rule", async () => {
  const server = await createServer({
    server: { middlewareMode: true, ws: false, hmr: false, watch: null },
  });
  try {
    const { assignmentProgress, attemptScore } = await server.ssrLoadModule(
      "/src/modules/assignments/utils/assignmentProgress.ts",
    );
    const state = (item, attempts) => assignmentProgress(item, attempts, now).state;

    assert.equal(state(assignment, []), "Overdue");
    assert.equal(state({ ...assignment, dueAt: null }, []), "Open");
    assert.equal(
      state({ ...assignment, availableFrom: "2026-12-11T00:00:00Z", isOpen: false }, []),
      "Upcoming",
    );
    // Before the window, another source or another kind never counts.
    assert.equal(state(assignment, [attempt("2026-12-01T00:00:00Z")]), "Overdue");
    assert.equal(
      state(assignment, [attempt("2026-12-06T00:00:00Z", { sourceId: "t2" })]),
      "Overdue",
    );
    assert.equal(
      state(assignment, [attempt("2026-12-06T00:00:00Z", { sourceKind: "PracticeSet" })]),
      "Overdue",
    );
    assert.equal(state(assignment, [attempt("2026-12-09T00:00:00Z")]), "Late");

    const done = assignmentProgress(
      assignment,
      [attempt("2026-12-09T00:00:00Z", { totalScaled: 900 }), attempt("2026-12-06T00:00:00Z")],
      now,
    );
    assert.equal(done.state, "Done");
    assert.equal(attemptScore(done.attempt), "735");
    assert.equal(
      attemptScore(
        attempt("2026-12-06T00:00:00Z", {
          sourceKind: "PracticeSet",
          correct: 8,
          questionCount: 10,
        }),
      ),
      "8/10",
    );
  } finally {
    await server.close();
  }
});

test("assignment notices open the class assignments tab for students", async () => {
  const server = await createServer({
    server: { middlewareMode: true, ws: false, hmr: false, watch: null },
  });
  try {
    const { destination } = await server.ssrLoadModule("/src/modules/notifications/destination.ts");
    assert.equal(
      destination("AssignmentPublished", null, "User", "c1"),
      "/my-classes/c1?tab=assignments",
    );
    assert.equal(
      destination("AssignmentPublished", null, "Teacher", "c1"),
      "/teacher/classes?class=c1&view=assignments",
    );
    assert.equal(
      destination("AssignmentFilesSubmitted", null, "Teacher", "c1"),
      "/teacher/classes?class=c1&view=assignments",
    );
    assert.equal(
      destination("GradePublished", `/my-classes/c1?assignmentId=${"a".repeat(36)}`, "User", "c1"),
      `/my-classes/c1/assignments/${"a".repeat(36)}`,
    );
    assert.equal(
      destination("GradePublished", "https://evil.example/my-classes/c1", "User", "c1"),
      "/my-classes/c1?tab=results",
    );
    assert.equal(
      destination("AssignmentFeedbackPublished", null, "User", "c1"),
      "/my-classes/c1?tab=results",
    );
  } finally {
    await server.close();
  }
});

test("file assignments contribute progress and the edit body preserves omitted fields", async () => {
  const server = await createServer({
    server: { middlewareMode: true, ws: false, hmr: false, watch: null },
  });
  try {
    const { assignmentProgress } = await server.ssrLoadModule(
      "/src/modules/assignments/utils/assignmentProgress.ts",
    );
    const { buildAssignmentPayload, validateAssignmentFile } = await server.ssrLoadModule(
      "/src/modules/assignments/utils/assignment.utils.ts",
    );
    const file = {
      ...assignment,
      kind: "FileAssignment",
      sourceId: null,
      questionCount: 0,
      durationMinutes: 0,
      maxScore: 80,
      availability: "Open",
    };
    assert.equal(assignmentProgress({ ...file, dueAt: null }, [], now).state, "Open");
    assert.equal(assignmentProgress({ ...file, hasSubmitted: true }, [], now).state, "Done");
    assert.equal(assignmentProgress({ ...file, availability: "Closed" }, [], now).state, "Closed");

    const closeAt = "2026-12-09T00:00:00Z";
    const existing = { ...file, closeAt, maxAttempts: 3 };
    const unchanged = buildAssignmentPayload({
      kind: "FileAssignment",
      title: "Bài nộp",
      instructions: "",
      availableFrom: file.availableFrom,
      dueAt: file.dueAt,
      maxAttempts: 3,
      closeAt,
      maxScore: 80,
      existing,
    });
    assert.equal("maxAttempts" in unchanged, false);
    assert.equal("closeAt" in unchanged, false);
    assert.equal("sourceId" in unchanged, false);
    assert.equal(unchanged.maxScore, 80);

    const cleared = buildAssignmentPayload({
      kind: "FileAssignment",
      title: "Bài nộp",
      instructions: "",
      availableFrom: file.availableFrom,
      dueAt: file.dueAt,
      maxAttempts: null,
      closeAt: null,
      maxScore: 80,
      existing,
    });
    assert.equal(cleared.maxAttempts, null);
    assert.equal(cleared.closeAt, null);
    assert.equal(validateAssignmentFile({ name: "bai.pdf", size: 100 }), null);
    assert.match(validateAssignmentFile({ name: "bai.exe", size: 100 }), /Chỉ nhận/);
    assert.equal(validateAssignmentFile({ name: "bai.pdf", size: 524_288_000 }), null);
    assert.match(validateAssignmentFile({ name: "bai.pdf", size: 524_288_001 }), /500 MB/);
  } finally {
    await server.close();
  }
});
