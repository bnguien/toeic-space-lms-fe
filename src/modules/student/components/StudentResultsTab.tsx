import { useState } from "react";
import { isAxiosError } from "axios";
import {
  Award,
  CheckCircle2,
  ClipboardList,
  MessageSquareText,
  RefreshCw,
  TrendingUp,
} from "lucide-react";
import { Link } from "react-router-dom";
import { TrendChart } from "@/modules/admin";
import { Badge, Button } from "@/shared/components/ui";
import { AssignmentFeedbackDialog } from "@/modules/assignments";
import {
  assignmentKindLabels,
  cellStatusLabel,
  cellStatusTone,
  formatCellDetail,
  formatDate,
  formatDateTime,
  formatDuration,
  formatPercent,
} from "@/modules/teacher";
import { useStudentClassResults } from "../hooks/useStudentResults";
import styles from "./StudentResultsTab.module.css";

function resultsErrorText(error: unknown) {
  if (!isAxiosError(error)) return "Không thể tải kết quả học tập. Vui lòng thử lại.";
  if (!error.response) return "Không kết nối được máy chủ. Vui lòng thử lại sau.";
  if (error.response.status === 401) return "Phiên đăng nhập đã hết. Vui lòng đăng nhập lại.";
  if (error.response.status === 404 || error.response.status === 403) {
    return "Không tìm thấy kết quả học tập hoặc bạn chưa ghi danh vào lớp này.";
  }
  if (error.response.status === 503) {
    return "Dịch vụ chấm điểm Assessment tạm thời gián đoạn. Vui lòng thử lại sau ít phút.";
  }
  return "Không thể tải kết quả học tập lúc này. Vui lòng thử lại sau.";
}

function shortDate(value: string) {
  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
  }).format(new Date(value));
}

