import { useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, MoreVertical, Pencil, XCircle } from "lucide-react";
import {
  Button,
  ConfirmDialog,
  Modal,
  classErrorMessage,
  sessionsApi,
  type SessionView,
} from "@/modules/admin";
import { useCurrentUser } from "@/modules/auth";
import { Menu, type MenuItem } from "@/shared/components/ui";
import { toast } from "@/shared/components/ui/Toast/toast-store";
import { spaceKeys } from "../../hooks/useTeacherSpace";
import { TeacherSessionForm } from "../TeacherSessionForm";
import formStyles from "../TeacherClassSessions.module.css";

/**
 * Session actions of the teacher workspace, same rules as before the redesign:
 * only the session's own teacher, only Scheduled sessions; edit needs an Active class,
 * complete needs the session to have ended; cancel is always allowed.
 */
export function useSessionActions({ canManage }: { canManage: (session: SessionView) => boolean }) {
  const teacher = useCurrentUser();
  const client = useQueryClient();
  const [editing, setEditing] = useState<SessionView | null>(null);
  const [cancelId, setCancelId] = useState<string | null>(null);
  const [completeId, setCompleteId] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [now] = useState(() => Date.now());

  const refresh = async () => {
    await client.invalidateQueries({ queryKey: spaceKeys.all });
    await client.invalidateQueries({ queryKey: ["teacher", "session"] });
  };
  const cancel = useMutation({
    mutationFn: () => sessionsApi.cancel(cancelId!, reason.trim()),
    onSuccess: async () => {
      setCancelId(null);
      setReason("");
      setError("");
      await refresh();
      toast.success("Đã hủy buổi học.");
    },
    onError: (cause) => setError(classErrorMessage(cause)),
  });
  const complete = useMutation({
    mutationFn: () => sessionsApi.complete(completeId!),
    onSuccess: async () => {
      setCompleteId(null);
      setError("");
      await refresh();
      toast.success("Đã hoàn thành buổi học.");
    },
    onError: (cause) => setError(classErrorMessage(cause)),
  });

  const openEdit = async (session: SessionView) => {
    setError("");
    try {
      const current = await sessionsApi.get(session.id);
      if (current.status !== "Scheduled") {
        toast.error("Buổi học không còn ở trạng thái đã lên lịch.");
        await refresh();
        return;
      }
      setEditing(current);
    } catch (cause) {
      toast.error(classErrorMessage(cause));
    }
  };
  const startCancel = (session: SessionView) => {
    setError("");
    setCancelId(session.id);
  };
  const startComplete = (session: SessionView) => {
    setError("");
    setCompleteId(session.id);
  };

  const items = (session: SessionView): MenuItem[] => {
    if (session.status !== "Scheduled" || session.teacherId !== teacher?.id) return [];
    const list: MenuItem[] = [];
    if (canManage(session))
      list.push({
        label: "Điều chỉnh",
        icon: <Pencil size={15} />,
        onSelect: () => void openEdit(session),
      });
    if (Date.parse(session.endAt) <= now)
      list.push({
        label: "Hoàn thành",
        icon: <CheckCircle2 size={15} />,
        onSelect: () => startComplete(session),
      });
    list.push({
      label: "Hủy buổi học",
      icon: <XCircle size={15} />,
      tone: "danger",
      onSelect: () => startCancel(session),
    });
    return list;
  };

  const menu = (session: SessionView) => {
    const list = items(session);
    return list.length ? (
      <Menu
        portal
        label={`Thao tác buổi học ${session.title}`}
        items={list}
        icon={<MoreVertical size={16} />}
        variant="outline"
        size="md"
      />
    ) : null;
  };

  const submitCancel = (event: FormEvent) => {
    event.preventDefault();
    if (!reason.trim()) {
      setError("Vui lòng nhập lý do hủy.");
      return;
    }
    cancel.mutate();
  };

  const dialogs = (
    <>
      {editing && teacher && (
        <TeacherSessionForm
          key={editing.id}
          classId={editing.classId}
          teacherId={teacher.id}
          defaultRoomId={null}
          roomChoices={
            editing.roomId ? [{ id: editing.roomId, name: editing.roomName ?? "Phòng học" }] : []
          }
          session={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            void refresh();
            toast.success("Đã lưu buổi học.");
          }}
          onConflict={(message) => {
            setEditing(null);
            toast.error(message);
            void refresh();
          }}
        />
      )}
      {cancelId && (
        <Modal
          open
          title="Hủy buổi học"
          onClose={() => setCancelId(null)}
          busy={cancel.isPending}
          footer={
            <>
              <Button onClick={() => setCancelId(null)} disabled={cancel.isPending}>
                Đóng
              </Button>
              <Button
                type="submit"
                form="teacher-cancel-session"
                variant="danger"
                disabled={cancel.isPending}
              >
                Xác nhận hủy
              </Button>
            </>
          }
        >
          <form id="teacher-cancel-session" onSubmit={submitCancel} className={formStyles.form}>
            {error && (
              <p role="alert" className={formStyles.error}>
                {error}
              </p>
            )}
            <label>
              Lý do hủy *
              <input
                required
                maxLength={500}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
              />
            </label>
          </form>
        </Modal>
      )}
      <ConfirmDialog
        open={Boolean(completeId)}
        title="Hoàn thành buổi học?"
        description="Buổi học sẽ được đánh dấu Đã hoàn thành. Điểm danh không bắt buộc."
        confirmLabel="Hoàn thành"
        pending={complete.isPending}
        error={error}
        onClose={() => setCompleteId(null)}
        onConfirm={() => complete.mutate()}
      />
    </>
  );

  return { menu, dialogs, openEdit, startCancel, startComplete };
}
