import { Badge } from "@/shared/components/ui";
import type { GradebookRow } from "../types/gradebook.types";
import { formatPercent } from "../utils/gradebook.utils";
import styles from "./ClassGradebookView.module.css";

/** Hoàn thành · Quá hạn · Điểm TB · Chuyên cần of one student, shared by both gradebook tables. */
export function GradebookSummaryCells({ row }: { row: GradebookRow }) {
  return (
    <>
      <td>
        <div className={styles.miniBarWrap}>
          <span>
            {row.completed}/{row.assigned} ({formatPercent(row.completionRate)})
          </span>
          <div className={styles.miniBarTrack}>
            <div
              className={styles.miniBarFill}
              style={{ width: `${Math.min(100, Math.max(0, row.completionRate))}%` }}
            />
          </div>
        </div>
      </td>
      <td data-align="right">
        {row.overdue > 0 ? <Badge tone="red">{row.overdue}</Badge> : <span>0</span>}
      </td>
      <td data-align="right">
        <strong>{formatPercent(row.averagePercent)}</strong>
      </td>
      <td data-align="right">
        <Badge
          tone={row.attendanceRate == null ? "neutral" : row.attendanceRate < 80 ? "red" : "green"}
        >
          {formatPercent(row.attendanceRate)}
        </Badge>
      </td>
    </>
  );
}

/** Header cells matching GradebookSummaryCells. */
export function GradebookSummaryHeads() {
  return (
    <>
      <th>Hoàn thành</th>
      <th data-align="right">Quá hạn</th>
      <th data-align="right">Điểm TB</th>
      <th data-align="right">Chuyên cần</th>
    </>
  );
}
