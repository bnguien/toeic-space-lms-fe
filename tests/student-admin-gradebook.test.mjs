import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes, matchRoutes } from "react-router-dom";
import { JSDOM } from "jsdom";
import { createServer } from "vite";

test("Student results tab, unpublished score hiding, and Admin class reports", async () => {
  const dom = new JSDOM("", { url: "http://127.0.0.1:15173/" });
  globalThis.window = dom.window;
  globalThis.document = dom.window.document;
  globalThis.localStorage = dom.window.localStorage;
  const server = await createServer({
    cacheDir: "node_modules/.vite-student-admin-gradebook-tests",
    server: { middlewareMode: true, ws: false, hmr: false, watch: null },
  });

  try {
    const { router } = await server.ssrLoadModule("/src/app/router.tsx");
    assert.ok(matchRoutes(router.routes, "/admin/classes/reports"));
    assert.ok(matchRoutes(router.routes, "/admin/classes/reports/class-1"));
    router.dispose();

    const { StudentSpacePage } = await server.ssrLoadModule(
      "/src/modules/student/pages/StudentSpacePage.tsx",
    );
    const { studentResultKeys } = await server.ssrLoadModule(
      "/src/modules/student/hooks/useStudentResults.ts",
    );
    const { ClassReportsPage } = await server.ssrLoadModule(
      "/src/modules/admin/pages/ClassReportsPage.tsx",
    );
    const { classReportKeys } = await server.ssrLoadModule(
      "/src/modules/admin/hooks/useClassReports.ts",
    );

    const classId = "class-1";
    const client = new QueryClient();

    client.setQueryData(["student", "space", "classes"], {
      items: [
        {
          id: classId,
          code: "TOEIC-650",
          name: "Lớp TOEIC 650",
          status: "Active",
          startDate: "2026-11-01",
          endDate: "2027-02-01",
          teacherName: "Cô Lan",
          defaultRoomName: "Phòng A1",
        },
      ],
      totalCount: 1,
      page: 1,
      pageSize: 50,
    });

    client.setQueryData(studentResultKeys.byClass(classId), {
      class: {
        classId,
        code: "TOEIC-650",
        name: "Lớp TOEIC 650",
        status: "Active",
        startDate: "2026-11-01",
        endDate: "2027-02-01",
        teacherName: "Cô Lan",
      },
      studentId: "stu-1",
      studentName: "Nguyễn Văn An",
      studentEmail: "an@example.com",
      summary: {
        studentId: "stu-1",
        name: "Nguyễn Văn An",
        email: "an@example.com",
        assigned: 2,
        completed: 2,
        overdue: 0,
        completionRate: 100,
        averagePercent: 80,
        attendanceRate: 100,
        attendanceRecorded: 4,
        cells: [
          {
            assignmentId: "a1",
            status: "Completed",
            scorePercent: 80,
            rawScore: null,
            correct: 16,
            total: 20,
            attemptId: "att-1",
            submittedAt: "2026-11-25T10:00:00Z",
            attemptCount: 1,
          },
          {
            assignmentId: "a2",
            status: "Pending",
            scorePercent: null,
            rawScore: null,
            correct: null,
            total: null,
            attemptId: null,
            submittedAt: "2026-11-28T10:00:00Z",
            attemptCount: 1,
          },
        ],
      },
      assignments: [
        {
          id: "a1",
          title: "Practice 1",
          kind: "PracticeSet",
          dueAt: "2026-11-26T00:00:00Z",
          requiresPublication: false,
          isPublished: true,
          completedCount: 1,
          overdueCount: 0,
          averagePercent: 80,
        },
        {
          id: "a2",
          title: "Midterm FullTest",
          kind: "Test",
          dueAt: "2026-12-05T00:00:00Z",
          requiresPublication: true,
          isPublished: false,
          completedCount: 1,
          overdueCount: 0,
          averagePercent: null,
        },
      ],
      history: [
        {
          attemptId: "att-2",
          assignmentId: "a2",
          assignmentTitle: "Midterm FullTest",
          title: "Full Test 1",
          submittedAt: "2026-11-28T10:00:00Z",
          isLate: false,
          scoreVisible: false,
          scorePercent: null,
          rawScore: null,
          correct: null,
          total: null,
          durationSeconds: 3600,
        },
        {
          attemptId: "att-1",
          assignmentId: "a1",
          assignmentTitle: "Practice 1",
          title: "Part 5 Set",
          submittedAt: "2026-11-25T10:00:00Z",
          isLate: false,
          scoreVisible: true,
          scorePercent: 80,
          rawScore: null,
          correct: 16,
          total: 20,
          durationSeconds: 1200,
        },
      ],
      trend: [
        { at: "2026-11-25T10:00:00Z", scorePercent: 80, assignmentTitle: "Practice 1" },
        { at: "2026-11-27T10:00:00Z", scorePercent: 85, assignmentTitle: "Practice 2" },
      ],
      attendance: {
        present: 4,
        late: 0,
        absent: 0,
        excused: 0,
        recorded: 4,
        rate: 100,
        history: [],
      },
    });

    const studentHtml = renderToStaticMarkup(
      createElement(
        MemoryRouter,
        { initialEntries: [`/my-classes/${classId}?tab=results`] },
        createElement(
          QueryClientProvider,
          { client },
          createElement(
            Routes,
            null,
            createElement(Route, {
              path: "/my-classes/:id",
              element: createElement(StudentSpacePage),
            }),
          ),
        ),
      ),
    );
    assert.match(studentHtml, /Điểm trung bình \(đã công bố\)/);
    assert.match(studentHtml, /80%/);
    assert.match(studentHtml, /<polyline/);
    assert.match(studentHtml, /Chờ giáo viên công bố/);
    assert.match(studentHtml, /Chờ công bố/);

    client.setQueryData(
      classReportKeys.list({
        search: "",
        status: "",
        sort: "name",
        dir: "asc",
        page: 1,
        pageSize: 25,
      }),
      {
        rows: [
          {
            classId,
            code: "TOEIC-650",
            name: "Lớp TOEIC 650",
            status: "Active",
            teacherName: "Cô Lan",
            studentCount: 18,
            assignmentCount: 4,
            averagePercent: 78.5,
            completionRate: 92,
            overdueCount: 2,
            attendanceRate: 94,
          },
        ],
        total: 1,
        page: 1,
        pageSize: 25,
      },
    );

    const adminHtml = renderToStaticMarkup(
      createElement(
        MemoryRouter,
        { initialEntries: ["/admin/classes/reports"] },
        createElement(QueryClientProvider, { client }, createElement(ClassReportsPage)),
      ),
    );
    assert.match(adminHtml, /Báo cáo/);
    assert.match(adminHtml, /TOEIC-650/);
    assert.match(adminHtml, /Lớp TOEIC 650/);
    assert.match(adminHtml, /78,5%/);
    assert.match(adminHtml, /92%/);
    assert.match(adminHtml, /94%/);
    assert.match(adminHtml, /Xuất Excel/);
  } finally {
    await server.close();
    dom.window.close();
  }
});
