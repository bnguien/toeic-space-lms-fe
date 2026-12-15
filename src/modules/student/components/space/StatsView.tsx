import { useMemo, useState } from "react";
import { ClipboardList } from "lucide-react";
import { useNavigate } from "react-router-dom";
import type { StudentAssignmentState } from "@/modules/assignments";
import { formatDateTime } from "@/modules/assignments";
import {
  BarActions,
  BarTitle,
  Ring,
  SpaceGrid,
  spaceStyles as styles,
} from "@/shared/components/Space";
import { Badge, ButtonLink, DataTable, type Tone } from "@/shared/components/ui";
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
const stateTone: Record<StudentAssignmentState, Tone> = {
  Upcoming: "neutral",
  Open: "blue",
  Done: "green",
  Late: "pearl",
  Overdue: "red",
  Closed: "neutral",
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
          <BarTitle title="Thống kê" context={current?.name ?? "Tất cả lớp"} />
          {classId && (
            <BarActions>
              <ButtonLink
                to={`/my-classes/${classId}?tab=results`}
                icon={<ClipboardList size={16} />}
              >
                Sổ điểm chi tiết
              </ButtonLink>
            </BarActions>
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
          <DataTable
            id="student-results"
            label="Kết quả bài tập"
            rows={board.isPending ? undefined : items}
            loading={board.isPending}
            getRowId={(item) => item.id}
            onRowClick={(item) => navigate(`/my-classes/${item.classId}/assignments/${item.id}`)}
            emptyTitle="Chưa có bài tập nào được giao"
            summary={
              <>
                <strong>{items.length}</strong> bài tập · quá hạn và đang mở lên đầu
              </>
            }
            columns={[
              {
                key: "title",
                header: "Bài tập",
                locked: true,
                render: (item) => (
                  <span className={styles.cellMain}>
                    <strong>{item.title}</strong>
                    <small>{item.className}</small>
                  </span>
                ),
              },
              {
                key: "state",
                header: "Trạng thái",
                nowrap: true,
                render: (item) => (
                  <Badge tone={stateTone[item.progress.state]} dot>
                    {stateLabel[item.progress.state]}
                  </Badge>
                ),
              },
              {
                key: "score",
                header: "Điểm",
                align: "right",
                render: (item) =>
                  item.progress.attempt ? `${attemptPercent(item.progress.attempt)}%` : "–",
              },
              {
                key: "correct",
                header: "Số câu đúng",
                align: "right",
                render: (item) =>
                  item.progress.attempt
                    ? `${item.progress.attempt.correct}/${item.progress.attempt.questionCount}`
                    : `– /${item.questionCount}`,
              },
              {
                key: "at",
                header: "Làm lúc",
                nowrap: true,
                render: (item) =>
                  item.progress.attempt ? formatDateTime(item.progress.attempt.startTime) : "–",
              },
            ]}
          />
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
