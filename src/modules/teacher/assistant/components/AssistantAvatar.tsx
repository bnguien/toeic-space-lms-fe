import mascot from "@/assets/mascot/oy2-hello.png";

import styles from "./TeacherAssistant.module.css";

/** The TOEICSpace seashell (same picture as the navbar logo), as the assistant's face. */
export function AssistantAvatar({ size = "sm" }: { size?: "xs" | "sm" | "md" | "lg" | "fab" }) {
  return (
    <span className={styles.avatar} data-size={size} aria-hidden="true">
      <img src={mascot} alt="" draggable={false} />
    </span>
  );
}
