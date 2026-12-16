import assert from "node:assert/strict";
import test from "node:test";
import { existsSync, readFileSync } from "node:fs";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { JSDOM } from "jsdom";
import { createServer } from "vite";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const exists = (path) => existsSync(new URL(`../${path}`, import.meta.url));

const startServer = () =>
  createServer({
    cacheDir: "node_modules/.vite-gradebook-charts-tests",
    server: { middlewareMode: true, ws: false, hmr: false, watch: null },
    appType: "custom",
  });

test("charts live once in src/shared and the admin kit re-exports them", async () => {
  for (const path of [
    "src/modules/admin/components/ui/Charts.tsx",
    "src/modules/admin/components/ui/charts.module.css",
    "src/modules/admin/components/ui/numberFormat.ts",
  ])
    assert.equal(exists(path), false, `${path} moved to src/shared`);
  assert.ok(exists("src/shared/components/ui/Charts/Charts.tsx"));
  assert.ok(exists("src/shared/components/ui/ChartPanel/ChartPanel.tsx"));
  assert.match(
    read("src/modules/admin/components/ui/index.ts"),
    /from "@\/shared\/components\/ui"/,
  );

  const server = await startServer();
  try {
    const admin = await server.ssrLoadModule("/src/modules/admin/components/ui/index.ts");
    const shared = await server.ssrLoadModule("/src/shared/components/ui/index.ts");
    for (const name of ["BarChart", "LineChart", "DonutChart", "TrendChart", "ChartLegend"])
      assert.equal(admin[name], shared[name], `admin ${name} is the shared one`);
    assert.equal(typeof shared.ChartPanel, "function");
    assert.equal(admin.withUnit(61.7, "%"), "61,7%");
    assert.equal(admin.withUnit(1234, "người"), "1.234 người");
  } finally {
    await server.close();
  }
});

const assignment = (id, title, dueAt, extra = {}) => ({
  id,
  title,
  kind: "PracticeSet",
  dueAt,
  requiresPublication: false,
  isPublished: false,
  completedCount: 0,
  overdueCount: 0,
  averagePercent: null,
  maxScore: null,
  ...extra,
});

const row = (studentId, name, averagePercent, attendanceRate) => ({
  studentId,
  name,
  email: `${studentId}@example.dev`,
  assigned: 3,
  completed: 2,
  overdue: 0,
  completionRate: 66.7,
  averagePercent,
  attendanceRate,
  attendanceRecorded: 4,
  cells: [],
});

const gradebook = (overrides = {}) => ({
  class: { classId: "c1", code: "C1", name: "Lớp 1", status: "Active" },
  summary: {
    studentCount: 4,
    assignmentCount: 3,
    averagePercent: 61.7,
    completionRate: 75,
    overdueCount: 3,
    attendanceRate: 85,
  },
  assignments: [
    assignment("late", "Bài cuối", null, { completedCount: 1 }),
    assignment("b", "Part 6 – Điền từ (Tuần 2)", "2026-12-10T00:00:00Z", {
      completedCount: 3,
      overdueCount: 1,
      averagePercent: 70,
    }),
    assignment("a", "Luyện Part 5 · Trung cấp 650+ · 20 câu", "2026-12-01T00:00:00Z", {
      completedCount: 4,
      overdueCount: 2,
      averagePercent: 55.5,
    }),
  ],
  rows: [
    row("s1", "Bùi Thùy Linh", 100, 90),
    row("s2", "Đặng Gia Huy", 19.9, null),
    row("s3", "Đỗ Anh Tuấn", 60, 70),
    row("s4", "Lê Văn Nam", null, 100),
  ],
  total: 4,
  page: 1,
  pageSize: 25,
  ...overrides,
});

