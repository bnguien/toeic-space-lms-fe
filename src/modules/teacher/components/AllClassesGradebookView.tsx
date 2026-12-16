import { useMemo, useState, type ReactNode } from "react";
import { RefreshCw } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Select, type SelectOption } from "@/shared/components/Select";
import { SpacePage } from "@/shared/components/Space";
import { useDragScroll } from "@/shared/hooks/useDragScroll";
import {
  Button,
  ChartPanel,
  DataToolbar,
  EmptyState,
  Pagination,
  ProgressBar,
} from "@/shared/components/ui";
import { useAllClassesGradebook } from "../hooks/useGradebook";
import {
  ALL_CLASSES,
  allClassesMetrics,
  allClassesRows,
  applyRowQuery,
} from "../utils/allClassesGradebook";
import {
  DEFAULT_LIST_STATE,
  gradebookFilterFields,
  nextListState,
  type GradebookListState,
} from "../utils/gradebookFilters";
import { GradebookSummaryCells, GradebookSummaryHeads } from "./GradebookSummaryCells";
import styles from "./ClassGradebookView.module.css";

const PAGE_SIZE = 25;

export interface AllClassesGradebookViewProps {
  classes: { id: string; code: string; name: string }[];
  /** The class list is still loading. */
  classesPending?: boolean;
  /** "Tất cả lớp" first, then every class. */
  classOptions: SelectOption[];
  /** A class id, or ALL_CLASSES. */
  onClassChange: (value: string) => void;
  renderHead: (bar: { title: string; context?: string }) => ReactNode;
}

/**
 * Sổ điểm of every class of the teacher: a chart with one bar per class and one table of all
 * students (no assignment columns, as assignments differ by class). Each class gradebook is
 * loaded in full and in parallel; the figures cover the classes loaded so far.
 */
