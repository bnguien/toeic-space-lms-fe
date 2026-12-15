import { useState } from "react";
import styles from "./Messaging.module.css";

/** Profile picture with initials as fallback (also when the image fails to load). */
export function UserAvatar({
  name,
  url,
  size = "md",
}: {
  name: string;
  url?: string | null;
  size?: "sm" | "md";
}) {
  const [failed, setFailed] = useState(false);
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(-2)
    .map((part) => part[0] ?? "")
    .join("")
    .toUpperCase();
  return (
    <span className={styles.avatar} data-size={size} aria-hidden="true">
      {url && !failed ? <img src={url} alt="" onError={() => setFailed(true)} /> : initials || "?"}
    </span>
  );
}
