import { useCallback, useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { MessageSquare, Plus, RefreshCw, WifiOff } from "lucide-react";
import { env } from "@/config/env";
import { useCurrentUser } from "@/modules/auth";
import {
  Button,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Skeleton,
  toast,
} from "@/shared/components/ui";
import { postKeys, type ClassPost } from "../../api/posts.api";
import {
  useClassPostFeed,
  usePostActions,
  usePostDetail,
  uniqueById,
} from "../../hooks/useClassPosts";
import { usePostsRealtime } from "../../hooks/usePostsRealtime";
import {
  isClassAccessLost,
  isFeatureUnavailable,
  isPostGone,
  isStaff,
  postErrorMessage,
  type PostSpace,
  type Viewer,
} from "../../utils/posts";
import { PostCard } from "./PostCard";
import { PostComposer } from "./PostComposer";

import styles from "./ClassroomPosts.module.css";

function Unavailable() {
  return (
    <section className={styles.state} aria-label="Bài đăng của lớp">
      <span className={styles.stateIcon} aria-hidden="true">
        <MessageSquare size={30} />
      </span>
      <h2>Bài đăng của lớp</h2>
      <p>Tính năng bài đăng chưa được bật trên hệ thống này.</p>
    </section>
  );
}

/**
 * The class feed used by both Teacher Space and Student Space. Only links to other screens
 * depend on the space; permissions come from the signed-in role and each post's data.
 */
export function ClassroomPosts({ classId, space }: { classId: string; space: PostSpace }) {
  const user = useCurrentUser();
  if (!env.classroomPosts) return <Unavailable />;
  if (!user) return null;
  // A new class (or account) starts with fresh local state; cached data is keyed by class too.
  return <PostsFeed key={`${user.id}:${classId}`} classId={classId} space={space} viewer={user} />;
}

function FeedSkeleton() {
  return (
    <div className={styles.feed} role="status" aria-label="Đang tải bài đăng">
      {[0, 1].map((index) => (
        <div key={index} className={styles.card}>
          <div className={styles.cardHead}>
            <Skeleton shape="circle" width={44} height={44} />
            <div className={styles.cardMeta}>
              <Skeleton width="40%" />
              <Skeleton width="25%" />
            </div>
          </div>
          <Skeleton width="90%" />
          <Skeleton width="70%" />
        </div>
      ))}
    </div>
  );
}

function PostsFeed({
  classId,
  space,
  viewer,
}: {
  classId: string;
  space: PostSpace;
  viewer: Viewer;
}) {
  const client = useQueryClient();
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const targetId = params.get("postId");
  const targetReply = params.get("replyId");
  const [denied, setDenied] = useState(false);
  const [composer, setComposer] = useState<ClassPost | "new" | null>(null);
  const [deleting, setDeleting] = useState<ClassPost | null>(null);
  const actions = usePostActions(classId);
  const newPostButton = useRef<HTMLButtonElement>(null);

  const feed = useClassPostFeed(classId, !denied);
  const accessLost = denied || isClassAccessLost(feed.error);
  const unavailable = isFeatureUnavailable(feed.error);
  const onDenied = useCallback(() => setDenied(true), []);
  const status = usePostsRealtime(classId, !accessLost && !unavailable, onDenied);

  // Never keep another person's class data on screen once access is gone.
  useEffect(() => {
    if (accessLost) client.removeQueries({ queryKey: postKeys.all(classId) });
  }, [accessLost, classId, client]);

  const posts = uniqueById(feed.data?.pages);
  const inFeed = Boolean(targetId && posts.some((post) => post.id === targetId));
  // A deep-linked post may be far down the feed: read it directly instead of paging to it.
  const target = usePostDetail(classId, targetId && feed.isSuccess && !inFeed ? targetId : null);
  const targetPost = inFeed ? posts.find((post) => post.id === targetId) : target.data;
  const targetGone = Boolean(targetId && !inFeed && target.isError);

  const handled = useRef<string | null>(null);
  useEffect(() => {
    if (!targetId || !targetPost) return;
    const key = `${location.key}:${targetId}`;
    if (handled.current === key) return;
    const element = document.getElementById(`post-${targetId}`);
    if (!element) return;
    handled.current = key;
    element.scrollIntoView?.({ block: "start", behavior: "smooth" });
    element.focus({ preventScroll: true });
    element.dataset.highlight = "true";
    const timer = setTimeout(() => delete element.dataset.highlight, 4000);
    return () => clearTimeout(timer);
  }, [location.key, targetId, targetPost]);

  const clearTarget = () => {
    const next = new URLSearchParams(params);
    for (const key of ["postId", "replyId", "postType", "referenceId", "resourceKind"])
      next.delete(key);
    setParams(next, { replace: true });
  };

  if (unavailable) return <Unavailable />;
  if (accessLost)
    return (
      <section className={styles.state} role="alert">
        <h2>Không thể truy cập lớp học</h2>
        <p>Bạn không còn quyền xem bài đăng của lớp này.</p>
        <Link to={space === "student" ? "/my-classes?tab=classes" : "/teacher/classes"}>
          Về danh sách lớp
        </Link>
      </section>
    );

  const card = (post: ClassPost) => (
    <PostCard
      key={post.id}
      post={post}
      viewer={viewer}
      space={space}
      openReplies={post.id === targetId && Boolean(targetReply)}
      highlightReplyId={post.id === targetId ? targetReply : null}
      onEdit={setComposer}
      onDelete={(item) => {
        actions.remove.reset();
        setDeleting(item);
      }}
    />
  );

  return (
    <section className={styles.posts} aria-label="Bài đăng của lớp">
      <div className={styles.toolbar}>
        <Button
          ref={newPostButton}
          variant="primary"
          icon={<Plus size={17} />}
          onClick={() => setComposer("new")}
        >
          Đăng bài
        </Button>
        {(status === "reconnecting" || status === "disconnected") && feed.isSuccess && (
          <p className={styles.connection} role="status">
            <WifiOff size={15} aria-hidden="true" />
            {status === "reconnecting" ? "Đang kết nối lại…" : "Cập nhật trực tiếp tạm ngưng."}
            <button
              type="button"
              className={styles.linkButton}
              onClick={() => void client.invalidateQueries({ queryKey: postKeys.all(classId) })}
            >
              <RefreshCw size={14} aria-hidden="true" /> Làm mới
            </button>
          </p>
        )}
      </div>

      {targetGone && (
        <div className={styles.notice} role="alert">
          <span>
            {isPostGone(target.error)
              ? "Bài đăng từ thông báo không còn khả dụng hoặc bạn không còn quyền xem."
              : postErrorMessage(target.error, "Không tải được bài đăng từ thông báo.")}
          </span>
          <button type="button" className={styles.linkButton} onClick={clearTarget}>
            Đóng
          </button>
        </div>
      )}
      {targetId && !inFeed && target.data && (
        <div className={styles.target}>
          <p className={styles.targetLabel}>Bài đăng từ thông báo</p>
          {card(target.data)}
        </div>
      )}

      {feed.isPending ? (
        <FeedSkeleton />
      ) : feed.isError ? (
        <ErrorState
          title={postErrorMessage(feed.error, "Không tải được bài đăng.")}
          onRetry={() => void feed.refetch()}
        />
      ) : !posts.length ? (
        <EmptyState title="Lớp chưa có bài đăng nào. Hãy bắt đầu cuộc trò chuyện!" />
      ) : (
        <div className={styles.feed}>
          {posts.map(card)}
          {feed.hasNextPage && (
            <Button
              className={styles.more}
              disabled={feed.isFetchingNextPage}
              onClick={() => void feed.fetchNextPage()}
            >
              {feed.isFetchingNextPage ? "Đang tải…" : "Tải thêm bài đăng"}
            </Button>
          )}
          {feed.isFetchNextPageError && (
            <p className={styles.formError} role="alert">
              Không tải được thêm bài đăng. Vui lòng thử lại.
            </p>
          )}
        </div>
      )}

      {composer && (
        <PostComposer
          classId={classId}
          post={composer === "new" ? undefined : composer}
          canAnnounce={isStaff(viewer.role)}
          onClose={() => {
            setComposer(null);
            newPostButton.current?.focus();
          }}
          onSaved={(created) => {
            setComposer(null);
            toast.success(created ? "Đã đăng bài." : "Đã lưu bài đăng.");
          }}
          onGone={() => {
            setComposer(null);
            toast.error("Bài đăng không còn tồn tại hoặc bạn không còn quyền chỉnh sửa.");
          }}
        />
      )}
      <ConfirmDialog
        open={Boolean(deleting)}
        title="Xóa bài đăng?"
        description="Bài đăng cùng các phản hồi sẽ bị gỡ khỏi lớp."
        confirmLabel="Xóa bài đăng"
        tone="danger"
        pending={actions.remove.isPending}
        error={
          actions.remove.isError
            ? postErrorMessage(actions.remove.error, "Không thể xóa bài đăng.")
            : null
        }
        onClose={() => setDeleting(null)}
        onConfirm={() =>
          deleting &&
          !actions.remove.isPending &&
          actions.remove.mutate(deleting.id, {
            onSuccess: () => {
              setDeleting(null);
              toast.success("Đã xóa bài đăng.");
            },
          })
        }
      />
    </section>
  );
}
