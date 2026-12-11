import assert from "node:assert/strict";
import test from "node:test";
import { act, createElement as h } from "react";
import { JSDOM } from "jsdom";
import { createServer } from "vite";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

test("class and session material views share publication and withdrawal", async () => {
  const dom = new JSDOM('<div id="root"></div>', { url: "http://localhost/" });
  const { window } = dom;
  const { document } = window;
  for (const name of ["window", "document", "navigator", "HTMLElement", "Event"])
    Object.defineProperty(globalThis, name, {
      configurable: true,
      value: name === "window" ? window : window[name],
    });
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  window.HTMLElement.prototype.scrollIntoView = () => {};
  window.HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  window.HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };

  const server = await createServer({
    cacheDir: "node_modules/.vite-classroom-materials-tests",
    server: { middlewareMode: true, ws: false, watch: null },
    appType: "custom",
  });
  const { createRoot } = await import("react-dom/client");
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const root = createRoot(document.getElementById("root"));
  try {
    const { ClassroomMaterials } = await server.ssrLoadModule(
      "/src/modules/classroom/components/ClassroomMaterials.tsx",
    );
    const { materialsApi } = await server.ssrLoadModule(
      "/src/modules/classroom/api/materials.api.ts",
    );
    const { sessionsApi } = await server.ssrLoadModule("/src/modules/admin/api/sessions.api.ts");
    const classId = "class";
    const session = { id: "session-4", title: "Buổi 4", startAt: "2026-12-10T10:00:00Z" };
    const rows = [];
    let uploads = 0;
    materialsApi.list = async () => [...rows];
    materialsApi.get = async (_, id) => ({
      ...rows.find((item) => item.id === id),
      accessUrl: "https://example.com/listening.mp3",
    });
    materialsApi.upload = async () => {
      uploads += 1;
      return {
        objectKey: "test-key",
        fileName: "listening.mp3",
        contentType: "audio/mpeg",
        sizeBytes: 5,
      };
    };
    materialsApi.create = async (_, input) => {
      const row = { ...input, classId, id: `material-${rows.length + 1}` };
      rows.push(row);
      return row;
    };
    materialsApi.setStatus = async (_, id, status) => {
      const index = rows.findIndex((item) => item.id === id);
      rows[index] = { ...rows[index], status };
      return rows[index];
    };
    sessionsApi.get = async () => session;

    const button = (container, label) =>
      [...container.querySelectorAll("button")].find((item) => item.textContent.trim() === label);
    const reach = async (condition) => {
      for (let attempt = 0; attempt < 40 && !condition(); attempt += 1)
        await act(async () => {
          await new Promise((resolve) => setTimeout(resolve, 10));
        });
      assert.ok(condition());
    };
    const render = (canManage) =>
      act(async () => {
        root.render(
          h(
            QueryClientProvider,
            { client },
            h("div", { id: "class" }, h(ClassroomMaterials, { classId, canManage })),
            h("div", { id: "session" }, h(ClassroomMaterials, { classId, session, canManage })),
          ),
        );
      });
    await render(true);
    const library = document.getElementById("class");
    const detail = document.getElementById("session");
    const change = (input, value) => {
      Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set.call(
        input,
        value,
      );
      input.dispatchEvent(new window.Event("input", { bubbles: true }));
    };
    await reach(() => library.textContent.includes("Chưa có tài liệu"));
    assert.equal(document.querySelector("form"), null);
    await act(async () => button(library, "Thêm tài liệu").click());
    const classDialog = library.querySelector("dialog[open]");
    assert.equal(
      classDialog.querySelector('[role="combobox"]').textContent.trim(),
      "Tài liệu chung",
    );
    await act(async () => {
      change(classDialog.querySelector("input[required]"), "Giáo trình TOEIC");
      change(classDialog.querySelector("input[type=url]"), "https://example.com/book");
    });
    await act(async () => button(classDialog, "Xuất bản").click());
    await reach(
      () =>
        library.textContent.includes("Giáo trình TOEIC") && !library.querySelector("dialog[open]"),
    );
    assert.equal(rows[0].classSessionId, null);
    assert.equal(rows[0].status, "Published");
    await act(async () => button(detail, "Chia sẻ tài liệu").click());
    const dialog = detail.querySelector("dialog[open]");
    assert.match(dialog.querySelector("[readonly]").value, /Buổi 4/);
    const input = dialog.querySelector("input[required]");
    const fileInput = dialog.querySelector("input[type=file]");
    await act(async () => {
      change(input, "Listening Part 2");
      Object.defineProperty(fileInput, "files", {
        value: [new window.File(["audio"], "listening.mp3", { type: "audio/mpeg" })],
      });
      fileInput.dispatchEvent(new window.Event("change", { bubbles: true }));
    });
    await act(async () => button(dialog, "Lưu bản nháp").click());
    await reach(
      () => detail.textContent.includes("Bản nháp") && !detail.querySelector("dialog[open]"),
    );
    assert.equal(rows[1].classSessionId, session.id);
    assert.equal(uploads, 1);
    assert.match(library.textContent, /Listening Part 2/);

    await render(false);
    assert.doesNotMatch(library.textContent, /Listening Part 2/);
    assert.doesNotMatch(detail.textContent, /Listening Part 2/);
    assert.equal(button(detail, "Chia sẻ tài liệu"), undefined);
    assert.match(library.textContent, /Giáo trình TOEIC/);
    await act(async () => button(library, "Tài liệu chung").click());
    assert.match(library.textContent, /Giáo trình TOEIC/);

    await render(true);
    await act(async () => button(detail, "Xuất bản").click());
    await reach(() => rows[1].status === "Published" && !!button(detail, "Thu hồi"));
    await render(false);
    await act(async () => button(library, "Theo buổi").click());
    await reach(() => library.querySelector("h3")?.textContent.includes("Buổi 4"));
    assert.match(library.textContent, /Listening Part 2/);
    const filter = library.querySelector('[role="combobox"]');
    const wrapper = filter.parentElement;
    Object.defineProperty(wrapper, "currentCSSZoom", { value: 0.9 });
    wrapper.getBoundingClientRect = () => ({ top: 90, bottom: 126, left: 540, width: 288 });
    await act(async () => filter.click());
    const menu = library.querySelector('[role="listbox"]');
    assert.equal(menu.style.left, "600px");
    assert.equal(menu.style.top, "146px");
    assert.equal(menu.style.width, "320px");
    const sessionOption = [...library.querySelectorAll('[role="option"]')].find((option) =>
      option.textContent.includes("Buổi 4"),
    );
    await act(async () => sessionOption.click());
    assert.match(filter.textContent, /Buổi 4/);
    await act(async () => button(detail, "Nghe").click());
    await reach(() => !!detail.querySelector("audio[src]"));
    assert.equal(
      detail.querySelector("audio").getAttribute("src"),
      "https://example.com/listening.mp3",
    );
    await act(async () => detail.querySelector('button[aria-label="Đóng trình xem"]').click());

    // Opening a file from the class list replaces that panel with the wide reader.
    rows[1] = { ...rows[1], contentType: "application/pdf", fileName: "listening.pdf" };
    materialsApi.get = async (_, id) => ({
      ...rows.find((item) => item.id === id),
      accessUrl: "https://example.com/listening.pdf",
    });
    await act(async () => {
      await client.invalidateQueries({ queryKey: ["classroom-materials", classId] });
    });
    await act(async () => button(library, "Listening Part 2").click());
    await reach(() => Boolean(library.querySelector("iframe")));
    assert.equal(library.querySelector("dialog"), null);
    assert.equal(
      library.querySelector("iframe").getAttribute("src"),
      "https://example.com/listening.pdf#view=FitH",
    );
    assert.ok(button(library, "Tải xuống"));
    await act(async () => button(library, "Đóng").click());
    assert.equal(library.querySelector("iframe"), null);
    assert.equal(
      library.querySelector('[role="combobox"]').textContent.trim().includes("Buổi 4"),
      true,
    );

    await render(true);
    await act(async () => button(detail, "Thu hồi").click());
    await reach(() => rows[1].status === "Draft" && !!button(detail, "Xuất bản"));
    await render(false);
    assert.doesNotMatch(library.textContent, /Listening Part 2/);
    assert.doesNotMatch(detail.textContent, /Listening Part 2/);
  } finally {
    act(() => root.unmount());
    client.clear();
    await server.close();
    dom.window.close();
  }
});
