import type { SessionView } from "@/modules/admin";

const date = new Intl.DateTimeFormat("vi-VN", {
  dateStyle: "medium",
  timeZone: "Asia/Ho_Chi_Minh",
});
export type MaterialSession = Pick<SessionView, "id" | "title" | "startAt">;

export function formatMaterialSession(session: MaterialSession) {
  return `${session.title} · ${date.format(new Date(session.startAt))}`;
}
