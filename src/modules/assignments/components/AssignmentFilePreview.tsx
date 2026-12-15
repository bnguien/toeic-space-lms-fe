import { useEffect, useState } from "react";
import { Modal } from "@/modules/admin";
import { Button } from "@/shared/components/ui";
import { classAssignmentsApi, myAssignmentsApi } from "../api/class-assignments.api";
import type { AssignmentFile } from "../types/assignment.types";
import { assignmentErrorMessage, openAssignmentDownload } from "../utils/assignment.utils";
import styles from "./StudentAssignmentDetail.module.css";

export function AssignmentFilePreview({
  classId,
  assignmentId,
  file,
  onClose,
  scope = "mine",
}: {
  classId: string;
  assignmentId: string;
  file: AssignmentFile;
  onClose: () => void;
  scope?: "mine" | "staff";
}) {
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  const supported =
    file.contentType === "application/pdf" || /^(image|audio|video)\//.test(file.contentType);
  useEffect(() => {
    if (!supported) return;
    const controller = new AbortController();
    let objectUrl = "";
    void (async () => {
      try {
        const api = scope === "staff" ? classAssignmentsApi : myAssignmentsApi;
        const signedUrl = await api.downloadFile(classId, assignmentId, file.id);
        if (controller.signal.aborted) return;
        // A local URL previews files even when storage returns Content-Disposition: attachment.
        const response = await fetch(signedUrl, { signal: controller.signal });
        if (!response.ok) throw new Error("Không thể mở tệp.");
        const blob = await response.blob();
        if (controller.signal.aborted) return;
        objectUrl = URL.createObjectURL(new Blob([blob], { type: file.contentType }));
        setUrl(objectUrl);
      } catch (cause) {
        if (!controller.signal.aborted) setError(assignmentErrorMessage(cause));
      }
    })();
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [classId, assignmentId, file.id, file.contentType, supported, scope]);

  const download = async () => {
    try {
      const api = scope === "staff" ? classAssignmentsApi : myAssignmentsApi;
      openAssignmentDownload(await api.downloadFile(classId, assignmentId, file.id));
    } catch (cause) {
      setError(assignmentErrorMessage(cause));
    }
  };

  return (
    <Modal
      open
      width={1100}
      title={file.fileName}
      onClose={onClose}
      footer={
        <>
          <Button onClick={() => void download()}>Tải xuống</Button>
          <Button onClick={onClose}>Đóng</Button>
        </>
      }
    >
      {error ? (
        <p role="alert">Không mở được bản xem trước. Bạn có thể thử tải xuống. {error}</p>
      ) : !supported ? (
        <p>Định dạng này chưa hỗ trợ xem trước. Hãy tải tệp để mở trên thiết bị.</p>
      ) : !url ? (
        <p role="status">Đang mở tệp…</p>
      ) : file.contentType === "application/pdf" ? (
        <iframe className={styles.pdfPreview} src={url} title={file.fileName} />
      ) : file.contentType.startsWith("image/") ? (
        <img className={styles.imagePreview} src={url} alt={file.fileName} />
      ) : file.contentType.startsWith("audio/") ? (
        <audio className={styles.mediaPreview} controls src={url} />
      ) : (
        <video className={styles.mediaPreview} controls playsInline src={url} />
      )}
    </Modal>
  );
}
