import type { ReactNode } from "react";
import type { SessionView } from "@/modules/admin";
import { spaceStyles as styles } from "@/shared/components/Space";
import type { AttendanceRosterEntry } from "../../api/attendance.api";
import { Stat } from "./StatsPanel";

const time = new Intl.DateTimeFormat("vi-VN", { hour: "2-digit", minute: "2-digit" });

/** Right-column quick box of the picked session: attendance counts + its action menu. */
export function SessionBox({
  session,
  roster,
  menu,
}: {
  session: SessionView;
  roster?: AttendanceRosterEntry[];
  menu: ReactNode;
}) {
  const counts = (roster ?? []).reduce<Record<string, number>>((all, entry) => {
    all[entry.status] = (all[entry.status] ?? 0) + 1;
    return all;
  }, {});
  return (
    <section className={styles.box} data-tone="blue" aria-labelledby="session-title">
      <div className={styles.leftTop}>
        <div>
          <p className={styles.eyebrow}>Buổi này</p>
          <h2 id="session-title">
            {time.format(new Date(session.startAt))} – {time.format(new Date(session.endAt))}
          </h2>
        </div>
        {menu}
      </div>
      <div className={styles.stats}>
        <Stat value={counts.Present ?? 0} of={roster?.length} label="Có mặt" tone="blue" />
        <Stat value={counts.Absent ?? 0} label="Vắng" tone="pink" />
        <Stat value={counts.Late ?? 0} label="Đi muộn" />
        <Stat value={counts.NotRecorded ?? 0} label="Chưa điểm danh" />
      </div>
    </section>
  );
}
