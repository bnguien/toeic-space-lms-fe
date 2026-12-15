import { useState, type FormEvent } from "react";
import { useMutation } from "@tanstack/react-query";
import { Modal, classErrorMessage } from "@/modules/admin";
import { Button } from "@/shared/components/ui";
import { teacherClassesApi } from "../../api/teacher-classes.api";
import styles from "../TeacherSessionForm.module.css";

/** Rename a class / edit its description (the class's teacher may change only these). */
export function ClassInfoForm({
  classId,
  name: initialName,
  description: initialDescription,
  onClose,
  onSaved,
}: {
  classId: string;
  name: string;
  description: string | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState(initialName);
  const [description, setDescription] = useState(initialDescription ?? "");
  const [error, setError] = useState("");
  const save = useMutation({
    mutationFn: () =>
      teacherClassesApi.updateInfo(classId, {
        name: name.trim(),
        description: description.trim() || null,
      }),
    onSuccess: onSaved,
    onError: (cause) => setError(classErrorMessage(cause)),
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim()) {
      setError("Nhập tên lớp.");
      return;
    }
    setError("");
    save.mutate();
  };

  return (
    <Modal
      open
      title="Chỉnh sửa lớp"
      onClose={onClose}
      busy={save.isPending}
      footer={
        <>
          <Button onClick={onClose} disabled={save.isPending}>
            Hủy
          </Button>
          <Button type="submit" form="class-info-form" variant="primary" disabled={save.isPending}>
            Lưu
          </Button>
        </>
      }
    >
      <form id="class-info-form" className={styles.form} onSubmit={submit}>
        {error && (
          <p role="alert" className={styles.error}>
            {error}
          </p>
        )}
        <label>
          Tên lớp *
          <input
            required
            maxLength={200}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        <label>
          Mô tả
          <textarea
            maxLength={2000}
            rows={3}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
        </label>
      </form>
    </Modal>
  );
}
