import type { ReactNode } from "react";
import { X } from "lucide-react";
import { spaceStyles as styles } from "@/shared/components/Space";
import { IconButton } from "@/shared/components/ui";
import { attendanceStatusLabels, type AttendanceRosterEntry } from "../../api/attendance.api";
import type { Gradebook, GradebookCell, GradebookRow } from "../../types/teacher-space.types";

interface Line {
  id: string;
  name: string;
  note: string;
  value?: string;
  tone?: "pink" | "green";
}

const percent = (value: number | null) => (value === null ? "–" : `${Math.round(value)}%`);
// Submission and grading are separate: an ungraded file submission still counts as submitted.
const hasSubmitted = (cell: GradebookCell | undefined) =>
  Boolean(
    cell &&
    (cell.submissionCount ||
      cell.latestSubmissionId ||
      cell.submittedAt ||
      cell.scorePercent != null ||
      ["Submitted", "Pending", "Completed", "Late"].includes(cell.status)),
  );
const resultLabel = (cell: GradebookCell) =>
  cell.scorePercent != null
    ? percent(cell.scorePercent)
    : cell.manualScore != null
      ? `${cell.manualScore}/${cell.maxScore ?? 100}`
      : cell.status === "Pending"
        ? "Chờ công bố"
        : "Chờ chấm";
const resultNote = (cell: GradebookCell) =>
  cell.submissionCount
    ? `${cell.submissionCount} lượt nộp${cell.isLate ? " · Nộp trễ" : ""}`
    : cell.status === "Pending"
      ? "Chờ công bố"
      : `${cell.correct ?? "–"}/${cell.total ?? "–"} câu${cell.status === "Late" ? " · Nộp trễ" : ""}`;

/**
 * Left column for a class, an assignment or a session: students who still owe work first,
 * then those done with their score.
 */
