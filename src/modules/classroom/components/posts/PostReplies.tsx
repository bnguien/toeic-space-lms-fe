import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Lock, Pencil, Send, Trash2 } from "lucide-react";
import {
  Button,
  ConfirmDialog,
  Menu,
  TextArea,
  toast,
  type MenuItem,
} from "@/shared/components/ui";
import type { PostReply } from "../../api/posts.api";
import { usePostReplies, useReplyActions, uniqueById } from "../../hooks/useClassPosts";
import {
  REPLY_CONTENT_MAX,
  formatPostTime,
  isEdited,
  postErrorMessage,
  replyPermissions,
  textError,
  type Viewer,
} from "../../utils/posts";
import { Avatar } from "./Avatar";
import styles from "./ClassroomPosts.module.css";

function ReplyForm({
  initial = "",
  label,
  pending,
  onSubmit,
  onCancel,
}: {
  initial?: string;
  label: string;
  pending: boolean;
  onSubmit: (content: string) => Promise<unknown>;
  onCancel?: () => void;
}) {
  const id = useId();
  const [content, setContent] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (pending) return;
    const text = content.trim();
    const problem = !text
      ? "Nhập nội dung phản hồi."
      : textError(content, REPLY_CONTENT_MAX, "Phản hồi");
    if (problem) return setError(problem);
    setError(null);
    try {
      await onSubmit(text);
      // Clear only after the Backend accepted the reply.
      setContent("");
      onCancel?.();
    } catch (cause) {
      setError(postErrorMessage(cause, "Không thể gửi phản hồi. Vui lòng thử lại."));
    }
  };
  return (
    <form className={styles.replyForm} onSubmit={(event) => void submit(event)}>
      <label className={styles.srOnly} htmlFor={id}>
        {label}
      </label>
      <TextArea
        id={id}
        rows={initial ? 3 : 1}
        value={content}
        maxLength={REPLY_CONTENT_MAX}
        placeholder="Viết phản hồi…"
        invalid={Boolean(error)}
        disabled={pending}
        onChange={(event) => setContent(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && (event.ctrlKey || event.metaKey))
            event.currentTarget.form?.requestSubmit();
          if (event.key === "Escape" && onCancel) onCancel();
        }}
      />
      <div className={styles.replyFormActions}>
        {onCancel && (
          <Button size="sm" variant="ghost" disabled={pending} onClick={onCancel}>
            Hủy
          </Button>
        )}
        <Button
          size="sm"
          type="submit"
          variant="primary"
          icon={<Send size={15} />}
          disabled={pending || !content.trim()}
        >
          {pending ? "Đang gửi…" : initial ? "Lưu" : "Gửi"}
        </Button>
      </div>
      {error && (
        <p className={styles.formError} role="alert">
          {error}
        </p>
      )}
    </form>
  );
}

