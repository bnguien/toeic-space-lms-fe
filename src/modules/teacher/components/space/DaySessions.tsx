import { useState } from "react";
import type { SessionView } from "@/modules/admin";
import { spaceStyles as styles } from "@/shared/components/Space";
import { EmptyState } from "@/shared/components/ui";
import { dayTitle, timeText } from "@/shared/utils/datetime";

// A Scheduled session stays Scheduled until the teacher closes it, so the clock decides the label.
const sessionLabel = (session: SessionView, now: number) => {
  if (session.status === "Cancelled") return "Đã hủy";
  if (session.status === "Completed") return "Đã dạy";
  if (Date.parse(session.endAt) <= now) return "Chờ hoàn thành";
  if (Date.parse(session.startAt) <= now) return "Đang dạy";
  return "Sắp dạy";
};

/** Left column default: the sessions of one day. */
export function DaySessions({
  day,
  sessions,
  classNames,
  selectedId,
  onPick,
}: {
  day: string;
  sessions: SessionView[];
  classNames: Map<string, string>;
  selectedId: string | null;
  onPick: (session: SessionView) => void;
}) {
  const [now] = useState(() => Date.now());
  const [year, month, date] = day.split("-").map(Number);
  const active = sessions.filter((session) => session.status !== "Cancelled");
  return (
    <div className={styles.leftBody}>
      <div>
        <p className={styles.eyebrow}>Buổi dạy</p>
        <h2 className={styles.leftTitle}>{dayTitle(new Date(year, month - 1, date))}</h2>
      </div>
      <p className={styles.total}>
        <b>{active.length}</b>buổi
      </p>
      {sessions.length === 0 ? (
        <EmptyState size="sm" title="Không có buổi dạy" description="Chọn ngày khác trên lịch." />
      ) : (
        <ul className={styles.rows}>
          {sessions.map((session) => (
            <li key={session.id}>
              <button
                type="button"
                className={styles.row}
                aria-pressed={selectedId === session.id}
                data-tone={
                  session.status === "Cancelled"
                    ? "muted"
                    : session.status === "Completed"
                      ? "green"
                      : undefined
                }
                onClick={() => onPick(session)}
              >
                <span>
                  <strong>{classNames.get(session.classId) ?? session.title}</strong>
                  <small>
                    {timeText(session.startAt)}–{timeText(session.endAt)}
                    {" · "}
                    {session.mode === "Online" ? "Online" : (session.roomName ?? "Trực tiếp")}
                  </small>
                </span>
                <em>{sessionLabel(session, now)}</em>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
