import { useRef } from "react";
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type InfiniteData,
  type QueryClient,
} from "@tanstack/react-query";
import {
  postKeys,
  postsApi,
  type ClassPost,
  type ManualPostType,
  type PostPage,
} from "../api/posts.api";
import { isPostGone } from "../utils/posts";

type Feed = InfiniteData<PostPage<ClassPost>, number>;

const nextPage = <T>(last: PostPage<T>, pages: PostPage<T>[]) =>
  pages.reduce((sum, page) => sum + page.items.length, 0) < last.totalCount && last.items.length
    ? last.page + 1
    : undefined;

/**
 * Keeps server order and drops repeats: offset pages shift when a post is created or pinned
 * between two page requests, so the same post can appear on two pages.
 */
export function uniqueById<T extends { id: string }>(pages: { items: T[] }[] | undefined) {
  const seen = new Set<string>();
  const items: T[] = [];
  for (const page of pages ?? [])
    for (const item of page.items)
      if (!seen.has(item.id)) {
        seen.add(item.id);
        items.push(item);
      }
  return items;
}

export function useClassPostFeed(classId: string, enabled = true) {
  return useInfiniteQuery({
    queryKey: postKeys.feed(classId),
    queryFn: ({ pageParam, signal }) => postsApi.list(classId, pageParam, signal),
    initialPageParam: 1,
    getNextPageParam: nextPage,
    enabled,
    staleTime: 30_000,
  });
}

export function usePostDetail(classId: string, postId: string | null) {
  return useQuery({
    queryKey: postKeys.detail(classId, postId ?? ""),
    queryFn: ({ signal }) => postsApi.get(classId, postId ?? "", signal),
    enabled: Boolean(postId),
    retry: false,
  });
}

export function usePostReplies(classId: string, postId: string, enabled: boolean) {
  return useInfiniteQuery({
    queryKey: postKeys.replies(classId, postId),
    queryFn: ({ pageParam, signal }) => postsApi.replies(classId, postId, pageParam, signal),
    initialPageParam: 1,
    getNextPageParam: nextPage,
    enabled,
    retry: false,
  });
}

/** Applies one change to the post wherever it is cached: feed pages and detail. */
export function patchPost(
  client: QueryClient,
  classId: string,
  postId: string,
  patch: (post: ClassPost) => ClassPost,
) {
  client.setQueryData<Feed>(
    postKeys.feed(classId),
    (feed) =>
      feed && {
        ...feed,
        pages: feed.pages.map((page) => ({
          ...page,
          items: page.items.map((item) => (item.id === postId ? patch(item) : item)),
        })),
      },
  );
  client.setQueryData<ClassPost>(postKeys.detail(classId, postId), (post) => post && patch(post));
}

export function forgetPost(client: QueryClient, classId: string, postId: string) {
  client.setQueryData<Feed>(
    postKeys.feed(classId),
    (feed) =>
      feed && {
        ...feed,
        pages: feed.pages.map((page) => ({
          ...page,
          items: page.items.filter((item) => item.id !== postId),
        })),
      },
  );
  client.removeQueries({ queryKey: postKeys.replies(classId, postId) });
  // Keep the detail entry as an error so a deep link shows “no longer available”.
  void client.invalidateQueries({ queryKey: postKeys.detail(classId, postId) });
}

/**
 * Reads one post again and writes it into the feed. Cheaper than refetching every loaded feed page
 * when only counters or permissions changed; concurrent calls share one request.
 */
export async function refreshPost(client: QueryClient, classId: string, postId: string) {
  try {
    const post = await client.fetchQuery({
      queryKey: postKeys.detail(classId, postId),
      queryFn: ({ signal }) => postsApi.get(classId, postId, signal),
      staleTime: 0,
      retry: false,
    });
    patchPost(client, classId, postId, () => post);
  } catch (cause) {
    if (isPostGone(cause)) forgetPost(client, classId, postId);
    else throw cause;
  }
}

