import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, matchRoutes } from "react-router-dom";
import { AxiosError, AxiosHeaders } from "axios";
import { JSDOM } from "jsdom";
import { createServer } from "vite";

test("Teacher gradebook route, Blob interceptor guard, utils and ClassGradebookView", async () => {
  const dom = new JSDOM("", { url: "http://127.0.0.1:15173/" });
  globalThis.window = dom.window;
  globalThis.document = dom.window.document;
  globalThis.localStorage = dom.window.localStorage;
  const server = await createServer({
    server: { middlewareMode: true, ws: false, hmr: false, watch: null },
  });

  try {
    const { router } = await server.ssrLoadModule("/src/app/router.tsx");
    assert.ok(matchRoutes(router.routes, "/teacher/classes/class-1/gradebook"));
    router.dispose();

    const { repairVietnamesePayload } = await server.ssrLoadModule("/src/shared/utils/text.ts");
    const sampleBlob = new Blob(["xlsx-content"], { type: "application/octet-stream" });
    assert.equal(repairVietnamesePayload(sampleBlob), sampleBlob);
    assert.deepEqual(repairVietnamesePayload({ name: "Nguyá»…n VÄƒn A" }), {
      name: "Nguyễn Văn A",
    });

    const utils = await server.ssrLoadModule("/src/modules/teacher/utils/gradebook.utils.ts");
    assert.equal(utils.formatPercent(null), "—");
    assert.equal(utils.formatPercent(85.5), "85,5%");
    assert.equal(utils.cellStatusLabel("Late"), "Nộp muộn");
    assert.equal(utils.cellStatusLabel("Overdue"), "Quá hạn");
    assert.equal(utils.cellStatusLabel("Submitted"), "Đã nộp");
    assert.equal(utils.formatCellDetail({ rawScore: 792, correct: 160, total: 200 }), "792/990");
    assert.equal(
      utils.formatCellDetail({
        rawScore: null,
        correct: null,
        total: null,
        manualScore: 8.5,
        maxScore: 10,
      }),
      "8,5/10",
    );
    assert.equal(utils.formatCellDetail({ rawScore: null, correct: 18, total: 20 }), "18/20 câu");

    const makeAxiosErr = (status) =>
      new AxiosError("err", String(status), undefined, undefined, {
        status,
        statusText: "",
        headers: new AxiosHeaders(),
        config: { headers: new AxiosHeaders() },
        data: {},
      });
    assert.equal(utils.gradebookErrorMessage(makeAxiosErr(503)).status, 503);
    assert.equal(utils.gradebookErrorMessage(makeAxiosErr(404)).status, 404);
    assert.equal(utils.gradebookErrorMessage(makeAxiosErr(401)).status, 401);

    const { ClassGradebookView } = await server.ssrLoadModule(
      "/src/modules/teacher/components/ClassGradebookView.tsx",
    );
    const { gradebookKeys } = await server.ssrLoadModule(
      "/src/modules/teacher/hooks/useGradebook.ts",
    );

    const classId = "class-1";
    const client = new QueryClient();
    const params = {
      search: "",
      filter: "all",
      sort: "name",
      dir: "asc",
      page: 1,
      pageSize: 25,
    };
    client.setQueryData(gradebookKeys.detail(classId, params), {
      class: {
        classId,
        code: "TOEIC-650",
        name: "Lớp TOEIC 650",
        status: "Active",
        startDate: null,
        endDate: null,
        teacherName: "Cô Lan",
      },
      summary: {
        studentCount: 1,
        assignmentCount: 1,
        averagePercent: 80,
        completionRate: 100,
        overdueCount: 0,
        attendanceRate: 90,
      },
      assignments: [
        {
          id: "assign-1",
          title: "Mock Test 1",
          kind: "Test",
          dueAt: "2026-12-10T00:00:00Z",
          requiresPublication: true,
          isPublished: false,
          completedCount: 1,
          overdueCount: 0,
          averagePercent: 80,
        },
      ],
      rows: [
        {
          studentId: "stu-1",
          name: "Nguyễn Văn An",
          email: "an@example.com",
          assigned: 1,
          completed: 1,
          overdue: 0,
          completionRate: 100,
          averagePercent: 80,
          attendanceRate: 90,
          attendanceRecorded: 10,
          cells: [
            {
              assignmentId: "assign-1",
              status: "Completed",
              scorePercent: 80,
              rawScore: 792,
              correct: 160,
              total: 200,
              attemptId: "att-1",
              submittedAt: "2026-11-28T10:00:00Z",
              attemptCount: 1,
            },
          ],
        },
      ],
      total: 1,
      page: 1,
      pageSize: 25,
    });

    const teacherHtml = renderToStaticMarkup(
      createElement(
        MemoryRouter,
        null,
        createElement(
          QueryClientProvider,
          { client },
          createElement(ClassGradebookView, { classId }),
        ),
      ),
    );
    assert.match(teacherHtml, /Nguyễn Văn An/);
    assert.match(teacherHtml, /792\/990/);
    assert.match(teacherHtml, /90%/);
    assert.match(teacherHtml, /Công bố điểm/);
    // One chart card instead of the KPI tiles, one "Bộ lọc" button instead of inline selects.
    assert.match(teacherHtml, /Biểu đồ lớp/);
    assert.match(teacherHtml, /TB lớp/);
    assert.match(teacherHtml, />Bộ lọc</);
    assert.doesNotMatch(teacherHtml, /Sắp xếp: Tên/);
    // Compact assignment header: full title as tooltip, one meta line, status as an icon.
    assert.match(teacherHtml, /title="Mock Test 1"/);
    assert.match(teacherHtml, /Hạn \d{2}\/12(\/2026)? · TB 80%/);
    assert.match(teacherHtml, /aria-label="Chưa công bố điểm"/);
    assert.doesNotMatch(teacherHtml, /Tự động hiển thị/);
    // No class switch unless the page passes the classes.
    assert.doesNotMatch(teacherHtml, /aria-label="Lớp"/);

    const switchHtml = renderToStaticMarkup(
      createElement(
        MemoryRouter,
        null,
        createElement(
          QueryClientProvider,
          { client },
          createElement(ClassGradebookView, {
            classId,
            classOptions: [{ value: "class-2", label: "TOEIC-700 · Lớp TOEIC 700" }],
            onClassChange: () => {},
          }),
        ),
      ),
    );
    assert.match(switchHtml, /aria-label="Lớp"/);
    // The current class is listed even when it is not among the options passed.
    assert.match(switchHtml, /TOEIC-650 · Lớp TOEIC 650/);

    const readOnlyHtml = renderToStaticMarkup(
      createElement(
        MemoryRouter,
        null,
        createElement(
          QueryClientProvider,
          { client },
          createElement(ClassGradebookView, { classId, readOnly: true }),
        ),
      ),
    );
    assert.match(readOnlyHtml, /Nguyễn Văn An/);
    assert.doesNotMatch(readOnlyHtml, /Công bố điểm/);
    assert.doesNotMatch(readOnlyHtml, /aria-label="Chấm bài"/);

    // "Tất cả lớp": one table of every class's students, no assignment columns.
    const { AllClassesGradebookView } = await server.ssrLoadModule(
      "/src/modules/teacher/components/AllClassesGradebookView.tsx",
    );
    client.setQueryData(
      gradebookKeys.full(classId),
      client.getQueryData(gradebookKeys.detail(classId, params)),
    );
    const allHtml = renderToStaticMarkup(
      createElement(
        MemoryRouter,
        null,
        createElement(
          QueryClientProvider,
          { client },
          createElement(AllClassesGradebookView, {
            classes: [{ id: classId, code: "TOEIC-650", name: "Lớp TOEIC 650" }],
            classOptions: [
              { value: "all", label: "Tất cả lớp" },
              { value: classId, label: "TOEIC-650 · Lớp TOEIC 650" },
            ],
            onClassChange: () => {},
            renderHead: ({ title, context }) => createElement("h1", null, `${title} ${context}`),
          }),
        ),
      ),
    );
    assert.match(allHtml, /Sổ điểm Tất cả lớp · 1 lớp/);
    assert.match(allHtml, /Biểu đồ các lớp/);
    assert.match(allHtml, /TB các lớp/);
    assert.match(allHtml, /Tất cả lớp/);
    assert.match(allHtml, /<th>Lớp<\/th>/);
    assert.match(allHtml, /Nguyễn Văn An/);
    assert.doesNotMatch(allHtml, /Mock Test 1/);
  } finally {
    await server.close();
    dom.window.close();
  }
});
