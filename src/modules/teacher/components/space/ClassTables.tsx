import { useState, type ReactNode } from "react";
import { DataTable, type Column } from "@/modules/admin";
import type { ClassAssignment } from "@/modules/assignments";
import { spaceStyles as styles } from "@/shared/components/Space";
import type { Gradebook, GradebookRow } from "../../types/teacher-space.types";
import { shortDateTime, weekdayText } from "../../utils/classDisplay";

const percent = (value: number | null | undefined) =>
  value === null || value === undefined ? "–" : `${Math.round(value)}%`;
const todayLabel = (at: number) => {
  const now = new Date(at);
  return `Hôm nay · ${weekdayText(now)}, ${String(now.getDate()).padStart(2, "0")}/${String(now.getMonth() + 1).padStart(2, "0")}`;
};
const dueOf = (item: ClassAssignment) =>
  item.dueAt ? Date.parse(item.dueAt) : Number.POSITIVE_INFINITY;
/** Submitted work counts even before a manual score or publication. */
const isDone = (status: string) =>
  status === "Completed" || status === "Late" || status === "Submitted" || status === "Pending";

/**
 * Assignments of the selected period, by due date, with a "today" line between past and upcoming deadlines.
 * Row click selects the assignment (its students show in the left column).
 */
export function AssignmentTable({
  assignments,
  gradebook,
  loading,
  selectedId,
  onSelect,
  actions,
}: {
  assignments: ClassAssignment[];
  gradebook?: Gradebook;
  loading: boolean;
  selectedId: string | null;
  onSelect: (item: ClassAssignment) => void;
  actions: (item: ClassAssignment) => ReactNode;
}) {
  const [now] = useState(() => Date.now());
  const rows = [...assignments].sort((a, b) => dueOf(a) - dueOf(b));
  const firstUpcoming = rows.findIndex((item) => dueOf(item) >= now);
  const students = gradebook?.summary.studentCount ?? 0;
  const progress = (id: string) => gradebook?.assignments.find((item) => item.id === id);

  const columns: Column<ClassAssignment>[] = [
    {
      key: "title",
      header: "Bài tập",
      locked: true,
      render: (item) => (
        <span className={styles.cellMain}>
          <strong>{item.title}</strong>
          <small>
            {item.kind === "Test"
              ? "Đề thi"
              : item.kind === "PracticeSet"
                ? "Bộ luyện tập"
                : "Bài tập bằng file"}
          </small>
        </span>
      ),
    },
    {
      key: "opens",
      header: "Mở lúc",
      nowrap: true,
      render: (item) => shortDateTime(item.availableFrom),
    },
    {
      key: "due",
      header: "Hạn nộp",
      nowrap: true,
      render: (item) =>
        item.dueAt ? (
          <span className={dueOf(item) < now ? styles.cellDue : undefined}>
            {shortDateTime(item.dueAt)}
          </span>
        ) : (
          "Không hạn"
        ),
    },
    {
      key: "submitted",
      header: "Đã nộp",
      align: "right",
      render: (item) =>
        item.status === "Published" ? `${progress(item.id)?.completedCount ?? 0}/${students}` : "–",
    },
    {
      key: "overdue",
      header: "Quá hạn",
      align: "right",
      render: (item) => {
        const count = progress(item.id)?.overdueCount ?? 0;
        return count ? <span className={styles.cellDue}>{count}</span> : 0;
      },
    },
    {
      key: "average",
      header: "Điểm TB",
      align: "right",
      render: (item) => percent(progress(item.id)?.averagePercent),
    },
    {
      key: "size",
      header: "Số câu · thời lượng",
      defaultHidden: true,
      render: (item) => `${item.questionCount} câu · ${item.durationMinutes} phút`,
    },
    {
      key: "status",
      header: "Trạng thái",
      render: (item) => (
        <span className={styles.tag} data-tone={item.status === "Published" ? "blue" : undefined}>
          {item.status === "Published" ? "Đã giao" : "Nháp"}
        </span>
      ),
    },
    {
      key: "actions",
      header: "Thao tác",
      locked: true,
      align: "right",
      // The menu must not select the row.
      render: (item) => <span onClick={(event) => event.stopPropagation()}>{actions(item)}</span>,
    },
  ];

  return (
    <div className={styles.tableWrap}>
      <DataTable
        id="teacher-class-assignments"
        label="Bài tập của lớp"
        columns={columns}
        rows={loading ? undefined : rows}
        loading={loading}
        getRowId={(item) => item.id}
        onRowClick={onSelect}
        activeRowId={selectedId}
        emptyTitle="Không có bài tập trong khoảng thời gian này"
        summary={
          <>
            <strong>{rows.length}</strong> bài tập
          </>
        }
        rowDivider={(_, index) =>
          index === firstUpcoming ? (
            <span className={styles.todayMark}>{todayLabel(now)}</span>
          ) : null
        }
      />
    </div>
  );
}

/** Students of the class with their work in the selected period; row click shows their assignments on the left. */
export function StudentTable({
  gradebook,
  loading,
  assignmentIds,
  selectedId,
  onSelect,
}: {
  gradebook?: Gradebook;
  loading: boolean;
  assignmentIds: Set<string>;
  selectedId: string | null;
  onSelect: (row: GradebookRow) => void;
}) {
  const inPeriod = (row: GradebookRow) =>
    row.cells.filter((cell) => assignmentIds.has(cell.assignmentId));
  const columns: Column<GradebookRow>[] = [
    {
      key: "name",
      header: "Học viên",
      locked: true,
      render: (row) => (
        <span className={styles.cellMain}>
          <strong>{row.name}</strong>
          <small>{row.email}</small>
        </span>
      ),
    },
    {
      key: "done",
      header: "Đã làm",
      align: "right",
      render: (row) => {
        const cells = inPeriod(row);
        const done = cells.filter((cell) => isDone(cell.status)).length;
        return (
          <span className={done < cells.length ? styles.cellDue : undefined}>
            {done}/{cells.length}
          </span>
        );
      },
    },
    {
      key: "overdue",
      header: "Quá hạn",
      align: "right",
      render: (row) => inPeriod(row).filter((cell) => cell.status === "Overdue").length,
    },
    {
      key: "average",
      header: "Điểm TB",
      align: "right",
      render: (row) => {
        const scores = inPeriod(row).flatMap((cell) =>
          cell.scorePercent === null ? [] : [cell.scorePercent],
        );
        return percent(scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : null);
      },
    },
    {
      key: "attendance",
      header: "Chuyên cần",
      align: "right",
      render: (row) => percent(row.attendanceRate),
    },
    {
      key: "overall",
      header: "Hoàn thành (toàn khóa)",
      align: "right",
      defaultHidden: true,
      render: (row) => percent(row.completionRate),
    },
  ];
  const rows = [...(gradebook?.rows ?? [])].sort(
    (a, b) =>
      inPeriod(b).filter((cell) => !isDone(cell.status)).length -
        inPeriod(a).filter((cell) => !isDone(cell.status)).length ||
      a.name.localeCompare(b.name, "vi"),
  );
  return (
    <div className={styles.tableWrap}>
      <DataTable
        id="teacher-class-students"
        label="Danh sách học sinh"
        columns={columns}
        rows={loading ? undefined : rows}
        loading={loading}
        getRowId={(row) => row.studentId}
        onRowClick={onSelect}
        activeRowId={selectedId}
        emptyTitle="Lớp chưa có học viên"
        summary={
          <>
            <strong>{rows.length}</strong> học sinh
          </>
        }
      />
    </div>
  );
}
