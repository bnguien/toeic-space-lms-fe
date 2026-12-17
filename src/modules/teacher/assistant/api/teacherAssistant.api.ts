import { isAxiosError } from "axios";
import { z } from "zod";

import type {
  AssistantReply,
  AssistantTaskState,
  ChatTurn,
  TeacherAssistantPort,
} from "../utils/assistantSession";
import { readApprovals, readChoices, type TeacherPageContext } from "../utils/teacherBlocks";

/**
 * Teacher assistant widget. The Identity API forwards to SeasonedAgents for the signed-in teacher (acting role
 * teacher); the browser never holds the assistant's key.
 */
export const TEACHER_ASSISTANT_BASE = "/identity/api/v1/teacher/assistant";
export const MAX_MESSAGE_LENGTH = 2000;

const looseText = z
  .string()
  .nullish()
  .transform((value) => value ?? "");

const replySchema = z.object({
  taskId: z
    .union([z.string(), z.number()])
    .nullish()
    .transform((value) =>
      value === null || value === undefined || value === "" ? null : String(value),
    ),
  reply: looseText,
  route: looseText,
  question: looseText,
  options: z
    .array(
      z.union([z.string(), z.object({ label: z.string() }).transform((option) => option.label)]),
    )
    .nullish()
    .transform((value) => value ?? []),
});

const taskSchema = z
  .object({
    task: z.object({
      status: z.string(),
      resultLines: z
        .array(z.string())
        .nullish()
        .transform((value) => value ?? []),
      choices: z.unknown().transform(readChoices),
      steps: z
        .array(z.string())
        .nullish()
        .transform((value) => (value ?? []).slice(0, 8)),
      previewLines: z
        .array(z.string())
        .nullish()
        .transform((value) => (value ?? []).slice(0, 3)),
      trace: z
        .object({
          tier: z.string().max(40),
          calls: z.number(),
          ms: z.number(),
          inTok: z.number().optional(),
          outTok: z.number().optional(),
        })
        .nullish()
        .catch(null)
        .transform((value) => value ?? undefined),
    }),
  })
  .transform(({ task }) => task);

/** The few axios calls the API needs, so tests can pass a fake. */
export interface HttpLike {
  get: (url: string) => Promise<{ data: unknown }>;
  post: (url: string, body?: unknown) => Promise<{ data: unknown }>;
}

class AssistantResponseError extends Error {}

function parse<S extends z.ZodTypeAny>(schema: S, data: unknown): z.output<S> {
  const result = schema.safeParse(data);
  if (!result.success) throw new AssistantResponseError("Unexpected assistant response");
  return result.data;
}

export function createTeacherAssistantApi(http: HttpLike): TeacherAssistantPort {
  return {
    ask: async (
      text: string,
      context: TeacherPageContext,
      history: ChatTurn[] = [],
    ): Promise<AssistantReply> =>
      parse(
        replySchema,
        (await http.post(`${TEACHER_ASSISTANT_BASE}/messages`, { text, context, history })).data,
      ),
    task: async (taskId: string): Promise<AssistantTaskState> =>
      parse(
        taskSchema,
        (await http.get(`${TEACHER_ASSISTANT_BASE}/tasks/${encodeURIComponent(taskId)}`)).data,
      ),
    approvals: async () =>
      readApprovals((await http.get(`${TEACHER_ASSISTANT_BASE}/approvals`)).data),
    decide: async (approvalId, decision, extra) => {
      // Contract §2: {decision, edits?, skip?}; an approval without changes still posts {decision} only.
      const body =
        decision === "approve" && extra
          ? {
              decision,
              ...(extra.edits && Object.keys(extra.edits).length ? { edits: extra.edits } : {}),
              ...(extra.skip?.length ? { skip: extra.skip } : {}),
            }
          : { decision };
      await http.post(
        `${TEACHER_ASSISTANT_BASE}/approvals/${encodeURIComponent(approvalId)}/decide`,
        body,
      );
    },
  };
}

/** The server's "this approval was already decided" answer (409 approval_decided). */
export function isAlreadyDecided(error: unknown): boolean {
  return isAxiosError(error) && error.response?.status === 409;
}

/** A plain Vietnamese sentence for the teacher; never a status code or an internal error name. */
export function teacherAssistantError(error: unknown): string {
  if (error instanceof AssistantResponseError) {
    return "Trợ lý trả lời không đúng định dạng. Thầy/cô thử lại sau ít phút nhé.";
  }
  if (isAxiosError(error)) {
    const status = error.response?.status ?? 0;
    if (status === 429) return "Thầy/cô gửi hơi nhanh, chờ vài giây rồi thử lại nhé.";
    if (status === 401) return "Phiên đăng nhập đã hết. Thầy/cô đăng nhập lại nhé.";
    if (status === 403) return "Tài khoản này không dùng được trợ lý giáo viên.";
    if (status === 503) return "Trợ lý AI chưa sẵn sàng. Thầy/cô thử lại sau nhé.";
    if (status >= 500 || !error.response)
      return "Trợ lý đang bận hoặc mất kết nối. Thầy/cô thử lại sau ít phút nhé.";
    if (status === 404) return "Không tìm thấy yêu cầu này nữa, có thể nó đã được xử lý.";
    if (status === 400 || status === 422) {
      // A refused edit comes back as {code: "edit_rejected", message, details: {reason}} with a Vietnamese reason
      // (contract §2); show that sentence on the card when there is one.
      const data = error.response?.data as
        { detail?: unknown; message?: unknown; details?: { reason?: unknown } } | undefined;
      const reason = typeof data?.details === "object" ? data?.details?.reason : undefined;
      const said = [reason, data?.detail, data?.message].find(
        (value): value is string =>
          typeof value === "string" && value.length > 0 && value.length < 300,
      );
      return said ?? "Nội dung gửi chưa hợp lệ. Thầy/cô kiểm tra lại nhé.";
    }
    if (status === 409) return "Thao tác này đã được xử lý rồi.";
  }
  return "Đã có lỗi xảy ra. Thầy/cô thử lại nhé.";
}
