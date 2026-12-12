import assert from "node:assert/strict";
import test from "node:test";
import { act, createElement as h } from "react";
import { MemoryRouter } from "react-router-dom";
import { JSDOM } from "jsdom";
import { createServer } from "vite";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  instantMeetings,
  meetingKey,
  meetingProblem,
  meetLink,
  openMeeting,
  endMessage,
} from "../src/modules/classroom/api/instantMeetings.ts";
import { destination } from "../src/modules/notifications/destination.ts";

const room = {
  id: "room",
  classId: "c",
  teacherId: "t",
  createdAt: "2026-12-11T10:00:00Z",
  endedAt: null,
  meetingUrl: "https://meet.google.com/abc-defg-hij",
  status: "Active",
  canEnd: true,
  conferenceEndConfirmed: false,
};
const problem = (code) => ({ isAxiosError: true, response: { status: 409, data: { code } } });
test("204 and bounded pending polling never replay creation", async () => {
  let posts = 0,
    gets = 0;
  const signal = new AbortController().signal;
  const api = instantMeetings(
    {
      post: async (path, body) => {
        assert.equal(path, "/classroom/api/v1/classes/c/meetings/instant");
        assert.equal(body, undefined);
        posts++;
        throw problem("meeting_pending");
      },
      get: async () => (++gets === 3 ? { status: 200, data: room } : { status: 204 }),
    },
    "c",
  );
  assert.equal(await api.active(signal), null);
  assert.equal(await api.start(signal, async () => {}), room);
  assert.equal(posts, 1);
  await assert.rejects(
    api.start(signal, async () => {}),
    (e) => meetingProblem(e).pending,
  );
  assert.equal(gets, 8);
  assert.equal(posts, 2);
});
test("links, popup restrictions, reconnection, termination and student routes", () => {
  for (const url of [
    "https://meet.google.com.evil/abc-defg-hij",
    "javascript:alert(1)",
    "http://meet.google.com/abc-defg-hij",
    null,
  ])
    assert.equal(meetLink(url), null);
  assert.equal(openMeeting(null, room.meetingUrl), false);
  let opened;
  assert.ok(
    openMeeting({ location: { replace: (url) => (opened = url) } }, meetLink(room.meetingUrl)),
  );
  assert.equal(opened, room.meetingUrl);
  for (const code of [
    "google_connection_required",
    "credential_revoked",
    "google_token_rejected",
    "google_meet_scope_missing",
    "google_meet_permission_denied",
  ])
    assert.ok(meetingProblem(problem(code)).reconnect);
  assert.match(endMessage(false), /chưa thể xác nhận/);
  assert.equal(endMessage(true), "Đã kết thúc cuộc họp.");
  for (const type of ["InstantMeetingStarted", "InstantMeetingEnded"]) {
    assert.equal(
      destination(type, "/my-classes/c", "User", "room"),
      "/my-classes/c?tab=learn&meetingId=room",
    );
    assert.equal(destination(type, "/my-classes/c", "Teacher", "room"), null);
    assert.equal(destination(type, "//evil/my-classes/c", "User", "room"), null);
  }
});
test("instant room without sessions, duplicate clicks, stale GET, reuse, end and student controls", async () => {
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
    cacheDir: "node_modules/.vite-meet-now-tests",
    server: { middlewareMode: true, ws: false, watch: null },
    appType: "custom",
  });
  const { createRoot } = await import("react-dom/client");
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const root = createRoot(document.getElementById("root"));
  try {
    const { ClassLearningRoom } = await server.ssrLoadModule(
      "/src/modules/teacher/components/ClassLearningRoom.tsx",
    );
    const { httpClient } = await server.ssrLoadModule("/src/services/http/httpClient.ts");
    const { useAuthStore } = await server.ssrLoadModule("/src/modules/auth/store/auth.store.ts");
    const { sessionsApi } = await server.ssrLoadModule("/src/modules/admin/api/sessions.api.ts");
    sessionsApi.list = async () => ({ items: [], totalCount: 0 });
    let posts = 0,
      popups = 0,
      resolveOld,
      active = null,
      connections = 0;
    window.open = () => {
      popups++;
      return null;
    };
    httpClient.get = async (path) => {
      if (path.endsWith("google-meet/status")) {
        connections++;
        return { data: { connected: true } };
      }
      assert.ok(path.endsWith("/instant/active"));
      if (!resolveOld) return new Promise((resolve) => (resolveOld = resolve));
      return active ? { data: active, status: 200 } : { status: 204 };
    };
    httpClient.post = async (path) => {
      if (path.endsWith("/room/end")) {
        active = null;
        return { data: { ...room, status: "Ended" } };
      }
      assert.ok(path.endsWith("/meetings/instant"));
      posts++;
      active = room;
      return { data: room };
    };
    const render = async (role, id) =>
      act(async () => {
        useAuthStore.setState({
          status: "authenticated",
          user: { id, role: role === "teacher" ? "Teacher" : "User" },
        });
        root.render(
          h(
            QueryClientProvider,
            { client },
            h(MemoryRouter, null, h(ClassLearningRoom, { role, classId: "c", key: id })),
          ),
        );
      });
    const reach = async (check) => {
      for (let i = 0; i < 60 && !check(); i++)
        await act(async () => {
          await new Promise((resolve) => setTimeout(resolve, 10));
        });
      assert.ok(check(), document.body.textContent);
    };
    const camera = () => document.querySelector('[aria-label="Họp ngay"]');
    const card = () => document.querySelector('[aria-label="Cuộc họp đang mở"]');
    await render("teacher", "t");
    await reach(() => camera() && document.body.textContent.includes("Không có buổi học"));
    await act(async () => {
      camera().click();
      camera().click();
    });
    await reach(card);
    assert.equal(posts, 1);
    assert.equal(card().querySelector("a").href, room.meetingUrl);
    await act(async () => resolveOld({ status: 204 }));
    assert.equal(client.getQueryData(meetingKey("t", "c")).id, room.id);
    assert.equal(client.getQueryData(meetingKey("s", "c")), undefined);
    assert.equal(client.getQueryData(meetingKey("t", "other")), undefined);
    await act(async () => camera().click());
    assert.equal(posts, 2);
    assert.equal(document.querySelectorAll('section[aria-label="Cuộc họp đang mở"]').length, 1);
    const end = () =>
      [...document.querySelectorAll("button")]
        .filter((b) => b.textContent === "Kết thúc cuộc họp")
        .at(-1);
    await act(async () => end().click());
    await act(async () => end().click());
    await reach(() => !card());
    sessionsApi.list = async () => ({
      items: [
        {
          id: "scheduled",
          classId: "c",
          title: "Buổi theo lịch",
          mode: "Online",
          status: "Scheduled",
          startAt: room.createdAt,
          endAt: "2026-12-11T11:00:00Z",
        },
      ],
      totalCount: 1,
    });
    await act(async () => client.invalidateQueries({ queryKey: ["teacher", "class-sessions"] }));
    await reach(() => document.body.textContent.includes("Buổi theo lịch"));
    active = { ...room, canEnd: false };
    await act(async () => client.invalidateQueries({ queryKey: meetingKey("t", "c") }));
    await reach(card);
    assert.equal(end(), undefined);
    assert.ok(document.body.textContent.includes("Buổi theo lịch"));
    httpClient.post = async () => {
      throw problem("credential_revoked");
    };
    await act(async () => camera().click());
    await reach(() => document.querySelector('a[href="/teacher/settings"]'));
    active = room;
    await render("student", "s");
    await reach(card);
    assert.equal(card().querySelector("a").textContent, "Tham gia ngay");
    assert.equal(card().querySelector("button"), null);
    assert.equal(camera(), null);
    assert.equal(connections, 1);
    assert.equal(popups, 3);
    httpClient.get = async () => {
      throw problem("forbidden_class");
    };
    await act(async () => client.invalidateQueries({ queryKey: meetingKey("s", "c") }));
    await reach(() => !card() && document.body.textContent.includes("Bạn không có quyền"));
    assert.equal(client.getQueryData(meetingKey("s", "c")), null);
  } finally {
    await act(async () => root.unmount());
    client.clear();
    await server.close();
    dom.window.close();
  }
});
