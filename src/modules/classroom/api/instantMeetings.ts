import { isAxiosError, type AxiosInstance } from "axios";

export type InstantMeetingStatus = "Active" | "Ended";
export interface InstantMeetingDto {
  id: string;
  classId: string;
  teacherId: string;
  status: InstantMeetingStatus;
  meetingUrl: string | null;
  createdAt: string;
  endedAt: string | null;
  canEnd: boolean;
  conferenceEndConfirmed: boolean;
}

export const meetingKey = (userId: string, classId: string) =>
  ["instant-meeting", userId, classId] as const;

export function meetLink(value: string | null) {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (
      url.origin === "https://meet.google.com" &&
      !url.username &&
      !url.password &&
      /^\/[a-z]{3}-[a-z]{4}-[a-z]{3}\/?$/i.test(url.pathname)
    )
      return url.href;
  } catch {
    return null;
  }
  return null;
}

export function openMeeting(tab: Window | null, link: string | null) {
  if (!tab || tab.closed || !link) return false;
  try {
    tab.location.replace(link);
    return true;
  } catch {
    return false;
  }
}

const reconnectCodes = new Set([
  "google_connection_required",
  "credential_revoked",
  "google_token_rejected",
  "google_meet_scope_missing",
  "google_meet_permission_denied",
]);
const messages: Record<string, string> = {
  meeting_pending: "Google Meet vẫn đang chuẩn bị phòng. Vui lòng kiểm tra lại sau.",
  concurrency_conflict: "Thông tin cuộc họp vừa thay đổi.",
  unique_constraint: "Lớp đã có cuộc họp khác.",
  meeting_not_found: "Cuộc họp không còn khả dụng.",
  forbidden_class: "Bạn không có quyền truy cập lớp học này.",
  teacher_not_eligible: "Tài khoản giáo viên chưa đủ điều kiện tổ chức cuộc họp.",
  class_not_found: "Không tìm thấy lớp học.",
  invalid_state: "Trạng thái hiện tại của lớp không cho phép thao tác này.",
  google_not_configured: "Google Meet chưa được cấu hình. Hãy liên hệ quản trị viên.",
  google_token_unavailable: "Tạm thời không thể xác thực với Google.",
  google_meet_unavailable: "Google Meet tạm thời không khả dụng.",
  internal_error: "Máy chủ gặp lỗi. Vui lòng thử lại sau.",
  validation_error: "Thông tin cuộc họp không hợp lệ.",
  invalid_subject: "Không thể xác định tài khoản. Vui lòng đăng nhập lại.",
};
export function meetingProblem(error: unknown) {
  const response = isAxiosError(error) ? error.response : undefined;
  const code = response?.data?.code;
  const reconnect = reconnectCodes.has(code);
  const denied =
    [401, 403, 404].includes(response?.status ?? 0) ||
    ["forbidden_class", "teacher_not_eligible", "class_not_found", "invalid_subject"].includes(
      code,
    );
  const message = reconnect
    ? "Vui lòng kết nối lại Google Meet và cấp đủ quyền."
    : Object.hasOwn(messages, code)
      ? messages[code]
      : denied
        ? "Bạn không có quyền truy cập cuộc họp này."
        : isAxiosError(error) && !response
          ? "Không kết nối được máy chủ. Vui lòng thử lại."
          : "Không thể cập nhật cuộc họp. Vui lòng thử lại.";
  return {
    message,
    reconnect,
    denied,
    pending: response?.status === 409 && code === "meeting_pending",
  };
}

function checked(data: InstantMeetingDto, classId: string, id?: string) {
  if (
    !data ||
    data.classId !== classId ||
    typeof data.id !== "string" ||
    !data.id ||
    typeof data.teacherId !== "string" ||
    !Number.isFinite(Date.parse(data.createdAt)) ||
    typeof data.canEnd !== "boolean" ||
    typeof data.conferenceEndConfirmed !== "boolean" ||
    (data.meetingUrl !== null && typeof data.meetingUrl !== "string") ||
    (id ? data.id !== id || data.status !== "Ended" : data.status !== "Active")
  )
    throw new Error("Invalid meeting response");
  return data;
}

export function instantMeetings(http: AxiosInstance, classId: string) {
  const base = `/classroom/api/v1/classes/${encodeURIComponent(classId)}/meetings`;
  async function active(signal: AbortSignal) {
    const result = await http.get<InstantMeetingDto>(base + "/instant/active", { signal });
    return result.status === 204 ? null : checked(result.data, classId);
  }
  return {
    active,
    async start(
      signal: AbortSignal,
      wait = () => new Promise<void>((resolve) => setTimeout(resolve, 1500)),
    ) {
      try {
        return checked(
          (await http.post<InstantMeetingDto>(base + "/instant", undefined, { signal })).data,
          classId,
        );
      } catch (error) {
        if (!meetingProblem(error).pending) throw error;
        for (let attempt = 0; attempt < 5; attempt++) {
          await wait();
          signal.throwIfAborted();
          try {
            const room = await active(signal);
            if (room) return room;
          } catch (next) {
            if (!meetingProblem(next).pending) throw next;
          }
        }
        throw error;
      }
    },
    async end(id: string, signal: AbortSignal) {
      return checked(
        (
          await http.post<InstantMeetingDto>(
            base + "/" + encodeURIComponent(id) + "/end",
            undefined,
            { signal },
          )
        ).data,
        classId,
        id,
      );
    },
  };
}

export function endMessage(confirmed: boolean) {
  return confirmed
    ? "Đã kết thúc cuộc họp."
    : "Cuộc họp đã đóng trên LMS nhưng chưa thể xác nhận Google Meet đã kết thúc.";
}
