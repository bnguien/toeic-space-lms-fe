import { useState } from "react";
import { ArrowLeft } from "lucide-react";
import { Link, Navigate, useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  StudentAssignmentDetail,
  assignmentKindLabels,
  availabilityLabels,
  formatDueAt,
  useMyAssignments,
} from "@/modules/assignments";
import { ClassroomMaterials, ClassroomPosts } from "@/modules/classroom";
import { ClassLearningRoom } from "@/modules/teacher";
import { BarTabs, BarTitle, SpaceGrid, spaceStyles } from "@/shared/components/Space";
import { Badge, Button, EmptyState, Segmented, type Tone } from "@/shared/components/ui";
import { isPast } from "@/shared/utils/datetime";
import { titleParts } from "@/shared/utils/titleParts";
import { useMyClasses } from "../hooks/useStudentSpace";
import { StudentSpaceShell } from "./StudentSpaceShell";
import { StudentResultsTab } from "../components/StudentResultsTab";
import { StatsView } from "../components/space/StatsView";
import styles from "./StudentClassSpacePage.module.css";

type ClassTab = "learn" | "posts" | "materials" | "assignments";

const CLASS_TABS: { value: ClassTab; label: string }[] = [
  { value: "learn", label: "Vào học" },
  { value: "posts", label: "Bài đăng" },
  { value: "materials", label: "Tài liệu" },
  { value: "assignments", label: "Bài tập" },
];

