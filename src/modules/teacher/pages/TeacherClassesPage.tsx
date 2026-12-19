/**
 * Lớp học: grid of class tiles (name, students, this week's assignments, next session, actions)
 * → a class with two tables, Bài tập and Danh sách học sinh, filtered by the period picked in the right
 * column (this week by default). Clicking a row shows, on the left, who has not done / has done the work.
 * URL: ?class=<id>&view=assignments|students&assignment=<id>&student=<id>.
 */
import { useMemo, useState, type ReactNode } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import {
  ClipboardCheck,
  ClipboardList,
  Eye,
  EyeOff,
  ListChecks,
  MoreVertical,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import { ConfirmDialog, classErrorMessage } from "@/modules/admin";
import {
  AssignmentForm,
  formatDueAt,
  useClassAssignmentActions,
  useClassAssignments,
  type ClassAssignment,
} from "@/modules/assignments";
import { ClassroomMaterials, ClassroomPosts } from "@/modules/classroom";
import {
  BarActions,
  BarTabs,
  BarTitle,
  SpaceGrid,
  dayKey,
  spaceStyles as styles,
} from "@/shared/components/Space";
import { Button, ButtonLink, EmptyState, Menu, type MenuItem } from "@/shared/components/ui";
import { toast } from "@/shared/components/ui/Toast/toast-store";
import { teacherClassesApi } from "../api/teacher-classes.api";
import { ClassCards } from "../components/space/ClassCards";
import { ClassLearningRoom } from "../components/ClassLearningRoom";
import { FileSubmissionManager } from "../components/FileSubmissionManager";
import { ClassInfoForm } from "../components/space/ClassInfoForm";
import { AssignmentQuestionsDrawer } from "../components/questions/AssignmentQuestionsDrawer";
import { AssignmentTable, StudentTable } from "../components/space/ClassTables";
import { DaySessions } from "../components/space/DaySessions";
import { Stat, StatsPanel } from "../components/space/StatsPanel";
import { StudentBoard } from "../components/space/StudentBoard";
import {
  inPeriod,
  periodRange,
  spaceKeys,
  useClassSummaries,
  useGradebook,
  useMonthSessions,
  useWeekWork,
} from "../hooks/useTeacherSpace";
import type { StatsPeriod, TeacherClassSummary } from "../types/teacher-space.types";

export function TeacherClassesPage() {
  const [params, setParams] = useSearchParams();
  const classId = params.get("class");
  const requestedView = params.get("view");
  const view =
    requestedView === "students" ||
    requestedView === "materials" ||
    requestedView === "room" ||
    requestedView === "posts"
      ? requestedView
      : "assignments";
  const assignmentId = params.get("assignment");
  const studentId = params.get("student");
  const update = (next: Record<string, string | null>) => {
    const merged = new URLSearchParams(params);
    for (const [key, value] of Object.entries(next))
      if (value) merged.set(key, value);
      else merged.delete(key);
    setParams(merged, { replace: true });
  };

  const client = useQueryClient();
  const refreshSpace = () => client.invalidateQueries({ queryKey: spaceKeys.all });
  const [period, setPeriod] = useState<StatsPeriod>("week");
  const summaries = useClassSummaries();
  const classList = useMemo(() => summaries.data ?? [], [summaries.data]);
  const current = classList.find((item) => item.classId === classId);
  const weekWork = useWeekWork(classList.map((item) => item.classId));
  const sessions = useMonthSessions(new Date(), null);
  const assignments = useClassAssignments(classId ?? "");
  const gradebook = useGradebook(classId);
  const actions = useClassAssignmentActions(classId ?? "", refreshSpace);
  const canManage = current?.status === "Draft" || current?.status === "Active";

  const [editingClass, setEditingClass] = useState<TeacherClassSummary | null>(null);
  const [pausing, setPausing] = useState<TeacherClassSummary | null>(null);
  const [editing, setEditing] = useState<ClassAssignment | "new" | null>(null);
  const [removing, setRemoving] = useState<ClassAssignment | null>(null);
  const [viewing, setViewing] = useState<ClassAssignment | null>(null);
  const pause = useMutation({
    mutationFn: (item: TeacherClassSummary) =>
      item.status === "Paused"
        ? teacherClassesApi.resume(item.classId)
        : teacherClassesApi.pause(item.classId),
    onSuccess: async (_, item) => {
      setPausing(null);
      await refreshSpace();
      toast.success(item.status === "Paused" ? "Lớp đã hoạt động lại." : "Đã tạm ngưng lớp.");
    },
    onError: (cause) => toast.error(classErrorMessage(cause)),
  });

  const range = periodRange(period);
  const periodAssignments = (assignments.data ?? []).filter((item) => inPeriod(item, range));
  const periodIds = new Set(
    periodAssignments.filter((item) => item.status === "Published").map((item) => item.id),
  );
  const assignment = assignments.data?.find((item) => item.id === assignmentId);
  const student = gradebook.data?.rows.find((row) => row.studentId === studentId);

  const toggle = (item: ClassAssignment) => {
    const status = item.status === "Published" ? "Draft" : "Published";
    actions.setStatus.mutate(
      { id: item.id, status },
      {
        onSuccess: () => toast.success(status === "Published" ? "Đã giao bài." : "Đã ẩn bài."),
        onError: (cause) => toast.error(classErrorMessage(cause)),
      },
    );
  };
  const questionsItem = (item: ClassAssignment): MenuItem[] =>
    item.kind === "FileAssignment"
      ? []
      : [
          {
            label: "Xem câu hỏi",
            icon: <ListChecks size={15} />,
            onSelect: () => setViewing(item),
          },
        ];
  const assignmentMenu = (item: ClassAssignment) => {
    if (!canManage) return null;
    const items: MenuItem[] = [
      ...questionsItem(item),
      ...(item.kind === "FileAssignment"
        ? [
            {
              label: "Chấm bài nộp",
              icon: <ClipboardCheck size={15} />,
              onSelect: () => update({ assignment: item.id, view: "assignments", student: null }),
            },
          ]
        : []),
      { label: "Sửa", icon: <Pencil size={15} />, onSelect: () => setEditing(item) },
      item.status === "Published"
        ? { label: "Ẩn khỏi học viên", icon: <EyeOff size={15} />, onSelect: () => toggle(item) }
        : { label: "Giao bài", icon: <Eye size={15} />, onSelect: () => toggle(item) },
      {
        label: "Xóa",
        icon: <Trash2 size={15} />,
        tone: "danger",
        onSelect: () => setRemoving(item),
      },
    ];
    return (
      <Menu
        portal
        label={`Thao tác ${item.title}`}
        items={items}
        icon={<MoreVertical size={16} />}
      />
    );
  };

  const side = (focus?: ReactNode) => (
    <StatsPanel
      classId={current ? current.classId : null}
      gradebook={current ? gradebook.data : undefined}
      focus={focus}
      period={period}
      onPeriod={setPeriod}
    />
  );

  const dialogs = (
    <>
      {editingClass && (
        <ClassInfoForm
          classId={editingClass.classId}
          name={editingClass.name}
          description={editingClass.description}
          onClose={() => setEditingClass(null)}
          onSaved={() => {
            setEditingClass(null);
            void refreshSpace();
            toast.success("Đã lưu thông tin lớp.");
          }}
        />
      )}
      <ConfirmDialog
        open={Boolean(pausing)}
        title="Tạm ngưng lớp?"
        description="Học viên sẽ nhận thông báo và không vào làm bài được cho tới khi lớp hoạt động lại."
        confirmLabel="Tạm ngưng"
        tone="danger"
        pending={pause.isPending}
        onClose={() => setPausing(null)}
        onConfirm={() => pausing && pause.mutate(pausing)}
      />
    </>
  );

  // ── Danh sách lớp ──
  if (!classId || (summaries.isSuccess && !current)) {
    const today = dayKey(new Date());
    return (
      <>
        <SpaceGrid
          head={
            <>
              <BarTitle
                title="Lớp học"
                context={summaries.data ? `${summaries.data.length} lớp` : undefined}
              />
              <BarActions>
                <ButtonLink to="/teacher/gradebook" icon={<ClipboardList size={16} />}>
                  Sổ điểm
                </ButtonLink>
              </BarActions>
            </>
          }
          left={
            <DaySessions
              day={today}
              sessions={(sessions.data ?? []).filter(
                (item) => dayKey(new Date(item.startAt)) === today,
              )}
              classNames={new Map(classList.map((item) => [item.classId, item.name]))}
              selectedId={null}
              onPick={(item) => update({ class: item.classId })}
            />
          }
          body={
            summaries.isPending ? (
              <p className={styles.status}>Đang tải lớp học…</p>
            ) : summaries.isError ? (
              <p className={styles.status}>Không tải được lớp học.</p>
            ) : classList.length === 0 ? (
              <EmptyState
                size="sm"
                title="Bạn chưa được phân công lớp nào"
                description="Khi quản trị viên phân công, lớp sẽ hiện ở đây."
              />
            ) : (
              <ClassCards
                classes={classList}
                weekWork={weekWork}
                onOpen={(item) => update({ class: item.classId, view: "assignments" })}
                onAssign={(item) => {
                  update({ class: item.classId, view: "assignments" });
                  setEditing("new");
                }}
                onEdit={setEditingClass}
                onTogglePause={(item) =>
                  item.status === "Paused" ? pause.mutate(item) : setPausing(item)
                }
              />
            )
          }
          side={side()}
        />
        {dialogs}
      </>
    );
  }

  // ── Một lớp ──
  const picked =
    assignment && gradebook.data?.assignments.find((item) => item.id === assignment.id);
  const grading = view === "assignments" && assignment?.kind === "FileAssignment";
  const gradingStudentId =
    studentId ??
    gradebook.data?.rows.find((row) =>
      row.cells.some(
        (cell) =>
          cell.assignmentId === assignmentId &&
          (cell.submissionCount || cell.latestSubmissionId || cell.submittedAt),
      ),
    )?.studentId ??
    gradebook.data?.rows[0]?.studentId ??
    null;
  const left = assignment ? (
    <StudentBoard
      eyebrow={formatDueAt(assignment.dueAt)}
      title={assignment.title}
      gradebook={gradebook.data}
      loading={gradebook.isPending}
      assignmentId={assignment.id}
      onClose={() => update({ assignment: null, student: null, grade: null })}
      onSelectStudent={grading ? (id) => update({ student: id }) : undefined}
      selectedStudentId={grading ? gradingStudentId : undefined}
      footer={
        assignment.kind === "FileAssignment" ? undefined : (
          <button type="button" className={styles.cta} onClick={() => setViewing(assignment)}>
            <ListChecks size={17} /> Xem câu hỏi ({assignment.questionCount})
          </button>
        )
      }
    />
  ) : student ? (
    <StudentBoard
      eyebrow="Bài tập trong kỳ"
      title={student.name}
      gradebook={gradebook.data}
      loading={gradebook.isPending}
      studentId={student.studentId}
      assignmentIds={periodIds}
      onClose={() => update({ student: null })}
    />
  ) : (
    // Nothing picked: answer "ai chưa nộp?" right away for the whole class; a row narrows it.
    <StudentBoard
      eyebrow={
        view === "assignments"
          ? "Cả lớp · bấm một bài để xem riêng"
          : view === "students"
            ? "Cả lớp · bấm một học sinh để xem riêng"
            : "Cả lớp"
      }
      title="Ai chưa làm bài"
      gradebook={gradebook.data}
      loading={gradebook.isPending}
    />
  );
  const focus = assignment && (
    <section className={styles.box} data-tone="blue" aria-labelledby="assignment-title">
      <div>
        <p className={styles.eyebrow}>Bài này</p>
        <h2 id="assignment-title">{assignment.title}</h2>
      </div>
      <div className={styles.stats}>
        <Stat
          value={picked?.completedCount ?? 0}
          of={gradebook.data?.summary.studentCount}
          label="Đã nộp"
          tone="blue"
        />
        <Stat value={picked?.overdueCount ?? 0} label="Quá hạn" tone="pink" />
        <Stat
          value={picked?.averagePercent == null ? "–" : `${Math.round(picked.averagePercent)}%`}
          label="Điểm TB"
        />
        <Stat
          value={
            assignment.kind === "FileAssignment"
              ? (assignment.maxScore ?? 100).toLocaleString("vi-VN")
              : assignment.questionCount
          }
          label={assignment.kind === "FileAssignment" ? "Điểm tối đa" : "Số câu"}
        />
      </div>
    </section>
  );

  return (
    <>
      <SpaceGrid
        head={
          <>
            <BarTitle
              title={current?.name}
              context={current?.status === "Paused" ? "Tạm ngưng" : current?.code}
              back={{ label: "Về danh sách lớp", onClick: () => setParams({}, { replace: true }) }}
            />
            <BarActions>
              <BarTabs
                label="Nội dung lớp"
                value={view}
                onChange={(next) =>
                  update(
                    next === "assignments"
                      ? { view: next, student: null }
                      : next === "students"
                        ? { view: next, assignment: null }
                        : { view: next, assignment: null, student: null, grade: null },
                  )
                }
                tabs={[
                  { value: "room", label: "Phòng học" },
                  { value: "posts", label: "Bài đăng" },
                  { value: "assignments", label: "Bài tập" },
                  { value: "students", label: "Danh sách học sinh" },
                  { value: "materials", label: "Tài liệu" },
                ]}
              />
              <ButtonLink
                to={`/teacher/classes/${classId}/gradebook`}
                icon={<ClipboardList size={16} />}
              >
                Sổ điểm
              </ButtonLink>
              {canManage && (
                <Button
                  variant="primary"
                  icon={<Plus size={16} />}
                  onClick={() => setEditing("new")}
                >
                  Giao bài
                </Button>
              )}
            </BarActions>
          </>
        }
        flush={grading}
        left={left}
        body={
          view === "assignments" ? (
            grading && assignment ? (
              gradebook.isPending ? (
                <p className={styles.status}>Đang mở không gian chấm bài…</p>
              ) : gradebook.isError ? (
                <p className={styles.status} role="alert">
                  Không tải được sổ điểm.{" "}
                  <button onClick={() => void gradebook.refetch()}>Thử lại</button>
                </p>
              ) : (
                <FileSubmissionManager
                  key={`${assignment.id}:${gradingStudentId}`}
                  embedded
                  selectedStudentId={gradingStudentId}
                  classId={classId}
                  assignment={assignment}
                  gradebook={gradebook.data}
                  onClose={() => update({ assignment: null, student: null, grade: null })}
                  onChanged={refreshSpace}
                />
              )
            ) : assignments.isError ? (
              <p className={styles.status}>{classErrorMessage(assignments.error)}</p>
            ) : (
              <AssignmentTable
                assignments={periodAssignments}
                gradebook={gradebook.data}
                loading={assignments.isPending}
                selectedId={assignmentId}
                onSelect={(item) => update({ assignment: item.id, student: null })}
                actions={assignmentMenu}
                emptyAction={
                  canManage ? (
                    <Button
                      variant="primary"
                      icon={<Plus size={16} />}
                      onClick={() => setEditing("new")}
                    >
                      Giao bài
                    </Button>
                  ) : undefined
                }
              />
            )
          ) : view === "students" ? (
            <StudentTable
              gradebook={gradebook.data}
              loading={gradebook.isPending}
              assignmentIds={periodIds}
              selectedId={studentId}
              onSelect={(row) => update({ student: row.studentId })}
            />
          ) : view === "room" ? (
            <ClassLearningRoom key={classId} classId={classId} role="teacher" />
          ) : view === "posts" ? (
            <ClassroomPosts classId={classId} space="teacher" />
          ) : current ? (
            <ClassroomMaterials
              key={classId}
              classId={classId}
              canManage={!summaries.isError}
              startDate={current.startDate}
              endDate={current.endDate}
            />
          ) : null
        }
        side={side(focus)}
      />
      {editing && classId && (
        <AssignmentForm
          key={editing === "new" ? "new" : editing.id}
          classId={classId}
          assignment={editing === "new" ? undefined : editing}
          onClose={() => setEditing(null)}
          onSaved={(status) => {
            const created = editing === "new";
            setEditing(null);
            // A new assignment shows in the assignments table, whichever tab it was given from.
            if (created) update({ view: "assignments", assignment: null, student: null });
            void refreshSpace();
            toast.success(created && status === "Published" ? "Đã giao bài." : "Đã lưu bài tập.");
          }}
        />
      )}
      {viewing && classId && (
        <AssignmentQuestionsDrawer
          key={viewing.id}
          source={{
            kind: "assignment",
            classId,
            assignmentId: viewing.id,
            title: viewing.title,
          }}
          onClose={() => setViewing(null)}
        />
      )}
      <ConfirmDialog
        open={Boolean(removing)}
        title="Xóa bài tập?"
        description={removing?.title}
        confirmLabel="Xóa"
        tone="danger"
        pending={actions.remove.isPending}
        onClose={() => setRemoving(null)}
        onConfirm={() =>
          removing &&
          actions.remove.mutate(removing.id, {
            onSuccess: () => {
              if (removing.id === assignmentId) update({ assignment: null });
              setRemoving(null);
              toast.success("Đã xóa bài tập.");
            },
            onError: (cause) => toast.error(classErrorMessage(cause)),
          })
        }
      />
      {dialogs}
    </>
  );
}
