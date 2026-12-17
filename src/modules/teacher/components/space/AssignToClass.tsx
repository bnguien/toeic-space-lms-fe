import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Modal } from "@/modules/admin";
import { Button } from "@/shared/components/ui";
import { AssignmentForm, type AssignmentKind } from "@/modules/assignments";
import { Select } from "@/shared/components/Select";
import { toast } from "@/shared/components/ui/Toast/toast-store";
import { spaceKeys, useClassSummaries } from "../../hooks/useTeacherSpace";
import styles from "../TeacherSessionForm.module.css";

/** From the question bank: pick one of the teacher's classes, then the assignment form opens with the source set. */
export function AssignToClass({
  source,
  onClose,
}: {
  source: {
    kind: AssignmentKind;
    sourceId: string;
    title: string;
    questionCount: number;
    durationMinutes: number;
  };
  onClose: () => void;
}) {
  const client = useQueryClient();
  const summaries = useClassSummaries();
  // Only classes that still take new work.
  const classes = (summaries.data ?? []).filter(
    (item) => item.status === "Draft" || item.status === "Active",
  );
  const [classId, setClassId] = useState("");
  const [confirmed, setConfirmed] = useState(false);

  if (confirmed && classId)
    return (
      <AssignmentForm
        classId={classId}
        preset={source}
        onClose={onClose}
        onSaved={(status) => {
          void client.invalidateQueries({ queryKey: spaceKeys.all });
          toast.success(status === "Published" ? "Đã giao bài cho lớp." : "Đã lưu bài nháp.");
          onClose();
        }}
      />
    );

  return (
    <Modal
      open
      title="Giao cho lớp"
      description={source.title}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Hủy</Button>
          <Button variant="primary" disabled={!classId} onClick={() => setConfirmed(true)}>
            Tiếp tục
          </Button>
        </>
      }
    >
      <div className={styles.form}>
        <label>
          Lớp *
          <Select
            value={classId || undefined}
            placeholder={summaries.isPending ? "Đang tải…" : "Chọn lớp"}
            options={classes.map((item) => ({
              value: item.classId,
              label: item.name,
              description: `${item.studentCount} học viên`,
            }))}
            onChange={(value) => setClassId(value)}
            aria-label="Lớp"
          />
        </label>
        {summaries.isSuccess && classes.length === 0 && (
          <p className={styles.error}>Không có lớp nào đang nhận bài mới.</p>
        )}
      </div>
    </Modal>
  );
}
