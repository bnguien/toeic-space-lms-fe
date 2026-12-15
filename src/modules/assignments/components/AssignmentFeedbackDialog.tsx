import { useState } from "react";
import { AlertCircle, CheckCircle2, MessageSquareText, Save } from "lucide-react";
import { Modal } from "@/modules/admin";
import { Button } from "@/shared/components/ui";
import {
  assignmentErrorMessage,
  useAssignmentFeedback,
  useSaveAssignmentFeedback,
} from "@/modules/assignments";
import { formatDateTime } from "../utils/formatAssignment";
import styles from "./AssignmentFeedbackDialog.module.css";

function StaffFeedbackEditor({
  classId,
  assignmentId,
  studentId,
  initialText,
  updatedAt,
}: {
  classId: string;
  assignmentId: string;
  studentId: string;
  initialText: string;
  updatedAt: string | undefined;
}) {
  const save = useSaveAssignmentFeedback("staff", classId, assignmentId, studentId);
  const [text, setText] = useState(initialText);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const submit = async () => {
    if (text.trim().length > 2000) {
      setError("Nhận xét tối đa 2.000 ký tự.");
      return;
    }
    setError("");
    setNotice("");
    try {
      await save.mutateAsync(text.trim() || null);
      setNotice(text.trim() ? "Đã lưu nhận xét riêng." : "Đã xóa nhận xét.");
    } catch (cause) {
      setError(assignmentErrorMessage(cause));
    }
  };

  return (
    <div className={styles.wrap}>
      {error && (
        <p className={styles.error} role="alert">
          <AlertCircle size={16} /> {error}
        </p>
      )}
      {notice && (
        <p className={styles.notice} role="status">
          <CheckCircle2 size={16} /> {notice}
        </p>
      )}
      <label className={styles.label}>
        <MessageSquareText size={16} /> Chỉ học viên này nhìn thấy nhận xét
        <textarea
          rows={7}
          maxLength={2000}
          value={text}
          placeholder="Ví dụ: Phần Listening tốt; cần làm lại Part 7 và chú ý thời gian."
          onChange={(event) => setText(event.target.value)}
        />
      </label>
      <div className={styles.meta}>
        <span>{text.length}/2.000 ký tự</span>
        {updatedAt && <span>Cập nhật {formatDateTime(updatedAt)}</span>}
      </div>
      <p className={styles.hint}>
        Nhận xét không làm thay đổi điểm. Với bài kiểm tra đã công bố, Backend khóa nhận xét cho tới
        khi gỡ công bố.
      </p>
      <div className={styles.actions}>
        <Button
          variant="primary"
          icon={<Save size={15} />}
          disabled={save.isPending}
          onClick={() => void submit()}
        >
          {save.isPending ? "Đang lưu…" : "Lưu nhận xét"}
        </Button>
      </div>
    </div>
  );
}

export function AssignmentFeedbackDialog({
  scope,
  classId,
  assignmentId,
  assignmentTitle,
  studentId,
  studentName,
  onClose,
}: {
  scope: "staff" | "mine";
  classId: string;
  assignmentId: string;
  assignmentTitle: string;
  studentId?: string;
  studentName?: string;
  onClose: () => void;
}) {
  const feedback = useAssignmentFeedback(scope, classId, assignmentId, studentId);

  return (
    <Modal
      open
      width={620}
      title={scope === "staff" ? "Nhận xét riêng" : "Nhận xét của giáo viên"}
      description={`${assignmentTitle}${studentName ? ` · ${studentName}` : ""}`}
      onClose={onClose}
      footer={<Button onClick={onClose}>Đóng</Button>}
    >
      {feedback.isPending ? (
        <p className={styles.muted}>Đang tải nhận xét…</p>
      ) : feedback.isError ? (
        <p className={styles.muted}>{assignmentErrorMessage(feedback.error)}</p>
      ) : scope === "staff" && studentId ? (
        <StaffFeedbackEditor
          classId={classId}
          assignmentId={assignmentId}
          studentId={studentId}
          initialText={feedback.data?.text ?? ""}
          updatedAt={feedback.data?.updatedAt}
        />
      ) : feedback.data?.text ? (
        <div className={styles.read}>
          <p>{feedback.data.text}</p>
          <small>Cập nhật {formatDateTime(feedback.data.updatedAt)}</small>
        </div>
      ) : (
        <p className={styles.muted}>Giáo viên chưa gửi nhận xét cho bài này.</p>
      )}
    </Modal>
  );
}
