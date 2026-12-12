import { useState, type ReactNode } from "react";
import styles from "./ClassroomPosts.module.css";

/** Profile picture with an initial as fallback (also when the image fails to load). */
export function Avatar({
  name,
  url,
  icon,
  size = "md",
}: {
  name: string;
  url?: string | null;
  icon?: ReactNode;
  size?: "sm" | "md";
}) {
  const [failed, setFailed] = useState(false);
  return (
    <span
      className={styles.avatar}
      data-size={size}
      data-system={icon ? true : undefined}
      aria-hidden="true"
    >
      {icon ??
        (url && !failed ? (
          <img src={url} alt="" onError={() => setFailed(true)} />
        ) : (
          (name.trim()[0] ?? "?").toUpperCase()
        ))}
    </span>
  );
}
