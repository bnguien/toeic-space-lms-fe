/**
 * The teacher assistant conversation as a small state machine, independent of React so it can be tested under node:
 * send a message, follow the task with backoff, surface pending confirmations, decide them and keep following.
 * The React hook (useTeacherAssistant) only subscribes to it.
 */
import type { AnswerTrace } from "./answerTrace.ts";
import type { DecisionBody } from "./approvalModel.ts";
import {
  changesOf,
  type BlockAction,
  type ApprovalView,
  type TeacherChange,
  type TeacherPageContext,
} from "./teacherBlocks.ts";

export interface AssistantReply {
  taskId: string | null;
  reply: string;
  route: string;
  question: string;
  options: string[];
}

export interface AssistantTaskState {
  status: string;
  resultLines: string[];
  /** Chips of a question asked back; absent on older servers. */
  choices?: BlockAction[];
  /** While running: what the assistant is doing, oldest first (Docs/25 §7.11). */
  steps?: string[];
  /** While running: a block it already has (a report's table), shown before the answer. */
  previewLines?: string[];
  /** Done, demo servers only: how the answer was made. */
  trace?: AnswerTrace;
}

/** One earlier turn of THIS widget's conversation, sent as data so a follow-up ("còn lớp kia?") is understood. */
export interface ChatTurn {
  role: "user" | "assistant";
  text: string;
}

/**
 * Whether a turn's choice chips can still be clicked: only on the newest turn, and not while a request runs. Clicking
 * one adds a turn, so the chips it belonged to go inactive at once.
 */
export function choicesActive(
  messages: readonly ChatMessage[],
  messageId: string,
  busy: boolean,
): boolean {
  return !busy && messages.length > 0 && messages[messages.length - 1].id === messageId;
}

export const HISTORY_TURNS = 6;
const HISTORY_CHARS = 400;

export interface TeacherAssistantPort {
  ask: (text: string, context: TeacherPageContext, history?: ChatTurn[]) => Promise<AssistantReply>;
  task: (taskId: string) => Promise<AssistantTaskState>;
  approvals: () => Promise<ApprovalView[]>;
  /** `extra` carries the teacher's edits and unticked actions (only with "approve"; left out when empty). */
  decide: (
    approvalId: string,
    decision: "approve" | "reject",
    extra?: Omit<DecisionBody, "decision">,
  ) => Promise<void>;
}

export type MessageStatus =
  "pending" | "waiting" | "done" | "clarify" | "error" | "timeout" | "cancelled";

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  status: MessageStatus;
  options?: string[];
  /** Chips under an assistant turn that asked back; a click sends `message` as the next turn. */
  choices?: BlockAction[];
  /** While the task runs: its steps so far (the last one is the current one). */
  steps?: string[];
  /** While the task runs: the block the server already has, rendered above the steps. */
  preview?: string;
  /** How the answer was made (demo badge). */
  trace?: AnswerTrace;
  taskId?: string;
  /** When the turn was sent / answered (epoch ms), shown faintly on hover. */
  at?: number;
}

/** "gone": the server answered that it was already decided (elsewhere, or by an earlier click). */
export type ApprovalState = "pending" | "deciding" | "approved" | "rejected" | "error" | "gone";

export interface ApprovalItem extends ApprovalView {
  id: string;
  state: ApprovalState;
  error?: string;
  /** Action keys the teacher unticked when confirming (for the collapsed "Đã gửi 4 tin nhắn" line). */
  skipped?: string[];
}

export interface SessionState {
  messages: ChatMessage[];
  approvals: ApprovalItem[];
  busy: boolean;
}

export interface SessionTiming {
  firstDelayMs: number;
  factor: number;
  maxDelayMs: number;
  /** How long a task may run (excluding time spent waiting for the teacher's confirmation). */
  limitMs: number;
}

export const DEFAULT_TIMING: SessionTiming = {
  // Quick polls while a task runs: its steps and early table show as they happen (Docs/25 §7.11).
  firstDelayMs: 700,
  factor: 1.25,
  maxDelayMs: 2500,
  limitMs: 6 * 60_000,
};

export const TERMINAL = new Set(["done", "failed", "cancelled", "canceled", "error"]);
/** Task statuses meaning "stopped until the teacher confirms". */
export const AWAITING = new Set([
  "awaiting_approval",
  "waiting_approval",
  "pending_approval",
  "needs_approval",
  "awaiting_confirmation",
  "blocked",
]);

