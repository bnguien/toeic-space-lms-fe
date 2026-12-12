import { Link } from "react-router-dom";
import { formatDateTime } from "@/modules/assignments";
import type { ClassPost } from "../../api/posts.api";
import { resourceLink, type PostSpace } from "../../utils/posts";
import styles from "./ClassroomPosts.module.css";

/** Card for an automatic LMS post; shows only the public fields the Backend returns. */
export function PostResource({ post, space }: { post: ClassPost; space: PostSpace }) {
  const link = resourceLink(post, space);
  const resource = post.resource;
  let details: string[] = [];
  if (post.postType === "Assignment" && resource) {
    details = [resource.dueAt ? `Hạn nộp: ${formatDateTime(resource.dueAt)}` : "Không có hạn nộp"];
  } else if (post.postType === "Material") {
    details = [resource?.kind === "Link" ? "Liên kết" : "Tệp tài liệu"];
    if (resource?.classSessionId) details.push("Tài liệu theo buổi học");
  } else if (post.content.trim()) details = [post.content.trim()];
  return (
    <div className={styles.resource} data-kind={post.postType}>
      <div className={styles.resourceHead}>
        <strong>{post.title || "Hoạt động lớp học"}</strong>
      </div>
      {details.map((line) => (
        <p key={line}>{line}</p>
      ))}
      {link && (
        <Link className={styles.resourceAction} to={link.to}>
          {link.label}
        </Link>
      )}
    </div>
  );
}