/** Each enrolled class owns its tabs and addressable assignment pages. */
export function StudentClassSpacePage() {
  const { id = "", assignmentId } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const classes = useMyClasses();
  const assignments = useMyAssignments(id);
  const [filter, setFilter] = useState("all");
  const current = classes.data?.items.find((item) => item.id === id);
  const requestedTab = params.get("tab");
  const tab = assignmentId
    ? "assignments"
    : params.has("session") || requestedTab === "calendar"
      ? "learn"
      : (requestedTab ?? "posts");
  const legacyAssignment = params.get("assignmentId") ?? params.get("assignment");
  const base = `/my-classes/${id}`;
  const selected = assignments.data?.find((item) => item.id === assignmentId);
  // Work still to do first (soonest deadline on top), submitted work last.
  const dueTime = (dueAt: string | null) => (dueAt ? Date.parse(dueAt) : Number.MAX_SAFE_INTEGER);
  const items = (assignments.data ?? [])
    .filter((item) =>
      filter === "submitted" ? item.hasSubmitted : filter === "todo" ? !item.hasSubmitted : true,
    )
    .sort(
      (left, right) =>
        Number(left.hasSubmitted) - Number(right.hasSubmitted) ||
        dueTime(left.dueAt) - dueTime(right.dueAt),
    );

  if (legacyAssignment) return <Navigate replace to={`${base}/assignments/${legacyAssignment}`} />;

  const status = (message: string, retry?: () => void) => (
    <EmptyState
      size="sm"
      title={message}
      action={
        retry && (
          <Button variant="secondary" onClick={retry}>
            Thử lại
          </Button>
        )
      }
    />
  );

  const assignmentRow = (item: NonNullable<typeof assignments.data>[number]) => {
    const overdue = !item.hasSubmitted && isPast(item.dueAt);
    const tone: Tone = item.hasSubmitted ? "green" : overdue ? "red" : "blue";
    const label = item.hasSubmitted
      ? "Đã nộp"
      : overdue
        ? "Quá hạn"
        : availabilityLabels[item.availability];
    const { title, facts } = titleParts(item.title);
    return (
      <li key={item.id}>
        <Link
          to={`${base}/assignments/${item.id}`}
          className={spaceStyles.row}
          data-tone={item.hasSubmitted ? "green" : overdue ? "pink" : undefined}
        >
          <span>
            <strong>{title}</strong>
            <small>
              {[assignmentKindLabels[item.kind], ...facts, formatDueAt(item.dueAt)].join(" · ")}
            </small>
          </span>
          <Badge tone={tone} dot>
            {label}
          </Badge>
        </Link>
      </li>
    );
  };

  const body = classes.isPending ? (
    status("Đang tải lớp học…")
  ) : classes.isError ? (
    status("Không tải được lớp học.", () => void classes.refetch())
  ) : !current ? (
    status("Lớp này không có trong danh sách lớp của bạn.")
  ) : assignmentId ? (
    assignments.isPending ? (
      status("Đang tải bài tập…")
    ) : assignments.isError ? (
      status("Không tải được bài tập.", () => void assignments.refetch())
    ) : selected ? (
      <StudentAssignmentDetail
        key={selected.id}
        assignment={selected}
        className={current.name}
        onClose={() => navigate(`${base}?tab=assignments`)}
      />
    ) : (
      <EmptyState
        size="sm"
        title="Bài tập không tồn tại hoặc chưa được công bố."
        action={<Link to={`${base}?tab=assignments`}>Về danh sách bài tập</Link>}
      />
    )
  ) : tab === "learn" ? (
    <ClassLearningRoom key={id} classId={id} role="student" />
  ) : tab === "materials" ? (
    <ClassroomMaterials key={id} classId={id} canManage={false} bare />
  ) : tab === "assignments" ? (
    <div className={styles.content}>
      <div className={spaceStyles.toolbar}>
        <Segmented
          label="Lọc bài tập"
          size="sm"
          variant="subtle"
          options={[
            { value: "all", label: "Tất cả" },
            { value: "todo", label: "Chưa nộp" },
            { value: "submitted", label: "Đã nộp" },
          ]}
          value={filter}
          onChange={setFilter}
        />
        <span className={spaceStyles.toolbarCount}>
          <b>{assignments.data?.length ?? 0}</b> bài tập
        </span>
      </div>
      {assignments.isPending ? (
        status("Đang tải bài tập…")
      ) : assignments.isError ? (
        status("Không tải được bài tập.", () => void assignments.refetch())
      ) : !items.length ? (
        status(filter === "all" ? "Lớp chưa có bài tập." : "Không có bài tập trong mục này.")
      ) : (
        <ul className={spaceStyles.rows}>{items.map(assignmentRow)}</ul>
      )}
    </div>
  ) : tab === "results" || tab === "grades" ? (
    <StudentResultsTab classId={id} />
  ) : (
    <ClassroomPosts classId={id} space="student" />
  );

  if (tab === "stats") {
    return (
      <StudentSpaceShell classId={id}>
        <StatsView classId={id} />
      </StudentSpaceShell>
    );
  }

  const barTab: ClassTab | undefined = CLASS_TABS.some((item) => item.value === tab)
    ? (tab as ClassTab)
    : undefined;

  return (
    <StudentSpaceShell classId={id}>
      <SpaceGrid
        head={
          <>
            <BarTitle
              title={current?.name ?? "Lớp học"}
              context={current ? `GV ${current.teacherName || "chưa phân công"}` : undefined}
              back={{
                label: "Về danh sách lớp",
                to: tab === "materials" ? "/my-classes?tab=materials" : "/my-classes?tab=classes",
              }}
            />
            <BarTabs
              label="Không gian lớp học"
              value={barTab ?? ("" as ClassTab)}
              tabs={CLASS_TABS.map((item) => ({ ...item, to: `${base}?tab=${item.value}` }))}
            />
          </>
        }
        left={
          <div className={spaceStyles.leftBody}>
            <Link className={styles.back} to="/my-classes?tab=classes">
              <ArrowLeft size={16} /> Tất cả lớp học
            </Link>
            <h2 className={spaceStyles.groupTitle}>
              Lớp của tôi <span>{classes.data?.items.length ?? 0}</span>
            </h2>
            <ul className={spaceStyles.rows} aria-label="Lớp học của tôi">
              {(classes.data?.items ?? []).map((item) => (
                <li key={item.id}>
                  <Link
                    to={`/my-classes/${item.id}`}
                    className={spaceStyles.row}
                    aria-current={item.id === id ? "page" : undefined}
                    data-tone={item.status === "Active" ? undefined : "muted"}
                  >
                    <span>
                      <strong>{item.name}</strong>
                      <small>
                        {[item.code, item.teacherName].filter(Boolean).join(" · ") || "—"}
                      </small>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        }
        body={body}
      />
    </StudentSpaceShell>
  );
}
