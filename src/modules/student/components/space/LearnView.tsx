import { useMemo, useState } from "react";
import { isAxiosError } from "axios";
import { useLocation, useNavigate } from "react-router-dom";
import { FileText, ListChecks, Video } from "lucide-react";
import { ConfirmDialog, classErrorMessage } from "@/modules/admin";
import { formatDueAt, myAssignmentsApi } from "@/modules/assignments";
import { attemptsApi } from "@/modules/practice";
import { MonthCalendar, SpaceGrid, dayKey, spaceStyles as styles } from "@/shared/components/Space";
import {
  attemptPercent,
  useMyAssignmentBoard,
  useMyClasses,
  useMySessions,
  type StudentAssignmentView,
} from "../../hooks/useStudentSpace";

const time = new Intl.DateTimeFormat("vi-VN", { hour: "2-digit", minute: "2-digit" });
const today = new Intl.DateTimeFormat("vi-VN", {
  weekday: "long",
  day: "2-digit",
  month: "2-digit",
});

/** A practice assignment is the set drawn for it, taken whole; an attempt in progress is resumed. */
async function startPractice(item: StudentAssignmentView) {
  const active = await attemptsApi.activeForSet(item.sourceId);
  if (active.attemptId) return active.attemptId;
  const attempt = await attemptsApi.startForSet(item.sourceId, {
    expectedGeneration: active.generation,
    selection: "All",
  });
  return attempt.id;
}

/** Vào học: today's assignment cards (left) · month calendar of sessions (centre) · quick figures (right). */
export function LearnView({ classId }: { classId: string | null }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [now] = useState(() => Date.now());
  const [month, setMonth] = useState(() => new Date());
  const [day, setDay] = useState(() => dayKey(new Date()));
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [joining, setJoining] = useState<StudentAssignmentView | null>(null);
  const [launching, setLaunching] = useState(false);
  const [error, setError] = useState("");

  const classes = useMyClasses();
  const classList = useMemo(
    () =>
      (classes.data?.items ?? [])
        .filter((item) => !classId || item.id === classId)
        .map((item) => ({ id: item.id, name: item.name })),
    [classes.data, classId],
  );
  const names = new Map(classList.map((item) => [item.id, item.name]));
  const sessions = useMySessions(month);
  const mine = (sessions.data ?? []).filter((item) => names.has(item.classId));
  const board = useMyAssignmentBoard(classList, now);
  const todo = board.items
    .filter((item) => item.progress.state === "Open" || item.progress.state === "Overdue")
    .sort((a, b) => Date.parse(a.dueAt ?? "9999") - Date.parse(b.dueAt ?? "9999"));
  const done = board.items.filter(
    (item) => item.progress.state === "Done" || item.progress.state === "Late",
  );
  const scores = done.map((item) => attemptPercent(item.progress.attempt!));
  const session = mine.find((item) => item.id === sessionId);
  const daySessions = mine.filter((item) => dayKey(new Date(item.startAt)) === day);

  const join = async () => {
    if (!joining) return;
    setLaunching(true);
    setError("");
    try {
      // The launch URL is also the gate: enrolled, published, open, class running.
      const url = await myAssignmentsApi.launchUrl(joining.classId, joining.id);
      const from = location.pathname + location.search;
      if (!url.startsWith("/")) window.location.assign(url);
      else if (joining.kind === "PracticeSet")
        navigate(`/practice/attempts/${await startPractice(joining)}`, { state: { from } });
      else navigate(url, { state: { from } });
    } catch (cause) {
      setError(
        isAxiosError(cause) &&
          (cause.response?.data as { code?: string } | undefined)?.code === "nothing_to_practice"
          ? "Em đã làm hết câu của bộ này."
          : classErrorMessage(cause),
      );
      setLaunching(false);
    }
  };

  return (
    <>
      <SpaceGrid
        flush
        head={
          <h1>
            Vào học
            <span>{today.format(new Date()).replace(/^./, (c) => c.toUpperCase())}</span>
          </h1>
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
              <p className={styles.empty}>Không còn bài nào phải làm.</p>
            ) : (
              <ul className={styles.rows}>
                {todo.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      className={styles.task}
                      data-tone={item.progress.state === "Overdue" ? "pink" : undefined}
                      onClick={() => {
                        setError("");
                        setJoining(item);
                      }}
                    >
                      <span className={styles.taskTop}>
                        <span className={styles.badge} data-tone="blue">
                          {item.kind === "Test" ? <FileText size={17} /> : <ListChecks size={17} />}
                        </span>
                        <span>
                          <strong>{item.title}</strong>
                          <small>{item.className}</small>
                        </span>
                      </span>
                      <span className={styles.taskFoot}>
                        <span>
                          {item.questionCount} câu · {item.durationMinutes} phút
                        </span>
                        <em>
                          {item.progress.state === "Overdue" ? "Quá hạn" : formatDueAt(item.dueAt)}
                        </em>
                      </span>
                      <span className={styles.taskCta}>Làm bài</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <h3 className={styles.groupTitle}>
              Buổi học {day.split("-").reverse().slice(0, 2).join("/")}
              <span>{daySessions.length}</span>
            </h3>
            {daySessions.length === 0 ? (
              <p className={styles.empty}>Không có buổi học.</p>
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
                          {time.format(new Date(item.startAt))} –{" "}
                          {time.format(new Date(item.endAt))} ·{" "}
                          {item.mode === "Online" ? "Online" : (item.roomName ?? "Trực tiếp")}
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
          sessions.isError ? (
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
                    {time.format(new Date(session.startAt))} –{" "}
                    {time.format(new Date(session.endAt))}
                    {" · "}
                    {session.mode === "Online" ? "Online" : (session.roomName ?? "Trực tiếp")}
                  </span>
                </p>
                {session.mode === "Online" && session.status === "Scheduled" && (
                  <button
                    type="button"
                    className={styles.taskCta}
                    onClick={() => navigate(`/my-classes/sessions/${session.id}`)}
                  >
                    <Video size={15} /> Vào lớp online
                  </button>
                )}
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
      <ConfirmDialog
        open={Boolean(joining)}
        title="Vào làm bài?"
        description={
          joining
            ? `${joining.title} · ${joining.questionCount} câu · ${joining.durationMinutes} phút · ${formatDueAt(joining.dueAt)}`
            : undefined
        }
        confirmLabel="Vào làm bài"
        pending={launching}
        error={error}
        onClose={() => setJoining(null)}
        onConfirm={() => void join()}
      />
    </>
  );
}
