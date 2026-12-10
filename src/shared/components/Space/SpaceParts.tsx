import type { ReactNode } from "react";
import styles from "./Space.module.css";

/** Workspace: dark bar over [left | body] and, when given, a full-height right column. */
export function SpaceGrid({
  head,
  left,
  body,
  side,
  flush = false,
}: {
  head: ReactNode;
  left: ReactNode;
  body: ReactNode;
  side?: ReactNode;
  flush?: boolean;
}) {
  return (
    <main className={styles.grid} data-two={side === undefined || undefined}>
      <header className={styles.head}>{head}</header>
      <aside className={styles.left} aria-label="Chi tiết">
        {left}
      </aside>
      <section className={styles.body} data-flush={flush || undefined}>
        {body}
      </section>
      {side !== undefined && (
        <aside className={styles.side} aria-label="Thống kê">
          {side}
        </aside>
      )}
    </main>
  );
}

/** Progress ring; `value` is 0-100 or null (shown as "–"). */
export function Ring({ value, label }: { value: number | null; label?: string }) {
  const radius = 20;
  const length = 2 * Math.PI * radius;
  const shown = value === null ? 0 : Math.max(0, Math.min(100, value));
  return (
    <span className={styles.ring} role="img" aria-label={label ?? `${Math.round(shown)}%`}>
      <svg viewBox="0 0 46 46" aria-hidden="true">
        <circle className={styles.ringTrack} cx="23" cy="23" r={radius} />
        <circle
          className={styles.ringValue}
          cx="23"
          cy="23"
          r={radius}
          strokeDasharray={length}
          strokeDashoffset={length * (1 - shown / 100)}
          strokeLinecap="round"
        />
      </svg>
      <b>{value === null ? "–" : `${Math.round(value)}%`}</b>
    </span>
  );
}
