import { useLayoutEffect, useRef, type ReactNode } from "react";
import { ArrowLeft } from "lucide-react";
import { Link } from "react-router-dom";
import styles from "./Space.module.css";

/**
 * Workspace: the dark page bar over [left | body] and, when given, a full-height right column.
 * Compose the bar with BarTitle, BarTabs and BarActions (spec §7).
 *
 * `pane` makes it a list ↔ detail workspace (Tin nhắn): on narrow screens only that pane shows and fills the screen
 * under the navbar (the bar is hidden while the detail is open; the detail brings its own back button). Without it the
 * columns stack on narrow screens.
 */
export function SpaceGrid({
  head,
  left,
  body,
  side,
  flush = false,
  pane,
  label,
}: {
  head: ReactNode;
  left: ReactNode;
  body: ReactNode;
  side?: ReactNode;
  flush?: boolean;
  pane?: "left" | "body";
  /** Accessible names of the left column and the body. */
  label?: { left?: string; body?: string };
}) {
  const ref = useFillScreen(pane !== undefined);
  return (
    <main
      ref={ref}
      className={styles.grid}
      data-two={side === undefined || undefined}
      data-pane={pane}
    >
      <header className={styles.head} data-surface="dark">
        {head}
      </header>
      <aside className={styles.left} aria-label={label?.left ?? "Chi tiết"}>
        {left}
      </aside>
      <section className={styles.body} data-flush={flush || undefined} aria-label={label?.body}>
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

/**
 * Below 900px the navbar wraps to two rows, so its height is no longer --nav-h: measure where the workspace starts
 * and fill exactly the rest of the screen (otherwise a composer at the bottom falls below the fold).
 */
function useFillScreen(enabled: boolean) {
  const ref = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const page = ref.current;
    if (!enabled || !page) return;
    const narrow = window.matchMedia("(max-width: 900px)");
    const measure = () => {
      // The shell zoom is 1 at these widths, so screen px are CSS px.
      if (narrow.matches)
        page.style.setProperty(
          "--grid-top",
          `${Math.round(page.getBoundingClientRect().top + window.scrollY)}px`,
        );
      else page.style.removeProperty("--grid-top");
    };
    measure();
    void document.fonts?.ready.then(measure);
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [enabled]);
  return ref;
}

/**
 * Single-column page with the same dark bar (gradebook, practice sets, profile, catalogue):
 * a flush body of SpaceSections separated by 1 px lines.
 */
export function SpacePage({
  head,
  children,
  wide = false,
  labelledBy,
}: {
  head: ReactNode;
  children: ReactNode;
  /** Use the full width (wide tables such as the gradebook). */
  wide?: boolean;
  /** Id of the bar title (BarTitle `id`) naming the page landmark. */
  labelledBy?: string;
}) {
  return (
    <main className={styles.page} aria-labelledby={labelledBy}>
      <header className={styles.head} data-surface="dark">
        {head}
      </header>
      <div className={styles.pageBody} data-wide={wide || undefined}>
        {children}
      </div>
    </main>
  );
}

/** A block of a SpacePage body: optional heading row (title, note, actions), then content. */
export function SpaceSection({
  title,
  note,
  actions,
  children,
  label,
}: {
  title?: ReactNode;
  note?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  /** Accessible name when there is no visible title. */
  label?: string;
}) {
  return (
    <section className={styles.section} aria-label={label}>
      {(title || note || actions) && (
        <div className={styles.sectionHead}>
          {title && <h2>{title}</h2>}
          {note && <p>{note}</p>}
          {actions && <div className={styles.sectionActions}>{actions}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

/** Page bar, left: back button (nested pages), title and its context after a thin divider. */
export function BarTitle({
  title,
  context,
  back,
  id,
}: {
  title: ReactNode;
  context?: ReactNode;
  back?: { label: string; to?: string; onClick?: () => void };
  /** Lets the page landmark point at its title (SpacePage `labelledBy`). */
  id?: string;
}) {
  return (
    <>
      {back &&
        (back.to ? (
          <Link to={back.to} className={styles.back} aria-label={back.label} title={back.label}>
            <ArrowLeft size={17} />
          </Link>
        ) : (
          <button
            type="button"
            className={styles.back}
            aria-label={back.label}
            title={back.label}
            onClick={back.onClick}
          >
            <ArrowLeft size={17} />
          </button>
        ))}
      <h1 id={id}>
        {title}
        {context ? <span>{context}</span> : null}
      </h1>
    </>
  );
}

export interface BarTab<T extends string> {
  value: T;
  label: string;
  /** Link tabs (addressable views); without it the tab is a button calling onChange. */
  to?: string;
}

/** Page bar view switch: the picked tab is white, the others light text. */
export function BarTabs<T extends string>({
  label,
  value,
  tabs,
  onChange,
}: {
  label: string;
  value: T;
  tabs: BarTab<T>[];
  onChange?: (value: T) => void;
}) {
  return (
    <nav className={styles.switch} aria-label={label}>
      {tabs.map((tab) =>
        tab.to ? (
          <Link key={tab.value} to={tab.to} aria-current={tab.value === value ? "page" : undefined}>
            {tab.label}
          </Link>
        ) : (
          <button
            key={tab.value}
            type="button"
            aria-pressed={tab.value === value}
            onClick={() => onChange?.(tab.value)}
          >
            {tab.label}
          </button>
        ),
      )}
    </nav>
  );
}

/** Page bar, right end: tabs, then secondary actions, then the one primary action. */
export function BarActions({ children }: { children: ReactNode }) {
  return <div className={styles.headEnd}>{children}</div>;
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
