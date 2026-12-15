import type { MouseEvent, ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { Link } from "react-router-dom";

import { cx } from "../types";
import { CARD_ART, type CardArt } from "./cardArt";
import styles from "./MediaCard.module.css";

export interface MediaCardProps {
  title: string;
  /** Short chips under the title (Part, level, question count, duration…). */
  chips?: ReactNode[];
  /** One muted line under the title (code, teacher…), before the chips. */
  subtitle?: ReactNode;
  /** Artwork band: a built-in art name or an image URL. */
  art: CardArt | (string & {});
  /** Small icon chip on the art, top-left. */
  icon?: ReactNode;
  /** Top-right of the art: a status badge or the card's menu. Stays clickable. */
  corner?: ReactNode;
  /** Free content between the chips and the footer (figures, a progress bar). */
  children?: ReactNode;
  /** Left of the footer: one or two facts. */
  footer?: ReactNode;
  /** Right of the footer, with a chevron (e.g. "Mở lớp"). */
  action?: string;
  /** Router destination; with `onOpen` a plain click calls `onOpen` and modified clicks keep the link. */
  to?: string;
  onOpen?: () => void;
  /** Dashed border (paused class, draft set). */
  muted?: boolean;
  selected?: boolean;
  className?: string;
}

/**
 * The one card of the teacher and student spaces (spec §10): an art band, a title clamped to two
 * lines, chips, then a footer. The title is the link; it stretches over the whole card, while the
 * corner slot (menu, badge) stays clickable on top.
 */
export function MediaCard({
  title,
  chips = [],
  subtitle,
  art,
  icon,
  corner,
  children,
  footer,
  action,
  to,
  onOpen,
  muted = false,
  selected = false,
  className,
}: MediaCardProps) {
  const image = art in CARD_ART ? CARD_ART[art as CardArt] : art;
  const open = (event: MouseEvent) => {
    if (!onOpen) return;
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
      return;
    event.preventDefault();
    onOpen();
  };
  const label = (
    <span className={styles.titleText} title={title}>
      {title}
    </span>
  );

  return (
    <article
      className={cx(styles.card, className)}
      data-muted={muted || undefined}
      data-selected={selected || undefined}
    >
      <div className={styles.art} style={{ backgroundImage: `url("${image}")` }}>
        {icon && (
          <span className={styles.icon} aria-hidden="true">
            {icon}
          </span>
        )}
        {corner && <div className={styles.corner}>{corner}</div>}
      </div>
      <div className={styles.body}>
        <h3 className={styles.title}>
          {to ? (
            <Link to={to} className={styles.link} onClick={open}>
              {label}
            </Link>
          ) : (
            <button type="button" className={styles.link} onClick={onOpen}>
              {label}
            </button>
          )}
        </h3>
        {subtitle && <p className={styles.subtitle}>{subtitle}</p>}
        {chips.length > 0 && (
          <ul className={styles.chips}>
            {chips.map((chip, index) => (
              <li key={index}>{chip}</li>
            ))}
          </ul>
        )}
        {children && <div className={styles.extra}>{children}</div>}
      </div>
      {(footer || action) && (
        <div className={styles.footer}>
          <span className={styles.facts}>{footer}</span>
          {action && (
            <span className={styles.action} aria-hidden="true">
              {action}
              <ChevronRight size={15} />
            </span>
          )}
        </div>
      )}
    </article>
  );
}

/** Responsive grid of MediaCards: as many 240 px+ columns as fit. */
export function MediaCardGrid({
  children,
  label,
  className,
}: {
  children: ReactNode;
  label?: string;
  className?: string;
}) {
  return (
    <div className={cx(styles.grid, className)} role="list" aria-label={label}>
      {children}
    </div>
  );
}

/** One cell of a MediaCardGrid. */
export function MediaCardItem({ children }: { children: ReactNode }) {
  return (
    <div role="listitem" className={styles.item}>
      {children}
    </div>
  );
}
