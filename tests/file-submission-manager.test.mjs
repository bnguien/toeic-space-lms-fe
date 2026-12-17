import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { createServer } from "vite";

test("file submission desk lists versions, shows the score and locks the published effective grade", async () => {
  const server = await createServer({
    server: { middlewareMode: true, ws: false, hmr: false, watch: null },
  });
  try {
    const { FileSubmissionManager } = await server.ssrLoadModule(
      "/src/modules/teacher/components/FileSubmissionManager.tsx",
    );
    const { assignmentKeys } = await server.ssrLoadModule("/src/modules/assignments/index.ts");
    const classId = "class-1";
    const assignment = {
      id: "assign-file",
      classId,
      title: "Bài nộp tuần 1",
      instructions: null,
      kind: "FileAssignment",
      sourceId: null,
      sourceTitle: "",
      questionCount: 0,
      durationMinutes: 0,
      availableFrom: "2026-12-01T00:00:00Z",
      dueAt: "2026-12-10T00:00:00Z",
      closeAt: null,
      maxAttempts: 3,
      maxScore: 10,
      status: "Published",
      publishedAt: "2026-12-01T00:00:00Z",
      createdAt: "2026-12-01T00:00:00Z",
      updatedAt: "2026-12-01T00:00:00Z",
    };
    const version = (id, number, score, feedback) => ({
      id,
      version: number,
      submittedAt: `2026-12-0${number}T10:00:00Z`,
      status: "Submitted",
      files: [
        {
          id: `f-${id}`,
          fileName: `bai-${number}.pdf`,
          contentType: "application/pdf",
          sizeBytes: 1024,
        },
      ],
      grade:
        score === null
          ? null
          : {
              score,
              gradedBy: "teacher-1",
              gradedAt: "2026-12-06T10:00:00Z",
              feedback: feedback
                ? { text: feedback, authorId: "teacher-1", updatedAt: "2026-12-06T10:00:00Z" }
                : null,
            },
    });
    const gradebook = {
      assignments: [
        {
          id: assignment.id,
          title: assignment.title,
          kind: "FileAssignment",
          dueAt: assignment.dueAt,
          requiresPublication: true,
          isPublished: true,
          completedCount: 1,
          overdueCount: 0,
          averagePercent: 85,
          maxScore: 10,
        },
      ],
      rows: [
        {
          studentId: "student-1",
          name: "Nguyễn Văn An",
          email: "an@example.com",
          assigned: 1,
          completed: 1,
          overdue: 0,
          completionRate: 100,
          averagePercent: 85,
          attendanceRate: 100,
          attendanceRecorded: 1,
          cells: [
            {
              assignmentId: assignment.id,
              status: "Completed",
              scorePercent: 85,
              rawScore: null,
              correct: null,
              total: null,
              submittedAt: "2026-12-02T10:00:00Z",
              attemptCount: 2,
              manualScore: 8.5,
              maxScore: 10,
              effectiveSubmissionId: "v2",
              latestSubmissionId: "v2",
              submissionCount: 2,
              gradingStatus: "Published",
              isLate: false,
              latestIsGraded: true,
            },
          ],
        },
      ],
    };
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false, staleTime: Infinity } },
    });
    client.setQueryData(assignmentKeys.roster(classId, assignment.id, 1, 25), {
      items: [
        {
          studentId: "student-1",
          name: "Nguyễn Văn An",
          usedAttempts: 2,
          lastSubmittedAt: "2026-12-02T10:00:00Z",
          status: "Submitted",
          latestSubmissionId: "v2",
          latestIsGraded: true,
          effectiveSubmissionId: "v2",
        },
      ],
      page: 1,
      pageSize: 25,
      totalCount: 1,
    });
    client.setQueryData(assignmentKeys.studentSubmissions(classId, assignment.id, "student-1"), [
      version("v1", 1, null, null),
      version("v2", 2, 8.5, "Cần chú ý Part 7."),
    ]);

    const html = renderToStaticMarkup(
      createElement(
        MemoryRouter,
        null,
        createElement(
          QueryClientProvider,
          { client },
          createElement(FileSubmissionManager, {
            classId,
            assignment,
            gradebook,
            onClose: () => {},
          }),
        ),
      ),
    );
    assert.match(html, /Chấm bài · Bài nộp tuần 1/);
    assert.match(html, /Nguyễn Văn An/);
    assert.match(html, /Phiên bản/);
    assert.match(html, /Cần chú ý Part 7\./);
    assert.match(html, /Phiên bản này đang là kết quả công bố/);
    const saveIndex = html.indexOf("Lưu điểm");
    assert.ok(saveIndex > 0);
    assert.match(html.slice(html.lastIndexOf("<button", saveIndex), saveIndex), /disabled/);
  } finally {
    await server.close();
  }
});

test("private assessment feedback is editable for teachers and read-only for students", async () => {
  const server = await createServer({
    server: { middlewareMode: true, ws: false, hmr: false, watch: null },
  });
  try {
    const { AssignmentFeedbackDialog } = await server.ssrLoadModule(
      "/src/modules/assignments/index.ts",
    );
    const { assignmentKeys } = await server.ssrLoadModule("/src/modules/assignments/index.ts");
    const feedback = {
      text: "Phần Listening tốt, cần làm lại Part 7.",
      authorId: "teacher-1",
      updatedAt: "2026-12-06T10:00:00Z",
    };
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false, staleTime: Infinity } },
    });
    client.setQueryData(
      assignmentKeys.feedback("staff", "class-1", "assignment-1", "student-1"),
      feedback,
    );
    client.setQueryData(assignmentKeys.feedback("mine", "class-1", "assignment-1"), feedback);
    const render = (props) =>
      renderToStaticMarkup(
        createElement(
          MemoryRouter,
          null,
          createElement(
            QueryClientProvider,
            { client },
            createElement(AssignmentFeedbackDialog, {
              classId: "class-1",
              assignmentId: "assignment-1",
              assignmentTitle: "Mock Test 1",
              onClose: () => {},
              ...props,
            }),
          ),
        ),
      );

    const staff = render({ scope: "staff", studentId: "student-1", studentName: "Nguyễn Văn An" });
    assert.match(staff, /Nhận xét riêng/);
    assert.match(staff, /Nguyễn Văn An/);
    assert.match(staff, /Phần Listening tốt/);
    assert.match(staff, /Lưu nhận xét/);
    const student = render({ scope: "mine" });
    assert.match(student, /Nhận xét của giáo viên/);
    assert.match(student, /Phần Listening tốt/);
    assert.doesNotMatch(student, /Lưu nhận xét/);
  } finally {
    await server.close();
  }
});
