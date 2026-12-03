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
  const server = await createServer({ server: { middlewareMode: true, hmr: false, watch: null } });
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
  const server = await createServer({ server: { middlewareMode: true, hmr: false, watch: null } });
  try {
    const { destination } = await server.ssrLoadModule("/src/modules/notifications/destination.ts");
    assert.equal(
      destination("AssignmentPublished", null, "User", "c1"),
      "/my-classes/c1?tab=assignments",
    );
    assert.equal(destination("AssignmentPublished", null, "Teacher", "c1"), "/teacher/classes");
  } finally {
    await server.close();
  }
});
