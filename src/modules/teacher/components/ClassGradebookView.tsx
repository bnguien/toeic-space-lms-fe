import { useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, Download, Eye, EyeOff, RefreshCw } from "lucide-react";
import { SpacePage } from "@/shared/components/Space";
import { useDragScroll } from "@/shared/hooks/useDragScroll";
import {
  Badge,
  Button,
  ButtonLink,
  DataToolbar,
  EmptyState,
  Pagination,
} from "@/shared/components/ui";
import { gradebookApi } from "../api/gradebook.api";
import { useClassGradebook, useToggleGradebookPublication } from "../hooks/useGradebook";
import type {
  GradebookFilter,
  GradebookRow,
  GradebookSort,
  GradebookSortDir,
} from "../types/gradebook.types";
import {
  cellStatusLabel,
  cellStatusTone,
  classStatusLabels,
  formatCellDetail,
  formatDate,
  formatPercent,
  gradebookErrorMessage,
  gradingStatusLabels,
  triggerBlobDownload,
} from "../utils/gradebook.utils";
import { StudentProgressDrawer } from "./StudentProgressDrawer";
import styles from "./ClassGradebookView.module.css";

interface ClassGradebookViewProps {
  classId: string;
  readOnly?: boolean;
  backTo?: string;
  backLabel?: string;
  /**
   * Render the page bar (teacher portal): the view then fills a SpacePage and hands its
   * title, context and actions (Xuất Excel) to the bar instead of drawing its own banner.
   */
  renderHead?: (bar: { title: string; context?: string; actions?: ReactNode }) => ReactNode;
}

const filterOptions: { value: Exclude<GradebookFilter, "all">; label: string }[] = [
  { value: "overdue", label: "Có bài quá hạn" },
  { value: "incomplete", label: "Chưa hoàn thành hết" },
  { value: "lowAttendance", label: "Chuyên cần < 80%" },
];

const sortOptions: { value: GradebookSort; label: string }[] = [
  { value: "name", label: "Tên học viên" },
  { value: "average", label: "Điểm trung bình" },
  { value: "completion", label: "Tỷ lệ hoàn thành" },
  { value: "attendance", label: "Chuyên cần" },
  { value: "overdue", label: "Số bài quá hạn" },
];

