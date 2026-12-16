import { useMemo, useState, type ReactNode } from "react";
import { ClipboardPen, Download, Eye, EyeOff, RefreshCw } from "lucide-react";
import { useNavigate } from "react-router-dom";
import type { SelectOption } from "@/shared/components/Select";
import { Select } from "@/shared/components/Select";
import { SpacePage } from "@/shared/components/Space";
import { useDragScroll } from "@/shared/hooks/useDragScroll";
import { dayMonthText } from "@/shared/utils/datetime";
import {
  Badge,
  Button,
  ButtonLink,
  ChartPanel,
  DataToolbar,
  EmptyState,
  IconButton,
  Pagination,
  Tooltip,
} from "@/shared/components/ui";
import { gradebookApi } from "../api/gradebook.api";
import { useClassGradebook, useToggleGradebookPublication } from "../hooks/useGradebook";
import type {
  GradebookAssignment,
  GradebookFilter,
  GradebookRow,
  GradebookSort,
  GradebookSortDir,
} from "../types/gradebook.types";
import { gradebookMetrics } from "../utils/gradebookCharts";
import {
  cellStatusLabel,
  cellStatusTone,
  classStatusLabels,
  formatCellDetail,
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
  /** Classes to switch between (teacher portal); shown in the chart header and the filters. */
  classOptions?: SelectOption[];
  onClassChange?: (classId: string) => void;
}

const filterOptions: { value: Exclude<GradebookFilter, "all">; label: string }[] = [
  { value: "overdue", label: "Có bài quá hạn" },
  { value: "incomplete", label: "Chưa hoàn thành hết" },
  { value: "lowAttendance", label: "Chuyên cần dưới 80%" },
];

const dirOptions: { value: GradebookSortDir; label: string }[] = [
  { value: "asc", label: "Tăng dần" },
  { value: "desc", label: "Giảm dần" },
];

/** "Hạn 18/12 · TB 65%" (the year only when it is not this year). */
function assignmentMeta(assignment: GradebookAssignment) {
  const due = assignment.dueAt ? `Hạn ${dayMonthText(assignment.dueAt)}` : "Không hạn";
  const figure =
    assignment.kind === "FileAssignment"
      ? `Tối đa ${(assignment.maxScore ?? 100).toLocaleString("vi-VN")}`
      : `TB ${formatPercent(assignment.averagePercent)}`;
  return `${due} · ${figure}`;
}

