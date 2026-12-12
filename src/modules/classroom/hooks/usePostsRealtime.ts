import { useEffect, useRef, useState } from "react";
import { useQueryClient, type QueryKey } from "@tanstack/react-query";
import { useAuthStore } from "@/modules/auth";
import {
  ClassroomHubClient,
  createHub,
  type HubStatus,
  type PostChange,
  type PostEvent,
} from "../api/classroomHub";
import { postKeys, type ClassPost, type PostPage } from "../api/posts.api";
import { forgetPost, refreshPost } from "./useClassPosts";

const signedInUser = () => {
  const auth = useAuthStore.getState();
  return auth.status === "authenticated" ? (auth.user?.id ?? null) : null;
};

/** The application-wide ClassroomHub connection; the token comes from the existing auth session. */
export const classroomHub = new ClassroomHubClient(createHub, () => ({
  userId: signedInUser(),
  accessToken: useAuthStore.getState().accessToken,
}));

// Sign-out or another account in this tab: stop the connection before anything else can arrive.
let lastUser = signedInUser();
useAuthStore.subscribe(() => {
  const user = signedInUser();
  if (user === lastUser) return;
  lastUser = user;
  classroomHub.dispose();
});

const COALESCE_MS = 300;

/**
 * Keeps one class's cached posts in step with ClassroomHub. Events are only invalidation signals:
 * every change is read again from REST, bursts are merged into one request per query, and events of
 * other classes never touch this class's queries.
 */
export function usePostsRealtime(
  classId: string,
  enabled: boolean,
  onDenied: () => void,
  hub: ClassroomHubClient = classroomHub,
) {
  const client = useQueryClient();
  const userId = useAuthStore((s) => (s.status === "authenticated" ? (s.user?.id ?? null) : null));
  const [status, setStatus] = useState<HubStatus>("disconnected");
  const denied = useRef(onDenied);
  useEffect(() => {
    denied.current = onDenied;
  }, [onDenied]);

  useEffect(() => {
    if (!enabled || !userId || !classId) return;
    const subscribedAt = Date.now();
    let active = true;
    const keys = new Map<string, QueryKey>();
    const posts = new Set<string>();
    let timer: ReturnType<typeof setTimeout> | undefined;

    const flush = () => {
      timer = undefined;
      if (!active) return;
      for (const queryKey of keys.values()) void client.invalidateQueries({ queryKey });
      for (const postId of posts) void refreshPost(client, classId, postId).catch(() => undefined);
      keys.clear();
      posts.clear();
    };
    const schedule = () => {
      timer ??= setTimeout(flush, COALESCE_MS);
    };
    const invalidate = (queryKey: QueryKey) => {
      keys.set(JSON.stringify(queryKey), queryKey);
      schedule();
    };
    const shown = (postId: string) =>
      Boolean(client.getQueryData(postKeys.detail(classId, postId))) ||
      Boolean(
        client
          .getQueryData<{ pages: PostPage<ClassPost>[] }>(postKeys.feed(classId))
          ?.pages.some((page) => page.items.some((item) => item.id === postId)),
      );
    const reread = (postId: string) => {
      if (!shown(postId)) return;
      posts.add(postId);
      schedule();
    };

    const onEvent = (name: PostEvent, change: PostChange) => {
      if (!active) return;
      const { postId } = change;
      switch (name) {
        case "PostCreated":
        case "PostPinnedChanged":
          invalidate(postKeys.feed(classId));
          break;
        case "PostVisibilityChanged":
          invalidate(postKeys.feed(classId));
          invalidate(postKeys.detail(classId, postId));
          break;
        case "PostDeleted":
          posts.delete(postId);
          forgetPost(client, classId, postId);
          break;
        case "PostUpdated":
        case "PostReplyPermissionChanged":
        case "PostHeartChanged":
          // The event never carries counts or isHeartedByMe: read the post for this viewer.
          reread(postId);
          break;
        case "PostReplyCreated":
        case "PostReplyDeleted":
          invalidate(postKeys.replies(classId, postId));
          reread(postId);
          break;
        case "PostReplyUpdated":
          invalidate(postKeys.replies(classId, postId));
          break;
      }
    };

    const unsubscribe = hub.subscribe(userId, classId, {
      onEvent,
      onStatus: (next) => {
        if (active) setStatus(next);
      },
      onDenied: () => {
        if (active) denied.current();
      },
      onJoined: (rejoined) => {
        if (!active) return;
        if (rejoined) {
          void client.invalidateQueries({ queryKey: postKeys.all(classId) });
          return;
        }
        // Cached data from an earlier visit may predate this subscription.
        const state = client.getQueryState(postKeys.feed(classId));
        if (state?.dataUpdatedAt && state.dataUpdatedAt < subscribedAt)
          void client.invalidateQueries({ queryKey: postKeys.feed(classId) });
      },
    });
    return () => {
      active = false;
      clearTimeout(timer);
      unsubscribe();
    };
  }, [classId, client, enabled, hub, userId]);

  return enabled ? status : "disconnected";
}