/** Single-level replies, loaded page by page from the replies endpoint. */
export function PostReplies({
  classId,
  postId,
  allowReplies,
  viewer,
  highlightId,
}: {
  classId: string;
  postId: string;
  allowReplies: boolean;
  viewer: Viewer;
  highlightId?: string | null;
}) {
  const replies = usePostReplies(classId, postId, true);
  const actions = useReplyActions(classId, postId);
  const [editing, setEditing] = useState<string | null>(null);
  const [removing, setRemoving] = useState<PostReply | null>(null);
  const items = uniqueById(replies.data?.pages);
  const highlighted = useRef<string | null>(null);

  useEffect(() => {
    if (!highlightId || highlighted.current === highlightId) return;
    const element = document.getElementById(`reply-${highlightId}`);
    if (!element) return;
    highlighted.current = highlightId;
    element.scrollIntoView?.({ block: "center", behavior: "smooth" });
    element.dataset.highlight = "true";
    const timer = setTimeout(() => delete element.dataset.highlight, 4000);
    return () => clearTimeout(timer);
  }, [highlightId, items.length]);

  return (
    <section className={styles.replies} aria-label="Phản hồi">
      {replies.isPending ? (
        <p role="status" className={styles.muted}>
          Đang tải phản hồi…
        </p>
      ) : replies.isError ? (
        <p role="alert" className={styles.formError}>
          {postErrorMessage(replies.error, "Không tải được phản hồi.")}{" "}
          <button
            type="button"
            className={styles.linkButton}
            onClick={() => void replies.refetch()}
          >
            Thử lại
          </button>
        </p>
      ) : !items.length ? (
        <p className={styles.muted}>Chưa có phản hồi.</p>
      ) : (
        <ul className={styles.replyList}>
          {items.map((reply) => {
            const can = replyPermissions(reply, viewer);
            const menu: MenuItem[] = [
              ...(can.edit
                ? [
                    {
                      label: "Chỉnh sửa",
                      icon: <Pencil size={15} />,
                      onSelect: () => setEditing(reply.id),
                    },
                  ]
                : []),
              ...(can.remove
                ? [
                    {
                      label: "Xóa phản hồi",
                      icon: <Trash2 size={15} />,
                      tone: "danger" as const,
                      onSelect: () => {
                        actions.remove.reset();
                        setRemoving(reply);
                      },
                    },
                  ]
                : []),
            ];
            return (
              <li key={reply.id} id={`reply-${reply.id}`} className={styles.reply}>
                <Avatar name={reply.authorName} url={reply.avatarUrl} size="sm" />
                <div className={styles.replyBody}>
                  <div className={styles.replyMeta}>
                    <strong>{reply.authorName}</strong>
                    <time dateTime={reply.createdAt}>{formatPostTime(reply.createdAt)}</time>
                    {isEdited(reply) && <span className={styles.edited}>· đã chỉnh sửa</span>}
                  </div>
                  {editing === reply.id ? (
                    <ReplyForm
                      initial={reply.content}
                      label="Sửa phản hồi"
                      pending={actions.update.isPending}
                      onCancel={() => setEditing(null)}
                      onSubmit={(content) =>
                        actions.update.mutateAsync({ replyId: reply.id, content }).then(() => {
                          toast.success("Đã cập nhật phản hồi.");
                        })
                      }
                    />
                  ) : (
                    <p className={styles.text}>{reply.content}</p>
                  )}
                </div>
                {menu.length > 0 && editing !== reply.id && (
                  <Menu portal label={`Thao tác phản hồi của ${reply.authorName}`} items={menu} />
                )}
              </li>
            );
          })}
        </ul>
      )}
      {replies.hasNextPage && (
        <button
          type="button"
          className={styles.linkButton}
          disabled={replies.isFetchingNextPage}
          onClick={() => void replies.fetchNextPage()}
        >
          {replies.isFetchingNextPage ? "Đang tải…" : "Xem thêm phản hồi"}
        </button>
      )}
      {allowReplies ? (
        <ReplyForm
          label="Viết phản hồi"
          pending={actions.create.isPending}
          onSubmit={(content) => actions.create.mutateAsync(content)}
        />
      ) : (
        <p className={styles.notice}>
          <Lock size={14} aria-hidden="true" /> Bài đăng này đã tắt phản hồi. Bạn vẫn xem được các
          phản hồi trước đó.
        </p>
      )}
      <ConfirmDialog
        open={Boolean(removing)}
        title="Xóa phản hồi?"
        description="Phản hồi sẽ bị gỡ khỏi bài đăng."
        confirmLabel="Xóa"
        tone="danger"
        pending={actions.remove.isPending}
        error={
          actions.remove.isError
            ? postErrorMessage(actions.remove.error, "Không thể xóa phản hồi.")
            : null
        }
        onClose={() => setRemoving(null)}
        onConfirm={() =>
          removing &&
          !actions.remove.isPending &&
          actions.remove.mutate(removing.id, {
            onSuccess: () => {
              setRemoving(null);
              toast.success("Đã xóa phản hồi.");
            },
          })
        }
      />
    </section>
  );
}