export const MESSAGES = {
  noAnswer: "Trợ lý chưa trả lời được yêu cầu này. Thầy/cô thử nói lại theo cách khác nhé.",
  timeout: "Yêu cầu này đang lâu hơn bình thường. Thầy/cô có thể kiểm tra lại sau ít phút.",
  cancelled: "Đã dừng chờ kết quả. Trợ lý có thể vẫn đang xử lý ở phía sau.",
  waiting: "Đã soạn xong. Thầy/cô xem lại rồi xác nhận bên dưới nhé.",
  approved: "Đã xác nhận. Trợ lý đang thực hiện…",
  rejected: "Đã huỷ thao tác.",
  settled: "Thao tác này đã được xử lý trước đó. Trợ lý đang cập nhật kết quả…",
} as const;

export interface SessionDeps {
  api: TeacherAssistantPort;
  describeError: (error: unknown) => string;
  /** True for the server's "already decided" answer (409): the card folds instead of offering a retry. */
  isDecidedError?: (error: unknown) => boolean;
  timing?: Partial<SessionTiming>;
  now?: () => number;
  setTimer?: (callback: () => void, ms: number) => unknown;
  clearTimer?: (handle: unknown) => void;
  /** Called once per answer that reports executed writes ([[changes:]]), to refresh the open views. */
  onChanges?: (changes: TeacherChange[]) => void;
}

let counter = 0;
const nextId = () => `t${Date.now().toString(36)}${(counter += 1)}`;

export class AssistantSession {
  private state: SessionState = { messages: [], approvals: [], busy: false };
  private readonly listeners = new Set<(state: SessionState) => void>();
  private readonly timing: SessionTiming;
  private readonly now: () => number;
  private readonly setTimer: (callback: () => void, ms: number) => unknown;
  private readonly clearTimer: (handle: unknown) => void;
  private timer: unknown = null;
  private disposed = false;
  /** The task being followed and its assistant message. */
  private active: {
    messageId: string;
    taskId: string;
    spentMs: number;
    since: number;
    attempt: number;
  } | null = null;
  private generation = 0;
  private readonly deps: SessionDeps;

  constructor(deps: SessionDeps) {
    this.deps = deps;
    this.timing = { ...DEFAULT_TIMING, ...deps.timing };
    this.now = deps.now ?? Date.now;
    this.setTimer = deps.setTimer ?? ((callback, ms) => setTimeout(callback, ms));
    this.clearTimer =
      deps.clearTimer ?? ((handle) => clearTimeout(handle as ReturnType<typeof setTimeout>));
  }

  getState = () => this.state;

