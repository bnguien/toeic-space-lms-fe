import { useMemo, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { DatePicker } from "@/shared/components/DatePicker";
import { Select } from "@/shared/components/Select";
import { Badge, Button, DataTable, type Column, type Tone } from "@/shared/components/ui";
import { isPast, sessionText } from "@/shared/utils/datetime";
import {
  sessionsApi,
  classErrorMessage,
  type SessionStatus,
  type SessionView,
} from "@/modules/admin";
import styles from "./ClassSessionList.module.css";

const labels: Record<SessionStatus, string> = {
  Scheduled: "Đã lên lịch",
  Completed: "Đã hoàn thành",
  Cancelled: "Đã hủy",
};
const tones: Record<SessionStatus, Tone> = {
  Scheduled: "blue",
  Completed: "green",
  Cancelled: "neutral",
};

const sessionTypeLabel = (session: SessionView) =>
  session.sessionType === "Makeup" ? "Học bù" : "Chính khóa";

const placeText = (session: SessionView) =>
  (session.mode === "Online"
    ? "Trực tuyến"
    : `Trực tiếp · ${session.roomName ?? "Phòng mặc định"}`) +
  (session.centerName ? ` · ${session.centerName}` : "");

const PAGE_SIZE = 20;

export function ClassSessionList({
  classId,
  audience,
  teacherId,
  teacherName,
  renderActions,
  onSelect,
  selectedId,
  searchable = false,
  toolbarAction,
}: {
  classId?: string;
  audience: "teacher" | "student";
  teacherId?: string | null;
  teacherName?: string | null;
  renderActions?: (session: SessionView) => ReactNode;
  onSelect?: (session: SessionView) => void;
  selectedId?: string | null;
  searchable?: boolean;
  toolbarAction?: ReactNode;
}) {
  const [from, setFrom] = useState(() => {
    const date = new Date();
    date.setMonth(date.getMonth() - 1);
    return date.toISOString().slice(0, 10);
  });
  const [to, setTo] = useState(() => {
    const date = new Date();
    date.setMonth(date.getMonth() + 3);
    return date.toISOString().slice(0, 10);
  });
  const [status, setStatus] = useState<SessionStatus | "">("");
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState("");
  const fromIso = from ? new Date(`${from}T00:00:00`).toISOString() : "";
  const toIso = to ? new Date(`${to}T23:59:59`).toISOString() : "";
  const validRange = Boolean(
    fromIso &&
    toIso &&
    fromIso < toIso &&
    Date.parse(toIso) - Date.parse(fromIso) <= 366 * 86_400_000,
  );
  const sessions = useQuery({
    queryKey: [audience, "class-sessions", classId ?? "all", from, to, status, page],
    queryFn: ({ signal }) =>
      sessionsApi.list(
        {
          classId: classId ?? "",
          from: fromIso,
          to: toIso,
          status: status || undefined,
          page,
          pageSize: PAGE_SIZE,
        },
        signal,
      ),
    enabled: validRange,
    retry: false,
  });
  const teacherLabel = (session: SessionView) =>
    teacherId && session.teacherId === teacherId && teacherName
      ? teacherName
      : "Giáo viên được phân công";
  const items = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return [...(sessions.data?.items ?? [])]
      .filter((session) =>
        needle
          ? `${session.title} ${session.roomName ?? ""} ${session.centerName ?? ""} ${session.mode}`
              .toLowerCase()
              .includes(needle)
          : true,
      )
      .sort((left, right) => {
        // Upcoming first (soonest on top), then the past ones, most recent first.
        const leftPast = isPast(left.endAt);
        const rightPast = isPast(right.endAt);
        if (leftPast !== rightPast) return leftPast ? 1 : -1;
        const diff = Date.parse(left.startAt) - Date.parse(right.startAt);
        return leftPast ? -diff : diff;
      });
  }, [query, sessions.data?.items]);
  const firstPast = items.findIndex((session) => isPast(session.endAt));

  const columns: Column<SessionView>[] = [
    {
      key: "title",
      header: "Buổi học",
      locked: true,
      render: (session) => (
        <span className={styles.titleCell}>
          <strong title={session.title}>{session.title}</strong>
          <small>{sessionTypeLabel(session)}</small>
        </span>
      ),
    },
    {
      key: "time",
      header: "Thời gian",
      nowrap: true,
      render: (session) => sessionText(session.startAt, session.endAt),
    },
    ...(audience === "student"
      ? [
          {
            key: "teacher",
            header: "Giáo viên",
            render: (session: SessionView) => teacherLabel(session),
          },
        ]
      : []),
    { key: "place", header: "Hình thức / Phòng", render: placeText },
    {
      key: "status",
      header: "Trạng thái",
      nowrap: true,
      render: (session) => (
        <Badge tone={tones[session.status]} dot>
          {labels[session.status]}
        </Badge>
      ),
    },
    {
      key: "actions",
      header: "Thao tác",
      align: "right",
      locked: true,
      render: (session) => (
        <span className={styles.actions}>
          <Button
            size="sm"
            variant="secondary"
            aria-label={`Xem chi tiết ${session.title}`}
            onClick={(event) => {
              event.stopPropagation();
              onSelect?.(session);
            }}
          >
            Chi tiết
          </Button>
          {renderActions?.(session)}
        </span>
      ),
    },
  ];

  return (
    <section className={styles.section}>
      <div className={styles.filters}>
        <div className={styles.dateRange} role="group" aria-label="Khoảng ngày">
          <label className={styles.dateField}>
            <span className={styles.rangeLabel}>Từ</span>
            <DatePicker
              className={styles.datePicker}
              value={from}
              onChange={(value) => {
                setFrom(value);
                setPage(1);
              }}
            />
          </label>
          <label className={styles.dateField}>
            <span className={styles.rangeLabel}>Đến</span>
            <DatePicker
              className={styles.datePicker}
              value={to}
              onChange={(value) => {
                setTo(value);
                setPage(1);
              }}
            />
          </label>
        </div>
        <Select
          className={styles.statusPicker}
          value={status}
          aria-label="Lọc trạng thái buổi học"
          options={[
            { value: "", label: "Tất cả trạng thái" },
            ...Object.entries(labels).map(([value, label]) => ({ value, label })),
          ]}
          onChange={(value) => {
            setStatus(value as SessionStatus | "");
            setPage(1);
          }}
        />
        {searchable && (
          <label className={styles.searchField}>
            <Search size={16} aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Tìm buổi học"
              aria-label="Tìm buổi học"
            />
          </label>
        )}
        {toolbarAction && <div className={styles.toolbarAction}>{toolbarAction}</div>}
      </div>
      {!validRange ? (
        <p role="alert" className={styles.note}>
          Chọn khoảng ngày hợp lệ (tối đa 366 ngày).
        </p>
      ) : (
        <DataTable
          id={`class-sessions-${audience}`}
          label="Buổi học"
          columns={columns}
          rows={sessions.data ? items : undefined}
          getRowId={(session) => session.id}
          onRowClick={onSelect}
          activeRowId={selectedId}
          loading={sessions.isPending}
          fetching={sessions.isFetching}
          error={sessions.isError ? classErrorMessage(sessions.error) : undefined}
          onRetry={() => void sessions.refetch()}
          emptyTitle="Không có buổi học nào trong khoảng ngày này"
          emptyDescription="Đổi khoảng ngày hoặc bỏ lọc trạng thái."
          summary={
            <span>
              <b>{items.length}</b> buổi · sắp tới lên đầu
            </span>
          }
          rowDivider={(_, index) => (index === firstPast && index > 0 ? "Đã qua" : null)}
          pagination={
            sessions.data && sessions.data.totalCount > PAGE_SIZE
              ? {
                  page,
                  pages: Math.ceil(sessions.data.totalCount / PAGE_SIZE),
                  total: sessions.data.totalCount,
                  pageSize: PAGE_SIZE,
                  onChange: setPage,
                }
              : undefined
          }
        />
      )}
    </section>
  );
}
