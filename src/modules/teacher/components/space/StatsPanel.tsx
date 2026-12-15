import type { ReactNode } from "react";
import { Ring, spaceStyles as styles } from "@/shared/components/Space";
import { useTeachingStats } from "../../hooks/useTeacherSpace";
import type { Gradebook, StatsPeriod } from "../../types/teacher-space.types";

const periods: { id: StatsPeriod; label: string }[] = [
  { id: "week", label: "Tuần này" },
  { id: "month", label: "Tháng này" },
  { id: "all", label: "Tất cả" },
];

const hours = (minutes: number) =>
  minutes < 60 ? `${minutes}′` : `${(minutes / 60).toFixed(minutes % 60 ? 1 : 0)}h`;

export function Stat({
  value,
  label,
  of,
  tone,
}: {
  value: ReactNode;
  label: string;
  of?: number;
  tone?: "blue" | "pink" | "green";
}) {
  return (
    <div className={styles.stat} data-tone={tone}>
      <b>
        {value}
        {of !== undefined && <small>/{of}</small>}
      </b>
      <span>{label}</span>
    </div>
  );
}

/**
 * Right column: figures of the class (or every class) for a period, then the class's assignment progress.
 * `focus` is the quick box of the picked session / assignment, shown first. The period is owned by the page
 * because it also filters the assignments table.
 */
export function StatsPanel({
  classId,
  gradebook,
  focus,
  period,
  onPeriod,
}: {
  classId: string | null;
  gradebook?: Gradebook;
  focus?: ReactNode;
  period: StatsPeriod;
  onPeriod: (period: StatsPeriod) => void;
}) {
  const setPeriod = onPeriod;
  const stats = useTeachingStats(period, classId);
  const data = stats.data;
  const attendance =
    data && data.attendance.recorded
      ? Math.round(
          ((data.attendance.present + data.attendance.late) * 100) / data.attendance.recorded,
        )
      : null;

  return (
    <>
      {focus}
      <section className={styles.box} aria-labelledby="stats-title">
        <h2 id="stats-title">{classId ? "Thống kê lớp" : "Thống kê giảng dạy"}</h2>
        <div className={styles.periods} role="group" aria-label="Khoảng thời gian">
          {periods.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={period === item.id}
              onClick={() => setPeriod(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
        {stats.isError ? (
          <p className={styles.empty}>Không tải được thống kê.</p>
        ) : (
          <div className={styles.stats} aria-busy={stats.isPending}>
            <Stat
              value={data?.sessions.taught ?? "–"}
              of={data?.sessions.planned}
              label="Buổi đã dạy"
            />
            <Stat value={data ? hours(data.minutesTaught) : "–"} label="Giờ dạy" />
            <Stat
              value={attendance === null ? "–" : `${attendance}%`}
              label="Chuyên cần"
              tone="blue"
            />
            <Stat value={data?.attendance.absent ?? "–"} label="Lượt vắng" tone="pink" />
            <Stat value={data?.assignments.given ?? "–"} label="Bài đã giao" />
            <Stat value={data?.assignments.due ?? "–"} label="Đến hạn nộp" />
            {!classId && <Stat value={data?.classCount ?? "–"} label="Lớp" />}
            <Stat value={data?.studentCount ?? "–"} label="Học viên" />
          </div>
        )}
      </section>
      {gradebook && (
        <section className={styles.box} aria-labelledby="progress-title">
          <h2 id="progress-title">Tiến độ bài tập</h2>
          {gradebook.isSample && <span className={styles.sample}>Dữ liệu mẫu</span>}
          <div className={styles.donut}>
            <Ring value={gradebook.summary.completionRate} label="Tỉ lệ nộp bài" />
            <ul className={styles.legend}>
              <li>
                Điểm TB
                <b>
                  {gradebook.summary.averagePercent === null
                    ? "–"
                    : `${Math.round(gradebook.summary.averagePercent)}%`}
                </b>
              </li>
              <li>
                Quá hạn <b>{gradebook.summary.overdueCount}</b>
              </li>
              <li>
                Bài đã giao <b>{gradebook.summary.assignmentCount}</b>
              </li>
            </ul>
          </div>
        </section>
      )}
    </>
  );
}
