import { isAxiosError } from "axios";
import type { AssignmentKind, CellStatus, GradebookClassStatus } from "../types/gradebook.types";

export type GradebookBadgeTone = "theme" | "blue" | "rose" | "green" | "pearl" | "neutral";

export const classStatusLabels: Record<GradebookClassStatus, string> = {
  Draft: "Bản nháp",
  Active: "Đang hoạt động",
  Completed: "Đã hoàn thành",
  Archived: "Đã lưu trữ",
  Deleted: "Đã xóa",
};

export const assignmentKindLabels: Record<AssignmentKind, string> = {
  Test: "Đề thi",
  PracticeSet: "Bộ luyện tập",
  FileAssignment: "Bài tập bằng file",
};

export const gradingStatusLabels: Record<string, string> = {
  Ungraded: "Chờ chấm",
  GradedNotSelected: "Đã chấm · chưa chọn",
  GradedUnpublished: "Đã chấm · chưa công bố",
  Published: "Đã công bố",
  AwaitingResult: "Chờ kết quả",
};

export function formatPercent(value: number | null | undefined): string {
  if (value == null || Number.isNaN(value)) return "—";
  const formatted = new Intl.NumberFormat("vi-VN", {
    minimumFractionDigits: Number.isInteger(value) ? 0 : 1,
    maximumFractionDigits: 1,
  }).format(value);
  return `${formatted}%`;
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return "—";
  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return "Không giới hạn";
  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(new Date(value));
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return "—";
  const totalMinutes = Math.round(seconds / 60);
  if (totalMinutes < 60) return `${Math.max(1, totalMinutes)} phút`;
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return minutes === 0 ? `${hours}g` : `${hours}g ${minutes}p`;
}

export function cellStatusLabel(status: CellStatus): string {
  switch (status) {
    case "Completed":
      return "Hoàn thành";
    case "Late":
      return "Nộp muộn";
    case "Overdue":
      return "Quá hạn";
    case "Pending":
      return "Chờ công bố";
    case "Submitted":
      return "Đã nộp";
    default:
      return "Chưa làm";
  }
}

export function cellStatusTone(status: CellStatus): GradebookBadgeTone {
  switch (status) {
    case "Completed":
      return "green";
    case "Late":
      return "pearl";
    case "Overdue":
      return "rose";
    case "Pending":
      return "blue";
    case "Submitted":
      return "blue";
    default:
      return "neutral";
  }
}

export function formatCellDetail(cell: {
  rawScore: number | null;
  correct: number | null;
  total: number | null;
  manualScore?: number | null;
  maxScore?: number | null;
}): string | null {
  if (cell.manualScore != null)
    return `${cell.manualScore.toLocaleString("vi-VN", { maximumFractionDigits: 2 })}/${cell.maxScore ?? 100}`;
  if (cell.rawScore != null) return `${cell.rawScore}/990`;
  if (cell.correct != null && cell.total != null && cell.total > 0) {
    return `${cell.correct}/${cell.total} câu`;
  }
  return null;
}

export function gradebookErrorMessage(error: unknown): {
  title: string;
  detail: string;
  status: number | null;
} {
  if (!isAxiosError(error)) {
    return {
      title: "Không thể tải dữ liệu sổ điểm",
      detail: "Đã xảy ra lỗi không mong muốn. Vui lòng thử lại.",
      status: null,
    };
  }

  if (!error.response) {
    return {
      title: "Không kết nối được máy chủ",
      detail: "Vui lòng kiểm tra kết nối mạng và thử lại sau.",
      status: null,
    };
  }

  const status = error.response.status;
  if (status === 401) {
    return {
      title: "Phiên đăng nhập đã hết",
      detail: "Vui lòng đăng nhập lại để tiếp tục xem sổ điểm.",
      status,
    };
  }
  if (status === 404 || status === 403) {
    return {
      title: "Không tìm thấy hoặc không có quyền truy cập",
      detail: "Bạn chỉ có thể xem sổ điểm của những lớp mình được phân công phụ trách.",
      status,
    };
  }
  if (status === 503) {
    return {
      title: "Dịch vụ chấm điểm tạm thời gián đoạn",
      detail:
        "Không thể tổng hợp điểm từ hệ thống Assessment lúc này. Vui lòng thử lại sau ít phút.",
      status,
    };
  }

  return {
    title: "Không thể tải sổ điểm",
    detail: "Hệ thống gặp sự cố khi tổng hợp kết quả. Vui lòng thử lại sau.",
    status,
  };
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
