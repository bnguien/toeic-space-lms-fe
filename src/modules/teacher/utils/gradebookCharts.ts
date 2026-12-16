import type { ChartDatum, ChartPanelMetric } from "@/shared/components/ui";
import { titleParts } from "@/shared/utils/titleParts";
import type { GradebookAssignment, GradebookDto, GradebookRow } from "../types/gradebook.types";
import { formatPercent } from "./gradebook.utils";

export type GradebookMetricKey =
  | "assignmentAverage"
  | "assignmentCompletion"
  | "assignmentOverdue"
  | "studentDistribution"
  | "studentAttendance";

/** Score bands of the distribution, in percent: [from, to), the last one closed. */
export const SCORE_BANDS = [0, 20, 40, 60, 80, 100] as const;

const round1 = (value: number) => Math.round(value * 10) / 10;

/** Assignments in due order; the ones without a due date go last, keeping their order. */
export function assignmentsByDue(assignments: GradebookAssignment[]): GradebookAssignment[] {
  const time = (assignment: GradebookAssignment) =>
    assignment.dueAt ? new Date(assignment.dueAt).getTime() : Number.POSITIVE_INFINITY;
  return assignments
    .map((assignment, index) => ({ assignment, index }))
    .sort(
      (left, right) => time(left.assignment) - time(right.assignment) || left.index - right.index,
    )
    .map((item) => item.assignment);
}

/** Axis label of an assignment: the title without its "· 20 câu" or "(Tuần 3)" facts. */
const assignmentPoint = (assignment: GradebookAssignment, value: number | null): ChartDatum => ({
  label: titleParts(assignment.title).title,
  tooltip: assignment.title,
  values: { value },
});

/** "Thùy Linh" from "Bùi Thùy Linh": the given name reads best under a narrow bar. */
const shortName = (name: string) => name.trim().split(/\s+/).slice(-2).join(" ");

/** Number of students per score band (0–20, 20–40 … 80–100) among those with an average. */
export function scoreDistribution(rows: GradebookRow[]): ChartDatum[] {
  const scores = rows
    .map((row) => row.averagePercent)
    .filter((value): value is number => typeof value === "number" && Number.isFinite(value));
  if (scores.length === 0) return [];
  const last = SCORE_BANDS.length - 2;
  return SCORE_BANDS.slice(0, -1).map((from, index) => {
    const to = SCORE_BANDS[index + 1];
    const count = scores.filter(
      (score) => score >= from && (index === last ? score <= to : score < to),
    ).length;
    return {
      label: `${from}–${to}%`,
      tooltip: `Điểm TB ${from}–${to}%`,
      values: { value: count },
    };
  });
}

/** Middle value, or null for an empty list. */
export function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((left, right) => left - right);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

/**
 * The measures of the gradebook chart. Per-assignment figures cover the whole class; the
 * per-student ones only see the rows of the page on screen, and say so when there are more.
 */
export function gradebookMetrics(data: GradebookDto): ChartPanelMetric[] {
  const { summary } = data;
  const ordered = assignmentsByDue(data.assignments);
  const partial = data.total > data.rows.length;
  const pageNote = partial ? ` (trang hiện tại)` : "";
  const assignmentNote = `${ordered.length} bài, theo hạn nộp`;
  const studentNote = partial
    ? `${data.rows.length}/${data.total} học viên của trang này`
    : `${data.rows.length} học viên`;
  const series = (name: string) => [{ key: "value", name }];
  const rowScores = data.rows
    .map((row) => row.averagePercent)
    .filter((value): value is number => typeof value === "number");

  return [
    {
      key: "assignmentAverage",
      label: "Điểm TB theo bài",
      series: series("Điểm TB"),
      unit: "%",
      max: 100,
      data: ordered.map((assignment) => assignmentPoint(assignment, assignment.averagePercent)),
      headline: { label: "TB lớp", value: formatPercent(summary.averagePercent) },
      reference:
        summary.averagePercent != null
          ? { value: summary.averagePercent, label: "TB lớp" }
          : undefined,
      note: assignmentNote,
    },
    {
      key: "assignmentCompletion",
      label: "Tỉ lệ nộp theo bài",
      series: series("Đã nộp"),
      unit: "%",
      max: 100,
      data: ordered.map((assignment) =>
        assignmentPoint(
          assignment,
          summary.studentCount > 0
            ? round1((assignment.completedCount / summary.studentCount) * 100)
            : null,
        ),
      ),
      headline: { label: "Hoàn thành", value: formatPercent(summary.completionRate) },
      note: `${assignmentNote} · sĩ số ${summary.studentCount}`,
    },
    {
      key: "assignmentOverdue",
      label: "Lượt quá hạn theo bài",
      series: series("Quá hạn"),
      unit: "lượt",
      data: ordered.map((assignment) => assignmentPoint(assignment, assignment.overdueCount)),
      headline: {
        label: "Tổng lượt quá hạn",
        value: summary.overdueCount.toLocaleString("vi-VN"),
        tone: summary.overdueCount > 0 ? "danger" : undefined,
      },
      note: assignmentNote,
    },
    {
      key: "studentDistribution",
      label: `Phân bố điểm TB học viên${pageNote}`,
      series: series("Học viên"),
      unit: "học viên",
      data: scoreDistribution(data.rows),
      histogram: true,
      headline: { label: "Trung vị", value: formatPercent(median(rowScores)) },
      note: `${rowScores.length} học viên có điểm · ${studentNote}`,
    },
    {
      key: "studentAttendance",
      label: `Chuyên cần học viên${pageNote}`,
      series: series("Chuyên cần"),
      unit: "%",
      max: 100,
      data: data.rows.map((row) => ({
        label: shortName(row.name),
        tooltip: row.name,
        values: { value: row.attendanceRate },
      })),
      headline: {
        label: "Chuyên cần lớp",
        value: formatPercent(summary.attendanceRate),
        tone: summary.attendanceRate != null && summary.attendanceRate < 80 ? "danger" : undefined,
      },
      reference: { value: 80, label: "Ngưỡng" },
      note: `${studentNote}, theo thứ tự của bảng`,
    },
  ];
}