export function usePostActions(classId: string) {
  const client = useQueryClient();
  const feedChanged = () => client.invalidateQueries({ queryKey: postKeys.feed(classId) });
  const reread = (postId: string) => refreshPost(client, classId, postId).catch(() => undefined);
  const reconcile = (postId: string) => (cause: unknown) => {
    if (isPostGone(cause)) forgetPost(client, classId, postId);
    else void reread(postId);
  };

  const create = useMutation({
    mutationFn: (input: {
      postType: ManualPostType;
      title: string | null;
      content: string;
      attachmentIds: string[];
    }) => postsApi.create(classId, input),
    onSuccess: feedChanged,
  });
  const update = useMutation({
    mutationFn: ({ postId, ...input }: { postId: string; title: string | null; content: string }) =>
      postsApi.update(classId, postId, input),
    onSuccess: (_, { postId }) => reread(postId),
    onError: (cause, { postId }) => reconcile(postId)(cause),
  });
  const remove = useMutation({
    mutationFn: (postId: string) => postsApi.remove(classId, postId),
    onSuccess: (_, postId) => {
      forgetPost(client, classId, postId);
      void feedChanged();
    },
    onError: (cause, postId) => reconcile(postId)(cause),
  });
  const pin = useMutation({
    mutationFn: ({ postId, isPinned }: { postId: string; isPinned: boolean }) =>
      postsApi.setPinned(classId, postId, isPinned),
    // Server order decides where a pinned post goes.
    onSuccess: feedChanged,
    onError: (cause, { postId }) => reconcile(postId)(cause),
  });
  const allowReplies = useMutation({
    mutationFn: ({ postId, allow }: { postId: string; allow: boolean }) =>
      postsApi.setAllowReplies(classId, postId, allow),
    onSuccess: (_, { postId }) => reread(postId),
    onError: (cause, { postId }) => reconcile(postId)(cause),
  });
  const removeAttachment = useMutation({
    mutationFn: ({ postId, attachmentId }: { postId: string; attachmentId: string }) =>
      postsApi.removeAttachment(classId, postId, attachmentId),
    onSuccess: (_, { postId }) => reread(postId),
    onError: (cause, { postId }) => reconcile(postId)(cause),
  });
  return { create, update, remove, pin, allowReplies, removeAttachment };
}

/**
 * Heart with an optimistic toggle. One request per post at a time: clicks while a request is in
 * flight are ignored, the response replaces the guess and a failure restores the previous state.
 */
export function usePostHeart(classId: string, postId: string) {
  const client = useQueryClient();
  const busy = useRef(false);
  const mutation = useMutation({
    mutationFn: (on: boolean) => postsApi.heart(classId, postId, on),
    onMutate: async (on) => {
      // A feed or detail read already in flight would overwrite the optimistic state: cancel it
      // and read again once the heart request settled.
      const keys = [postKeys.feed(classId), postKeys.detail(classId, postId)];
      const interrupted = keys.some((queryKey) => client.isFetching({ queryKey }) > 0);
      await Promise.all(keys.map((queryKey) => client.cancelQueries({ queryKey })));
      patchPost(client, classId, postId, (post) => ({
        ...post,
        isHeartedByMe: on,
        heartCount: Math.max(0, post.heartCount + (on ? 1 : -1)),
      }));
      return { interrupted };
    },
    onSuccess: ({ heartCount, isHeartedByMe }) =>
      patchPost(client, classId, postId, (post) => ({ ...post, heartCount, isHeartedByMe })),
    onError: (cause, on) => {
      patchPost(client, classId, postId, (post) => ({
        ...post,
        isHeartedByMe: !on,
        heartCount: Math.max(0, post.heartCount + (on ? -1 : 1)),
      }));
      if (isPostGone(cause)) forgetPost(client, classId, postId);
      else void refreshPost(client, classId, postId).catch(() => undefined);
    },
    onSettled: (_data, _error, _on, context) => {
      busy.current = false;
      if (context?.interrupted) void client.invalidateQueries({ queryKey: postKeys.feed(classId) });
    },
  });
  return {
    pending: mutation.isPending,
    error: mutation.error,
    toggle: (current: boolean) => {
      if (busy.current) return;
      busy.current = true;
      mutation.mutate(!current);
    },
  };
}

export function useReplyActions(classId: string, postId: string) {
  const client = useQueryClient();
  const changed = () => {
    void client.invalidateQueries({ queryKey: postKeys.replies(classId, postId) });
    // replyCount and allowReplies live on the post.
    void refreshPost(client, classId, postId).catch(() => undefined);
  };
  const create = useMutation({
    mutationFn: (content: string) => postsApi.createReply(classId, postId, content),
    onSuccess: changed,
    onError: changed,
  });
  const update = useMutation({
    mutationFn: ({ replyId, content }: { replyId: string; content: string }) =>
      postsApi.updateReply(classId, postId, replyId, content),
    onSuccess: changed,
  });
  const remove = useMutation({
    mutationFn: (replyId: string) => postsApi.removeReply(classId, postId, replyId),
    onSuccess: changed,
    onError: changed,
  });
  return { create, update, remove };
}