export function StudentResultsTab({ classId }: { classId: string }) {
  const results = useStudentClassResults(classId);
  const [feedback, setFeedback] = useState<{ id: string; title: string } | null>(null);

  if (results.isPending) {
    return (
      <div className={styles.skeletonGrid} role="status" aria-label="Đang tải kết quả học tập">
        <div className={styles.skeletonCard} />
        <div className={styles.skeletonCard} />
      </div>
    );
  }

  if (results.isError || !results.data) {
    return (
      <div className={styles.notice} role="alert">
        <span>{resultsErrorText(results.error)}</span>
        <Button size="sm" icon={<RefreshCw size={14} />} onClick={() => void results.refetch()}>
          Thử lại
        </Button>
      </div>
    );
  }

  const data = results.data;
  const completionPct = Math.min(100, Math.max(0, data.summary.completionRate));
  const attendancePct = Math.min(100, Math.max(0, data.attendance.rate ?? 0));

  const trendLabels = data.trend.map((point) => shortDate(point.at));
  const trendTooltips = data.trend.map(
    (point) => `${point.assignmentTitle} · ${formatDateTime(point.at)}`,
  );
  const trendSeries = [
    {
      key: "score",
      label: "Điểm",
      values: data.trend.map((point) => point.scorePercent),
      color: "var(--ui-blue)",
    },
  ];

  return (
    <div className={styles.root}>
      <div className={styles.kpiGrid}>
        <section className={styles.card}>
          <span className={styles.kpiLabel}>Điểm trung bình (đã công bố)</span>
          <strong className={styles.kpiValue}>{formatPercent(data.summary.averagePercent)}</strong>
          <span className={styles.kpiSub}>
            Tính trên {data.summary.cells.filter((c) => c.scorePercent != null).length} bài đã công
            bố điểm
          </span>
        </section>

        <section className={styles.card}>
          <span className={styles.kpiLabel}>Hoàn thành bài tập</span>
          <strong className={styles.kpiValue}>
            {data.summary.completed}/{data.summary.assigned} (
            {formatPercent(data.summary.completionRate)})
          </strong>
          <div
            className={styles.progressTrack}
            role="progressbar"
            aria-label="Tiến độ hoàn thành bài tập"
            aria-valuenow={Math.round(completionPct)}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div className={styles.progressFill} style={{ width: `${completionPct}%` }} />
          </div>
          <span className={styles.kpiSub}>{data.summary.overdue} bài quá hạn</span>
        </section>

        <section className={styles.card}>
          <span className={styles.kpiLabel}>Tỷ lệ chuyên cần</span>
          <strong className={styles.kpiValue}>{formatPercent(data.attendance.rate)}</strong>
          <div
            className={styles.progressTrack}
            role="progressbar"
            aria-label="Tỷ lệ chuyên cần"
            aria-valuenow={Math.round(attendancePct)}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div
              className={`${styles.progressFill} ${styles.progressFillGreen}`}
              style={{ width: `${attendancePct}%` }}
            />
          </div>
          <div className={styles.attendancePills}>
            <Badge tone="green">Có mặt: {data.attendance.present}</Badge>
            <Badge tone="pearl">Muộn: {data.attendance.late}</Badge>
            <Badge tone="rose">Vắng: {data.attendance.absent}</Badge>
            <Badge tone="blue">Phép: {data.attendance.excused}</Badge>
          </div>
        </section>
      </div>

      <section className={styles.card}>
        <h3 className={styles.cardTitle}>
          <TrendingUp size={16} />
          Biểu đồ tiến độ cá nhân
        </h3>
        {data.trend.length === 0 ? (
          <p className={styles.emptyNote}>Chưa có bài làm đã công bố điểm để vẽ biểu đồ tiến độ.</p>
        ) : (
          <TrendChart
            labels={trendLabels}
            tooltips={trendTooltips}
            series={trendSeries}
            unit="%"
            label="Biểu đồ tiến độ điểm theo thời gian"
          />
        )}
      </section>

      <section className={styles.card}>
        <h3 className={styles.cardTitle}>
          <Award size={16} />
          Kết quả từng bài tập
        </h3>
        {data.assignments.length === 0 ? (
          <p className={styles.emptyNote}>Lớp học chưa có bài tập nào được giao.</p>
        ) : (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Bài tập</th>
                  <th>Hạn nộp</th>
                  <th>Trạng thái</th>
                  <th>Điểm đã công bố</th>
                  <th>Số lần</th>
                  <th>Chi tiết</th>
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
                        {cell?.status === "Pending" ? (
                          <span className={styles.pendingText}>Chờ giáo viên công bố</span>
                        ) : (
                          <>
                            <span className={styles.scoreStrong}>
                              {formatPercent(cell?.scorePercent)}
                            </span>
                            {detail && <span className={styles.subText}>{detail}</span>}
                          </>
                        )}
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
                            to={`/my-classes/${classId}/assignments/${assignment.id}`}
                          >
                            Mở bài nộp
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

      <section className={styles.card}>
        <h3 className={styles.cardTitle}>
          <ClipboardList size={16} />
          Lịch sử làm bài ({data.history.length})
        </h3>
        {data.history.length === 0 ? (
          <p className={styles.emptyNote}>Bạn chưa có lần nộp bài nào trong lớp học này.</p>
        ) : (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Bài tập / Lần làm</th>
                  <th>Thời điểm nộp</th>
                  <th>Thời lượng</th>
                  <th>Điểm số</th>
                </tr>
              </thead>
              <tbody>
                {data.history.map((item) => {
                  const detail = item.scoreVisible ? formatCellDetail(item) : null;
                  return (
                    <tr key={item.attemptId}>
                      <td>
                        <strong>{item.assignmentTitle}</strong>
                        <span className={styles.subText}>{item.title}</span>
                      </td>
                      <td>
                        {formatDateTime(item.submittedAt)}
                        {item.isLate && (
                          <span className={styles.subText}>
                            <CheckCircle2 size={11} style={{ verticalAlign: "-1px" }} /> Nộp sau hạn
                          </span>
                        )}
                      </td>
                      <td>{formatDuration(item.durationSeconds)}</td>
                      <td>
                        {item.scoreVisible ? (
                          <>
                            <span className={styles.scoreStrong}>
                              {formatPercent(item.scorePercent)}
                            </span>
                            {detail && <span className={styles.subText}>{detail}</span>}
                          </>
                        ) : (
                          <Badge tone="blue">Chờ công bố</Badge>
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
      {feedback && (
        <AssignmentFeedbackDialog
          scope="mine"
          classId={classId}
          assignmentId={feedback.id}
          assignmentTitle={feedback.title}
          onClose={() => setFeedback(null)}
        />
      )}
    </div>
  );
}
