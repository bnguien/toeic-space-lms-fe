import { useMemo, useState } from "react";
import { ArrowLeft, BarChart3, Download, RefreshCw } from "lucide-react";
import { useNavigate, useParams } from "react-router-dom";
import classMascot from "@/assets/mascot/oy2-teamwork.png";
import {
  ClassGradebookView,
  classStatusLabels,
  formatPercent,
  gradebookErrorMessage,
  triggerBlobDownload,
  type GradebookClassStatus,
  type GradebookSortDir,
} from "@/modules/teacher";
import {
  gradebookReportsApi,
  type ClassReportRow,
  type ClassReportSort,
} from "../api/gradebook-reports.api";
import {
  AdminPage,
  Badge,
  Button,
  ButtonLink,
  DataTable,
  DataToolbar,
  ListHero,
  useListParams,
  type Column,
  type FilterField,
  type ToolbarAction,
} from "../components/ui";
import { useClassReports } from "../hooks/useClassReports";
import styles from "./ClassReportsPage.module.css";

const PAGE_SIZE = 25;

const statusOptions: { value: string; label: string }[] = [
  { value: "", label: "Tất cả trạng thái" },
  { value: "Active", label: "Đang hoạt động" },
  { value: "Draft", label: "Bản nháp" },
  { value: "Completed", label: "Đã hoàn thành" },
  { value: "Archived", label: "Đã lưu trữ" },
];

const sortOptions: { value: string; label: string }[] = [
  { value: "name", label: "Tên lớp" },
  { value: "code", label: "Mã lớp" },
  { value: "students", label: "Sĩ số" },
  { value: "average", label: "Điểm trung bình" },
  { value: "completion", label: "Tỷ lệ hoàn thành" },
  { value: "attendance", label: "Chuyên cần" },
  { value: "overdue", label: "Số bài quá hạn" },
];

const dirOptions: { value: string; label: string }[] = [
  { value: "asc", label: "Tăng dần" },
  { value: "desc", label: "Giảm dần" },
];

const statusTone: Record<GradebookClassStatus, "green" | "blue" | "pearl" | "neutral" | "rose"> = {
  Active: "green",
  Draft: "neutral",
  Completed: "blue",
  Archived: "pearl",
  Deleted: "rose",
};

