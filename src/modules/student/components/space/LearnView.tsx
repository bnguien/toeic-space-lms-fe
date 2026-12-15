import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { FileText, ListChecks, Paperclip } from "lucide-react";
import { sessionsApi } from "@/modules/admin";
import { formatDueAt } from "@/modules/assignments";
import { ClassroomMaterials } from "@/modules/classroom";
import { SessionMeetSection } from "@/modules/teacher";
import {
  BarTitle,
  MonthCalendar,
  SpaceGrid,
  dayKey,
  spaceStyles as styles,
} from "@/shared/components/Space";
import { ButtonGlyph, EmptyState } from "@/shared/components/ui";
import { dayTitle, timeText } from "@/shared/utils/datetime";
import { titleParts } from "@/shared/utils/titleParts";
import {
  attemptPercent,
  useMyAssignmentBoard,
  useMyClasses,
  useMySessions,
  type StudentAssignmentView,
} from "../../hooks/useStudentSpace";

const sessionPlace = (item: { mode: string; roomName?: string | null }) =>
  item.mode === "Online" ? "Online" : (item.roomName ?? "Trực tiếp");

/** Vào học: today's assignment cards (left) · month calendar of sessions (centre) · quick figures (right). */
export function LearnView({ classId }: { classId: string | null }) {
  const location = useLocation();
  const navigate = useNavigate();
  const [now] = useState(() => Date.now());
  const [month, setMonth] = useState(() => new Date());
  const [day, setDay] = useState(() => dayKey(new Date()));
  const [params, setParams] = useSearchParams();
  const sessionId = params.get("session");
  const setSessionId = (id: string | null) => {
    const next = new URLSearchParams(params);
    if (id) next.set("session", id);
    else next.delete("session");
    setParams(next, { replace: true });
  };

  const classes = useMyClasses();
  const classList = useMemo(
    () =>
      (classes.data?.items ?? [])
        .filter((item) => !classId || item.id === classId)
        .map((item) => ({ id: item.id, name: item.name })),
    [classes.data, classId],
  );
  const names = new Map(classList.map((item) => [item.id, item.name]));
  const showMaterials = new URLSearchParams(location.search).get("tab") === "materials";
  const sessions = useMySessions(month);
  const mine = (sessions.data ?? []).filter((item) => names.has(item.classId));
  const board = useMyAssignmentBoard(classList, now);
  const todo = board.items
    .filter(
      (item) =>
        (item.progress.state === "Open" || item.progress.state === "Overdue") && !item.hasSubmitted,
    )
    .sort((a, b) => Date.parse(a.dueAt ?? "9999") - Date.parse(b.dueAt ?? "9999"));
  const done = board.items.filter(
    (item) => item.progress.state === "Done" || item.progress.state === "Late",
  );
  const scores = done.flatMap((item) =>
    item.progress.attempt ? [attemptPercent(item.progress.attempt)] : [],
  );
  const linkedAssignmentId = params.get("assignmentId") ?? params.get("assignment");
  const linked = linkedAssignmentId
    ? board.items.find((item) => item.id === linkedAssignmentId)
    : undefined;
  const openAssignment = (item: StudentAssignmentView) => {
    navigate(`/my-classes/${item.classId}/assignments/${item.id}`);
  };
  const listedSession = mine.find((item) => item.id === sessionId);
  const sessionDetail = useQuery({
    queryKey: ["student", "class-session", sessionId],
    queryFn: ({ signal }) => sessionsApi.get(sessionId!, signal),
    enabled: !showMaterials && !!sessionId && !listedSession && (!classId || names.has(classId)),
    retry: false,
  });
  const candidate = listedSession ?? sessionDetail.data;
  const session =
    candidate && names.has(candidate.classId) && !showMaterials ? candidate : undefined;
  const daySessions = mine.filter((item) => dayKey(new Date(item.startAt)) === day);

  if (linked)
    return <Navigate replace to={`/my-classes/${linked.classId}/assignments/${linked.id}`} />;

  return (
    <>
      <SpaceGrid
        flush={!showMaterials}
        head={
          <BarTitle
            title={showMaterials ? (names.get(classId ?? "") ?? "Tài liệu") : "Vào học"}
            context={dayTitle(new Date())}
            back={
              showMaterials
                ? { label: "Về danh sách lớp", to: "/my-classes?tab=materials" }
                : undefined
            }
          />
        }
        left={
          <div className={styles.leftBody}>
            <div>
              <p className={styles.eyebrow}>Bài tập hôm nay</p>
              <p className={styles.total}>
                <b>{todo.length}</b>bài cần làm
              </p>
            </div>
            {board.isPending ? (
              <p className={styles.empty}>Đang tải…</p>
            ) : todo.length === 0 ? (
              <EmptyState size="sm" title="Không còn bài nào phải làm" description="Giỏi lắm!" />
            ) : (
              <ul className={styles.tasks}>
                {todo.map((item) => {
                  const name = titleParts(item.title);
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        className={styles.task}
                        data-tone={item.progress.state === "Overdue" ? "pink" : undefined}
                        onClick={() => openAssignment(item)}
                      >
                        <span className={styles.taskTop}>
                          <span className={styles.badge} data-tone="blue">
                            {item.kind === "Test" ? (
                              <FileText size={17} />
                            ) : item.kind === "PracticeSet" ? (
                              <ListChecks size={17} />
                            ) : (
                              <Paperclip size={17} />
                            )}
                          </span>
                          <span>
                            <strong>{name.title}</strong>
                            <small>{item.className}</small>
                          </span>
                        </span>
                        {name.facts.length > 0 && (
                          <span className={styles.taskChips}>
                            {name.facts.map((fact) => (
                              <span key={fact}>{fact}</span>
                            ))}
                          </span>
                        )}
                        <span className={styles.taskFoot}>
                          <span>
                            {item.kind === "FileAssignment"
                              ? "Nộp bằng tệp"
                              : `${item.questionCount} câu · ${item.durationMinutes} phút`}
                          </span>
                          <em>
                            {item.progress.state === "Overdue"
                              ? "Quá hạn"
                              : formatDueAt(item.dueAt)}
                          </em>
                        </span>
                        <ButtonGlyph variant="primary" size="sm">
                          {item.kind === "FileAssignment"
                            ? item.hasSubmitted
                              ? "Xem bài nộp"
                              : "Nộp bài"
                            : "Làm bài"}
                        </ButtonGlyph>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
            {done.length > 0 && (
              <>
                <h3 className={styles.groupTitle}>
                  Đã hoàn thành <span>{done.length}</span>
                </h3>
                <ul className={styles.rows}>
                  {done.map((item) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        className={styles.row}
                        onClick={() => openAssignment(item)}
                      >
                        <span>
                          <strong>{item.title}</strong>
                          <small>
                            {item.className} ·{" "}
                            {item.kind === "FileAssignment"
                              ? "Bài nộp tệp"
                              : item.progress.attempt
                                ? `${attemptPercent(item.progress.attempt)}%`
                                : "Đã làm"}
                          </small>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}
            <h3 className={styles.groupTitle}>
              Buổi học · {dayTitle(new Date(`${day}T00:00`))}
              <span>{daySessions.length}</span>
            </h3>
            {daySessions.length === 0 ? (
              <p className={styles.empty}>Không có buổi học trong ngày này.</p>
            ) : (
              <ul className={styles.rows}>
                {daySessions.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      className={styles.row}
                      aria-pressed={sessionId === item.id}
                      data-tone={item.status === "Cancelled" ? "muted" : undefined}
                      onClick={() => setSessionId(item.id)}
                    >
                      <span>
                        <strong>{names.get(item.classId)}</strong>
                        <small>
                          {timeText(item.startAt)}–{timeText(item.endAt)} · {sessionPlace(item)}
                        </small>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        }
        body={
          showMaterials ? (
            classes.isPending ? (
              <p className={styles.status}>Đang tải lớp học…</p>
            ) : classes.isError ? (
              <p className={styles.status}>Không tải được danh sách lớp.</p>
            ) : classId && names.has(classId) ? (
              <ClassroomMaterials key={classId} classId={classId} canManage={false} />
            ) : (
              <p className={styles.status}>Lớp này không có trong danh sách lớp của bạn.</p>
            )
          ) : sessions.isError ? (
            <p className={styles.status}>Không tải được lịch học.</p>
          ) : (
            <MonthCalendar
              month={month}
              selectedDay={day}
              selectedItem={sessionId}
              items={mine.map((item) => ({
                id: item.id,
                startAt: item.startAt,
                status: item.status,
                label: names.get(item.classId) ?? item.title,
              }))}
              onMonth={setMonth}
              onPickDay={(next) => {
                setDay(next);
                setSessionId(null);
              }}
              onPickItem={(id, next) => {
                setDay(next);
                setSessionId(id);
              }}
            />
          )
        }
        side={
          <>
            {classList.length > 0 && !showMaterials && (
              <section className={styles.box} aria-labelledby="materials-by-class-title">
                <h2 id="materials-by-class-title">Tài liệu theo lớp</h2>
                <ul className={styles.rows}>
                  {classList.map((item) => (
                    <li key={item.id}>
                      <Link className={styles.row} to={`/my-classes/${item.id}?tab=materials`}>
                        {item.name}
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {!showMaterials &&
              sessionId &&
              !session &&
              (sessionDetail.isFetching || classes.isPending ? (
                <p className={styles.status} role="status">
                  Đang mở buổi học…
                </p>
              ) : (
                <p className={styles.status} role="alert">
                  Không thể mở buổi học.
                </p>
              ))}
            {session && (
              <section className={styles.box} data-tone="blue" aria-labelledby="session-title">
                <div>
                  <p className={styles.eyebrow}>Buổi này</p>
                  <h2 id="session-title">{session.title}</h2>
                </div>
                <p className={styles.tileFacts}>
                  <span>
                    <b>{names.get(session.classId)}</b>
                  </span>
                  <span>
                    {timeText(session.startAt)}–{timeText(session.endAt)} · {sessionPlace(session)}
                  </span>
                </p>
                <SessionMeetSection key={session.id} session={session} role="student" heading />
                <ClassroomMaterials
                  key={session.id}
                  classId={session.classId}
                  session={session}
                  canManage={false}
                />
              </section>
            )}
            <section className={styles.box} aria-labelledby="quick-title">
              <h2 id="quick-title">Nhanh</h2>
              <div className={styles.stats}>
                <div className={styles.stat} data-tone="blue">
                  <b>{todo.length}</b>
                  <span>Cần làm</span>
                </div>
                <div className={styles.stat} data-tone="pink">
                  <b>{todo.filter((item) => item.progress.state === "Overdue").length}</b>
                  <span>Quá hạn</span>
                </div>
                <div className={styles.stat}>
                  <b>
                    {done.length}
                    <small>/{board.items.length}</small>
                  </b>
                  <span>Đã nộp</span>
                </div>
                <div className={styles.stat}>
                  <b>
                    {scores.length
                      ? `${Math.round(scores.reduce((a, b) => a + b, 0) / scores.length)}%`
                      : "–"}
                  </b>
                  <span>Điểm TB</span>
                </div>
              </div>
            </section>
          </>
        }
      />
    </>
  );
}
