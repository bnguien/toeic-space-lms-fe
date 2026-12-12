import { useState } from "react";
import { Download, FileText, Film, Image as ImageIcon, Music2 } from "lucide-react";
import { toast } from "@/shared/components/ui";
import { postsApi, type PostFile } from "../../api/posts.api";
import { fileLabel, formatFileSize, postErrorMessage } from "../../utils/posts";
import styles from "./ClassroomPosts.module.css";

export function FileIcon({ type }: { type: string }) {
  if (type.startsWith("image/")) return <ImageIcon size={20} />;
  if (type.startsWith("audio/")) return <Music2 size={20} />;
  if (type.startsWith("video/")) return <Film size={20} />;
  return <FileText size={20} />;
}

/**
 * Each open asks the Backend for a new short-lived signed URL, so an expired link is never reused.
 * The tab is opened synchronously (popup blockers) and pointed at the URL once it arrives.
 */
export function PostAttachments({
  classId,
  postId,
  files,
}: {
  classId: string;
  postId: string;
  files: PostFile[];
}) {
  const [opening, setOpening] = useState<string | null>(null);
  if (!files.length) return null;
  const open = async (file: PostFile) => {
    if (opening) return;
    setOpening(file.id);
    const tab = window.open("", "_blank");
    if (tab) tab.opener = null;
    try {
      const url = await postsApi.downloadUrl(classId, postId, file.id);
      if (tab) tab.location.href = url;
      else window.location.assign(url);
    } catch (cause) {
      tab?.close();
      toast.error(postErrorMessage(cause, "Không thể mở tệp đính kèm. Vui lòng thử lại."));
    } finally {
      setOpening(null);
    }
  };
  return (
    <ul className={styles.files} aria-label="Tệp đính kèm">
      {files.map((file) => (
        <li key={file.id}>
          <button
            type="button"
            className={styles.file}
            disabled={opening === file.id}
            aria-label={`Mở hoặc tải ${file.fileName}`}
            onClick={() => void open(file)}
          >
            <span className={styles.fileIcon} aria-hidden="true">
              <FileIcon type={file.contentType} />
            </span>
            <span className={styles.fileText}>
              <strong>{file.fileName}</strong>
              <small>
                {fileLabel(file.fileName)} · {formatFileSize(file.sizeBytes)}
              </small>
            </span>
            <span className={styles.fileAction} aria-hidden="true">
              {opening === file.id ? "Đang mở…" : <Download size={18} />}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