test("gradebook chart metrics: due order, short labels, bands and the page caveat", async () => {
  const server = await startServer();
  try {
    const charts = await server.ssrLoadModule("/src/modules/teacher/utils/gradebookCharts.ts");
    const metrics = charts.gradebookMetrics(gradebook());
    const byKey = Object.fromEntries(metrics.map((metric) => [metric.key, metric]));
    assert.deepEqual(Object.keys(byKey), [
      "assignmentAverage",
      "assignmentCompletion",
      "assignmentOverdue",
      "studentDistribution",
      "studentAttendance",
    ]);

    const average = byKey.assignmentAverage;
    // Ordered by due date, the one without a due date last; short label, full title in the tooltip.
    assert.deepEqual(
      average.data.map((point) => point.label),
      ["Luyện Part 5", "Part 6 – Điền từ", "Bài cuối"],
    );
    assert.equal(average.data[0].tooltip, "Luyện Part 5 · Trung cấp 650+ · 20 câu");
    assert.deepEqual(
      average.data.map((point) => point.values.value),
      [55.5, 70, null],
    );
    assert.deepEqual(average.headline, { label: "TB lớp", value: "61,7%" });
    assert.equal(average.max, 100);
    assert.equal(average.reference.value, 61.7);

    const completion = byKey.assignmentCompletion;
    assert.deepEqual(
      completion.data.map((point) => point.values.value),
      [100, 75, 25],
    );
    assert.equal(completion.headline.value, "75%");

    const overdue = byKey.assignmentOverdue;
    assert.deepEqual(
      overdue.data.map((point) => point.values.value),
      [2, 1, 0],
    );
    assert.equal(overdue.headline.value, "3");
    assert.equal(overdue.headline.tone, "danger");

    const distribution = byKey.studentDistribution;
    assert.equal(distribution.label, "Phân bố điểm TB học viên");
    assert.deepEqual(
      distribution.data.map((point) => [point.label, point.values.value]),
      [
        ["0–20%", 1],
        ["20–40%", 0],
        ["40–60%", 0],
        ["60–80%", 1],
        ["80–100%", 1],
      ],
    );
    assert.equal(distribution.headline.value, "60%");
    assert.equal(distribution.histogram, true);

    const attendance = byKey.studentAttendance;
    assert.deepEqual(
      attendance.data.map((point) => [point.label, point.tooltip, point.values.value]),
      [
        ["Thùy Linh", "Bùi Thùy Linh", 90],
        ["Gia Huy", "Đặng Gia Huy", null],
        ["Anh Tuấn", "Đỗ Anh Tuấn", 70],
        ["Văn Nam", "Lê Văn Nam", 100],
      ],
    );
    assert.equal(attendance.headline.value, "85%");

    // More students than the page shows: the per-student charts say so.
    const paged = charts.gradebookMetrics(gradebook({ total: 40 }));
    assert.equal(paged[3].label, "Phân bố điểm TB học viên (trang hiện tại)");
    assert.equal(paged[4].label, "Chuyên cần học viên (trang hiện tại)");
    assert.equal(paged[0].label, "Điểm TB theo bài");

    // No student average yet: no distribution to draw.
    const empty = charts.gradebookMetrics(
      gradebook({
        rows: [row("s1", "A", null, null)],
        summary: { ...gradebook().summary, studentCount: 0 },
      }),
    );
    assert.deepEqual(empty[3].data, []);
    assert.deepEqual(
      empty[1].data.map((point) => point.values.value),
      [null, null, null],
    );
    assert.equal(charts.median([3, 1, 2, 10]), 2.5);
    assert.equal(charts.median([]), null);
  } finally {
    await server.close();
  }
});

test("ChartPanel draws the remembered metric and type, and an empty state without data", async () => {
  const dom = new JSDOM("", { url: "http://localhost/" });
  globalThis.window = dom.window;
  globalThis.document = dom.window.document;
  const server = await startServer();
  try {
    const { ChartPanel } = await server.ssrLoadModule("/src/shared/components/ui/index.ts");
    const metrics = [
      {
        key: "score",
        label: "Điểm TB theo bài",
        series: [{ key: "value", name: "Điểm TB" }],
        data: [
          { label: "Bài 1", tooltip: "Bài 1 · đầy đủ", values: { value: 40 } },
          { label: "Bài 2", values: { value: 80 } },
        ],
        unit: "%",
        max: 100,
        reference: { value: 60, label: "TB lớp" },
        headline: { label: "TB lớp", value: "60%" },
      },
      {
        key: "none",
        label: "Không có số liệu",
        series: [{ key: "value", name: "X" }],
        data: [{ label: "Bài 1", values: { value: null } }],
      },
    ];
    const render = (props = {}) =>
      renderToStaticMarkup(createElement(ChartPanel, { title: "Biểu đồ lớp", metrics, ...props }));

    const bars = render();
    assert.match(bars, /TB lớp/);
    assert.match(bars, /60%/);
    assert.match(bars, /aria-label="Dữ liệu biểu đồ"/);
    assert.match(bars, /aria-label="Kiểu biểu đồ"/);
    assert.match(bars, /Bài 1 · đầy đủ/, "the full title is the tooltip of the short label");
    assert.match(bars, />100%</, "percent axis is fixed at 0–100% with its sign");
    assert.doesNotMatch(bars, /<polyline/);

    dom.window.localStorage.setItem("chartPanel.gb-test.kind", JSON.stringify("line"));
    dom.window.localStorage.setItem("chartPanel.gb-test.metric", JSON.stringify("none"));
    const remembered = render({ storageKey: "gb-test" });
    assert.match(remembered, /Chưa có dữ liệu để vẽ/);

    dom.window.localStorage.setItem("chartPanel.gb-test.metric", JSON.stringify("score"));
    assert.match(render({ storageKey: "gb-test" }), /<polyline/);

    // An outdated stored value falls back to the defaults.
    dom.window.localStorage.setItem("chartPanel.gb-test.kind", JSON.stringify("pie"));
    assert.doesNotMatch(render({ storageKey: "gb-test" }), /<polyline/);
  } finally {
    await server.close();
    dom.window.close();
  }
});

