import { isAxiosError } from "axios";
import type { UserRole } from "@/modules/auth";
import type { ClassPost, PostReply, PostType } from "../api/posts.api";

/** Limits and file table from the Backend (docs/classroom-posts.md, ClassroomFileTypes). */
export const POST_TITLE_MAX = 200;
export const POST_CONTENT_MAX = 10_000;
export const REPLY_CONTENT_MAX = 3_000;
export const POST_FILE_MAX_BYTES = 52_428_800;
export const POST_FILE_NAME_MAX = 255;
export const POST_ATTACHMENTS_MAX = 10;

const OOXML = "application/vnd.openxmlformats-officedocument.";
export const POST_FILE_TYPES: Record<string, string> = {
  pdf: "application/pdf",
  doc: "application/msword",
  xls: "application/vnd.ms-excel",
  ppt: "application/vnd.ms-powerpoint",
  docx: `${OOXML}wordprocessingml.document`,
  xlsx: `${OOXML}spreadsheetml.sheet`,
  pptx: `${OOXML}presentationml.presentation`,
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  gif: "image/gif",
  webp: "image/webp",
  mp3: "audio/mpeg",
  m4a: "audio/mp4",
  wav: "audio/wav",
  ogg: "audio/ogg",
  mp4: "video/mp4",
  mov: "video/quicktime",
  // The Backend accepts webm as audio/webm or video/webm; browsers report video/webm for unknown streams.
  webm: "video/webm",
};
export const POST_FILE_ACCEPT = Object.keys(POST_FILE_TYPES)
  .map((ext) => `.${ext}`)
  .join(",");

const extension = (name: string) => name.match(/\.([^.]+)$/)?.[1]?.toLowerCase() ?? "";

/** Rejects files the Backend would refuse, before any upload starts. */
export function postFileError(file: File): string | null {
  if (!POST_FILE_TYPES[extension(file.name)])
    return `“${file.name}” không thuộc định dạng được hỗ trợ (PDF, Office, ảnh, âm thanh, video).`;
  if (file.name.length > POST_FILE_NAME_MAX) return "Tên tệp dài hơn 255 ký tự.";
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f<]/.test(file.name))
    return `Tên tệp “${file.name}” chứa ký tự không hợp lệ.`;
  if (!file.size) return `“${file.name}” là tệp rỗng.`;
  if (file.size > POST_FILE_MAX_BYTES) return `“${file.name}” vượt quá 50 MB.`;
  return null;
}

/**
 * The Backend requires the declared MIME to match the extension and refuses octet-stream.
 * Browsers often report audio/x-m4a or an empty type, so declare the canonical type instead.
 */
export function withPostFileType(file: File): File {
  const audioWebm = extension(file.name) === "webm" && file.type === "audio/webm";
  const type = audioWebm ? "audio/webm" : POST_FILE_TYPES[extension(file.name)];
  return !type || file.type === type ? file : new File([file], file.name, { type });
}

/** Mirrors the Backend text rule: no “<” and no control characters other than tab, CR and LF. */
export function textError(value: string, max: number, label: string) {
  if (value.length > max) return `${label} tối đa ${max.toLocaleString("vi-VN")} ký tự.`;
  // eslint-disable-next-line no-control-regex
  if (/[<\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value))
    return `${label} không được chứa ký tự “<” hoặc ký tự điều khiển.`;
  return null;
}

export const isManualPost = (type: PostType) => type === "Announcement" || type === "Discussion";
export const isStaff = (role: UserRole | undefined) => role === "Admin" || role === "Teacher";

export type Viewer = { id: string; role: UserRole };

/** Presentation only: the Backend enforces every rule again. */
export function postPermissions(post: ClassPost, viewer: Viewer) {
  const staff = isStaff(viewer.role);
  const own = Boolean(post.authorId) && post.authorId === viewer.id;
  return {
    edit: own && isManualPost(post.postType) && (staff || post.postType === "Discussion"),
    remove: staff || own,
    moderate: staff,
    reply: post.allowReplies,
  };
}

export function replyPermissions(reply: PostReply, viewer: Viewer) {
  const own = reply.authorId === viewer.id;
  return { edit: own, remove: own || isStaff(viewer.role) };
}

/** Pins and hearts never touch updatedAt, so a later timestamp means the text was edited. */
export const isEdited = (item: { createdAt: string; updatedAt: string }) =>
  Date.parse(item.updatedAt) - Date.parse(item.createdAt) > 1000;

const timeFormat = new Intl.DateTimeFormat("vi-VN", {
  hour: "2-digit",
  minute: "2-digit",
});
const dateFormat = new Intl.DateTimeFormat("vi-VN", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

export function formatPostTime(value: string, now = new Date()) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const day = (d: Date) => d.toDateString();
  if (day(date) === day(now)) return `Hôm nay, ${timeFormat.format(date)}`;
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (day(date) === day(yesterday)) return `Hôm qua, ${timeFormat.format(date)}`;
  return dateFormat.format(date);
}

