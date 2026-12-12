import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Paperclip, RotateCcw, X } from "lucide-react";
import { Button, Field, Modal, ProgressBar, Segmented, TextInput } from "@/shared/components/ui";
import { postsApi, type ClassPost, type ManualPostType, type PostFile } from "../../api/posts.api";
import { usePostActions } from "../../hooks/useClassPosts";
import {
  POST_ATTACHMENTS_MAX,
  POST_CONTENT_MAX,
  POST_FILE_ACCEPT,
  POST_TITLE_MAX,
  fileLabel,
  formatFileSize,
  isPostGone,
  postErrorMessage,
  postFileError,
  textError,
  withPostFileType,
} from "../../utils/posts";
import { FileIcon } from "./PostAttachments";
import { PostRichText } from "./PostRichText";
import styles from "./ClassroomPosts.module.css";

type Upload = {
  key: string;
  file: File;
  progress: number;
  state: "uploading" | "done" | "error";
  attachment?: PostFile;
  error?: string;
  controller?: AbortController;
};

const typeOptions = [
  { value: "Announcement", label: "Thông báo" },
  { value: "Discussion", label: "Thảo luận" },
] as const;

let uploadKey = 0;

/**
 * Create or edit a manual post. Files are uploaded as soon as they are picked (pending uploads
 * owned by the author) and attached by ID when the post is created; uploads left behind on cancel
 * are discarded. The form keeps everything the user typed until the Backend accepts the post.
 */