export function AllClassesGradebookView({
  classes,
  classesPending = false,
  classOptions,
  onClassChange,
  renderHead,
}: AllClassesGradebookViewProps) {
  const [search, setSearch] = useState("");
  const [list, setList] = useState<GradebookListState>(DEFAULT_LIST_STATE);
  const [page, setPage] = useState(1);
  const navigate = useNavigate();
  const dragScroll = useDragScroll<HTMLDivElement>();

  const { boards, pending, failed, refetchFailed } = useAllClassesGradebook(
    classes.map((item) => item.id),
  );
  const failedCodes = classes.filter((item) => failed.includes(item.id)).map((item) => item.code);

  const metrics = useMemo(
    () => allClassesMetrics(boards, classes.length),
    [boards, classes.length],
  );
  const rows = useMemo(
    () => applyRowQuery(allClassesRows(boards), { search, ...list }),
    [boards, search, list],
  );
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const current = Math.min(page, pages);
  const shown = rows.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);
  const openClass = (classId: string) => navigate(`/teacher/classes/${classId}/gradebook`);
  const handleSearch = (value: string) => {
    setSearch(value);
    setPage(1);
  };
  const handleListChange = (next: GradebookListState) => {
    setList(next);
    setPage(1);
  };

  const head = renderHead({
    title: "Sổ điểm",
    context: classesPending ? undefined : `Tất cả lớp · ${classes.length} lớp`,
  });

  if (classesPending) {
    return (
      <SpacePage wide head={head}>
        <div className={styles.tableCard}>
          <div className={styles.loadingBox}>Đang tải danh sách lớp...</div>
        </div>
      </SpacePage>
    );
  }

  if (classes.length === 0) {
    return (
      <SpacePage wide head={head}>
        <EmptyState
          title="Chưa có lớp nào"
          description="Khi bạn được phân công lớp, sổ điểm của các lớp sẽ hiện tại đây."
        />
      </SpacePage>
    );
  }

  const classSelect = (
    <Select
      aria-label="Lớp"
      value={ALL_CLASSES}
      options={classOptions}
      onChange={(value) => value && value !== ALL_CLASSES && onClassChange(value)}
    />
  );

  return (
    <SpacePage wide head={head}>
      <div className={styles.container} data-page="">
        <ChartPanel
          title="Biểu đồ các lớp"
          storageKey="teacher.gradebook.all"
          metrics={metrics}
          controls={classSelect}
          emptyTitle={pending > 0 ? "Đang tải sổ điểm các lớp…" : "Chưa có dữ liệu để vẽ"}
          emptyDescription={pending > 0 ? undefined : "Số liệu sẽ hiện khi các lớp có bài nộp."}
        />

        {pending > 0 && (
          <div className={styles.loadingLine} role="status">
            <span>
              Đang tải sổ điểm {classes.length - pending}/{classes.length} lớp…
            </span>
            <ProgressBar
              size="xs"
              value={classes.length - pending}
              max={classes.length}
              label="Tiến độ tải sổ điểm"
            />
          </div>
        )}

        {failedCodes.length > 0 && (
          <div className={styles.bannerError} role="alert">
            <span>
              Không tải được sổ điểm của {failedCodes.join(", ")}. Số liệu chưa tính các lớp này.
            </span>
            <Button size="sm" icon={<RefreshCw size={14} />} onClick={refetchFailed}>
              Thử lại
            </Button>
          </div>
        )}

        <DataToolbar
          className={styles.toolbar}
          search={search}
          onSearch={handleSearch}
          placeholder="Tìm tên hoặc email học viên"
          filterButton
          filters={gradebookFilterFields(list, { value: ALL_CLASSES, options: classOptions })}
          onFilterChange={(key, value) => {
            if (key !== "class") handleListChange(nextListState(list, key, value));
            else if (value && value !== ALL_CLASSES) onClassChange(value);
          }}
          onClearFilters={() => handleListChange(DEFAULT_LIST_STATE)}
        />

        {boards.length > 0 && rows.length === 0 ? (
          <EmptyState
            size="md"
            title="Không tìm thấy học viên phù hợp"
            description="Thử thay đổi từ khóa tìm kiếm hoặc xóa bộ lọc đang áp dụng."
          />
        ) : (
          <div className={styles.tableCard}>
            <div className={styles.tableScroll} {...dragScroll}>
              <table className={styles.table} data-compact="">
                <thead>
                  <tr>
                    <th className={styles.stickyCol}>Học viên</th>
                    <th>Lớp</th>
                    <GradebookSummaryHeads />
                  </tr>
                </thead>
                <tbody>
                  {shown.map((row) => (
                    <tr
                      key={`${row.classId}:${row.studentId}`}
                      className={styles.clickableRow}
                      onClick={() => openClass(row.classId)}
                    >
                      <td className={styles.stickyCol}>
                        <button
                          type="button"
                          className={styles.studentBtn}
                          aria-label={`${row.name}: mở sổ điểm lớp ${row.classCode}`}
                          onClick={(event) => {
                            event.stopPropagation();
                            openClass(row.classId);
                          }}
                        >
                          <strong>{row.name}</strong>
                          <span>{row.email}</span>
                        </button>
                      </td>
                      <td>
                        <button
                          type="button"
                          className={styles.classBtn}
                          title={`Mở sổ điểm ${row.classCode} · ${row.className}`}
                          onClick={(event) => {
                            event.stopPropagation();
                            openClass(row.classId);
                          }}
                        >
                          <strong>{row.classCode}</strong>
                          <span>{row.className}</span>
                        </button>
                      </td>
                      <GradebookSummaryCells row={row} />
                    </tr>
                  ))}
                  {shown.length === 0 && (
                    <tr>
                      <td colSpan={6} className={styles.loadingBox}>
                        Đang tổng hợp sổ điểm các lớp...
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            {rows.length > 0 && (
              <div className={styles.footerBar}>
                <Pagination
                  page={current}
                  pages={pages}
                  total={rows.length}
                  pageSize={PAGE_SIZE}
                  onChange={setPage}
                />
              </div>
            )}
          </div>
        )}
      </div>
    </SpacePage>
  );
}