export function StudentBoard({
  eyebrow,
  title,
  gradebook,
  loading,
  assignmentId,
  studentId,
  assignmentIds,
  roster,
  onClose,
  footer,
  onSelectStudent,
  selectedStudentId,
}: {
  eyebrow: string;
  title: string;
  gradebook?: Gradebook;
  loading?: boolean;
  /** Only this assignment's results. */
  assignmentId?: string;
  /** One student's assignments (done / not done) instead of the students. */
  studentId?: string;
  /** Limit a student's assignments to these (the selected period). */
  assignmentIds?: Set<string>;
  /** Session roster: shows each student's attendance next to the work status. */
  roster?: AttendanceRosterEntry[];
  onClose?: () => void;
  footer?: ReactNode;
  onSelectStudent?: (studentId: string) => void;
  selectedStudentId?: string | null;
}) {
  const attendance = new Map(roster?.map((entry) => [entry.studentId, entry.status]));
  const presence = (row: GradebookRow) => {
    const status = attendance.get(row.studentId);
    return status ? `${attendanceStatusLabels[status]} · ` : "";
  };
  const rows = gradebook?.rows ?? [];
  let pending: Line[] = [];
  let done: Line[] = [];

  const student = studentId ? rows.find((row) => row.studentId === studentId) : undefined;
  if (student) {
    // One student: their assignments (within the period) instead of a list of students.
    const titles = new Map(gradebook?.assignments.map((item) => [item.id, item.title]));
    const cells = student.cells.filter(
      (cell) =>
        titles.has(cell.assignmentId) && (!assignmentIds || assignmentIds.has(cell.assignmentId)),
    );
    pending = cells
      .filter((cell) => !hasSubmitted(cell))
      .sort((a, b) => Number(b.status === "Overdue") - Number(a.status === "Overdue"))
      .map((cell) => ({
        id: cell.assignmentId,
        name: titles.get(cell.assignmentId)!,
        note: cell.status === "Overdue" ? "Đã quá hạn" : "Chưa làm",
        value: cell.status === "Overdue" ? "Quá hạn" : "Chưa nộp",
        tone: "pink",
      }));
    done = cells
      .filter((cell) => hasSubmitted(cell))
      .map((cell) => ({
        id: cell.assignmentId,
        name: titles.get(cell.assignmentId)!,
        note: resultNote(cell),
        value: resultLabel(cell),
        tone: "green",
      }));
  } else if (assignmentId) {
    const withCell = rows.map((row) => ({
      row,
      cell: row.cells.find((cell) => cell.assignmentId === assignmentId),
    }));
    pending = withCell
      .filter(({ cell }) => !hasSubmitted(cell))
      .sort((a, b) => Number(b.cell?.status === "Overdue") - Number(a.cell?.status === "Overdue"))
      .map(({ row, cell }) => ({
        id: row.studentId,
        name: row.name,
        note: row.email,
        value: cell?.status === "Overdue" ? "Quá hạn" : "Chưa nộp",
        tone: "pink",
      }));
    done = withCell
      .filter(({ cell }) => hasSubmitted(cell))
      .sort((a, b) => (b.cell!.scorePercent ?? 0) - (a.cell!.scorePercent ?? 0))
      .map(({ row, cell }) => ({
        id: row.studentId,
        name: row.name,
        note: resultNote(cell!),
        value: resultLabel(cell!),
        tone: "green",
      }));
  } else {
    pending = rows
      .filter((row) => row.completed < row.assigned)
      .sort((a, b) => b.overdue - a.overdue || a.completed - b.completed)
      .map((row) => ({
        id: row.studentId,
        name: row.name,
        note: `${presence(row)}Đã làm ${row.completed}/${row.assigned}`,
        value: `Thiếu ${row.assigned - row.completed}`,
        tone: "pink",
      }));
    done = rows
      .filter((row) => row.completed >= row.assigned)
      .sort((a, b) => (b.averagePercent ?? 0) - (a.averagePercent ?? 0))
      .map((row) => ({
        id: row.studentId,
        name: row.name,
        note: `${presence(row)}${row.assigned ? `Đã làm ${row.completed}/${row.assigned}` : "Chưa có bài"}`,
        value: percent(row.averagePercent),
        tone: "green",
      }));
  }

  const group = (label: string, lines: Line[]) => (
    <>
      <h3 className={styles.groupTitle}>
        {label} <span>{lines.length}</span>
      </h3>
      {lines.length === 0 ? (
        <p className={styles.empty}>Không có.</p>
      ) : (
        <ul className={styles.rows}>
          {lines.map((line) => (
            <li key={line.id}>
              {onSelectStudent ? (
                <button
                  type="button"
                  className={styles.row}
                  data-tone={line.tone}
                  aria-pressed={line.id === selectedStudentId}
                  onClick={() => onSelectStudent(line.id)}
                >
                  <span>
                    <strong>{line.name}</strong>
                    <small>{line.note}</small>
                  </span>
                  {line.tone === "pink" ? <em>{line.value}</em> : <b>{line.value}</b>}
                </button>
              ) : (
                <div className={styles.row} data-tone={line.tone}>
                  <span>
                    <strong>{line.name}</strong>
                    <small>{line.note}</small>
                  </span>
                  {line.tone === "pink" ? <em>{line.value}</em> : <b>{line.value}</b>}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );

  return (
    <>
      <div className={styles.leftBody}>
        <div className={styles.leftTop}>
          <div>
            <p className={styles.eyebrow}>{eyebrow}</p>
            <h2 className={styles.leftTitle}>{title}</h2>
          </div>
          {onClose && (
            <IconButton variant="secondary" size="sm" label="Đóng" onClick={onClose}>
              <X size={16} />
            </IconButton>
          )}
        </div>
        <p className={styles.total}>
          <b>{pending.length}</b>
          {student
            ? "bài chưa làm"
            : assignmentId
              ? "học sinh chưa nộp"
              : "học sinh chưa làm xong bài"}
        </p>
        {gradebook?.isSample && <span className={styles.sample}>Dữ liệu mẫu</span>}
        {loading ? (
          <p className={styles.empty}>Đang tải…</p>
        ) : rows.length === 0 ? (
          <p className={styles.empty}>Lớp chưa có học viên.</p>
        ) : (
          <>
            {group(student ? "Chưa làm" : assignmentId ? "Chưa nộp" : "Chưa làm xong", pending)}
            {group(student ? "Đã làm" : assignmentId ? "Đã nộp" : "Đã làm đủ", done)}
          </>
        )}
      </div>
      {footer}
    </>
  );
}
