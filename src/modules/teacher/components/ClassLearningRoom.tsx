import { useQuery } from "@tanstack/react-query";
import { useState, useRef } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Video, Copy } from "lucide-react";
import { Button, ButtonLink, ConfirmDialog, sessionsApi } from "@/modules/admin";
import { useCurrentUser } from "@/modules/auth";
import { toast } from "@/shared/components/ui/Toast/toast-store";
import {
  ClassroomMaterials,
  useInstantMeeting,
  meetingProblem,
  meetLink,
  openMeeting,
  endMessage,
} from "@/modules/classroom";
import { ClassSessionList } from "./ClassSessionList";
import { TeacherSessionDetail } from "./TeacherSessionDetail";
import { SessionMeetSection } from "./calendar/SessionMeetSection";
import { useGoogleMeetStatus } from "../hooks/useGoogleMeet";
import styles from "./ClassLearningRoom.module.css";

function TeacherCamera({
  busy,
  start,
  reconnect,
}: {
  busy: boolean;
  start: () => void;
  reconnect: boolean;
}) {
  const status = useGoogleMeetStatus();
  if (status.isPending) return <span role="status">Đang kiểm tra Google Meet…</span>;
  if (status.isError)
    return <Button onClick={() => void status.refetch()}>Thử lại kết nối Google Meet</Button>;
  if (reconnect || !status.data.connected)
    return (
      <Link to="/teacher/settings">
        {reconnect ? "Kết nối lại Google Meet" : "Kết nối Google Meet"}
      </Link>
    );
  return (
    <button
      type="button"
      className={styles.meetCamera}
      disabled={busy}
      aria-busy={busy}
      title="Họp ngay"
      aria-label="Họp ngay"
      onClick={start}
    >
      <Video size={25} />
    </button>
  );
}

function MeetingHeader({
  classId,
  userId,
  teacher,
}: {
  classId: string;
  userId: string;
  teacher: boolean;
}) {
  const { active, room, run } = useInstantMeeting(userId, classId);
  const [ending, setEnding] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const [reconnect, setReconnect] = useState(false);
  const link = meetLink(room?.meetingUrl ?? null);
  const problem = active.isError ? meetingProblem(active.error) : null;
  async function submit(id?: string) {
    if (lock.current || !teacher) return;
    lock.current = true;
    setBusy(true);
    let tab: Window | null = null;
    try {
      if (!id) {
        try {
          tab = window.open("about:blank", "_blank");
          if (tab) tab.opener = null;
        } catch {
          tab?.close();
          tab = null;
        }
      }
      const result = await run(id);
      if (!result) return;
      if (id) {
        const message = endMessage(result.conferenceEndConfirmed);
        if (result.conferenceEndConfirmed) toast.success(message);
        else toast.info(message, 8000);
      } else if (openMeeting(tab, meetLink(result.meetingUrl))) tab = null;
      else toast.info("Không thể tự mở Google Meet. Hãy chọn Tham gia trên thẻ cuộc họp.");
    } catch (error) {
      const issue = meetingProblem(error);
      setReconnect(issue.reconnect);
      toast.error(issue.message);
    } finally {
      tab?.close();
      lock.current = false;
      setBusy(false);
      setEnding(null);
    }
  }
  async function copy() {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      toast.success("Đã sao chép liên kết cuộc họp.");
    } catch {
      toast.error("Không thể sao chép. Hãy sao chép địa chỉ từ nút Tham gia.");
    }
  }
  return (
    <>
      <header className={styles.heading}>
        <div>
          <h2>
            <Video size={22} />
            {teacher ? "Phòng học" : "Vào học"}
          </h2>
          <p>
            {teacher
              ? "Chọn biểu tượng máy quay để họp ngay hoặc chọn buổi học theo lịch."
              : "Tham gia cuộc họp đang mở hoặc chọn buổi học theo lịch."}
          </p>
        </div>
        {teacher && (
          <TeacherCamera
            busy={busy}
            start={() => void submit()}
            reconnect={reconnect || !!problem?.reconnect}
          />
        )}
      </header>
      {busy && (
        <span role="status">{ending ? "Đang kết thúc cuộc họp…" : "Đang mở Google Meet…"}</span>
      )}
      {problem && (
        <div role="alert">
          {problem.message}{" "}
          <Button size="sm" onClick={() => void active.refetch()}>
            Thử lại
          </Button>
        </div>
      )}
      {room && (
        <section className={styles.meeting} aria-label="Cuộc họp đang mở">
          <div>
            <strong>Cuộc họp đang mở</strong>
            <small>Tạo lúc {new Date(room.createdAt).toLocaleString("vi-VN")}</small>
          </div>
          {link ? (
            <ButtonLink
              variant="primary"
              size="sm"
              to={link}
              target="_blank"
              rel="noopener noreferrer"
              icon={<Video size={16} />}
            >
              {teacher ? "Tham gia" : "Tham gia ngay"}
            </ButtonLink>
          ) : (
            <span role="status">Chưa có liên kết Google Meet hợp lệ.</span>
          )}
          {teacher && link && (
            <Button size="sm" icon={<Copy size={15} />} onClick={() => void copy()}>
              Sao chép liên kết
            </Button>
          )}
          {teacher && room.canEnd && (
            <>
              <Button
                size="sm"
                variant="danger-outline"
                disabled={busy}
                onClick={() => setEnding(room.id)}
              >
                Kết thúc cuộc họp
              </Button>
              <ConfirmDialog
                open={ending === room.id}
                title="Kết thúc cuộc họp?"
                description="Học viên sẽ không thể tham gia cuộc họp này từ lớp học nữa."
                confirmLabel="Kết thúc cuộc họp"
                tone="danger"
                pending={busy}
                onClose={() => setEnding(null)}
                onConfirm={() => void submit(room.id)}
              />
            </>
          )}
        </section>
      )}
    </>
  );
}

