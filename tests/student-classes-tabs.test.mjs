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

test("student space: class tabs and standalone assignment page open the exam", async () => {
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
    server: { middlewareMode: true, ws: false, hmr: false, watch: null },
    appType: "custom",
  });
  try {
    const { StudentSpacePage } = await server.ssrLoadModule(
      "/src/modules/student/pages/StudentSpacePage.tsx",
    );
    const { StudentClassSpacePage } = await server.ssrLoadModule(
      "/src/modules/student/pages/StudentClassSpacePage.tsx",
    );
    const { StudentSpaceShell } = await server.ssrLoadModule(
      "/src/modules/student/pages/StudentSpaceShell.tsx",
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

    const { materialsApi } = await server.ssrLoadModule(
      "/src/modules/classroom/api/materials.api.ts",
    );
    materialsApi.list = async () => [];
    const secondClassId = "22222222-2222-4222-8222-222222222222";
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
      closeAt: null,
      maxAttempts: null,
      maxScore: null,
      hasSubmitted: false,
      availability: "Open",
      isOpen: true,
    });
    studentClassesApi.list = async () => ({
      items: [
        { id: classId, code: "TOEIC-650", name: "TOEIC 650+", status: "Active" },
        { id: secondClassId, code: "TOEIC-750", name: "TOEIC 750+", status: "Active" },
      ],
      page: 1,
      pageSize: 50,
      totalCount: 2,
    });
    myAssignmentsApi.list = async (id) =>
      id !== classId
        ? []
        : [
            assignment("a-open", openTest, "Đề thi thử tuần 2"),
            assignment("a-done", doneTest, "Đề thi thử tuần 1"),
          ];
    const openAttempt = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
    myAssignmentsApi.attemptStatus = async () => ({
      maxAttempts: null,
      usedAttempts: 0,
      remainingAttempts: null,
      activeAttemptId: null,
      canResume: false,
      canStart: true,
    });
    myAssignmentsApi.startAttempt = async () => openAttempt;
    myAssignmentsApi.feedback = async () => null;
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
              createElement(Route, {
                path: "/my-classes/:id",
                element: createElement(StudentClassSpacePage),
              }),
              createElement(Route, {
                path: "/my-classes/:id/assignments/:assignmentId",
                element: createElement(StudentClassSpacePage),
              }),
              createElement(Route, {
                path: "/profile",
                element: createElement(StudentSpaceShell, null, "Profile"),
              }),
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
      ["Trang chủ", "Lớp học", "Thống kê", "Tin nhắn"],
    );
    assert.ok(tabs[0].className.includes("tabActive"), "Trang chủ is the default tab");
    assert.equal(tabs[3].getAttribute("href"), "/my-classes/messages");

    const doc = globalThis.document;
    const openAccount = () =>
      act(async () => doc.querySelector('button[aria-label^="Tài khoản"]').click());
    const accountItems = () => [...doc.querySelectorAll('[role="menuitem"]')];
    await openAccount();
    const menuLabels = accountItems().map((item) => item.textContent.trim());
    assert.deepEqual(menuLabels, [
      "Hồ sơ cá nhân",
      "Lớp học của tôi",
      "Lịch sử bài làm",
      "Đổi mật khẩu",
      "Đăng xuất",
    ]);
    await act(async () => accountItems()[0].click());
    assert.equal(doc.querySelector("#location").textContent, "/profile");
    const profileTabs = [...doc.querySelectorAll('nav[aria-label="Mục chính"] a')];
    assert.deepEqual(
      profileTabs.map((tab) => tab.textContent.trim()),
      tabs.map((tab) => tab.textContent.trim()),
    );
    assert.ok(profileTabs.every((tab) => !tab.className.includes("tabActive")));
    await openAccount();
    assert.deepEqual(
      accountItems().map((item) => item.textContent.trim()),
      menuLabels,
    );
    await act(async () => accountItems()[1].click());
    assert.equal(doc.querySelector("#location").textContent, "/my-classes");
    await flush();

    const tabLink = (label) =>
      [...doc.querySelectorAll('nav[aria-label="Mục chính"] a')].find(
        (link) => link.textContent.trim() === label,
      );
    const classCard = (id) =>
      doc.querySelector(
        `main[aria-labelledby="document-classes-title"] a[href="/my-classes/${id}"]`,
      );
    const classTab = (label) =>
      [...doc.querySelectorAll('nav[aria-label="Không gian lớp học"] a')].find(
        (link) => link.textContent.trim() === label,
      );
    await act(async () => tabLink("Lớp học").click());
    assert.ok(classCard(classId));
    assert.ok(classCard(secondClassId));
    await act(async () => classCard(classId).click());
    assert.equal(doc.querySelector("#location").textContent, `/my-classes/${classId}`);
    await act(async () => classTab("Tài liệu").click());
    assert.equal(
      doc.querySelector("#location").textContent,
      `/my-classes/${classId}?tab=materials`,
    );
    await act(async () => tabLink("Lớp học").click());
    await act(async () => classCard(secondClassId).click());
    await act(async () => classTab("Tài liệu").click());
    assert.equal(
      doc.querySelector("#location").textContent,
      `/my-classes/${secondClassId}?tab=materials`,
    );
    await act(async () => tabLink("Lớp học").click());
    assert.equal(doc.querySelector("#location").textContent, "/my-classes?tab=classes");
    await act(async () => tabLink("Trang chủ").click());
    await flush();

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
    assert.equal(
      doc.querySelector("#location").textContent,
      `/my-classes/${classId}/assignments/a-open`,
    );
    assert.equal(doc.querySelector("dialog[open]"), null, "assignment is a page, not a modal");
    assert.deepEqual(
      [...doc.querySelectorAll('nav[aria-label="Không gian lớp học"] a')].map((node) =>
        node.textContent.trim(),
      ),
      ["Vào học", "Bài đăng", "Tài liệu", "Bài tập"],
    );
    assert.ok(
      globalThis.document.body.textContent.includes("Lượt làm bài"),
      "assignment detail opens",
    );
    let confirm;
    for (let i = 0; i < 30; i += 1) {
      confirm = [...globalThis.document.querySelectorAll("main button")].find(
        (node) => node.textContent.trim() === "Bắt đầu làm bài",
      );
      if (confirm && !confirm.disabled) break;
      await flush();
    }
    assert.ok(confirm, "start button appears with the Backend status");
    assert.equal(confirm.disabled, false, "start is enabled once the status loads");
    await act(async () => confirm.click());
    // the start call is async: wait for the navigation instead of assuming one tick is enough (slow CI runners)
    const target = `/practice/tests/${openTest}/exam?attemptId=${openAttempt}`;
    for (let i = 0; i < 50; i += 1) {
      if (globalThis.document.querySelector("#location").textContent === target) break;
      await flush();
    }
    assert.equal(
      globalThis.document.querySelector("#location").textContent,
      `/practice/tests/${openTest}/exam?attemptId=${openAttempt}`,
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
