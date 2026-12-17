import type { ChartDatum, ChartPanelMetric } from "@/shared/components/ui";
import type {
  GradebookDto,
  GradebookFilter,
  GradebookRow,
  GradebookSort,
  GradebookSortDir,
} from "../types/gradebook.types";
import { formatPercent } from "./gradebook.utils";

/** Value of the "Tất cả lớp" option in the class selects. */
export const ALL_CLASSES = "all";

/** Below this attendance rate a student counts as "Chuyên cần dưới 80%" (as on the server). */
export const LOW_ATTENDANCE = 80;

/** A student row of the all-classes table: the row of one class gradebook plus its class. */
export interface AllClassesRow extends GradebookRow {
  classId: string;
  classCode: string;
  className: string;
}

export interface RowQuery {
  search: string;
  filter: GradebookFilter;
  sort: GradebookSort;
  dir: GradebookSortDir;
}

const round1 = (value: number) => Math.round(value * 10) / 10;

/** Weighted mean of the values that exist; null when no weight is left. */
export function weightedAverage(items: { value: number | null; weight: number }[]): number | null {
  let sum = 0;
  let weights = 0;
  for (const { value, weight } of items) {
    if (value == null || !Number.isFinite(value) || weight <= 0) continue;
    sum += value * weight;
    weights += weight;
  }
  return weights > 0 ? round1(sum / weights) : null;
}

/** Every student row of every class, tagged with its class. */
export function allClassesRows(boards: GradebookDto[]): AllClassesRow[] {
  return boards.flatMap((board) =>
    board.rows.map((row) => ({
      ...row,
      classId: board.class.classId,
      classCode: board.class.code,
      className: board.class.name,
    })),
  );
}

const collator = new Intl.Collator("vi", { sensitivity: "base" });

/** Search, filter and sort as the server does for one class (GradebookCalculator.Apply). */
export function applyRowQuery<T extends GradebookRow>(rows: T[], query: RowQuery): T[] {
  const term = query.search.trim().toLocaleLowerCase("vi");
  const matches = rows.filter((row) => {
    if (
      term &&
      !row.name.toLocaleLowerCase("vi").includes(term) &&
      !row.email.toLocaleLowerCase("vi").includes(term)
    )
      return false;
    if (query.filter === "overdue") return row.overdue > 0;
    if (query.filter === "incomplete") return row.completed < row.assigned;
    if (query.filter === "lowAttendance")
      return row.attendanceRate != null && row.attendanceRate < LOW_ATTENDANCE;
    return true;
  });
  const key = (row: T): number => {
    if (query.sort === "average") return row.averagePercent ?? -1;
    if (query.sort === "completion") return row.completionRate;
    if (query.sort === "attendance") return row.attendanceRate ?? -1;
    return row.overdue;
  };
  const sign = query.dir === "desc" ? -1 : 1;
  return [...matches].sort((left, right) => {
    const primary =
      query.sort === "name" ? collator.compare(left.name, right.name) : key(left) - key(right);
    return primary * sign || collator.compare(left.name, right.name);
  });
}

/** Scored cells of a class: the weight of its average, as the server averages over cells. */
const scoredCells = (board: GradebookDto) =>
  board.rows.reduce(
    (count, row) => count + row.cells.filter((cell) => cell.scorePercent != null).length,
    0,
  );

/** Attendance records of a class: the weight of its attendance rate. */
const attendanceRecords = (board: GradebookDto) =>
  board.rows.reduce((count, row) => count + row.attendanceRecorded, 0);

/** A completion rate means something only with students and assignments. */
const hasSlots = (board: GradebookDto) =>
  board.summary.studentCount > 0 && board.summary.assignmentCount > 0;

export interface ClassTotals {
  classes: number;
  /** Distinct students (a student in two classes counts once). */
  students: number;
  enrolments: number;
  averagePercent: number | null;
  completionRate: number | null;
  overdueCount: number;
  attendanceRate: number | null;
}