const flush = async () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 10));
  });

test("DataToolbar filterButton: one Bộ lọc button, a panel of selects, chips without the scope", async () => {
  const dom = new JSDOM('<div id="root"></div>', {
    url: "http://localhost/",
    pretendToBeVisual: true,
  });
  const { window } = dom;
  for (const name of [
    "window",
    "document",
    "navigator",
    "HTMLElement",
    "HTMLButtonElement",
    "Event",
    "MouseEvent",
    "PointerEvent",
    "KeyboardEvent",
    "Node",
    "getComputedStyle",
  ])
    Object.defineProperty(globalThis, name, { configurable: true, value: window[name] });
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  window.HTMLElement.prototype.scrollIntoView = () => {};

  const server = await startServer();
  try {
    const { DataToolbar, IconButton } = await server.ssrLoadModule(
      "/src/shared/components/ui/index.ts",
    );
    const changes = [];
    let cleared = 0;
    const filters = [
      {
        key: "class",
        label: "Lớp",
        value: "c1",
        scope: true,
        options: [
          { value: "c1", label: "Lớp 1" },
          { value: "c2", label: "Lớp 2" },
        ],
      },
      {
        key: "filter",
        label: "Học viên",
        value: "overdue",
        options: [
          { value: "", label: "Tất cả học viên" },
          { value: "overdue", label: "Có bài quá hạn" },
        ],
      },
      {
        key: "dir",
        label: "Thứ tự",
        value: "",
        options: [
          { value: "", label: "Tăng dần" },
          { value: "desc", label: "Giảm dần" },
        ],
      },
    ];

    const root = createRoot(window.document.getElementById("root"));
    await act(async () => {
      root.render(
        createElement(DataToolbar, {
          filterButton: true,
          search: "",
          onSearch: () => {},
          filters,
          onFilterChange: (key, value) => changes.push([key, value]),
          onClearFilters: () => {
            cleared += 1;
          },
        }),
      );
    });

    const trigger = [...window.document.querySelectorAll("button")].find((button) =>
      button.textContent.startsWith("Bộ lọc"),
    );
    assert.ok(trigger, "one Bộ lọc button");
    assert.equal(trigger.querySelector("b")?.textContent, "1", "the scope is not counted");
    assert.equal(window.document.body.textContent.includes("Thao tác"), false, "no Thao tác menu");
    const chips = window.document.querySelector('[aria-label="Bộ lọc đang dùng"]');
    assert.match(chips.textContent, /Học viên: Có bài quá hạn/);
    assert.doesNotMatch(chips.textContent, /Lớp/);
    assert.equal(window.document.querySelector('[role="dialog"]'), null);

    await act(async () => trigger.click());
    const panel = window.document.querySelector('[role="dialog"][aria-label="Bộ lọc"]');
    assert.ok(panel, "the panel opens");
    assert.deepEqual(
      [...panel.querySelectorAll('[role="combobox"]')].map((box) => box.getAttribute("aria-label")),
      ["Lớp", "Học viên", "Thứ tự"],
    );

    // Pick "Giảm dần" in the Thứ tự select.
    const dir = panel.querySelector('[role="combobox"][aria-label="Thứ tự"]');
    await act(async () => dir.click());
    const option = [...panel.querySelectorAll('[role="option"]')].find(
      (item) => item.textContent === "Giảm dần",
    );
    await act(async () => option.click());
    assert.deepEqual(changes.at(-1), ["dir", "desc"]);
    assert.ok(
      window.document.querySelector('[role="dialog"]'),
      "choosing a value keeps the panel open",
    );

    const clear = [...panel.querySelectorAll("button")].find(
      (button) => button.textContent === "Xoá bộ lọc",
    );
    await act(async () => clear.click());
    assert.equal(cleared, 1);

    // An outside press closes it.
    await act(async () => {
      window.document.body.dispatchEvent(new window.Event("pointerdown", { bubbles: true }));
    });
    await flush();
    assert.equal(window.document.querySelector('[role="dialog"]'), null);

    // The default mode keeps the "Thao tác" menu.
    await act(async () => {
      root.render(createElement(DataToolbar, { filters, onFilterChange: () => {} }));
    });
    assert.match(window.document.body.textContent, /Thao tác/);
    await act(async () => root.unmount());

    // IconButton tooltip: a styled bubble instead of the native title.
    const withTip = renderToStaticMarkup(
      createElement(IconButton, { label: "Công bố điểm", tooltip: "bottom-end" }, "x"),
    );
    assert.match(withTip, /aria-label="Công bố điểm"/);
    assert.doesNotMatch(withTip, /title=/);
    assert.match(withTip, /data-placement="bottom-end"[^>]*>Công bố điểm</);
    assert.match(
      renderToStaticMarkup(createElement(IconButton, { label: "Đóng" }, "x")),
      /title="Đóng"/,
    );
  } finally {
    await server.close();
    dom.window.close();
  }
});