export function PostComposer({
  classId,
  post,
  canAnnounce,
  onClose,
  onSaved,
  onGone,
}: {
  classId: string;
  /** Present when editing. */
  post?: ClassPost;
  canAnnounce: boolean;
  onClose: () => void;
  onSaved: (created: boolean) => void;
  onGone: () => void;
}) {
  const formId = useId();
  const titleId = useId();
  const contentId = useId();
  const fileInput = useRef<HTMLInputElement>(null);
  const actions = usePostActions(classId);
  const [postType, setPostType] = useState<ManualPostType>(
    (post?.postType as ManualPostType | undefined) ?? (canAnnounce ? "Announcement" : "Discussion"),
  );
  const [title, setTitle] = useState(post?.title ?? "");
  const [content, setContent] = useState(post?.content ?? "");
  const [uploads, setUploads] = useState<Upload[]>([]);
  const [errors, setErrors] = useState<{
    title?: string;
    content?: string;
    files?: string;
    form?: string;
  }>({});
  const submitting = useRef(false);
  const saved = useRef(false);
  const latest = useRef(uploads);
  useEffect(() => {
    latest.current = uploads;
  }, [uploads]);
  // Leaving without posting: stop uploads and release pending files so they are not left behind.
  useEffect(
    () => () => {
      if (saved.current) return;
      for (const item of latest.current) {
        item.controller?.abort();
        if (item.attachment)
          void postsApi.discardUpload(classId, item.attachment.id).catch(() => undefined);
      }
    },
    [classId],
  );

  const pending = actions.create.isPending || actions.update.isPending;
  const uploading = uploads.some((item) => item.state === "uploading");
  const change = (key: string, patch: Partial<Upload>) =>
    setUploads((items) => items.map((item) => (item.key === key ? { ...item, ...patch } : item)));

  const start = (key: string, file: File) => {
    const controller = new AbortController();
    change(key, { state: "uploading", progress: 0, error: undefined, controller });
    postsApi
      .upload(classId, file, {
        signal: controller.signal,
        onProgress: (progress) => change(key, { progress }),
      })
      .then(
        (attachment) => {
          if (controller.signal.aborted)
            return void postsApi.discardUpload(classId, attachment.id).catch(() => undefined);
          change(key, { state: "done", progress: 1, attachment, controller: undefined });
        },
        (cause) => {
          if (controller.signal.aborted) return;
          change(key, {
            state: "error",
            controller: undefined,
            error: postErrorMessage(cause, "Tải tệp thất bại."),
          });
        },
      );
  };

  const addFiles = (files: FileList | null) => {
    if (!files?.length) return;
    const rejected: string[] = [];
    const added: Upload[] = [];
    for (const original of Array.from(files)) {
      const problem = postFileError(original);
      if (problem) {
        rejected.push(problem);
        continue;
      }
      if (uploads.length + added.length >= POST_ATTACHMENTS_MAX) {
        rejected.push(`Mỗi bài đăng có tối đa ${POST_ATTACHMENTS_MAX} tệp đính kèm.`);
        break;
      }
      added.push({
        key: `upload-${++uploadKey}`,
        file: withPostFileType(original),
        progress: 0,
        state: "uploading",
      });
    }
    setErrors((current) => ({ ...current, files: rejected.join(" ") || undefined }));
    if (!added.length) return;
    setUploads((items) => [...items, ...added]);
    for (const item of added) start(item.key, item.file);
  };

  const removeUpload = (item: Upload) => {
    item.controller?.abort();
    if (item.attachment)
      void postsApi.discardUpload(classId, item.attachment.id).catch(() => undefined);
    setUploads((items) => items.filter((entry) => entry.key !== item.key));
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting.current || pending) return;
    const ready = uploads.filter((item) => item.state === "done" && item.attachment);
    const next = {
      title: textError(title, POST_TITLE_MAX, "Tiêu đề") ?? undefined,
      content:
        textError(content, POST_CONTENT_MAX, "Nội dung") ??
        (!content.trim() && !ready.length && !post?.attachments.length
          ? "Nhập nội dung hoặc đính kèm tệp."
          : undefined),
      files: uploading
        ? "Vui lòng chờ tệp tải lên xong."
        : uploads.some((item) => item.state === "error")
          ? "Gỡ hoặc tải lại các tệp bị lỗi trước khi đăng."
          : undefined,
    };
    setErrors(next);
    if (next.title || next.content || next.files) return;
    submitting.current = true;
    try {
      const input = { title: title.trim() || null, content: content.trim() };
      if (post) await actions.update.mutateAsync({ postId: post.id, ...input });
      else
        await actions.create.mutateAsync({
          postType: canAnnounce ? postType : "Discussion",
          ...input,
          attachmentIds: ready.map((item) => item.attachment!.id),
        });
      saved.current = true;
      onSaved(!post);
    } catch (cause) {
      if (post && isPostGone(cause)) return onGone();
      setErrors({
        form: postErrorMessage(
          cause,
          post
            ? "Không thể lưu bài đăng. Vui lòng thử lại."
            : "Không thể đăng bài. Vui lòng thử lại.",
        ),
      });
    } finally {
      submitting.current = false;
    }
  };

  return (
    <Modal
      open
      wide
      title={post ? "Chỉnh sửa bài đăng" : "Đăng bài"}
      busy={pending}
      onClose={onClose}
      footer={
        <>
          {pending && <span role="status">Đang lưu…</span>}
          <Button variant="outline" disabled={pending} onClick={onClose}>
            Hủy
          </Button>
          <Button type="submit" form={formId} variant="primary" disabled={pending || uploading}>
            {post ? "Lưu thay đổi" : "Đăng bài"}
          </Button>
        </>
      }
    >
      <form
        id={formId}
        className={styles.composer}
        onSubmit={(event) => void submit(event)}
        noValidate
      >
        {!post && (
          <div className={styles.composerType}>
            <span id={`${formId}-type`}>Loại bài đăng</span>
            {canAnnounce ? (
              <Segmented
                label="Loại bài đăng"
                options={typeOptions}
                value={postType}
                onChange={(value) => setPostType(value)}
              />
            ) : (
              <span className={styles.chip}>Thảo luận</span>
            )}
          </div>
        )}
        <Field
          label="Tiêu đề (không bắt buộc)"
          htmlFor={titleId}
          error={errors.title}
          meta={`${title.length}/${POST_TITLE_MAX}`}
        >
          <TextInput
            id={titleId}
            value={title}
            maxLength={POST_TITLE_MAX}
            disabled={pending}
            invalid={Boolean(errors.title)}
            onChange={(event) => setTitle(event.target.value)}
          />
        </Field>
        <Field
          label="Nội dung"
          htmlFor={contentId}
          error={errors.content}
          meta={`${content.length.toLocaleString("vi-VN")}/${POST_CONTENT_MAX.toLocaleString("vi-VN")}`}
        >
          <PostRichText
            id={contentId}
            value={content}
            disabled={pending}
            invalid={Boolean(errors.content)}
            onChange={setContent}
          />
        </Field>
        {post ? (
          <EditAttachments classId={classId} post={post} disabled={pending} />
        ) : (
          <div className={styles.composerFiles}>
            <div className={styles.composerFilesHead}>
              <Button
                size="sm"
                icon={<Paperclip size={15} />}
                disabled={pending || uploads.length >= POST_ATTACHMENTS_MAX}
                onClick={() => fileInput.current?.click()}
              >
                Đính kèm tệp
              </Button>
              <small className={styles.muted}>
                Tối đa {POST_ATTACHMENTS_MAX} tệp, mỗi tệp 50 MB: PDF, Word, Excel, PowerPoint, ảnh,
                âm thanh, video.
              </small>
              <input
                ref={fileInput}
                type="file"
                multiple
                hidden
                accept={POST_FILE_ACCEPT}
                aria-label="Chọn tệp đính kèm"
                onChange={(event) => {
                  addFiles(event.target.files);
                  event.target.value = "";
                }}
              />
            </div>
            {errors.files && (
              <p className={styles.formError} role="alert">
                {errors.files}
              </p>
            )}
            {uploads.length > 0 && (
              <ul className={styles.uploads} aria-label="Tệp sẽ đính kèm">
                {uploads.map((item) => (
                  <li key={item.key} className={styles.upload} data-state={item.state}>
                    <span className={styles.fileIcon} aria-hidden="true">
                      <FileIcon type={item.file.type} />
                    </span>
                    <span className={styles.fileText}>
                      <strong>{item.file.name}</strong>
                      <small>
                        {fileLabel(item.file.name)} · {formatFileSize(item.file.size)}
                        {item.state === "uploading" &&
                          ` · Đang tải ${Math.round(item.progress * 100)}%`}
                        {item.state === "done" && " · Đã tải lên"}
                      </small>
                      {item.state === "uploading" && (
                        <ProgressBar
                          value={Math.round(item.progress * 100)}
                          label={`Tiến độ tải ${item.file.name}`}
                        />
                      )}
                      {item.state === "error" && (
                        <small className={styles.formError} role="alert">
                          {item.error}
                        </small>
                      )}
                    </span>
                    {item.state === "error" && (
                      <Button
                        size="sm"
                        variant="ghost"
                        icon={<RotateCcw size={15} />}
                        aria-label={`Tải lại ${item.file.name}`}
                        disabled={pending}
                        onClick={() => start(item.key, item.file)}
                      />
                    )}
                    <Button
                      size="sm"
                      variant="ghost"
                      icon={<X size={15} />}
                      aria-label={`Gỡ ${item.file.name}`}
                      disabled={pending}
                      onClick={() => removeUpload(item)}
                    />
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        {errors.form && (
          <p className={styles.formError} role="alert">
            {errors.form}
          </p>
        )}
      </form>
    </Modal>
  );
}

/** Files are attached only at creation; the author may still remove them one by one. */
function EditAttachments({
  classId,
  post,
  disabled,
}: {
  classId: string;
  post: ClassPost;
  disabled: boolean;
}) {
  const { removeAttachment } = usePostActions(classId);
  const [files, setFiles] = useState(post.attachments);
  const [error, setError] = useState<string | null>(null);
  if (!files.length) return null;
  return (
    <div className={styles.composerFiles}>
      <span className={styles.muted}>Tệp đính kèm (gỡ tệp có hiệu lực ngay)</span>
      <ul className={styles.uploads}>
        {files.map((file) => (
          <li key={file.id} className={styles.upload}>
            <span className={styles.fileIcon} aria-hidden="true">
              <FileIcon type={file.contentType} />
            </span>
            <span className={styles.fileText}>
              <strong>{file.fileName}</strong>
              <small>
                {fileLabel(file.fileName)} · {formatFileSize(file.sizeBytes)}
              </small>
            </span>
            <Button
              size="sm"
              variant="ghost"
              icon={<X size={15} />}
              aria-label={`Gỡ ${file.fileName}`}
              disabled={disabled || removeAttachment.isPending}
              onClick={() =>
                removeAttachment.mutate(
                  { postId: post.id, attachmentId: file.id },
                  {
                    onSuccess: () => {
                      setError(null);
                      setFiles((items) => items.filter((item) => item.id !== file.id));
                    },
                    onError: (cause) =>
                      setError(postErrorMessage(cause, "Không thể gỡ tệp. Vui lòng thử lại.")),
                  },
                )
              }
            />
          </li>
        ))}
      </ul>
      {error && (
        <p className={styles.formError} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
