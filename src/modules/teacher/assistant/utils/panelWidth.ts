/**
 * Width of the assistant panel on wide screens: dragged by its left edge, kept between 360 px and
 * min(900 px, 70 % of the window), remembered in localStorage. Phones always get the full screen (CSS).
 * No app imports: the unit tests load this file directly under node.
 */

export const PANEL_MIN = 360;
export const PANEL_MAX = 900;
export const PANEL_DEFAULT = 440;
/** Arrow keys move the edge by this much (Shift: four times as much). */
export const PANEL_STEP = 24;
export const PANEL_WIDTH_KEY = "toeicspace.teacherAssistant.width";

/** Largest width for a window `viewport` px wide: 900 px, or 70 % of the window, but never under the minimum. */
export function panelMax(viewport: number): number {
  return Math.max(PANEL_MIN, Math.min(PANEL_MAX, Math.floor(viewport * 0.7)));
}

/** `width` kept inside [360, min(900, 70 % of the window)]; anything unreadable gives the default. */
export function clampPanelWidth(width: number, viewport: number): number {
  const value = Number.isFinite(width) ? Math.round(width) : PANEL_DEFAULT;
  return Math.min(panelMax(viewport), Math.max(PANEL_MIN, value));
}

/** The remembered width, clamped for this window (default when nothing valid is stored). */
export function readPanelWidth(
  storage: Pick<Storage, "getItem"> | undefined,
  viewport: number,
): number {
  let stored: number = PANEL_DEFAULT;
  try {
    const raw = storage?.getItem(PANEL_WIDTH_KEY);
    if (raw) stored = Number.parseInt(raw, 10);
  } catch {
    // Private mode or blocked storage: use the default.
  }
  return clampPanelWidth(stored, viewport);
}

export function savePanelWidth(
  storage: Pick<Storage, "setItem" | "removeItem"> | undefined,
  width: number | null,
) {
  try {
    if (width === null) storage?.removeItem(PANEL_WIDTH_KEY);
    else storage?.setItem(PANEL_WIDTH_KEY, String(Math.round(width)));
  } catch {
    // Not remembered; the panel still resizes.
  }
}
