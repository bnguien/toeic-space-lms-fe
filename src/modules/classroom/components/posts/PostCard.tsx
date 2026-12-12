import { useState, type ReactNode } from "react";
import { PostRichText } from "./PostRichText";
import {
  CalendarClock,
  ClipboardList,
  FolderOpen,
  Heart,
  Lock,
  LockOpen,
  MessageCircle,
  Pencil,
  Pin,
  PinOff,
  Trash2,
} from "lucide-react";
import { Menu, toast, type MenuItem } from "@/shared/components/ui";
import type { ClassPost } from "../../api/posts.api";
import { usePostActions, usePostHeart } from "../../hooks/useClassPosts";
import {
  formatPostTime,
  isEdited,
  isManualPost,
  postErrorMessage,
  postPermissions,
  type PostSpace,
  type Viewer,
} from "../../utils/posts";
import { Avatar } from "./Avatar";
import { PostAttachments } from "./PostAttachments";
import { PostReplies } from "./PostReplies";
import { PostResource } from "./PostResource";
import styles from "./ClassroomPosts.module.css";

const typeLabels: Record<string, string> = {
  Announcement: "Thông báo",
  Discussion: "Thảo luận",
  Assignment: "Bài tập mới",
  Material: "Tài liệu mới",
  Session: "Lịch học",
};

const systemIcons: Record<string, ReactNode> = {
  Assignment: <ClipboardList size={20} />,
  Material: <FolderOpen size={20} />,
  Session: <CalendarClock size={20} />,
};

export function PostCard({
  post,
  viewer,
  space,
  highlightReplyId,
  openReplies = false,
  onEdit,
  onDelete,
}: {
  post: ClassPost;
  viewer: Viewer;
  space: PostSpace;
  highlightReplyId?: string | null;
  openReplies?: boolean;
  onEdit: (post: ClassPost) => void;
  onDelete: (post: ClassPost) => void;
}) {
  const can = postPermissions(post, viewer);
  const manual = isManualPost(post.postType);
  const actions = usePostActions(post.classId);
  const heart = usePostHeart(post.classId, post.id);
  const [showReplies, setShowReplies] = useState(openReplies);
  const repliesOpen = showReplies || openReplies;
  const failed = (fallback: string) => (cause: unknown) =>
    toast.error(postErrorMessage(cause, fallback));

  const menu: MenuItem[] = [
    ...(can.edit
      ? [{ label: "Chỉnh sửa", icon: <Pencil size={15} />, onSelect: () => onEdit(post) }]
      : []),
    ...(can.moderate
      ? [
          {
            label: post.isPinned ? "Bỏ ghim" : "Ghim bài đăng",
            icon: post.isPinned ? <PinOff size={15} /> : <Pin size={15} />,
            disabled: actions.pin.isPending,
            onSelect: () =>
              actions.pin.mutate(
                { postId: post.id, isPinned: !post.isPinned },
                { onError: failed("Không thể thay đổi trạng thái ghim.") },
              ),
          },
          {
            label: post.allowReplies ? "Tắt phản hồi" : "Bật phản hồi",
            icon: post.allowReplies ? <Lock size={15} /> : <LockOpen size={15} />,
            disabled: actions.allowReplies.isPending,
            onSelect: () =>
              actions.allowReplies.mutate(
                { postId: post.id, allow: !post.allowReplies },
                { onError: failed("Không thể thay đổi quyền phản hồi.") },
              ),
          },
        ]
      : []),
    ...(can.remove
      ? [
          {
            label: "Xóa bài đăng",
            icon: <Trash2 size={15} />,
            tone: "danger" as const,
            onSelect: () => onDelete(post),
          },
        ]
      : []),
  ];

  const author = post.authorId ? post.authorName : null;
  return (
    <article
      id={`post-${post.id}`}
      className={styles.card}
      data-pinned={post.isPinned || undefined}
      aria-labelledby={`post-${post.id}-author`}
      tabIndex={-1}
    >
      {post.isPinned && (
        <p className={styles.pinned}>
          <Pin size={13} aria-hidden="true" /> Đã ghim
        </p>
      )}
      <header className={styles.cardHead}>
        {manual ? (
          <Avatar name={post.authorName} url={post.avatarUrl} />
        ) : (
          <Avatar name={post.authorName} icon={systemIcons[post.postType]} />
        )}
        <div className={styles.cardMeta}>
          <strong id={`post-${post.id}-author`}>
            {manual ? post.authorName : typeLabels[post.postType]}
          </strong>
          <span>
            {manual ? typeLabels[post.postType] : author}
            {(manual || author) && " · "}
            <time dateTime={post.createdAt}>{formatPostTime(post.createdAt)}</time>
            {manual && isEdited(post) && " · đã chỉnh sửa"}
          </span>
        </div>
        {menu.length > 0 && <Menu portal label="Thao tác bài đăng" items={menu} />}
      </header>

      {manual ? (
        <>
          {post.title && <h3 className={styles.title}>{post.title}</h3>}
          {post.content && <PostRichText value={post.content} />}
        </>
      ) : (
        <PostResource post={post} space={space} />
      )}
      <PostAttachments classId={post.classId} postId={post.id} files={post.attachments} />

      <footer className={styles.cardFoot}>
        <button
          type="button"
          className={styles.heart}
          aria-pressed={post.isHeartedByMe}
          aria-label={post.isHeartedByMe ? "Bỏ thả tim" : "Thả tim"}
          aria-busy={heart.pending || undefined}
          data-on={post.isHeartedByMe || undefined}
          onClick={() => heart.toggle(post.isHeartedByMe)}
        >
          <Heart size={18} fill={post.isHeartedByMe ? "currentColor" : "none"} aria-hidden="true" />
          <span>{post.heartCount}</span>
        </button>
        <button
          type="button"
          className={styles.replyCount}
          aria-expanded={repliesOpen}
          onClick={() => setShowReplies(!repliesOpen)}
        >
          {post.replyCount} phản hồi
        </button>
      </footer>
      {heart.error && !heart.pending && (
        <p className={styles.formError} role="alert">
          {postErrorMessage(heart.error, "Không thể cập nhật lượt thả tim.")}
        </p>
      )}
      {!repliesOpen ? (
        <button type="button" className={styles.replyToggle} onClick={() => setShowReplies(true)}>
          <MessageCircle size={17} aria-hidden="true" /> Trả lời
          {!post.allowReplies && <span className={styles.muted}> (đã tắt phản hồi)</span>}
        </button>
      ) : (
        <PostReplies
          classId={post.classId}
          postId={post.id}
          allowReplies={post.allowReplies}
          viewer={viewer}
          highlightId={highlightReplyId}
        />
      )}
    </article>
  );
}
