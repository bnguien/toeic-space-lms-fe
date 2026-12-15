import { create } from "zustand";

/**
 * Where the assistant is opened from. By default a floating button; a page whose bottom-right corner holds content
 * (the message composer) docks the entry in its dark bar instead, and the floating button steps aside while it is
 * mounted. The widget publishes its pending count and busy state so a docked entry shows the same badge.
 */
interface AssistantDock {
  open: boolean;
  /** Docked entries currently mounted. */
  docks: number;
  pending: number;
  busy: boolean;
  setOpen: (open: boolean) => void;
  /** Registers a docked entry; returns its cleanup. */
  dock: () => () => void;
  publish: (state: { pending: number; busy: boolean }) => void;
}

export const useAssistantDock = create<AssistantDock>((set) => ({
  open: false,
  docks: 0,
  pending: 0,
  busy: false,
  setOpen: (open) => set({ open }),
  dock: () => {
    set((state) => ({ docks: state.docks + 1 }));
    return () => set((state) => ({ docks: Math.max(0, state.docks - 1) }));
  },
  publish: ({ pending, busy }) =>
    set((state) => (state.pending === pending && state.busy === busy ? state : { pending, busy })),
}));
