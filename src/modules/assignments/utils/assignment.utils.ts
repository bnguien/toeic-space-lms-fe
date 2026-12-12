import { isAxiosError } from "axios";
import type {
  AssignmentAvailability,
  AssignmentFile,
  AssignmentInput,
  AssignmentKind,
  AssignmentSubmissionStatus,
  ClassAssignment,
} from "../types/assignment.types";

export const assignmentKindLabels: Record<AssignmentKind, string> = {
  Test: "Bài kiểm tra",
  PracticeSet: "Luyện tập",
  FileAssignment: "Bài tập bằng file",
};

export const assignmentKindShortLabels: Record<AssignmentKind, string> = {
  Test: "Đề thi",
  PracticeSet: "Bộ luyện tập",
  FileAssignment: "Nộp tệp",
};

export const availabilityLabels: Record<AssignmentAvailability, string> = {
  Open: "Đang mở",
  NotYetOpen: "Chưa mở",
  Closed: "Đã đóng",
};

export const submissionStatusLabels: Record<string, string> = {
  NotSubmitted: "Chưa nộp",
  Submitted: "Đã nộp",
  Late: "Nộp muộn",
  Overdue: "Quá hạn chưa nộp",
};

export const gradingStatusLabels: Record<string, string> = {
  Ungraded: "Chờ chấm",
  GradedNotSelected: "Đã chấm · chưa chọn kết quả",
  GradedUnpublished: "Đã chấm · chưa công bố",
  Published: "Đã công bố",
  AwaitingResult: "Chờ kết quả",
};

export const MAX_ASSIGNMENT_FILE_BYTES = 524_288_000; // 500 MiB, matches AssignmentWorkService.MaxFileBytes.
export const MAX_INSTRUCTION_FILES = 10;
export const MAX_SUBMISSION_FILES = 10;
export const MAX_PENDING_SUBMISSION_FILES = 20;

/** Extensions accepted by AssignmentWorkService.DocumentTypes. */
const ALLOWED_EXTENSIONS = new Set([
  "pdf",
  "doc",
  "docx",
  "xls",
  "xlsx",
  "ppt",
  "pptx",
  "jpg",
  "jpeg",
  "png",
  "webp",
  "gif",
  "mp3",
  "m4a",
  "wav",
  "ogg",
  "webm",
]);

export const ASSIGNMENT_FILE_ACCEPT = [...ALLOWED_EXTENSIONS].map((ext) => `.${ext}`).join(",");