export function ClassLearningRoom({
  classId,
  role,
}: {
  classId: string;
  role: "student" | "teacher";
}) {
  const user = useCurrentUser();
  const [params, setParams] = useSearchParams();
  const sessionId = params.get("session");
  const select = (id: string | null) => {
    const next = new URLSearchParams(params);
    if (id) next.set("session", id);
    else next.delete("session");
    if (role === "student") next.set("tab", "learn");
    else next.set("view", "room");
    setParams(next, { replace: true });
  };
  const detail = useQuery({
    queryKey: [role, "class-session", sessionId],
    queryFn: ({ signal }) => sessionsApi.get(sessionId!, signal),
    enabled: Boolean(sessionId),
    retry: false,
  });
  const session = detail.data?.classId === classId ? detail.data : undefined;
  return (
    <div className={styles.room}>
      {user &&
        ((role === "teacher" && user.role === "Teacher") ||
          (role === "student" && user.role === "User")) && (
          <MeetingHeader
            key={user.id + ":" + classId}
            userId={user.id}
            classId={classId}
            teacher={role === "teacher"}
          />
        )}
      {sessionId &&
        (detail.isPending ? (
          <p role="status">Đang mở buổi học…</p>
        ) : detail.isError || !session ? (
          <p role="alert">
            Không mở được buổi học. <button onClick={() => void detail.refetch()}>Thử lại</button>
          </p>
        ) : role === "teacher" ? (
          <TeacherSessionDetail
            key={session.id}
            sessionId={session.id}
            panel
            canManageMaterials
            onClose={() => select(null)}
          />
        ) : (
          <section className={styles.session}>
            <h3>{session.title}</h3>
            <p>
              {new Date(session.startAt).toLocaleString("vi-VN")} –{" "}
              {new Date(session.endAt).toLocaleTimeString("vi-VN", {
                hour: "2-digit",
                minute: "2-digit",
              })}{" "}
              ·{" "}
              {session.mode === "Online"
                ? "Học trực tuyến"
                : (session.roomName ?? "Chưa có phòng học")}
            </p>
            <SessionMeetSection key={session.id} session={session} role="student" heading />
            <ClassroomMaterials
              key={`materials:${session.id}`}
              classId={classId}
              session={session}
              canManage={false}
              bare
            />
          </section>
        ))}
      <ClassSessionList
        key={classId}
        classId={classId}
        audience={role}
        selectedId={sessionId}
        onSelect={(item) => select(item.id)}
        searchable
      />
    </div>
  );
}