export function ClassReportsPage() {
  const { classId } = useParams<{ classId?: string }>();
  const navigate = useNavigate();
  const list = useListParams();
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  const search = list.get("q");
  const status = list.get("status") as GradebookClassStatus | "";
  const sort = (list.get("sort") || "name") as ClassReportSort;
  const dir = (list.get("dir") === "desc" ? "desc" : "asc") as GradebookSortDir;
  const page = list.page;

  const queryParams = { search, status, sort, dir, page, pageSize: PAGE_SIZE };
  const reports = useClassReports(queryParams, !classId);

  const rows = useMemo(() => reports.data?.rows ?? [], [reports.data?.rows]);
  const total = reports.data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const averageAcrossVisible = useMemo(() => {
    const scored = rows.map((r) => r.averagePercent).filter((v): v is number => v != null);
    if (scored.length === 0) return undefined;
    const avg = scored.reduce((sum, v) => sum + v, 0) / scored.length;
    return formatPercent(Math.round(avg * 10) / 10);
  }, [rows]);

  const overdueTotal = useMemo(
    () => (reports.isPending ? undefined : rows.reduce((sum, r) => sum + r.overdueCount, 0)),
    [reports.isPending, rows],
  );

  const handleExport = async () => {
    setExportError(null);
    setExporting(true);
    try {
      const blob = await gradebookReportsApi.exportExcel({ search, status, sort, dir });
      triggerBlobDownload(blob, "bao-cao-lop.xlsx");
    } catch (error) {
      setExportError(gradebookErrorMessage(error).detail);
    } finally {
      setExporting(false);
    }
  };

  if (classId) {
    return (
      <AdminPage
        theme="blue"
        hero={
          <ListHero
            eyebrow="Quản trị đào tạo / Báo cáo học tập"
            icon={<BarChart3 size={14} />}
            title="Sổ điểm"
            highlight="chi tiết lớp"
            description="Xem bảng điểm, tỷ lệ hoàn thành bài tập và chuyên cần từng học viên của lớp."
            mascot={classMascot}
            actions={
              <ButtonLink to="/admin/classes/reports" icon={<ArrowLeft size={15} />}>
                Quay lại báo cáo
              </ButtonLink>
            }
          />
        }
      >
        <ClassGradebookView
          classId={classId}
          readOnly
          backTo="/admin/classes/reports"
          backLabel="Quay lại báo cáo"
        />
      </AdminPage>
    );
  }

  const columns: Column<ClassReportRow>[] = [
    {
      key: "class",
      header: "Lớp học",
      locked: true,
      render: (row) => (
        <div className={styles.classCell}>
          <span className={styles.codePill}>{row.code}</span>
          <span className={styles.className}>{row.name}</span>
        </div>
      ),
    },
    {
      key: "status",
      header: "Trạng thái",
      nowrap: true,
      render: (row) => (
        <Badge tone={statusTone[row.status]} dot>
          {classStatusLabels[row.status]}
        </Badge>
      ),
    },
    {
      key: "teacher",
      header: "Giáo viên",
      render: (row) => row.teacherName || "Chưa phân công",
    },
    {
      key: "students",
      header: "Sĩ số",
      align: "right",
      nowrap: true,
      render: (row) => row.studentCount.toLocaleString("vi-VN"),
    },
    {
      key: "assignments",
      header: "Bài giao",
      align: "right",
      nowrap: true,
      defaultHidden: true,
      render: (row) => row.assignmentCount.toLocaleString("vi-VN"),
    },
    {
      key: "average",
      header: "Điểm TB",
      align: "right",
      nowrap: true,
      render: (row) => <strong>{formatPercent(row.averagePercent)}</strong>,
    },
    {
      key: "completion",
      header: "Hoàn thành",
      align: "right",
      nowrap: true,
      render: (row) => formatPercent(row.completionRate),
    },
    {
      key: "overdue",
      header: "Quá hạn",
      align: "right",
      nowrap: true,
      render: (row) =>
        row.overdueCount > 0 ? <Badge tone="rose">{row.overdueCount}</Badge> : <span>0</span>,
    },
    {
      key: "attendance",
      header: "Chuyên cần",
      align: "right",
      nowrap: true,
      render: (row) => (
        <Badge
          tone={
            row.attendanceRate == null ? "neutral" : row.attendanceRate < 80 ? "rose" : "green"
          }
        >
          {formatPercent(row.attendanceRate)}
        </Badge>
      ),
    },
  ];

  const filters: FilterField[] = [
    { key: "status", label: "Trạng thái lớp", value: status, options: statusOptions },
    { key: "sort", label: "Sắp xếp theo", value: sort, options: sortOptions },
    { key: "dir", label: "Thứ tự", value: dir, options: dirOptions },
  ];

  const actions: ToolbarAction[] = [
    {
      key: "export",
      label: exporting ? "Đang xuất Excel..." : "Xuất Excel (.xlsx)",
      icon: <Download size={15} />,
      onSelect: () => void handleExport(),
      disabled: exporting,
    },
    {
      key: "refresh",
      label: "Làm mới",
      icon: <RefreshCw size={15} />,
      onSelect: () => void reports.refetch(),
      disabled: reports.isFetching,
    },
  ];

  const errorText = reports.isError ? gradebookErrorMessage(reports.error).detail : undefined;

  return (
    <AdminPage
      theme="blue"
      hero={
        <ListHero
          eyebrow="Quản trị đào tạo / Lớp học"
          icon={<BarChart3 size={14} />}
          title="Báo cáo"
          highlight="kết quả lớp"
          description="Tổng hợp điểm trung bình, tỷ lệ hoàn thành bài tập, số bài quá hạn và chuyên cần của từng lớp tại trung tâm."
          mascot={classMascot}
          actions={
            <>
              <Button
                variant="primary"
                icon={<Download size={15} />}
                onClick={() => void handleExport()}
                disabled={exporting}
              >
                {exporting ? "Đang xuất..." : "Xuất Excel"}
              </Button>
              <ButtonLink to="/admin/classes/list">Danh sách lớp</ButtonLink>
            </>
          }
          items={[
            {
              key: "total",
              label: "Số lớp phù hợp",
              value: reports.isPending ? undefined : total,
            },
            {
              key: "avg",
              label: "TB điểm trang này",
              value: reports.isPending ? undefined : (averageAcrossVisible ?? "—"),
            },
            {
              key: "overdue",
              label: "Quá hạn trang này",
              value: overdueTotal,
            },
          ]}
        />
      }
    >
      <DataToolbar
        search={search}
        onSearch={(value) => list.set("q", value)}
        placeholder="Tìm mã lớp hoặc tên lớp..."
        filters={filters}
        onFilterChange={(key, value) => list.set(key, value)}
        onClearFilters={() => list.clear()}
        actions={actions}
      />

      {exportError && (
        <div className={styles.exportError} role="alert">
          <span>{exportError}</span>
          <Button size="sm" onClick={() => setExportError(null)}>
            Đóng
          </Button>
        </div>
      )}

      <DataTable
        id="admin-class-reports"
        label="Báo cáo kết quả học tập theo lớp"
        columns={columns}
        rows={reports.data?.rows}
        getRowId={(row) => row.classId}
        onRowClick={(row) => navigate(`/admin/classes/reports/${row.classId}`)}
        loading={reports.isPending}
        fetching={reports.isFetching}
        error={errorText}
        onRetry={() => void reports.refetch()}
        emptyTitle="Chưa có dữ liệu báo cáo lớp"
        emptyDescription="Thử thay đổi bộ lọc trạng thái hoặc từ khóa tìm kiếm."
        pagination={{
          page,
          pages: totalPages,
          total,
          pageSize: PAGE_SIZE,
          onChange: (nextPage) => list.set("page", String(nextPage)),
        }}
      />
    </AdminPage>
  );
}
