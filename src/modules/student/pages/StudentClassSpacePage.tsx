import { useState } from "react";
import {
  ArrowLeft,
  ChevronRight,
  ClipboardList,
  FolderOpen,
  GraduationCap,
  MessageSquare,
  Video,
} from "lucide-react";
import { Link, NavLink, Navigate, useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  StudentAssignmentDetail,
  assignmentKindLabels,
  availabilityLabels,
  formatDueAt,
  useMyAssignments,
} from "@/modules/assignments";
import { ClassroomMaterials } from "@/modules/classroom";
import { ClassLearningRoom } from "@/modules/teacher";
import { Segmented } from "@/shared/components/ui";
import { useMyClasses } from "../hooks/useStudentSpace";
import { StudentSpaceShell } from "./StudentSpaceShell";
import { StudentResultsTab } from "../components/StudentResultsTab";
import { StatsView } from "../components/space/StatsView";
import styles from "./StudentClassSpacePage.module.css";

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
  const items = (assignments.data ?? []).filter((item) =>
    filter === "submitted" ? item.hasSubmitted : filter === "todo" ? !item.hasSubmitted : true,
  );

  if (legacyAssignment) return <Navigate replace to={`${base}/assignments/${legacyAssignment}`} />;

  return (
    <StudentSpaceShell classId={id}>
      <div className={styles.workspace}>
        <aside className={styles.sidebar}>
          <Link
            className={styles.back}
            to={tab === "materials" ? "/my-classes?tab=materials" : "/my-classes?tab=classes"}
            aria-label="Về danh sách lớp"
          >
            <ArrowLeft size={16} /> Tất cả lớp học
          </Link>
          <div className={styles.classIcon}>
            <GraduationCap size={34} />
          </div>
          <h2>{current?.name ?? "Không gian lớp học"}</h2>
          {current?.code && <p className={styles.muted}>{current.code}</p>}
          <nav aria-label="Lớp học của tôi" className={styles.classList}>
            {(classes.data?.items ?? []).map((item) => (
              <NavLink
                key={item.id}
                to={`/my-classes/${item.id}`}
                className={item.id === id ? styles.selectedClass : undefined}
              >
                <GraduationCap size={17} /> <span>{item.name}</span>
              </NavLink>
            ))}
          </nav>
        </aside>
        <div className={styles.main}>
          <header className={styles.header}>
            <div className={styles.heading}>
              <GraduationCap size={24} />
              <div>
                <h1>{current?.name ?? "Lớp học"}</h1>
                {current && (
                  <p className={styles.teacherName}>
                    Giáo viên: {current.teacherName || "Chưa phân công"}
                  </p>
                )}
              </div>
            </div>
            <nav className={styles.tabs} aria-label="Không gian lớp học">
              {(
                [
                  ["learn", "Vào học", Video],
                  ["posts", "Bài đăng", MessageSquare],
                  ["materials", "Tài liệu", FolderOpen],
                  ["assignments", "Bài tập", ClipboardList],
                ] as const
              ).map(([value, label, Icon]) => (
                <Link
                  key={value}
                  to={`${base}?tab=${value}`}
                  className={tab === value ? styles.activeTab : undefined}
                  aria-current={tab === value ? "page" : undefined}
                >
                  <Icon size={17} />
                  {label}
                </Link>
              ))}
            </nav>
          </header>
          {classes.isPending ? (
            <p className={styles.status}>Đang tải lớp học…</p>
          ) : classes.isError ? (
            <p className={styles.status} role="alert">
              Không tải được lớp học.
            </p>
          ) : !current ? (
            <p className={styles.status} role="alert">
              Lớp này không có trong danh sách lớp của bạn.
            </p>
          ) : assignmentId ? (
            assignments.isPending ? (
              <p className={styles.status}>Đang tải bài tập…</p>
            ) : assignments.isError ? (
              <p className={styles.status} role="alert">
                Không tải được bài tập.{" "}
                <button onClick={() => void assignments.refetch()}>Thử lại</button>
              </p>
            ) : selected ? (
              <StudentAssignmentDetail
                key={selected.id}
                assignment={selected}
                className={current.name}
                onClose={() => navigate(`${base}?tab=assignments`)}
              />
            ) : (
              <div className={styles.status}>
                <p>Bài tập không tồn tại hoặc chưa được công bố.</p>
                <Link to={`${base}?tab=assignments`}>Về danh sách bài tập</Link>
              </div>
            )
          ) : tab === "learn" ? (
            <div className={styles.content}>
              <ClassLearningRoom key={id} classId={id} role="student" />
            </div>
          ) : tab === "materials" ? (
            <div className={styles.content}>
              <ClassroomMaterials key={id} classId={id} canManage={false} bare />
            </div>
          ) : tab === "assignments" ? (
            <main className={styles.content}>
              <div className={styles.listHead}>
                <Segmented
                  label="Lọc bài tập"
                  className={styles.filters}
                  options={[
                    { value: "all", label: "Tất cả" },
                    { value: "todo", label: "Chưa nộp" },
                    { value: "submitted", label: "Đã nộp" },
                  ]}
                  value={filter}
                  onChange={setFilter}
                />
                <span>{assignments.data?.length ?? 0} bài tập</span>
              </div>
              {assignments.isPending ? (
                <p className={styles.status}>Đang tải bài tập…</p>
              ) : assignments.isError ? (
                <p role="alert">
                  Không tải được bài tập.{" "}
                  <button onClick={() => void assignments.refetch()}>Thử lại</button>
                </p>
              ) : !items.length ? (
                <p className={styles.status}>Chưa có bài tập trong mục này.</p>
              ) : (
                <ul className={styles.assignments}>
                  {items.map((item) => (
                    <li key={item.id}>
                      <Link to={`${base}/assignments/${item.id}`} className={styles.assignment}>
                        <span className={styles.assignmentIcon}>
                          <ClipboardList size={23} />
                        </span>
                        <span className={styles.assignmentInfo}>
                          <strong>{item.title}</strong>
                          <small>
                            {assignmentKindLabels[item.kind]} · {formatDueAt(item.dueAt)}
                          </small>
                        </span>
                        <span className={styles.assignmentStatus}>
                          {item.hasSubmitted ? "Đã nộp" : availabilityLabels[item.availability]}
                        </span>
                        <ChevronRight size={18} />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </main>
          ) : tab === "results" || tab === "grades" ? (
            <div className={styles.content}>
              <StudentResultsTab classId={id} />
            </div>
          ) : tab === "stats" ? (
            <StatsView classId={id} />
          ) : (
            <main className={styles.placeholder}>
              <span className={styles.classIcon}>
                <MessageSquare size={34} />
              </span>
              <h2>Bài đăng của lớp</h2>
              <p>Nơi chia sẻ thông báo và trao đổi trong lớp học.</p>
              <span className={styles.comingSoon}>Sắp ra mắt</span>
            </main>
          )}
        </div>
      </div>
    </StudentSpaceShell>
  );
}