export const formatFileSize = (bytes: number) => {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

export const extensionOf = (name: string) => name.split(".").pop()?.toLowerCase() ?? "";

/** The same limits and formats the Backend enforces when a file is uploaded. */
export function validateAssignmentFile(file: File): string | null {
  if (!file.name.trim()) return "Tệp không có tên.";
  if (!ALLOWED_EXTENSIONS.has(extensionOf(file.name)))
    return "Chỉ nhận PDF, Word, Excel, PowerPoint, ảnh, âm thanh hoặc video WebM.";
  if (file.size <= 0) return "Tệp rỗng, không thể tải lên.";
  if (file.size > MAX_ASSIGNMENT_FILE_BYTES) return "Mỗi tệp tối đa 500 MB.";
  return null;
}

export const assignmentStatusLabel = (status: AssignmentSubmissionStatus) =>
  submissionStatusLabels[status] ?? status;

export const isAssessmentKind = (kind: AssignmentKind) => kind !== "FileAssignment";

export const fileIdsOf = (files: AssignmentFile[]) =>
  files
    .map((file) => file.id)
    .sort()
    .join(",");

/** Opens an authorized, short-lived download URL; never builds an R2 URL in the browser. */
export function openAssignmentDownload(url: string) {
  window.open(url, "_blank", "noopener,noreferrer");
}

export interface AssignmentPayloadOptions {
  kind: AssignmentKind;
  title: string;
  instructions: string;
  availableFrom: string;
  /** Empty string = no due date. */
  dueAt: string;
  maxAttempts: number | null;
  maxScore: number | null;
  /** Empty string = no automatic close. */
  closeAt: string | null;
  sourceId?: string;
  practice?: AssignmentInput["practice"];
  existing?: ClassAssignment;
}

/**
 * Builds the create/update body. On update, unchanged `maxAttempts` and `closeAt` are omitted so
 * the Backend keeps the stored value; changed values (including explicit null) are sent.
 */
export function buildAssignmentPayload(options: AssignmentPayloadOptions): AssignmentInput {
  const payload: AssignmentInput = {
    title: options.title.trim(),
    instructions: options.instructions.trim() || null,
    kind: options.kind,
    availableFrom: new Date(options.availableFrom).toISOString(),
    dueAt: options.dueAt ? new Date(options.dueAt).toISOString() : null,
  };
  if (options.kind !== "FileAssignment") {
    if (options.practice) payload.practice = options.practice;
    else if (options.sourceId) payload.sourceId = options.sourceId;
  }
  if (options.kind === "FileAssignment") payload.maxScore = options.maxScore ?? 100;

  const currentMax = options.existing?.maxAttempts ?? null;
  if (!options.existing || currentMax !== options.maxAttempts)
    payload.maxAttempts = options.maxAttempts;

  const currentClose = options.existing?.closeAt
    ? new Date(options.existing.closeAt).toISOString()
    : null;
  const nextClose = options.closeAt ? new Date(options.closeAt).toISOString() : null;
  if (!options.existing || currentClose !== nextClose) payload.closeAt = nextClose;

  return payload;
}

interface ErrorLike {
  response?: { status?: number; data?: { code?: string; errorCode?: string } };
  code?: string;
}

export function assignmentErrorCode(error: unknown) {
  const data = (error as ErrorLike)?.response?.data;
  return String(data?.code ?? data?.errorCode ?? "").toLowerCase();
}

/** Vietnamese messages for verified Classroom/Assessment error codes. */
export function assignmentErrorMessage(error: unknown): string {
  const code = assignmentErrorCode(error);
  const messages: Record<string, string> = {
    assignment_not_found: "Không tìm thấy bài tập hoặc bài tập chưa được giao.",
    assignment_not_open: "Bài tập chưa đến giờ mở.",
    assignment_closed: "Bài tập đã đóng nên không thể thực hiện thao tác này.",
    assignment_attempt_limit_reached: "Bạn đã dùng hết số lượt làm bài.",
    assignment_submission_limit_reached: "Bạn đã dùng hết số lượt nộp bài.",
    assignment_requires_file_submission: "Bài tập này nộp bằng tệp, không làm bài trực tuyến.",
    assignment_requires_assessment: "Bài tập này không nhận tệp nộp.",
    invalid_assignment_file: "Tệp không hợp lệ. Chỉ nhận định dạng hỗ trợ, tối đa 500 MB.",
    assignment_file_limit: "Đã đạt giới hạn số tệp cho phép.",
    assignment_file_not_found: "Không tìm thấy tệp của bài tập.",
    invalid_assignment_submission: "Cần 1–10 tệp đã tải lên và mã yêu cầu hợp lệ.",
    submission_request_conflict: "Mã yêu cầu đã dùng cho bộ tệp khác. Hãy nộp lại.",
    submission_not_found: "Không tìm thấy phiên bản bài nộp.",
    invalid_assignment_score: "Điểm không hợp lệ: từ 0 đến điểm tối đa, tối đa 2 chữ số thập phân.",
    invalid_assignment_feedback: "Nhận xét tối đa 2.000 ký tự.",
    assignment_grade_published:
      "Bài đã công bố điểm. Hãy gỡ công bố trước khi sửa kết quả đang hiển thị.",
    assignment_max_score_locked: "Không thể đổi điểm tối đa sau khi bài đã được chấm.",
    publication_not_required: "Bài tập này không cần công bố điểm.",
    assignment_source_unavailable: "Nguồn đề không còn khả dụng trong hệ thống Assessment.",
    assignment_source_invalid: "Nguồn đề không hợp lệ cho loại bài tập này.",
    assignment_source_locked: "Không thể đổi nguồn đề của bài đã giao.",
    practice_redraw_required: "Bộ luyện tập đã rút câu. Hãy tạo bài tập mới nếu muốn rút lại.",
    invalid_assignment_window:
      "Thời gian không hợp lệ: hạn nộp phải sau giờ mở, thời điểm đóng phải có hạn nộp và không trước hạn nộp.",
    assignment_has_submissions: "Không thể xóa bài tập đã có bài nộp.",
    assessment_unavailable: "Dịch vụ Assessment tạm thời gián đoạn. Vui lòng thử lại sau ít phút.",
  };
  if (code && messages[code]) return messages[code];

  const status = (error as ErrorLike)?.response?.status;
  if ((error as ErrorLike)?.code === "ECONNABORTED")
    return "Máy chủ phản hồi quá lâu. Kiểm tra kết nối rồi thử lại.";
  if (!isAxiosError(error)) return "Đã xảy ra lỗi. Vui lòng thử lại.";
  if (!error.response) return "Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.";
  if (status === 401) return "Phiên đăng nhập đã hết. Vui lòng đăng nhập lại.";
  if (status === 403) return "Bạn không có quyền thực hiện thao tác này.";
  if (status === 404) return "Không tìm thấy dữ liệu bài tập.";
  if (status === 409) return "Bài tập vừa thay đổi. Tải lại rồi thử lại.";
  if (status === 413) return "Tệp vượt quá giới hạn tải lên của máy chủ.";
  if (status === 415) return "Máy chủ không nhận định dạng tệp này.";
  if (status === 503) return messages.assessment_unavailable;
  return "Không thể hoàn tất thao tác. Vui lòng thử lại.";
}