  subscribe = (listener: (state: SessionState) => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  /** Stops timers and updates (the widget unmounted). attach() makes the session usable again. */
  dispose() {
    this.disposed = true;
    this.generation += 1;
    this.stopTimer();
  }

  attach() {
    this.disposed = false;
  }

  private set(update: Partial<SessionState>) {
    if (this.disposed) return;
    this.state = { ...this.state, ...update };
    this.listeners.forEach((listener) => listener(this.state));
  }

  private patchMessage(id: string, update: Partial<ChatMessage>) {
    this.set({ messages: this.state.messages.map((m) => (m.id === id ? { ...m, ...update } : m)) });
  }

  private stopTimer() {
    if (this.timer !== null) this.clearTimer(this.timer);
    this.timer = null;
  }

  get pendingApprovals() {
    return this.state.approvals.filter(
      (a) => a.state === "pending" || a.state === "deciding" || a.state === "error",
    );
  }

  /** Merges the server's pending list: new ones are added, decided ones keep their state. */
  private mergeApprovals(list: ApprovalView[]) {
    const known = new Map(this.state.approvals.map((a) => [a.id, a]));
    const serverIds = new Set(list.map((a) => a.id));
    const merged: ApprovalItem[] = this.state.approvals
      // A pending card the server no longer lists was decided elsewhere or expired.
      .filter((a) => a.state !== "pending" || serverIds.has(a.id))
      .map((a) => {
        const fresh = list.find((item) => item.id === a.id);
        return fresh && a.state === "pending" ? { ...a, ...fresh, id: a.id } : a;
      });
    for (const item of list) {
      if (item.id && !known.has(item.id)) merged.push({ ...item, id: item.id, state: "pending" });
    }
    this.set({ approvals: merged });
  }

  async refreshApprovals() {
    try {
      this.mergeApprovals(await this.deps.api.approvals());
    } catch {
      // The list is a convenience; the task status still drives the conversation.
    }
  }

  /** The last answered turns (blocks and status notes left out), oldest first. */
  history(): ChatTurn[] {
    const notes = new Set<string>(Object.values(MESSAGES));
    return this.state.messages
      .filter((m) => m.status === "done" || m.status === "clarify")
      .map((m) => ({
        role: m.role,
        text: m.text
          .split("\n")
          .filter((line) => !line.trim().startsWith("[["))
          .join("\n")
          .trim()
          .slice(0, HISTORY_CHARS),
      }))
      .filter((turn) => turn.text && !notes.has(turn.text))
      .slice(-HISTORY_TURNS);
  }

  async send(raw: string, context: TeacherPageContext) {
    const text = raw.trim();
    if (!text || this.state.busy || this.disposed) return;
    const history = this.history();
    const answerId = nextId();
    this.set({
      busy: true,
      messages: [
        ...this.state.messages,
        { id: nextId(), role: "user", text, status: "done", at: this.now() },
        { id: answerId, role: "assistant", text: "", status: "pending", at: this.now() },
      ],
    });
    try {
      const reply = await this.deps.api.ask(text, context, history);
      if (reply.taskId) {
        this.follow(answerId, reply.taskId);
        return;
      }
      if (reply.route === "clarify") {
        this.finish(answerId, {
          status: "clarify",
          text: reply.question || reply.reply,
          options: reply.options,
        });
        return;
      }
      this.finish(
        answerId,
        reply.reply
          ? { status: "done", text: reply.reply }
          : { status: "error", text: MESSAGES.noAnswer },
      );
    } catch (error) {
      this.finish(answerId, { status: "error", text: this.deps.describeError(error) });
    }
  }

  private finish(messageId: string, update: Partial<ChatMessage>) {
    this.stopTimer();
    if (this.active?.messageId === messageId) this.active = null;
    this.patchMessage(messageId, {
      at: this.now(),
      steps: undefined,
      preview: undefined,
      ...update,
    });
    this.set({ busy: false });
    const changes = update.text ? changesOf(update.text) : [];
    if (changes.length) {
      try {
        this.deps.onChanges?.(changes);
      } catch {
        // Refreshing the views is best effort; the answer is already shown.
      }
    }
  }

  private follow(messageId: string, taskId: string) {
    this.generation += 1;
    this.active = { messageId, taskId, spentMs: 0, since: this.now(), attempt: 0 };
    this.patchMessage(messageId, { taskId, status: "pending" });
    this.set({ busy: true });
    void this.tick(this.generation);
  }

  private schedule(generation: number) {
    const active = this.active;
    if (!active) return;
    const delay = Math.min(
      this.timing.maxDelayMs,
      this.timing.firstDelayMs * this.timing.factor ** active.attempt,
    );
    active.attempt += 1;
    this.stopTimer();
    this.timer = this.setTimer(() => {
      this.timer = null;
      void this.tick(generation);
    }, delay);
  }

  private async tick(generation: number) {
    const active = this.active;
    if (!active || generation !== this.generation || this.disposed) return;
    let task: AssistantTaskState;
    try {
      task = await this.deps.api.task(active.taskId);
    } catch (error) {
      if (generation === this.generation)
        this.finish(active.messageId, { status: "error", text: this.deps.describeError(error) });
      return;
    }
    if (generation !== this.generation) return;
    const status = task.status.toLowerCase();
    if (TERMINAL.has(status)) {
      const text = task.resultLines.join("\n").trim();
      this.finish(
        active.messageId,
        status === "done" && text
          ? {
              status: "done",
              text,
              ...(task.choices?.length ? { choices: task.choices } : {}),
              ...(task.trace ? { trace: task.trace } : {}),
            }
          : { status: "error", text: text || MESSAGES.noAnswer },
      );
      void this.refreshApprovals();
      return;
    }

    await this.refreshApprovals();
    if (generation !== this.generation) return;
    const linked = this.pendingApprovals.some((a) => a.taskId === active.taskId);
    if (linked || (AWAITING.has(status) && this.pendingApprovals.length > 0)) {
      // Paused until the teacher decides: no polling and no timeout meanwhile.
      active.spentMs += this.now() - active.since;
      this.stopTimer();
      this.patchMessage(active.messageId, {
        status: "waiting",
        text: MESSAGES.waiting,
        steps: undefined,
        preview: undefined,
      });
      this.set({ busy: false });
      return;
    }

    const spent = active.spentMs + (this.now() - active.since);
    if (spent > this.timing.limitMs) {
      this.stopTimer();
      this.patchMessage(active.messageId, { status: "timeout", text: MESSAGES.timeout });
      this.set({ busy: false });
      return;
    }
    this.patchMessage(active.messageId, {
      status: "pending",
      ...(task.steps?.length ? { steps: task.steps } : {}),
      ...(task.previewLines?.length ? { preview: task.previewLines.join("\n") } : {}),
    });
    this.schedule(generation);
  }

  /** Xác nhận / Huỷ on a card, then keep following the task. */
  async decide(
    approvalId: string,
    decision: "approve" | "reject",
    extra: Omit<DecisionBody, "decision"> = {},
  ) {
    const approval = this.state.approvals.find((a) => a.id === approvalId);
    if (
      !approval ||
      approval.state === "deciding" ||
      approval.state === "approved" ||
      approval.state === "rejected"
    )
      return;
    this.setApproval(approvalId, { state: "deciding", error: undefined });
    const send =
      decision === "approve"
        ? {
            ...(extra.edits && Object.keys(extra.edits).length ? { edits: extra.edits } : {}),
            ...(extra.skip?.length ? { skip: extra.skip } : {}),
          }
        : {};
    try {
      if (Object.keys(send).length) await this.deps.api.decide(approvalId, decision, send);
      else await this.deps.api.decide(approvalId, decision);
    } catch (error) {
      if (this.deps.isDecidedError?.(error)) {
        this.setApproval(approvalId, { state: "gone", error: undefined });
        this.resumeAfterDecision(true);
        return;
      }
      this.setApproval(approvalId, { state: "error", error: this.deps.describeError(error) });
      return;
    }
    this.setApproval(approvalId, {
      state: decision === "approve" ? "approved" : "rejected",
      skipped: send.skip,
    });
    this.resumeAfterDecision();
  }

  private setApproval(id: string, update: Partial<ApprovalItem>) {
    this.set({
      approvals: this.state.approvals.map((a) => (a.id === id ? { ...a, ...update } : a)),
    });
  }

  private resumeAfterDecision(settled = false) {
    const active = this.active;
    // Another card of the same task still waits; an awaiting task with unlinked cards pauses again on the next tick.
    if (
      !active ||
      this.pendingApprovals.some((a) => a.taskId === active.taskId && a.state !== "error")
    )
      return;
    const last = this.state.approvals
      .filter((a) => a.state === "approved" || a.state === "rejected")
      .at(-1);
    this.patchMessage(active.messageId, {
      status: "pending",
      text: settled
        ? MESSAGES.settled
        : last?.state === "rejected"
          ? MESSAGES.rejected
          : MESSAGES.approved,
    });
    this.resume();
  }

  /** Follows the current task again (after a confirmation or a timeout), with a fresh backoff and time budget. */
  resume() {
    const active = this.active;
    if (!active || this.disposed) return;
    this.generation += 1;
    active.attempt = 0;
    active.spentMs = 0;
    active.since = this.now();
    this.patchMessage(active.messageId, { status: "pending" });
    this.set({ busy: true });
    void this.tick(this.generation);
  }

  /** Stops waiting for the current task (the assistant may still finish it in the background). */
  cancel() {
    const active = this.active;
    if (!active) return;
    this.generation += 1;
    this.stopTimer();
    this.patchMessage(active.messageId, { status: "cancelled", text: MESSAGES.cancelled });
    this.active = null;
    this.set({ busy: false });
  }

  /** Whether a timed-out or paused task can be checked again. */
  canResume(messageId: string) {
    return this.active?.messageId === messageId;
  }

  clear() {
    if (this.state.busy) return;
    this.active = null;
    this.set({
      messages: [],
      approvals: this.state.approvals.filter((a) => a.state === "pending" || a.state === "error"),
    });
  }
}
