/**
 * Lịch giảng dạy: month calendar of every taught session (filter by class).
 * Left = sessions of the picked day, or the students of the picked session (work owed first, attendance).
 * Right = quick box of the session + teaching stats. URL: ?day=YYYY-MM-DD&session=<id>&class=<id>.
 */
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { ClipboardCheck } from "lucide-react";
import { sessionsApi, type SessionView } from "@/modules/admin";
import { useCurrentUser } from "@/modules/auth";
import {
  BarActions,
  BarTitle,
  MonthCalendar,
  SpaceGrid,
  dayKey,
  spaceStyles as styles,
} from "@/shared/components/Space";
import { Button } from "@/shared/components/ui";
import { attendanceApi } from "../api/attendance.api";
import { DaySessions } from "../components/space/DaySessions";
import { SessionBox } from "../components/space/SessionBox";
import { StatsPanel } from "../components/space/StatsPanel";
import { StudentBoard } from "../components/space/StudentBoard";
import { useSessionActions } from "../components/space/useSessionActions";
import { TeacherSessionDetail } from "../components/TeacherSessionDetail";
import { useTeacherClasses } from "../hooks/useTeacherClasses";
import { spaceKeys, useGradebook, useMonthSessions } from "../hooks/useTeacherSpace";
import type { StatsPeriod } from "../types/teacher-space.types";

const time = new Intl.DateTimeFormat("vi-VN", { hour: "2-digit", minute: "2-digit" });
const monthOf = (day: string) => {
  const [year, month] = day.split("-").map(Number);
  return new Date(year, month - 1, 1);
};

export function TeacherSchedulePage() {
  const user = useCurrentUser();
  const [params, setParams] = useSearchParams();
  const day = params.get("day") ?? dayKey(new Date());
  const sessionId = params.get("session");
  const classFilter = params.get("class");
  const [month, setMonth] = useState(() => monthOf(day));
  const [detailOpen, setDetailOpen] = useState(false);
  const [period, setPeriod] = useState<StatsPeriod>("week");
  const update = (next: Record<string, string | null>) => {
    const merged = new URLSearchParams(params);
    for (const [key, value] of Object.entries(next))
      if (value) merged.set(key, value);
      else merged.delete(key);
    setParams(merged, { replace: true });
  };

  const classes = useTeacherClasses(1, 100);
  const classList = useMemo(() => classes.data?.items ?? [], [classes.data]);
  const classNames = useMemo(
    () => new Map(classList.map((item) => [item.id, item.name])),
    [classList],
  );
  const sessions = useMonthSessions(month, classFilter);
  const listed = sessions.data?.find((item) => item.id === sessionId);
  // A session opened from a notice may lie outside the visible month.
  const fetched = useQuery({
    queryKey: ["teacher", "session", sessionId],
    queryFn: ({ signal }) => sessionsApi.get(sessionId!, signal),
    enabled: Boolean(sessionId) && !listed && sessions.isSuccess,
  });
  const session: SessionView | undefined = listed ?? fetched.data;
  const gradebook = useGradebook(session?.classId ?? classFilter);
  const roster = useQuery({
    queryKey: spaceKeys.roster(sessionId ?? ""),
    queryFn: ({ signal }) => attendanceApi.roster(sessionId!, undefined, signal),
    enabled: Boolean(sessionId),
  });
  const classStatus = (id: string) => classList.find((item) => item.id === id)?.status;
  const actions = useSessionActions({
    canManage: (item) => classStatus(item.classId) === "Active",
  });

  const daySessions = (sessions.data ?? []).filter(
    (item) => dayKey(new Date(item.startAt)) === day,
  );
  const sessionBox = session && (
    <SessionBox session={session} roster={roster.data} menu={actions.menu(session)} />
  );

  return (
    <>
      <SpaceGrid
        flush
        head={
          <>
            <BarTitle
              title="Lịch giảng dạy"
              context={classFilter ? classNames.get(classFilter) : "Tất cả lớp"}
            />
            <BarActions>
              <select
                className={styles.headSelect}
                aria-label="Lọc theo lớp"
                value={classFilter ?? ""}
                onChange={(event) => update({ class: event.target.value || null, session: null })}
              >
                <option value="">Tất cả lớp</option>
                {classList.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </BarActions>
          </>
        }
        left={
          session ? (
            <StudentBoard
              eyebrow={`${time.format(new Date(session.startAt))} · ${session.title}`}
              title={classNames.get(session.classId) ?? "Lớp học"}
              gradebook={gradebook.data}
              loading={gradebook.isPending}
              roster={roster.data}
              onClose={() => update({ session: null })}
              footer={
                <div className={styles.leftFoot}>
                  <Button
                    block
                    variant="primary"
                    icon={<ClipboardCheck size={16} />}
                    onClick={() => setDetailOpen(true)}
                  >
                    Điểm danh & chi tiết
                  </Button>
                </div>
              }
            />
          ) : (
            <DaySessions
              day={day}
              sessions={daySessions}
              classNames={classNames}
              selectedId={sessionId}
              onPick={(item) => update({ session: item.id })}
            />
          )
        }
        body={
          sessions.isError ? (
            <p className={styles.status}>Không tải được lịch dạy.</p>
          ) : (
            <MonthCalendar
              month={month}
              selectedDay={day}
              selectedItem={sessionId}
              items={(sessions.data ?? []).map((item) => ({
                id: item.id,
                startAt: item.startAt,
                status: item.status,
                label: classNames.get(item.classId) ?? item.title,
              }))}
              onMonth={setMonth}
              onPickDay={(next) => update({ day: next, session: null })}
              onPickItem={(id, next) => update({ day: next, session: id })}
            />
          )
        }
        side={
          <StatsPanel
            classId={session?.classId ?? classFilter}
            gradebook={session || classFilter ? gradebook.data : undefined}
            focus={sessionBox}
            period={period}
            onPeriod={setPeriod}
          />
        }
      />
      {detailOpen && session && (
        <TeacherSessionDetail
          key={session.id}
          sessionId={session.id}
          teacherId={user?.id}
          teacherName={user?.fullName}
          canManage={classStatus(session.classId) === "Active"}
          canManageMaterials={
            classes.isSuccess && classList.some((item) => item.id === session.classId)
          }
          onClose={() => setDetailOpen(false)}
          onEdit={(item) => {
            setDetailOpen(false);
            void actions.openEdit(item);
          }}
          onCancel={(item) => {
            setDetailOpen(false);
            actions.startCancel(item);
          }}
          onComplete={(item) => {
            setDetailOpen(false);
            actions.startComplete(item);
          }}
        />
      )}
      {actions.dialogs}
    </>
  );
}
