import { useEffect } from "react";
import { useStore } from "zustand";
import { useAuthStore } from "@/modules/auth";
import { messagingStore } from "../store/instance";
import type { MessagingStore } from "../store/messagingStore";

export function useMessaging<T>(selector: (state: MessagingStore) => T): T {
  return useStore(messagingStore, selector);
}

export const messagingActions = () => messagingStore.getState();

/** Without realtime (connection down) the badge and the open thread fall back to polling. */
const POLL_MS = 30_000;

/**
 * Starts messaging for the signed-in teacher or student (badge + realtime) and returns the number of conversations
 * with unread messages. Mounted by the teacher and student shells, so it runs on every page of both portals.
 */
export function useMessagingSession(): number {
  const userId = useAuthStore((s) =>
    s.status === "authenticated" && (s.user?.role === "Teacher" || s.user?.role === "User")
      ? (s.user?.id ?? null)
      : null,
  );
  const hubStatus = useMessaging((s) => s.hubStatus);
  const unread = useMessaging((s) => s.unread.conversations);

  useEffect(() => {
    if (userId) messagingStore.getState().start(userId);
  }, [userId]);

  useEffect(() => {
    if (!userId) return;
    const onVisible = () => {
      if (document.visibilityState === "visible") messagingStore.getState().visible();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [userId]);

  useEffect(() => {
    if (!userId || hubStatus === "connected") return;
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void messagingStore.getState().resync();
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [userId, hubStatus]);

  return userId ? unread : 0;
}
