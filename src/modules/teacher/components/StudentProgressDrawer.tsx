import { useState } from "react";
import { MessageSquareText, RefreshCw } from "lucide-react";
import { Link } from "react-router-dom";
import { Drawer } from "@/modules/admin";
import { Badge, Button } from "@/shared/components/ui";
import { AssignmentFeedbackDialog } from "@/modules/assignments";
import { attendanceStatusLabels } from "../api/attendance.api";
import { useStudentProgress } from "../hooks/useGradebook";
import type { AttendanceStatus } from "../types/gradebook.types";
import {
  assignmentKindLabels,
  cellStatusLabel,
  cellStatusTone,
  formatCellDetail,
  formatDate,
  formatDateTime,
  formatDuration,
  formatPercent,
  gradebookErrorMessage,
} from "../utils/gradebook.utils";
import styles from "./StudentProgressDrawer.module.css";

interface StudentProgressDrawerProps {
  open: boolean;
  classId: string;
  studentId: string | null;
  studentName?: string;
  onClose: () => void;
}

const attendanceTone: Record<AttendanceStatus, "green" | "pearl" | "rose" | "blue"> = {
  Present: "green",
  Late: "pearl",
  Absent: "rose",
  Excused: "blue",
};

export function StudentProgressDrawer({
  open,
  classId,
  studentId,
  studentName,
  onClose,
}: StudentProgressDrawerProps) {
  const progress = useStudentProgress(classId, open ? studentId : null);
  const [feedback, setFeedback] = useState<{ id: string; title: string } | null>(null);
  const data = progress.data;
  const err = progress.isError ? gradebookErrorMessage(progress.error) : null;

  const completionWidth = Math.min(100, Math.max(0, data?.summary.completionRate ?? 0));
  const attendanceWidth = Math.min(100, Math.max(0, data?.attendance.rate ?? 0));

  return (
    <>
      <Drawer
        open={open}
        onClose={onClose}
        size="lg"
        title={data?.studentName || studentName || "Chi tiết tiến độ học viên"}
        subtitle={
          data ? `${data.studentEmail} · ${data.class.code} – ${data.class.name}` : undefined
        }
      >
        {progress.isPending ? (
          <div className={styles.stateBox}>Đang tải chi tiết tiến độ học viên...</div>
        ) : err || !data ? (
          <div className={styles.stateBox}>
            <h3>{err?.title ?? "Không thể tải dữ liệu"}</h3>
            <p>{err?.detail ?? "Vui lòng thử lại sau."}</p>
            <Button
              size="sm"
              icon={<RefreshCw size={14} />}
              onClick={() => void progress.refetch()}
            >
              Thử lại
            </Button>
          </div>
        ) : (
          <div className={styles.body}>
            <div className={styles.metrics}>
              <div className={styles.metricCard}>
                <span className={styles.metricLabel}>Tỷ lệ hoàn thành bài tập</span>
                <strong className={styles.metricValue}>
                  {formatPercent(data.summary.completionRate)}
                </strong>
                <div
                  className={styles.progressTrack}
                  role="progressbar"
                  aria-label="Tỷ lệ hoàn thành bài tập"
                  aria-valuenow={Math.round(completionWidth)}
                  aria-valuemin={0}
                  aria-valuemax={100}
                >
                  <div className={styles.progressFill} style={{ width: `${completionWidth}%` }} />
                </div>
                <span className={styles.metricSub}>
                  {data.summary.completed}/{data.summary.assigned} bài · {data.summary.overdue} quá
                  hạn
                </span>
              </div>

              <div className={styles.metricCard}>
                <span className={styles.metricLabel}>Tỷ lệ chuyên cần</span>
                <strong className={styles.metricValue}>
                  {formatPercent(data.attendance.rate)}
                </strong>
                <div
                  className={styles.progressTrack}
                  role="progressbar"
                  aria-label="Tỷ lệ chuyên cần"
                  aria-valuenow={Math.round(attendanceWidth)}
                  aria-valuemin={0}
                  aria-valuemax={100}
                >
                  <div
                    className={`${styles.progressFill} ${styles.progressFillGreen}`}
                    style={{ width: `${attendanceWidth}%` }}
                  />
                </div>
                <span className={styles.metricSub}>
                  {data.attendance.recorded} buổi đã ghi nhận điểm danh
                </span>
              </div>

              <div className={styles.metricCard}>
                <span className={styles.metricLabel}>Điểm trung bình</span>
                <strong className={styles.metricValue}>
                  {formatPercent(data.summary.averagePercent)}
                </strong>
                <span className={styles.metricSub}>
                  Tính trên {data.summary.cells.filter((c) => c.scorePercent != null).length} bài đã
                  có điểm
                </span>
              </div>
            </div>

            <div className={styles.attendancePills}>
              <Badge tone="green">Có mặt: {data.attendance.present}</Badge>
              <Badge tone="pearl">Đi muộn: {data.attendance.late}</Badge>
              <Badge tone="rose">Vắng: {data.attendance.absent}</Badge>
              <Badge tone="blue">Có phép: {data.attendance.excused}</Badge>
            </div>

            <section className={styles.section}>
              <h3 className={styles.sectionTitle}>Kết quả theo từng bài tập</h3>
              {data.assignments.length === 0 ? (
                <div className={styles.stateBox}>Chưa có bài tập nào được giao cho lớp này.</div>
              ) : (
                <div className={styles.tableWrap}>
                  <table className={styles.table}>
                    <thead>
                      <tr>
                        <th>Bài tập</th>
                        <th>Hạn nộp</th>
                        <th>Trạng thái</th>
                        <th>Điểm chính thức</th>
                        <th>Số lần</th>
                        <th>Thao tác</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.assignments.map((assignment, index) => {
                        const cell = data.summary.cells[index];
                        const detail = cell ? formatCellDetail(cell) : null;
                        return (
                          <tr key={assignment.id}>
                            <td>
                              <strong>{assignment.title}</strong>
                              <span className={styles.subText}>
                                {assignmentKindLabels[assignment.kind]}
                                {assignment.requiresPublication
                                  ? assignment.isPublished
                                    ? " · Đã công bố"
                                    : " · Chưa công bố cho HV"
                                  : ""}
                              </span>
                            </td>
                            <td>{formatDate(assignment.dueAt)}</td>
                            <td>
                              {cell ? (
                                <Badge tone={cellStatusTone(cell.status)}>
                                  {cellStatusLabel(cell.status)}
                                </Badge>
                              ) : (
                                "—"
                              )}
                            </td>
                            <td>
                              <span className={styles.scoreStrong}>
                                {formatPercent(cell?.scorePercent)}
                              </span>
                              {detail && <span className={styles.subText}>{detail}</span>}
                            </td>
                            <td>
                              {cell?.submissionCount ?? cell?.attemptCount ?? 0}
                              {cell?.submittedAt && (
                                <span className={styles.subText}>
                                  Nộp: {formatDateTime(cell.submittedAt)}
                                </span>
                              )}
                            </td>
                            <td>
                              {assignment.kind === "FileAssignment" ? (
                                <Link
                                  className={styles.actionLink}
                                  to={`/teacher/classes?class=${classId}&view=assignments&assignment=${assignment.id}&grade=1&student=${data.studentId}`}
                                >
                                  Chấm bài
                                </Link>
                              ) : (
                                <Button
                                  size="sm"
                                  icon={<MessageSquareText size={14} />}
                                  onClick={() =>
                                    setFeedback({ id: assignment.id, title: assignment.title })
                                  }
                                >
                                  Nhận xét
                                </Button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section className={styles.section}>
              <h3 className={styles.sectionTitle}>Lịch sử làm bài ({data.history.length})</h3>
              {data.history.length === 0 ? (
                <div className={styles.stateBox}>Học viên chưa có lần nộp bài nào.</div>
              ) : (
                <div className={styles.tableWrap}>
                  <table className={styles.table}>
                    <thead>
                      <tr>
                        <th>Bài làm</th>
                        <th>Thời điểm nộp</th>
                        <th>Thời lượng</th>
                        <th>Kết quả</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.history.map((item) => {
                        const detail = formatCellDetail(item);
                        return (
                          <tr key={item.attemptId}>
                            <td>
                              <strong>{item.assignmentTitle}</strong>
                              <span className={styles.subText}>{item.title}</span>
                            </td>
                            <td>
                              {formatDateTime(item.submittedAt)}
                              {item.isLate && <span className={styles.subText}>Nộp sau hạn</span>}
                            </td>
                            <td>{formatDuration(item.durationSeconds)}</td>
                            <td>
                              <span className={styles.scoreStrong}>
                                {formatPercent(item.scorePercent)}
                              </span>
                              {detail && <span className={styles.subText}>{detail}</span>}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section className={styles.section}>
              <h3 className={styles.sectionTitle}>
                Lịch sử điểm danh ({data.attendance.history.length})
              </h3>
              {data.attendance.history.length === 0 ? (
                <div className={styles.stateBox}>Chưa có dữ liệu điểm danh cho học viên này.</div>
              ) : (
                <div className={styles.tableWrap}>
                  <table className={styles.table}>
                    <thead>
                      <tr>
                        <th>Buổi học</th>
                        <th>Thời gian</th>
                        <th>Trạng thái</th>
                        <th>Ghi chú</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.attendance.history.map((entry) => (
                        <tr key={entry.sessionId}>
                          <td>
                            <strong>{entry.title}</strong>
                          </td>
                          <td>{formatDateTime(entry.startAt)}</td>
                          <td>
                            <Badge tone={attendanceTone[entry.status]}>
                              {attendanceStatusLabels[entry.status]}
                            </Badge>
                          </td>
                          <td>{entry.note || "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        )}
      </Drawer>
      {feedback && studentId && (
        <AssignmentFeedbackDialog
          scope="staff"
          classId={classId}
          assignmentId={feedback.id}
          assignmentTitle={feedback.title}
          studentId={studentId}
          studentName={data?.studentName}
          onClose={() => setFeedback(null)}
        />
      )}
    </>
  );
}
