import type { ReactNode } from "react";
import { X } from "lucide-react";
import { spaceStyles as styles } from "@/shared/components/Space";
import { attendanceStatusLabels, type AttendanceRosterEntry } from "../../api/attendance.api";
import type { Gradebook, GradebookRow } from "../../types/teacher-space.types";

interface Line {
  id: string;
  name: string;
  note: string;
  value?: string;
  tone?: "pink";
}

const percent = (value: number | null) => (value === null ? "–" : `${Math.round(value)}%`);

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
      .filter((cell) => cell.scorePercent === null)
      .sort((a, b) => Number(b.status === "Overdue") - Number(a.status === "Overdue"))
      .map((cell) => ({
        id: cell.assignmentId,
        name: titles.get(cell.assignmentId)!,
        note: cell.status === "Overdue" ? "Đã quá hạn" : "Chưa làm",
        value: cell.status === "Overdue" ? "Quá hạn" : "Chưa nộp",
        tone: "pink",
      }));
    done = cells
      .filter((cell) => cell.scorePercent !== null)
      .map((cell) => ({
        id: cell.assignmentId,
        name: titles.get(cell.assignmentId)!,
        note: `${cell.correct ?? "–"}/${cell.total ?? "–"} câu${cell.status === "Late" ? " · Nộp trễ" : ""}`,
        value: percent(cell.scorePercent),
      }));
  } else if (assignmentId) {
    const withCell = rows.map((row) => ({
      row,
      cell: row.cells.find((cell) => cell.assignmentId === assignmentId),
    }));
    pending = withCell
      .filter(({ cell }) => !cell || cell.scorePercent === null)
      .sort((a, b) => Number(b.cell?.status === "Overdue") - Number(a.cell?.status === "Overdue"))
      .map(({ row, cell }) => ({
        id: row.studentId,
        name: row.name,
        note: row.email,
        value: cell?.status === "Overdue" ? "Quá hạn" : "Chưa nộp",
        tone: "pink",
      }));
    done = withCell
      .filter(({ cell }) => cell && cell.scorePercent !== null)
      .sort((a, b) => (b.cell!.scorePercent ?? 0) - (a.cell!.scorePercent ?? 0))
      .map(({ row, cell }) => ({
        id: row.studentId,
        name: row.name,
        note: `${cell!.correct ?? "–"}/${cell!.total ?? "–"} câu${cell!.status === "Late" ? " · Nộp trễ" : ""}`,
        value: percent(cell!.scorePercent),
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
            <li key={line.id} className={styles.row} data-tone={line.tone}>
              <span>
                <strong>{line.name}</strong>
                <small>{line.note}</small>
              </span>
              {line.tone ? <em>{line.value}</em> : <b>{line.value}</b>}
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
            <button type="button" className={styles.close} onClick={onClose} aria-label="Đóng">
              <X size={16} />
            </button>
          )}
        </div>
        <p className={styles.total}>
          <b>{pending.length}</b>
          {student ? "bài chưa làm" : assignmentId ? "em chưa nộp" : "em chưa làm xong bài"}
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