export function ClassGradebookView({
  classId,
  readOnly = false,
  backTo,
  backLabel = "Quay lại",
  renderHead,
}: ClassGradebookViewProps) {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<GradebookFilter>("all");
  const [sort, setSort] = useState<GradebookSort>("name");
  const [dir, setDir] = useState<GradebookSortDir>("asc");
  const [page, setPage] = useState(1);
  const pageSize = 25;

  const [selectedStudent, setSelectedStudent] = useState<{ id: string; name: string } | null>(null);
  const [exporting, setExporting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const dragScroll = useDragScroll<HTMLDivElement>();

  const queryParams = { search, filter, sort, dir, page, pageSize };
  const gradebook = useClassGradebook(classId, queryParams);
  const togglePublication = useToggleGradebookPublication(classId);

  const data = gradebook.data;
  const err = gradebook.isError ? gradebookErrorMessage(gradebook.error) : null;
  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  const handleSearchChange = (value: string) => {
    setSearch(value);
    setPage(1);
  };

  const handleFilterChange = (next: GradebookFilter) => {
    setFilter(next);
    setPage(1);
  };

  const handleSortChange = (next: GradebookSort) => {
    setSort(next);
    setPage(1);
  };

  const handleToggleDir = () => {
    setDir((prev) => (prev === "asc" ? "desc" : "asc"));
    setPage(1);
  };

  const handleTogglePublish = async (assignmentId: string, currentlyPublished: boolean) => {
    setActionError(null);
    try {
      await togglePublication.mutateAsync({ assignmentId, published: !currentlyPublished });
    } catch (error) {
      setActionError(gradebookErrorMessage(error).detail);
    }
  };

  const handleExport = async () => {
    setActionError(null);
    setExporting(true);
    try {
      const blob = await gradebookApi.exportGradebook(classId, { search, filter, sort, dir });
      const code = data?.class.code || classId;
      triggerBlobDownload(blob, `so-diem-${code}.xlsx`);
    } catch (error) {
      setActionError(gradebookErrorMessage(error).detail);
    } finally {
      setExporting(false);
    }
  };

  const openStudent = (row: GradebookRow) => {
    setSelectedStudent({ id: row.studentId, name: row.name });
  };

  const exportButton = (
    <Button
      variant="primary"
      icon={<Download size={16} />}
      onClick={() => void handleExport()}
      disabled={exporting || !data}
    >
      {exporting ? "Đang xuất..." : "Xuất Excel"}
    </Button>
  );

  // Teacher portal: the dark page bar holds the title, the class and the export button.
  const frame = (content: ReactNode) =>
    renderHead ? (
      <SpacePage
        wide
        head={renderHead({
          title: "Sổ điểm",
          context: data ? `${data.class.code} · ${data.class.name}` : undefined,
          actions: data ? exportButton : undefined,
        })}
      >
        {content}
      </SpacePage>
    ) : (
      content
    );

  if (gradebook.isPending) {
    return frame(
      <div className={styles.tableCard}>
        <div className={styles.loadingBox}>Đang tổng hợp sổ điểm của lớp...</div>
      </div>,
    );
  }

  if (err || !data) {
    return frame(
      <EmptyState
        size="md"
        title={err?.title ?? "Không thể tải sổ điểm"}
        description={err?.detail ?? "Vui lòng thử lại sau."}
        action={
          <div style={{ display: "flex", gap: "0.5rem" }}>
            <Button
              variant="primary"
              icon={<RefreshCw size={15} />}
              onClick={() => void gradebook.refetch()}
            >
              Thử lại
            </Button>
            {backTo && <ButtonLink to={backTo}>{backLabel}</ButtonLink>}
          </div>
        }
      />,
    );
  }

  const hasFilters = search.trim().length > 0 || filter !== "all";

  const banner = !renderHead && (
    <div className={styles.classBanner}>
      <div>
        <div className={styles.classTitleRow}>
          <span className={styles.classCode}>{data.class.code}</span>
          <h2>{data.class.name}</h2>
          <Badge tone={data.class.status === "Active" ? "green" : "neutral"}>
            {classStatusLabels[data.class.status]}
          </Badge>
        </div>
        <p className={styles.classSub}>
          Giáo viên phụ trách: {data.class.teacherName || "Chưa phân công"}
        </p>
      </div>
      <div className={styles.bannerActions}>
        {backTo && <ButtonLink to={backTo}>{backLabel}</ButtonLink>}
        {exportButton}
      </div>
    </div>
  );

  return frame(
    <div className={styles.container} data-page={renderHead ? "" : undefined}>
      {banner}

      <dl className={styles.kpiGrid}>
        <div className={styles.kpiCard}>
          <dt className={styles.kpiLabel}>Sĩ số</dt>
          <dd className={styles.kpiValue}>{data.summary.studentCount}</dd>
        </div>
        <div className={styles.kpiCard}>
          <dt className={styles.kpiLabel}>Điểm TB lớp</dt>
          <dd className={styles.kpiValue}>{formatPercent(data.summary.averagePercent)}</dd>
        </div>
        <div className={styles.kpiCard}>
          <dt className={styles.kpiLabel}>Hoàn thành bài tập</dt>
          <dd className={styles.kpiValue}>{formatPercent(data.summary.completionRate)}</dd>
        </div>
        <div className={styles.kpiCard}>
          <dt className={styles.kpiLabel}>Lượt bài quá hạn</dt>
          <dd
            className={`${styles.kpiValue} ${data.summary.overdueCount > 0 ? styles.kpiDanger : ""}`}
          >
            {data.summary.overdueCount}
          </dd>
        </div>
        <div className={styles.kpiCard}>
          <dt className={styles.kpiLabel}>Chuyên cần lớp</dt>
          <dd
            className={`${styles.kpiValue} ${
              data.summary.attendanceRate != null && data.summary.attendanceRate < 80
                ? styles.kpiDanger
                : ""
            }`}
          >
            {formatPercent(data.summary.attendanceRate)}
          </dd>
        </div>
      </dl>

      <DataToolbar
        className={styles.toolbar}
        search={search}
        onSearch={handleSearchChange}
        placeholder="Tìm tên hoặc email học viên"
        inlineFilters
        filters={[
          {
            key: "filter",
            label: "Lọc học viên",
            value: filter === "all" ? "" : filter,
            options: [{ value: "", label: "Tất cả học viên" }, ...filterOptions],
          },
          {
            key: "sort",
            label: "Sắp xếp",
            value: sort === "name" ? "" : sort,
            options: sortOptions.map((option) => ({
              value: option.value === "name" ? "" : option.value,
              label: `Sắp xếp: ${option.label}`,
            })),
          },
        ]}
        onFilterChange={(key, value) => {
          if (key === "filter") handleFilterChange((value || "all") as GradebookFilter);
          else handleSortChange((value || "name") as GradebookSort);
        }}
        onClearFilters={() => {
          handleFilterChange("all");
          handleSortChange("name");
        }}
        trailing={
          <Button
            variant="secondary"
            onClick={handleToggleDir}
            icon={dir === "asc" ? <ArrowUp size={16} /> : <ArrowDown size={16} />}
            aria-label={dir === "asc" ? "Đang sắp xếp tăng dần" : "Đang sắp xếp giảm dần"}
          >
            {dir === "asc" ? "Tăng dần" : "Giảm dần"}
          </Button>
        }
      />

      {actionError && (
        <div className={styles.bannerError} role="alert">
          <span>{actionError}</span>
          <Button size="sm" onClick={() => setActionError(null)}>
            Đóng
          </Button>
        </div>
      )}

      {data.assignments.length === 0 && (
        <div className={styles.bannerInfo}>
          <span>
            Lớp chưa có bài tập nào được giao. Bảng bên dưới vẫn hiển thị sĩ số và tỷ lệ chuyên cần
            của học viên.
          </span>
        </div>
      )}

      {data.summary.studentCount === 0 ? (
        <EmptyState
          size="md"
          title="Lớp chưa có học viên"
          description="Khi học viên được ghi danh vào lớp, bảng điểm và tiến độ sẽ hiển thị tại đây."
        />
      ) : data.rows.length === 0 ? (
        <EmptyState
          size="md"
          title="Không tìm thấy học viên phù hợp"
          description="Thử thay đổi từ khóa tìm kiếm hoặc xóa bộ lọc đang áp dụng."
          action={
            hasFilters ? (
              <Button
                onClick={() => {
                  setSearch("");
                  setFilter("all");
                  setPage(1);
                }}
              >
                Xóa bộ lọc
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className={styles.tableCard}>
          <div className={styles.tableScroll} {...dragScroll}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th className={styles.stickyCol}>Học viên</th>
                  <th>Hoàn thành</th>
                  <th data-align="right">Quá hạn</th>
                  <th data-align="right">Điểm TB</th>
                  <th data-align="right">Chuyên cần</th>
                  {data.assignments.map((assignment) => (
                    <th key={assignment.id}>
                      <div className={styles.assignmentHead}>
                        <span className={styles.assignmentTitle}>{assignment.title}</span>
                        <span className={styles.assignmentMeta}>
                          Hạn: {formatDate(assignment.dueAt)} ·{" "}
                          {assignment.kind === "FileAssignment"
                            ? `Tối đa: ${(assignment.maxScore ?? 100).toLocaleString("vi-VN")}`
                            : `TB: ${formatPercent(assignment.averagePercent)}`}
                        </span>
                        <div className={styles.assignmentActions}>
                          {assignment.kind === "FileAssignment" && !readOnly && (
                            <ButtonLink
                              size="sm"
                              to={`/teacher/classes?class=${classId}&view=assignments&assignment=${assignment.id}&grade=1`}
                            >
                              Chấm bài
                            </ButtonLink>
                          )}
                          {assignment.requiresPublication ? (
                            <>
                              <Badge tone={assignment.isPublished ? "green" : "pearl"}>
                                {assignment.isPublished ? "Đã công bố" : "Chưa công bố"}
                              </Badge>
                              {!readOnly && (
                                <Button
                                  size="sm"
                                  disabled={togglePublication.isPending}
                                  icon={
                                    assignment.isPublished ? (
                                      <EyeOff size={13} />
                                    ) : (
                                      <Eye size={13} />
                                    )
                                  }
                                  onClick={() =>
                                    void handleTogglePublish(assignment.id, assignment.isPublished)
                                  }
                                >
                                  {assignment.isPublished ? "Gỡ công bố" : "Công bố điểm"}
                                </Button>
                              )}
                            </>
                          ) : (
                            <Badge tone="blue">Tự động hiển thị</Badge>
                          )}
                        </div>
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.rows.map((row) => (
                  <tr key={row.studentId}>
                    <td className={styles.stickyCol}>
                      <button
                        type="button"
                        className={styles.studentBtn}
                        onClick={() => openStudent(row)}
                      >
                        <strong>{row.name}</strong>
                        <span>{row.email}</span>
                      </button>
                    </td>
                    <td>
                      <div className={styles.miniBarWrap}>
                        <span>
                          {row.completed}/{row.assigned} ({formatPercent(row.completionRate)})
                        </span>
                        <div className={styles.miniBarTrack}>
                          <div
                            className={styles.miniBarFill}
                            style={{
                              width: `${Math.min(100, Math.max(0, row.completionRate))}%`,
                            }}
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
                        tone={
                          row.attendanceRate == null
                            ? "neutral"
                            : row.attendanceRate < 80
                              ? "red"
                              : "green"
                        }
                      >
                        {formatPercent(row.attendanceRate)}
                      </Badge>
                    </td>
                    {data.assignments.map((assignment, index) => {
                      const cell = row.cells[index];
                      if (!cell) return <td key={assignment.id}>—</td>;
                      const detail = formatCellDetail(cell);
                      return (
                        <td key={assignment.id}>
                          {cell.scorePercent != null ? (
                            <div className={styles.scoreCell}>
                              <span className={styles.scoreValue}>
                                {assignment.kind === "FileAssignment" && cell.manualScore != null
                                  ? `${cell.manualScore.toLocaleString("vi-VN")} / ${cell.maxScore ?? assignment.maxScore ?? 100}`
                                  : formatPercent(cell.scorePercent)}
                              </span>
                              {detail && assignment.kind !== "FileAssignment" && (
                                <span className={styles.scoreSub}>{detail}</span>
                              )}
                              {assignment.kind === "FileAssignment" &&
                                cell.gradingStatus &&
                                cell.gradingStatus !== "Published" && (
                                  <span className={styles.scoreSub}>
                                    {gradingStatusLabels[cell.gradingStatus] ?? cell.gradingStatus}
                                  </span>
                                )}
                              {cell.status === "Late" && <Badge tone="pearl">Nộp muộn</Badge>}
                            </div>
                          ) : (
                            <div className={styles.scoreCell}>
                              <Badge tone={cellStatusTone(cell.status)}>
                                {cellStatusLabel(cell.status)}
                              </Badge>
                              {assignment.kind === "FileAssignment" && cell.gradingStatus && (
                                <span className={styles.scoreSub}>
                                  {gradingStatusLabels[cell.gradingStatus] ?? cell.gradingStatus}
                                </span>
                              )}
                              {assignment.kind === "FileAssignment" &&
                                cell.submissionCount != null && (
                                  <span className={styles.scoreSub}>
                                    {cell.submissionCount} lượt nộp
                                    {cell.isLate ? " · muộn" : ""}
                                  </span>
                                )}
                            </div>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className={styles.footerBar}>
            <Pagination
              page={data.page}
              pages={totalPages}
              total={data.total}
              pageSize={data.pageSize}
              onChange={setPage}
            />
          </div>
        </div>
      )}

      <StudentProgressDrawer
        open={Boolean(selectedStudent)}
        classId={classId}
        studentId={selectedStudent?.id ?? null}
        studentName={selectedStudent?.name}
        onClose={() => setSelectedStudent(null)}
      />
    </div>,
  );
}