export function formatFileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export const fileLabel = (name: string) => extension(name).toUpperCase() || "Tệp";

type Problem = { code?: string; errors?: Record<string, string[]> };

const status = (cause: unknown) => (isAxiosError(cause) ? cause.response?.status : undefined);
const code = (cause: unknown) =>
  isAxiosError<Problem>(cause) && typeof cause.response?.data === "object"
    ? cause.response?.data?.code
    : undefined;

/** The route is absent (feature disabled on this Backend): a 404 without a ProblemDetails code. */
export const isFeatureUnavailable = (cause: unknown) => status(cause) === 404 && !code(cause);

/** The viewer lost the class: withdrawn, unassigned or deleted class. */
export const isClassAccessLost = (cause: unknown) =>
  (status(cause) === 404 && code(cause) === "class_not_found") ||
  (status(cause) === 403 && code(cause) === "forbidden_class");

/** The post was deleted, hidden with its source or never belonged to this class. */
export const isPostGone = (cause: unknown) =>
  status(cause) === 404 || (status(cause) === 403 && code(cause) === "forbidden_post");

/** Vietnamese message for a failed Posts request. Never exposes Backend details. */
export function postErrorMessage(cause: unknown, fallback: string) {
  if (!isAxiosError(cause)) return fallback;
  if (!cause.response) return "Không kết nối được máy chủ. Kiểm tra kết nối rồi thử lại.";
  if (isClassAccessLost(cause)) return "Bạn không còn quyền truy cập lớp học này.";
  switch (code(cause)) {
    case "replies_disabled":
      return "Bài đăng này đã tắt phản hồi.";
    case "concurrency_conflict":
    case "unique_constraint":
      return "Dữ liệu vừa được thay đổi ở nơi khác. Đã tải lại, vui lòng thử lại.";
    case "empty_post":
      return "Bài đăng cần có nội dung hoặc tệp đính kèm.";
    case "invalid_attachment":
      return "Tệp đính kèm không hợp lệ hoặc đã hết hạn. Hãy tải lại tệp.";
    case "invalid_post_type":
      return "Bạn không thể đăng loại bài này.";
    case "validation_error":
      return "Nội dung chưa hợp lệ. Kiểm tra độ dài và ký tự rồi thử lại.";
    case "post_not_found":
      return "Bài đăng không còn tồn tại.";
    case "forbidden_post":
      return "Bạn không có quyền thực hiện thao tác này.";
  }
  switch (cause.response.status) {
    case 400:
      return "Nội dung chưa hợp lệ. Kiểm tra lại rồi thử lại.";
    case 401:
      return "Phiên đăng nhập đã hết. Vui lòng đăng nhập lại.";
    case 403:
      return "Bạn không có quyền thực hiện thao tác này.";
    case 404:
      return "Bài đăng không còn tồn tại.";
    case 409:
      return "Dữ liệu vừa được thay đổi ở nơi khác. Đã tải lại, vui lòng thử lại.";
    case 413:
      return "Tệp vượt quá giới hạn tải lên của máy chủ.";
    default:
      return fallback;
  }
}

export type PostSpace = "teacher" | "student";

/** Existing screens for the resource behind an automatic post; access is checked there again. */
export function resourceLink(post: ClassPost, space: PostSpace) {
  const { classId, referenceId, resource } = post;
  const student = space === "student";
  const teacherClass = `/teacher/classes?class=${classId}`;
  switch (post.postType) {
    case "Assignment":
      if (!referenceId) return null;
      return {
        label: "Xem bài tập",
        to: student
          ? `/my-classes/${classId}/assignments/${referenceId}`
          : `${teacherClass}&view=assignments&assignment=${referenceId}`,
      };
    case "Material":
      return {
        label: "Xem tài liệu",
        to: student ? `/my-classes/${classId}?tab=materials` : `${teacherClass}&view=materials`,
      };
    case "Session":
      switch (resource?.kind) {
        case "session":
          if (!resource.classSessionId) return null;
          return {
            label: "Xem buổi học",
            to: student
              ? `/my-classes/sessions/${resource.classSessionId}`
              : `/teacher/schedule?session=${resource.classSessionId}`,
          };
        case "schedule":
          return {
            label: "Xem lịch học",
            to: student ? "/my-classes?tab=calendar" : "/teacher/schedule",
          };
        case "meeting":
          return {
            label: "Vào phòng học",
            to: student ? `/my-classes/${classId}?tab=learn` : `${teacherClass}&view=room`,
          };
      }
  }
  return null;
}
