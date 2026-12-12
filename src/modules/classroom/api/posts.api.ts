import { httpClient } from "@/services/http";

/** Manual types are created by members; the others are published by the Backend from LMS activity. */
export type ManualPostType = "Announcement" | "Discussion";
export type PostType = ManualPostType | "Assignment" | "Material" | "Session";

export type PostFile = {
  id: string;
  fileName: string;
  contentType: string;
  sizeBytes: number;
};

/** Only automatic posts carry a resource. Kind is Test/PracticeSet/FileAssignment, File/Link or session/schedule/meeting/room. */
export type PostResource = {
  kind: string;
  classSessionId?: string | null;
  availableFrom?: string | null;
  dueAt?: string | null;
  closeAt?: string | null;
};

export type ClassPost = {
  id: string;
  classId: string;
  postType: PostType;
  authorId: string | null;
  authorName: string;
  avatarUrl: string | null;
  title: string | null;
  content: string;
  createdAt: string;
  updatedAt: string;
  isPinned: boolean;
  pinnedAt: string | null;
  allowReplies: boolean;
  referenceId: string | null;
  replyCount: number;
  heartCount: number;
  isHeartedByMe: boolean;
  attachments: PostFile[];
  resource?: PostResource;
};

export type PostReply = {
  id: string;
  postId: string;
  authorId: string;
  authorName: string;
  avatarUrl: string | null;
  content: string;
  createdAt: string;
  updatedAt: string;
};

export type PostHeart = { postId: string; heartCount: number; isHeartedByMe: boolean };
export type PostPage<T> = { items: T[]; page: number; pageSize: number; totalCount: number };

export const POSTS_PAGE_SIZE = 20;
export const REPLIES_PAGE_SIZE = 20;

/** Every key starts with the class, so switching classes never reads another class's cache. */
export const postKeys = {
  all: (classId: string) => ["class-posts", classId] as const,
  feed: (classId: string) => ["class-posts", classId, "feed"] as const,
  detail: (classId: string, postId: string) => ["class-posts", classId, "post", postId] as const,
  replies: (classId: string, postId: string) =>
    ["class-posts", classId, "replies", postId] as const,
};

const base = (classId: string) => `/classroom/api/v1/classes/${classId}/posts`;

export const postsApi = {
  list: async (classId: string, page: number, signal?: AbortSignal) =>
    (
      await httpClient.get<PostPage<ClassPost>>(base(classId), {
        params: { page, pageSize: POSTS_PAGE_SIZE },
        signal,
      })
    ).data,
  get: async (classId: string, postId: string, signal?: AbortSignal) =>
    (await httpClient.get<ClassPost>(`${base(classId)}/${postId}`, { signal })).data,
  create: async (
    classId: string,
    input: {
      postType: ManualPostType;
      title: string | null;
      content: string;
      attachmentIds: string[];
    },
  ) => (await httpClient.post<{ id: string }>(base(classId), input)).data,
  update: async (
    classId: string,
    postId: string,
    input: { title: string | null; content: string },
  ) => void (await httpClient.put(`${base(classId)}/${postId}`, input)),
  remove: async (classId: string, postId: string) =>
    void (await httpClient.delete(`${base(classId)}/${postId}`)),
  setPinned: async (classId: string, postId: string, isPinned: boolean) =>
    void (await httpClient.put(`${base(classId)}/${postId}/pin`, { isPinned })),
  setAllowReplies: async (classId: string, postId: string, allowReplies: boolean) =>
    void (await httpClient.put(`${base(classId)}/${postId}/reply-permission`, { allowReplies })),
  replies: async (classId: string, postId: string, page: number, signal?: AbortSignal) =>
    (
      await httpClient.get<PostPage<PostReply>>(`${base(classId)}/${postId}/replies`, {
        params: { page, pageSize: REPLIES_PAGE_SIZE },
        signal,
      })
    ).data,
  createReply: async (classId: string, postId: string, content: string) =>
    (await httpClient.post<{ id: string }>(`${base(classId)}/${postId}/replies`, { content })).data,
  updateReply: async (classId: string, postId: string, replyId: string, content: string) =>
    void (await httpClient.put(`${base(classId)}/${postId}/replies/${replyId}`, { content })),
  removeReply: async (classId: string, postId: string, replyId: string) =>
    void (await httpClient.delete(`${base(classId)}/${postId}/replies/${replyId}`)),
  heart: async (classId: string, postId: string, on: boolean) =>
    (on
      ? await httpClient.put<PostHeart>(`${base(classId)}/${postId}/heart`)
      : await httpClient.delete<PostHeart>(`${base(classId)}/${postId}/heart`)
    ).data,
  upload: async (
    classId: string,
    file: File,
    options: { signal?: AbortSignal; onProgress?: (ratio: number) => void } = {},
  ) => {
    const body = new FormData();
    body.append("file", file);
    return (
      await httpClient.post<PostFile>(`${base(classId)}/uploads`, body, {
        headers: { "Content-Type": undefined },
        // Large files over slow links outlast the default 30 s request timeout.
        timeout: 0,
        signal: options.signal,
        onUploadProgress: (event) => {
          if (event.total) options.onProgress?.(event.loaded / event.total);
        },
      })
    ).data;
  },
  discardUpload: async (classId: string, attachmentId: string) =>
    void (await httpClient.delete(`${base(classId)}/uploads/${attachmentId}`)),
  removeAttachment: async (classId: string, postId: string, attachmentId: string) =>
    void (await httpClient.delete(`${base(classId)}/${postId}/attachments/${attachmentId}`)),
  /** A fresh signed URL valid for a few minutes. Never store it. */
  downloadUrl: async (classId: string, postId: string, attachmentId: string) =>
    (
      await httpClient.get<{ url: string }>(
        `${base(classId)}/${postId}/attachments/${attachmentId}/download`,
      )
    ).data.url,
};
