import { useMemo, useState } from "react";
import { ClipboardList } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import type { StudentAssignmentState } from "@/modules/assignments";
import { formatDateTime } from "@/modules/assignments";
import { Ring, SpaceGrid, spaceStyles as styles } from "@/shared/components/Space";
import {
  attemptPercent,
  useMyAssignmentBoard,
  useMyAttendance,
  useMyClasses,
} from "../../hooks/useStudentSpace";
import { StudentAttendanceHistory } from "../StudentAttendanceHistory";

type Period = "today" | "month" | "all";
const periods: { id: Period; label: string }[] = [
  { id: "today", label: "Hôm nay" },
  { id: "month", label: "Tháng này" },
  { id: "all", label: "Tất cả" },
];
const stateLabel: Record<StudentAssignmentState, string> = {
  Upcoming: "Sắp mở",
  Open: "Đang mở",
  Done: "Đã nộp",
  Late: "Nộp trễ",
  Overdue: "Quá hạn",
  Closed: "Đã đóng",
};
const order: StudentAssignmentState[] = ["Overdue", "Open", "Late", "Done", "Upcoming", "Closed"];

const inPeriod = (value: string, period: Period, now: Date) => {
  if (period === "all") return true;
  const date = new Date(value);
  return period === "today"
    ? date.toDateString() === now.toDateString()
    : date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth();
};
const average = (values: number[]) =>
  values.length ? Math.round(values.reduce((a, b) => a + b, 0) / values.length) : null;

/** Thống kê: classes (left) · result cards + attendance history (centre) · totals per period (right). */
export function StatsView({ classId }: { classId: string | null }) {
  const navigate = useNavigate();
  const [now] = useState(() => Date.now());
  const [period, setPeriod] = useState<Period>("month");
  const classes = useMyClasses();
  const all = useMemo(
    () => (classes.data?.items ?? []).map((item) => ({ id: item.id, name: item.name })),
    [classes.data],
  );
  const board = useMyAssignmentBoard(all, now);
  const attendance = useMyAttendance();
  const current = all.find((item) => item.id === classId);

  const items = board.items
    .filter((item) => !classId || item.classId === classId)
    .sort((a, b) => order.indexOf(a.progress.state) - order.indexOf(b.progress.state));
  const inRange = items.filter((item) => inPeriod(item.availableFrom, period, new Date(now)));
  const submitted = inRange.filter((item) => item.hasSubmitted || item.progress.attempt);
  const records = attendance.filter(
    (item) =>
      (!classId || item.classId === classId) && inPeriod(item.startAt, period, new Date(now)),
  );
  const present = records.filter((item) => item.status === "Present" || item.status === "Late");
  const score = average(
    submitted.flatMap((item) =>
      item.progress.attempt ? [attemptPercent(item.progress.attempt)] : [],
    ),
  );
  const completion = (list: typeof items) =>
    list.length
      ? (list.filter((item) => item.hasSubmitted || item.progress.attempt).length * 100) /
        list.length
      : null;

  return (
    <SpaceGrid
      head={
        <>
          <h1>
            Thống kê<span>{current?.name ?? "Tất cả lớp"}</span>
          </h1>
          {classId && (
            <div className={styles.headEnd}>
              <Link to={`/my-classes/${classId}?tab=results`} className={styles.headButton}>
                <ClipboardList size={15} /> Sổ điểm chi tiết
              </Link>
            </div>
          )}
        </>
      }
      left={
        <div className={styles.leftBody}>
          <p className={styles.eyebrow}>Lớp của tôi</p>
          <ul className={styles.rows}>
            {[{ id: "", name: "Tất cả lớp" }, ...all].map((item) => {
              const own = board.items.filter((row) => !item.id || row.classId === item.id);
              const rate = completion(own);
              return (
                <li key={item.id || "all"}>
                  <button
                    type="button"
                    className={styles.row}
                    aria-pressed={(classId ?? "") === item.id}
                    onClick={() =>
                      navigate(`${item.id ? `/my-classes/${item.id}` : "/my-classes"}?tab=stats`)
                    }
                  >
                    <span>
                      <strong>{item.name}</strong>
                      <small>{own.length} bài tập</small>
                    </span>
                    <b>{rate === null ? "–" : `${Math.round(rate)}%`}</b>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      }
      body={
        <>
          {board.isPending ? (
            <p className={styles.status}>Đang tải kết quả…</p>
          ) : items.length === 0 ? (
            <p className={styles.status}>Chưa có bài tập nào được giao.</p>
          ) : (
            <ul className={styles.tiles}>
              {items.map((item) => {
                const attempt = item.progress.attempt;
                const tone =
                  item.progress.state === "Overdue"
                    ? "pink"
                    : item.progress.state === "Done"
                      ? "blue"
                      : undefined;
                return (
                  <li key={item.id} className={styles.tile}>
                    <span className={styles.tileTop}>
                      <span className={styles.tag} data-tone={tone}>
                        {stateLabel[item.progress.state]}
                      </span>
                      <Ring value={attempt ? attemptPercent(attempt) : null} label="Điểm" />
                    </span>
                    <span className={styles.tileName}>{item.title}</span>
                    <span className={styles.tileFacts}>
                      <span>{item.className}</span>
                      <span>
                        {attempt
                          ? `Làm lúc ${formatDateTime(attempt.startTime)} · ${attempt.correct}/${attempt.questionCount} câu`
                          : `${item.questionCount} câu · ${item.durationMinutes} phút`}
                      </span>
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
          <div className={styles.below}>
            <StudentAttendanceHistory classId={classId ?? undefined} />
          </div>
        </>
      }
      side={
        <section className={styles.box} aria-labelledby="student-stats-title">
          <h2 id="student-stats-title">Kết quả học tập</h2>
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
          <div className={styles.donut}>
            <Ring value={completion(inRange)} label="Tỉ lệ nộp bài" />
            <ul className={styles.legend}>
              <li>
                Đã nộp
                <b>
                  {submitted.length}/{inRange.length}
                </b>
              </li>
              <li>
                Quá hạn <b>{inRange.filter((item) => item.progress.state === "Overdue").length}</b>
              </li>
              <li>
                Điểm TB <b>{score === null ? "–" : `${score}%`}</b>
              </li>
            </ul>
          </div>
          <div className={styles.stats}>
            <div className={styles.stat} data-tone="blue">
              <b>
                {records.length ? `${Math.round((present.length * 100) / records.length)}%` : "–"}
              </b>
              <span>Chuyên cần</span>
            </div>
            <div className={styles.stat} data-tone="pink">
              <b>{records.filter((item) => item.status === "Absent").length}</b>
              <span>Buổi vắng</span>
            </div>
          </div>
        </section>
      }
    />
  );
}
