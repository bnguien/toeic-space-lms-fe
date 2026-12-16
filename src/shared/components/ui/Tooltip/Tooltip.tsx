import type { ReactNode } from "react";

import { cx } from "../types";
import styles from "./Tooltip.module.css";

/** Side of the trigger the bubble opens on; "-end" aligns it to the trigger's right edge. */
export type TooltipPlacement =
  "top" | "bottom" | "top-start" | "top-end" | "bottom-start" | "bottom-end";

/**
 * The bubble itself, placed inside a `tooltipHostClass` element. It repeats a name the trigger
 * already carries (aria-label), so it is hidden from assistive technology.
 */
export function TooltipBubble({
  label,
  placement = "top",
}: {
  label: ReactNode;
  placement?: TooltipPlacement;
}) {
  return (
    <span className={styles.bubble} data-placement={placement} aria-hidden="true">
      {label}
    </span>
  );
}

export interface TooltipProps {
  /** Text of the bubble. The child must carry the same name (aria-label) for screen readers. */
  label: ReactNode;
  placement?: TooltipPlacement;
  children: ReactNode;
  className?: string;
}

/**
 * A label that appears only on hover or keyboard focus (CSS only, no portal). Used for icon-only
 * controls and status icons; `IconButton tooltip` uses the same bubble.
 */
export function Tooltip({ label, placement, children, className }: TooltipProps) {
  return (
    <span className={cx(styles.host, styles.inline, className)}>
      {children}
      <TooltipBubble label={label} placement={placement} />
    </span>
  );
}
