import type { ReactNode } from "react";

import { cx } from "../types";
import styles from "./StatusView.module.css";

export interface EmptyStateProps {
  /** Mascot or illustration URL; decorative. */
  image?: string;
  title: string;
  /** One line under the title: why it is empty or what to do next. */
  description?: ReactNode;
  action?: ReactNode;
  /** "sm": compact, for a table, a list or a side column. */
  size?: "sm" | "md";
  className?: string;
}

export function EmptyState({
  image,
  title,
  description,
  action,
  size = "md",
  className,
}: EmptyStateProps) {
  return (
    <div className={cx(styles.view, className)} data-size={size} role="status">
      {image && <img className={styles.image} src={image} alt="" />}
      <p className={styles.title}>{title}</p>
      {description && <p className={styles.description}>{description}</p>}
      {action && <div className={styles.actions}>{action}</div>}
    </div>
  );
}