test("all-classes gradebook: weighted totals, per-class metrics, the student query and paging", async () => {
  const dom = new JSDOM("", { url: "http://localhost/" });
  globalThis.window = dom.window;
  globalThis.document = dom.window.document;
  const server = await startServer();
  try {
    const all = await server.ssrLoadModule("/src/modules/teacher/utils/allClassesGradebook.ts");
    const cell = (scorePercent) => ({ assignmentId: "x", status: "Completed", scorePercent });
    const board = (classId, code, summary, rows) =>
      gradebook({
        class: { classId, code, name: `Lớp ${code}`, status: "Active" },
        summary: { assignmentCount: 2, overdueCount: 0, ...summary },
        rows,
        total: rows.length,
      });
    const a = board(
      "c1",
      "A1",
      {
        studentCount: 2,
        averagePercent: 80,
        completionRate: 50,
        overdueCount: 2,
        attendanceRate: 90,
      },
      [
        { ...row("s1", "Bùi An", 90, 90), cells: [cell(90), cell(70)], attendanceRecorded: 3 },
        {
          ...row("s2", "Lê Bình", 80, 90),
          overdue: 2,
          cells: [cell(80), cell(null)],
          attendanceRecorded: 3,
        },
      ],
    );
    const b = board(
      "c2",
      "B2",
      {
        studentCount: 1,
        averagePercent: 40,
        completionRate: 100,
        overdueCount: 1,
        attendanceRate: 60,
      },
      [
        {
          ...row("s1", "Bùi An", 40, 60),
          cells: [cell(40)],
          attendanceRecorded: 1,
          completed: 1,
          assigned: 1,
        },
      ],
    );
    const empty = board(
      "c3",
      "C3",
      {
        studentCount: 0,
        assignmentCount: 0,
        averagePercent: null,
        completionRate: 0,
        attendanceRate: null,
      },
      [],
    );

    assert.equal(
      all.weightedAverage([
        { value: 80, weight: 3 },
        { value: 40, weight: 1 },
      ]),
      70,
    );
    assert.equal(
      all.weightedAverage([
        { value: null, weight: 3 },
        { value: 50, weight: 0 },
      ]),
      null,
    );

    const totals = all.classTotals([a, b, empty]);
    // Average over scored cells (3 in A1, 1 in B2), completion over slots (4 and 2), attendance
    // over records (6 and 1); the same student in two classes counts once.
    assert.equal(totals.averagePercent, 70);
    assert.equal(totals.completionRate, 66.7);
    assert.equal(totals.attendanceRate, 85.7);
    assert.equal(totals.overdueCount, 3);
    assert.equal(totals.students, 2);
    assert.equal(totals.enrolments, 3);

    const metrics = all.allClassesMetrics([a, b, empty], 4);
    assert.deepEqual(
      metrics.map((metric) => metric.label),
      [
        "Điểm TB theo lớp",
        "Tỉ lệ nộp theo lớp",
        "Lượt quá hạn theo lớp",
        "Chuyên cần theo lớp",
        "Số học viên theo lớp",
      ],
    );
    assert.deepEqual(
      metrics[0].data.map((point) => [point.label, point.tooltip, point.values.value]),
      [
        ["A1", "A1 · Lớp A1", 80],
        ["B2", "B2 · Lớp B2", 40],
        ["C3", "C3 · Lớp C3", null],
      ],
    );
    assert.deepEqual(metrics[0].headline, { label: "TB các lớp", value: "70%" });
    assert.equal(metrics[0].reference.value, 70);
    assert.match(metrics[0].note, /3\/4 lớp đã tải/);
    // A class without students or assignments has no completion rate.
    assert.deepEqual(
      metrics[1].data.map((point) => point.values.value),
      [50, 100, null],
    );
    assert.equal(metrics[4].headline.value, "2");
    assert.match(metrics[4].note, /3 lượt ghi danh, 2 học viên khác nhau/);

    const rows = all.allClassesRows([a, b, empty]);
    assert.deepEqual(
      rows.map((item) => `${item.classCode}:${item.name}`),
      ["A1:Bùi An", "A1:Lê Bình", "B2:Bùi An"],
    );
    const query = (patch) =>
      all
        .applyRowQuery(rows, { search: "", filter: "all", sort: "name", dir: "asc", ...patch })
        .map((item) => `${item.classCode}:${item.name}`);
    assert.deepEqual(query({ sort: "average", dir: "desc" }), [
      "A1:Bùi An",
      "A1:Lê Bình",
      "B2:Bùi An",
    ]);
    assert.deepEqual(query({ sort: "average" }), ["B2:Bùi An", "A1:Lê Bình", "A1:Bùi An"]);
    assert.deepEqual(query({ filter: "overdue" }), ["A1:Lê Bình"]);
    assert.deepEqual(query({ filter: "lowAttendance" }), ["B2:Bùi An"]);
    assert.deepEqual(query({ filter: "incomplete" }), ["A1:Bùi An", "A1:Lê Bình"]);
    assert.deepEqual(query({ search: "binh" }), [], "search is accent-sensitive like the server");
    assert.deepEqual(query({ search: "BÌNH" }), ["A1:Lê Bình"]);

    const filters = await server.ssrLoadModule("/src/modules/teacher/utils/gradebookFilters.ts");
    const fields = filters.gradebookFilterFields(filters.DEFAULT_LIST_STATE, {
      value: all.ALL_CLASSES,
      options: [{ value: all.ALL_CLASSES, label: "Tất cả lớp" }],
    });
    assert.deepEqual(
      fields.map((field) => [field.key, field.value, field.scope ?? false]),
      [
        ["class", "all", true],
        ["filter", "", false],
        ["sort", "", false],
        ["dir", "", false],
      ],
    );
    assert.deepEqual(filters.nextListState(filters.DEFAULT_LIST_STATE, "dir", "desc"), {
      filter: "all",
      sort: "name",
      dir: "desc",
    });
    assert.equal(
      filters.nextListState({ ...filters.DEFAULT_LIST_STATE, sort: "average" }, "sort", "").sort,
      "name",
    );

    // A class larger than the server's page size is read page by page.
    const { gradebookApi, GRADEBOOK_MAX_PAGE_SIZE } = await server.ssrLoadModule(
      "/src/modules/teacher/api/gradebook.api.ts",
    );
    assert.equal(GRADEBOOK_MAX_PAGE_SIZE, 100);
    const original = gradebookApi.getGradebook;
    const calls = [];
    gradebookApi.getGradebook = async (classId, params) => {
      calls.push(params);
      const count = params.page === 3 ? 30 : 100;
      return gradebook({
        rows: Array.from({ length: count }, (_, i) => row(`p${params.page}-${i}`, "X", 50, 50)),
        total: 230,
        page: params.page,
        pageSize: params.pageSize,
      });
    };
    try {
      const full = await gradebookApi.getFullGradebook("c1");
      assert.equal(full.rows.length, 230);
      assert.deepEqual(
        calls.map((params) => [params.page, params.pageSize]),
        [
          [1, 100],
          [2, 100],
          [3, 100],
        ],
      );
    } finally {
      gradebookApi.getGradebook = original;
    }

    const { router } = await server.ssrLoadModule("/src/app/router.tsx");
    const { matchRoutes } = await import("react-router-dom");
    const matched = matchRoutes(router.routes, "/teacher/gradebook");
    assert.ok(matched?.some((match) => match.route.path === "gradebook"));
    router.dispose();
  } finally {
    await server.close();
    dom.window.close();
  }
});