/** Figures across classes, each class weighted by how much it contributes to the figure. */
export function classTotals(boards: GradebookDto[]): ClassTotals {
  return {
    classes: boards.length,
    students: new Set(boards.flatMap((board) => board.rows.map((row) => row.studentId))).size,
    enrolments: boards.reduce((sum, board) => sum + board.summary.studentCount, 0),
    averagePercent: weightedAverage(
      boards.map((board) => ({ value: board.summary.averagePercent, weight: scoredCells(board) })),
    ),
    completionRate: weightedAverage(
      boards.map((board) => ({
        value: hasSlots(board) ? board.summary.completionRate : null,
        weight: board.summary.studentCount * board.summary.assignmentCount,
      })),
    ),
    overdueCount: boards.reduce((sum, board) => sum + board.summary.overdueCount, 0),
    attendanceRate: weightedAverage(
      boards.map((board) => ({
        value: board.summary.attendanceRate,
        weight: attendanceRecords(board),
      })),
    ),
  };
}

const classPoint = (board: GradebookDto, value: number | null): ChartDatum => ({
  label: board.class.code,
  tooltip: `${board.class.code} · ${board.class.name}`,
  values: { value },
});

/**
 * The measures of the all-classes chart: one bar or point per class (in the order given), with
 * the weighted figure across classes as the headline and the reference line.
 */
export function allClassesMetrics(boards: GradebookDto[], expected = boards.length) {
  const totals = classTotals(boards);
  const loaded = boards.length < expected ? ` · ${boards.length}/${expected} lớp đã tải` : "";
  const note = `${boards.length} lớp, TB có trọng số${loaded}`;
  const series = (name: string) => [{ key: "value", name }];
  const percent = (value: number | null) => formatPercent(value);
  const reference = (value: number | null, label: string) =>
    value != null ? { value, label } : undefined;

  const metrics: ChartPanelMetric[] = [
    {
      key: "classAverage",
      label: "Điểm TB theo lớp",
      series: series("Điểm TB"),
      unit: "%",
      max: 100,
      data: boards.map((board) => classPoint(board, board.summary.averagePercent)),
      headline: { label: "TB các lớp", value: percent(totals.averagePercent) },
      reference: reference(totals.averagePercent, "TB các lớp"),
      note,
    },
    {
      key: "classCompletion",
      label: "Tỉ lệ nộp theo lớp",
      series: series("Hoàn thành"),
      unit: "%",
      max: 100,
      data: boards.map((board) =>
        classPoint(board, hasSlots(board) ? board.summary.completionRate : null),
      ),
      headline: { label: "Hoàn thành", value: percent(totals.completionRate) },
      reference: reference(totals.completionRate, "TB các lớp"),
      note,
    },
    {
      key: "classOverdue",
      label: "Lượt quá hạn theo lớp",
      series: series("Quá hạn"),
      unit: "lượt",
      data: boards.map((board) => classPoint(board, board.summary.overdueCount)),
      headline: {
        label: "Tổng lượt quá hạn",
        value: totals.overdueCount.toLocaleString("vi-VN"),
        tone: totals.overdueCount > 0 ? "danger" : undefined,
      },
      note: `${boards.length} lớp${loaded}`,
    },
    {
      key: "classAttendance",
      label: "Chuyên cần theo lớp",
      series: series("Chuyên cần"),
      unit: "%",
      max: 100,
      data: boards.map((board) => classPoint(board, board.summary.attendanceRate)),
      headline: {
        label: "Chuyên cần các lớp",
        value: percent(totals.attendanceRate),
        tone:
          totals.attendanceRate != null && totals.attendanceRate < LOW_ATTENDANCE
            ? "danger"
            : undefined,
      },
      reference: { value: LOW_ATTENDANCE, label: "Ngưỡng" },
      note,
    },
    {
      key: "classStudents",
      label: "Số học viên theo lớp",
      series: series("Học viên"),
      unit: "học viên",
      data: boards.map((board) => classPoint(board, board.summary.studentCount)),
      headline: { label: "Tổng học viên", value: totals.students.toLocaleString("vi-VN") },
      note:
        totals.enrolments !== totals.students
          ? `${totals.enrolments} lượt ghi danh, ${totals.students} học viên khác nhau${loaded}`
          : `${boards.length} lớp${loaded}`,
    },
  ];
  return metrics;
}