/** Who sees the scores: a small eye with the answer on hover. */
function visibilityStatus(assignment: GradebookAssignment) {
  if (!assignment.requiresPublication)
    return { label: "Học viên tự thấy điểm", tone: "auto", icon: <Eye size={13} /> };
  return assignment.isPublished
    ? { label: "Đã công bố điểm", tone: "published", icon: <Eye size={13} /> }
    : { label: "Chưa công bố điểm", tone: "hidden", icon: <EyeOff size={13} /> };
}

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
  classOptions,
  onClassChange,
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
  const navigate = useNavigate();

  const queryParams = { search, filter, sort, dir, page, pageSize };
  const gradebook = useClassGradebook(classId, queryParams);
  const togglePublication = useToggleGradebookPublication(classId);

  const data = gradebook.data;
  const err = gradebook.isError ? gradebookErrorMessage(gradebook.error) : null;
  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  const metrics = useMemo(() => (data ? gradebookMetrics(data) : []), [data]);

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

  const handleDirChange = (next: GradebookSortDir) => {
    setDir(next);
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

  // The class switch lists the current class even when it is not among the options loaded.
  const classChoices =
    classOptions && onClassChange
      ? classOptions.some((option) => option.value === classId)
        ? classOptions
        : [{ value: classId, label: `${data.class.code} · ${data.class.name}` }, ...classOptions]
      : undefined;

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

      <ChartPanel
        title="Biểu đồ lớp"
        storageKey="teacher.gradebook"
        metrics={metrics}
        emptyDescription="Số liệu sẽ hiện khi lớp có bài tập và bài nộp."
        controls={
          classChoices && (
            <Select
              aria-label="Lớp"
              value={classId}
              options={classChoices}
              onChange={(value) => value && value !== classId && onClassChange?.(value)}
            />
          )
        }
      />

      <DataToolbar
        className={styles.toolbar}
        search={search}
        onSearch={handleSearchChange}
        placeholder="Tìm tên hoặc email học viên"
        filterButton
        filters={[
          ...(classChoices
            ? [{ key: "class", label: "Lớp", value: classId, options: classChoices, scope: true }]
            : []),
          {
            key: "filter",
            label: "Học viên",
            value: filter === "all" ? "" : filter,
            options: [{ value: "", label: "Tất cả học viên" }, ...filterOptions],
          },
          {
            key: "sort",
            label: "Sắp xếp",
            value: sort === "name" ? "" : sort,
            options: sortOptions.map((option) => ({
              value: option.value === "name" ? "" : option.value,
              label: option.label,
            })),
          },
          {
            key: "dir",
            label: "Thứ tự",
            value: dir === "asc" ? "" : dir,
            options: dirOptions.map((option) => ({
              value: option.value === "asc" ? "" : option.value,
              label: option.label,
            })),
          },
        ]}
        onFilterChange={(key, value) => {
          if (key === "class") {
            if (value && value !== classId) onClassChange?.(value);
          } else if (key === "filter") handleFilterChange((value || "all") as GradebookFilter);
          else if (key === "sort") handleSortChange((value || "name") as GradebookSort);
          else handleDirChange((value || "asc") as GradebookSortDir);
        }}
        onClearFilters={() => {
          handleFilterChange("all");
          handleSortChange("name");
          handleDirChange("asc");
        }}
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
                  {data.assignments.map((assignment) => {
                    const status = visibilityStatus(assignment);
                    const canGrade = assignment.kind === "FileAssignment" && !readOnly;
                    const canPublish = assignment.requiresPublication && !readOnly;
                    return (
                      <th key={assignment.id} className={styles.assignmentTh}>
                        <div className={styles.assignmentHead}>
                          <span className={styles.assignmentTitle} title={assignment.title}>
                            {assignment.title}
                          </span>
                          {(canGrade || canPublish) && (
                            <div className={styles.assignmentTools}>
                              {canGrade && (
                                <IconButton
                                  className={styles.headAction}
                                  variant="secondary"
                                  size="sm"
                                  tooltip="bottom-end"
                                  label="Chấm bài"
                                  onClick={() =>
                                    navigate(
                                      `/teacher/classes?class=${classId}&view=assignments&assignment=${assignment.id}&grade=1`,
                                    )
                                  }
                                >
                                  <ClipboardPen size={14} />
                                </IconButton>
                              )}
                              {canPublish && (
                                <IconButton
                                  className={styles.headAction}
                                  variant="secondary"
                                  size="sm"
                                  tooltip="bottom-end"
                                  label={assignment.isPublished ? "Ẩn điểm" : "Công bố điểm"}
                                  disabled={togglePublication.isPending}
                                  onClick={() =>
                                    void handleTogglePublish(assignment.id, assignment.isPublished)
                                  }
                                >
                                  {assignment.isPublished ? (
                                    <EyeOff size={14} />
                                  ) : (
                                    <Eye size={14} />
                                  )}
                                </IconButton>
                              )}
                            </div>
                          )}
                          <div className={styles.assignmentMeta}>
                            <Tooltip label={status.label} placement="bottom-start">
                              <span
                                className={styles.visibility}
                                data-tone={status.tone}
                                role="img"
                                aria-label={status.label}
                                tabIndex={0}
                              >
                                {status.icon}
                              </span>
                            </Tooltip>
                            <span>{assignmentMeta(assignment)}</span>
                          </div>
                        </div>
                      </th>
                    );
                  })}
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
