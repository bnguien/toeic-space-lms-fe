import assert from "node:assert/strict";
import test from "node:test";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { JSDOM } from "jsdom";
import { createServer } from "vite";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";

const classId = "11111111-1111-4111-8111-111111111111";
const openTest = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const doneTest = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

async function flush() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 20));
  });
}

test("student space: two tabs, today's assignment card opens the exam after confirming", async () => {
  const dom = new JSDOM('<div id="root"></div>', {
    url: "http://localhost/",
    pretendToBeVisual: true,
  });
  const { window } = dom;
  for (const name of [
    "window",
    "document",
    "navigator",
    "localStorage",
    "HTMLElement",
    "HTMLInputElement",
    "HTMLButtonElement",
    "HTMLDialogElement",
    "MutationObserver",
    "Event",
    "MouseEvent",
    "Node",
    "getComputedStyle",
  ])
    Object.defineProperty(globalThis, name, { configurable: true, value: window[name] });
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  window.HTMLElement.prototype.scrollIntoView = () => {};
  window.HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
    this.setAttribute("open", "");
  };
  window.HTMLDialogElement.prototype.close = function () {
    this.open = false;
    this.removeAttribute("open");
  };
  const server = await createServer({
    cacheDir: "node_modules/.vite-student-space-tests",
    server: { middlewareMode: true, hmr: false, watch: null },
    appType: "custom",
  });
  try {
    const { StudentSpacePage } = await server.ssrLoadModule(
      "/src/modules/student/pages/StudentSpacePage.tsx",
    );
    const { studentClassesApi } = await server.ssrLoadModule(
      "/src/modules/student/api/student-classes.api.ts",
    );
    const { myAssignmentsApi } = await server.ssrLoadModule("/src/modules/assignments/index.ts");
    const { attemptsApi } = await server.ssrLoadModule("/src/modules/practice/api/attempts.api.ts");
    const { attendanceApi } = await server.ssrLoadModule(
      "/src/modules/teacher/api/attendance.api.ts",
    );
    const { sessionsApi } = await server.ssrLoadModule("/src/modules/admin/api/sessions.api.ts");

    const hour = 3_600_000;
    const assignment = (id, sourceId, title) => ({
      id,
      classId,
      title,
      instructions: null,
      kind: "Test",
      sourceId,
      sourceTitle: title,
      questionCount: 200,
      durationMinutes: 120,
      availableFrom: new Date(Date.now() - 48 * hour).toISOString(),
      dueAt: new Date(Date.now() + 48 * hour).toISOString(),
      isOpen: true,
    });
    studentClassesApi.list = async () => ({
      items: [{ id: classId, code: "TOEIC-650", name: "TOEIC 650+", status: "Active" }],
      page: 1,
      pageSize: 50,
      totalCount: 1,
    });
    myAssignmentsApi.list = async () => [
      assignment("a-open", openTest, "Đề thi thử tuần 2"),
      assignment("a-done", doneTest, "Đề thi thử tuần 1"),
    ];
    let launched = null;
    myAssignmentsApi.launchUrl = async (_classId, id) => {
      launched = id;
      return `/practice/tests/${openTest}/exam`;
    };
    attemptsApi.history = async () => ({
      items: [
        {
          source: { kind: "Test", id: doneTest },
          startTime: new Date(Date.now() - 24 * hour).toISOString(),
          correct: 150,
          questionCount: 200,
          totalScaled: 735,
        },
      ],
    });
    attendanceApi.mine = async () => [];
    sessionsApi.list = async () => ({ items: [], page: 1, pageSize: 100, totalCount: 0 });

    function LocationProbe() {
      const location = useLocation();
      return createElement("output", { id: "location" }, location.pathname + location.search);
    }
    const page = createElement(StudentSpacePage);
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const root = createRoot(globalThis.document.getElementById("root"));
    await act(async () => {
      root.render(
        createElement(
          MemoryRouter,
          { initialEntries: ["/my-classes"] },
          createElement(
            QueryClientProvider,
            { client },
            createElement(LocationProbe),
            createElement(
              Routes,
              null,
              createElement(Route, { path: "/my-classes", element: page }),
              createElement(Route, { path: "/practice/tests/:id/exam", element: "exam room" }),
            ),
          ),
        ),
      );
    });
    for (
      let i = 0;
      i < 30 && !globalThis.document.body.textContent.includes("Đề thi thử tuần 2");
      i += 1
    )
      await flush();

    const tabs = [...globalThis.document.querySelectorAll('nav[aria-label="Mục chính"] a')];
    assert.deepEqual(
      tabs.map((node) => node.textContent.trim()),
      ["Vào học", "Thống kê"],
    );
    assert.ok(tabs[0].className.includes("tabActive"), "Vào học is the default tab");

    // Today's cards list only work still to do.
    const card = [...globalThis.document.querySelectorAll("button")].find((node) =>
      node.textContent.includes("Đề thi thử tuần 2"),
    );
    assert.ok(card, "open assignment card");
    assert.ok(
      ![...globalThis.document.querySelectorAll("button")].some(
        (node) =>
          node.textContent.includes("Đề thi thử tuần 1") && node.textContent.includes("Làm bài"),
      ),
      "a submitted assignment is not offered again",
    );

    await act(async () => card.click());
    await flush();
    assert.ok(globalThis.document.body.textContent.includes("Vào làm bài?"), "confirmation opens");
    const confirm = [...globalThis.document.querySelectorAll("dialog[open] button")].find(
      (node) => node.textContent.trim() === "Vào làm bài",
    );
    await act(async () => confirm.click());
    await flush();
    assert.equal(launched, "a-open");
    assert.equal(
      globalThis.document.querySelector("#location").textContent,
      `/practice/tests/${openTest}/exam`,
    );

    act(() => root.unmount());

    // Thống kê tab shows the submitted result.
    const statsRoot = createRoot(globalThis.document.getElementById("root"));
    await act(async () => {
      statsRoot.render(
        createElement(
          MemoryRouter,
          { initialEntries: ["/my-classes?tab=stats"] },
          createElement(
            QueryClientProvider,
            { client },
            createElement(
              Routes,
              null,
              createElement(Route, { path: "/my-classes", element: page }),
            ),
          ),
        ),
      );
    });
    for (
      let i = 0;
      i < 30 && !globalThis.document.body.textContent.includes("Kết quả học tập");
      i += 1
    )
      await flush();
    assert.ok(globalThis.document.body.textContent.includes("Kết quả học tập"));
    assert.ok(globalThis.document.body.textContent.includes("Đã nộp"));
    act(() => statsRoot.unmount());
  } finally {
    await server.close();
    dom.window.close();
  }
});
