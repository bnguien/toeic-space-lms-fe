import { useCallback, useRef, type PointerEvent as ReactPointerEvent } from "react";

/** Clicks that land on these keep their normal behaviour instead of starting a drag. */
const INTERACTIVE =
  "a, button, input, select, textarea, label, [role='button'], [contenteditable='true']";
/** Pixels the pointer must travel before a press becomes a drag, so ordinary clicks still work. */
const DRAG_THRESHOLD = 4;

/**
 * Grab-and-drag panning for a wide scroll area (e.g. a gradebook matrix): press the mouse on an empty part of the
 * area and drag to scroll both ways. Touch and pen keep native scrolling; interactive children are never hijacked.
 */
export function useDragScroll<T extends HTMLElement>() {
  const ref = useRef<T | null>(null);
  const drag = useRef<{ x: number; y: number; left: number; top: number; active: boolean } | null>(
    null,
  );

  const onPointerDown = useCallback((event: ReactPointerEvent<T>) => {
    const el = ref.current;
    if (!el || event.pointerType !== "mouse" || event.button !== 0) return;
    if ((event.target as Element).closest(INTERACTIVE)) return;
    drag.current = {
      x: event.clientX,
      y: event.clientY,
      left: el.scrollLeft,
      top: el.scrollTop,
      active: false,
    };
  }, []);

  const onPointerMove = useCallback((event: ReactPointerEvent<T>) => {
    const el = ref.current;
    const state = drag.current;
    if (!el || !state) return;
    const dx = event.clientX - state.x;
    const dy = event.clientY - state.y;
    if (!state.active) {
      if (Math.abs(dx) < DRAG_THRESHOLD && Math.abs(dy) < DRAG_THRESHOLD) return;
      state.active = true;
      el.setPointerCapture(event.pointerId);
      el.dataset.dragging = "";
    }
    el.scrollLeft = state.left - dx;
    el.scrollTop = state.top - dy;
  }, []);

  const end = useCallback((event: ReactPointerEvent<T>) => {
    const el = ref.current;
    if (el && drag.current?.active) {
      if (el.hasPointerCapture(event.pointerId)) el.releasePointerCapture(event.pointerId);
      delete el.dataset.dragging;
    }
    drag.current = null;
  }, []);

  return { ref, onPointerDown, onPointerMove, onPointerUp: end, onPointerCancel: end };
}
