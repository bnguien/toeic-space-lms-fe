import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import { Loader2, RotateCw, Send, Square, SquarePen, X } from "lucide-react";
import { useLocation } from "react-router-dom";

import { IconButton, ResizeHandle } from "@/shared/components/ui";
import { useResizable } from "@/shared/hooks/useResizable";

import { AssignmentQuestionsDrawer } from "../../components/questions/AssignmentQuestionsDrawer";
import { MAX_MESSAGE_LENGTH } from "../api/teacherAssistant.api";
import { useTeacherAssistant } from "../hooks/useTeacherAssistant";
import type { DecisionBody } from "../utils/approvalModel";
import type {
  ApprovalItem,
  ChatMessage,
  SessionTiming,
  TeacherAssistantPort,
} from "../utils/assistantSession";
import {
  PANEL_DEFAULT,
  PANEL_MAX,
  PANEL_MIN,
  PANEL_STEP,
  clampPanelWidth,
  panelMax,
  readPanelWidth,
  savePanelWidth,
} from "../utils/panelWidth";
import { pageContext, splitTeacherAnswer, type ChangeItem } from "../utils/teacherBlocks";
import { ApprovalCard } from "./ApprovalCard";
import { AssistantAvatar } from "./AssistantAvatar";
import { AssistantLinksContext, type QuestionSource } from "./assistantLinks";
import { OptionChips, TeacherAnswer } from "./TeacherAnswer";
import styles from "./TeacherAssistant.module.css";

const SUGGESTIONS = [
  "Tổng quan các lớp tôi đang dạy",
  "Lịch dạy tuần này",
  "Bài nào học sinh chưa nộp đủ?",
  "Em nào đang cần hỗ trợ thêm?",
];

const clock = new Intl.DateTimeFormat("vi-VN", { hour: "2-digit", minute: "2-digit" });

function Typing() {
  return (
    <div className={styles.typing} role="status" aria-label="Trợ lý đang xử lý">
      <span />
      <span />
      <span />
    </div>
  );
}

const DECIDED = new Set<ApprovalItem["state"]>(["approved", "rejected", "gone"]);

/** CSS zoom of the teacher shell (0.9 on wide screens): pointer positions are in screen px, widths in CSS px. */
function zoomOf(element: HTMLElement | null) {
  if (!element || !element.offsetWidth) return 1;
  return element.getBoundingClientRect().width / element.offsetWidth || 1;
}

/** Window width in the panel's CSS px. */
const cssViewport = (element: HTMLElement | null) =>
  (typeof window === "undefined" ? 1440 : window.innerWidth) / zoomOf(element);

/**
 * Floating assistant button (the TOEICSpace shell mascot) and its right-side panel (full screen on phones, resizable
 * by its left edge elsewhere). Every message carries the current page (path and the class / assignment / session /
 * student it shows) so "lớp này" or "buổi này" is understood.
 */
export function TeacherAssistantWidget({
  api,
  timing,
}: {
  /** Tests pass a fake; the app uses the Identity relay. */
  api?: TeacherAssistantPort;
  timing?: Partial<SessionTiming>;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [questions, setQuestions] = useState<QuestionSource | null>(null);
  const { session, messages, approvals, busy } = useTeacherAssistant(api, timing);
  const location = useLocation();
  const context = useMemo(
    () => pageContext(location.pathname, location.search),
    [location.pathname, location.search],
  );
  const titleId = useId();
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const [width, setWidth] = useState<number>(() =>
    typeof window === "undefined"
      ? PANEL_DEFAULT
      : readPanelWidth(window.localStorage, window.innerWidth),
  );
  const [maxWidth, setMaxWidth] = useState(PANEL_MAX);

  useEffect(() => {
    if (!open) return;
    void session.refreshApprovals();
    inputRef.current?.focus();
  }, [open, session]);

  useEffect(() => {
    const end = endRef.current;
    if (open && end && typeof end.scrollIntoView === "function")
      end.scrollIntoView({ block: "end" });
  }, [open, messages, approvals]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: globalThis.KeyboardEvent) => {
      // Escape inside the question drawer closes only the drawer.
      if (event.key === "Escape" && !questions) setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, questions]);

  // A narrower window may push the remembered width past 70 %: clamp it again.
  useEffect(() => {
    if (!open) return;
    const onResize = () => {
      const viewport = cssViewport(panelRef.current);
      setMaxWidth(panelMax(viewport));
      setWidth((value) => clampPanelWidth(value, viewport));
    };
    onResize();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [open]);

  const commitWidth = useCallback((value: number) => {
    setWidth(value);
    savePanelWidth(window.localStorage, value === PANEL_DEFAULT ? null : value);
  }, []);
  const resizable = useResizable({
    width,
    min: PANEL_MIN,
    max: maxWidth,
    defaultWidth: Math.min(PANEL_DEFAULT, maxWidth),
    onCommit: commitWidth,
    edge: "left",
    step: PANEL_STEP,
  });

  const send = (text: string) => {
    const value = text.trim();
    if (!value || busy) return;
    setDraft("");
    void session.send(value.slice(0, MAX_MESSAGE_LENGTH), context);
  };
  const decide = (
    id: string,
    decision: "approve" | "reject",
    extra?: Omit<DecisionBody, "decision">,
  ) => void session.decide(id, decision, extra);
  const close = () => setOpen(false);
  // On phones the panel covers the page: leave it when a link opens another page.
  const navigate = useCallback(() => {
    if (typeof window !== "undefined" && window.matchMedia?.("(max-width: 640px)").matches)
      setOpen(false);
  }, []);
  const links = useMemo(() => ({ showQuestions: setQuestions, navigate }), [navigate]);

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    send(draft);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      send(draft);
    }
  };

  const segments = useMemo(
    () => messages.filter((m) => m.role === "assistant").flatMap((m) => splitTeacherAnswer(m.text)),
    [messages],
  );
  // Cards referenced inside an answer are drawn there.
  const inlineIds = useMemo(
    () =>
      new Set(
        segments.flatMap((segment) =>
          segment.kind === "approval" && segment.approval.id ? [segment.approval.id] : [],
        ),
      ),
    [segments],
  );
  const created: ChangeItem[] = useMemo(
    () => segments.flatMap((segment) => (segment.kind === "changes" ? segment.items : [])),
    [segments],
  );
  const looseApprovals = approvals.filter((approval) => !inlineIds.has(approval.id));
  // The others follow the answer of the task that asked for them; cards of an earlier visit sit at the end.
  const taskIds = new Set(messages.flatMap((m) => (m.taskId ? [m.taskId] : [])));
  const cardsOf = (message: ChatMessage) =>
    message.taskId ? looseApprovals.filter((a) => a.taskId === message.taskId) : [];
  const orphanApprovals = looseApprovals.filter((a) => !a.taskId || !taskIds.has(a.taskId));
  const waitingTask = messages.some((m) => m.status === "pending" && m.taskId);
  const pendingCount = approvals.filter((approval) => approval.state === "pending").length;

  const renderCard = (approval: ApprovalItem) => (
    <ApprovalCard
      key={approval.id}
      approval={approval}
      state={approval.state}
      error={approval.error}
      items={created}
      onDecide={(decision, extra) => decide(approval.id, decision, extra)}
    />
  );

  const renderMessage = (message: ChatMessage) => {
    const time = message.at ? clock.format(message.at) : null;
    if (message.role === "user") {
      return (
        <div key={message.id} className={styles.userTurn}>
          <p className={styles.userBubble}>{message.text}</p>
          {time && <time className={styles.turnTime}>{time}</time>}
        </div>
      );
    }
    const cards = cardsOf(message);
    const decided = cards.length > 0 && cards.every((card) => DECIDED.has(card.state));
    const body =
      message.status === "pending" && !message.text ? (
        <Typing />
      ) : (
        <>
          <TeacherAnswer
            text={message.text}
            tone={message.status === "error" ? "error" : undefined}
            busy={busy}
            approvals={approvals}
            items={created}
            onSend={send}
            onDecide={decide}
            onNavigate={navigate}
          />
          {message.status === "pending" && <Typing />}
          {message.status === "clarify" && message.options && message.options.length > 0 && (
            <OptionChips
              options={message.options.map((option) => ({ label: option, message: option }))}
              disabled={busy}
              onPick={send}
            />
          )}
          {message.status === "timeout" && session.canResume(message.id) && (
            <button type="button" className={styles.textButton} onClick={() => session.resume()}>
              <RotateCw size={14} aria-hidden="true" />
              Kiểm tra lại
            </button>
          )}
        </>
      );
    return (
      <div key={message.id} className={styles.assistantTurn} data-status={message.status}>
        <AssistantAvatar size="sm" />
        <div className={styles.assistantBody}>
          {/* A decided card comes before the result it led to; a waiting one after "xác nhận bên dưới". */}
          {decided && cards.map(renderCard)}
          {body}
          {!decided && cards.map(renderCard)}
          {time && message.status !== "pending" && <time className={styles.turnTime}>{time}</time>}
        </div>
      </div>
    );
  };

  return (
    <AssistantLinksContext.Provider value={links}>
      {!open && (
        <button
          type="button"
          className={styles.fab}
          onClick={() => setOpen(true)}
          aria-haspopup="dialog"
          data-busy={busy ? "true" : undefined}
          // Above the message composer, so the send button stays reachable.
          data-raised={location.pathname.startsWith("/teacher/messages") || undefined}
          title="Trợ lý giáo viên"
          aria-label={
            pendingCount
              ? `Trợ lý giáo viên, ${pendingCount} thao tác chờ xác nhận`
              : "Trợ lý giáo viên"
          }
        >
          <AssistantAvatar size="fab" />
          <span className={styles.fabLabel}>Trợ lý</span>
          {pendingCount > 0 && (
            <span className={styles.fabBadge} aria-hidden="true">
              {pendingCount}
            </span>
          )}
        </button>
      )}

      {open && (
        <aside
          ref={panelRef}
          className={styles.panel}
          role="dialog"
          aria-modal="false"
          aria-labelledby={titleId}
          data-dragging={resizable.dragging || undefined}
          style={{ ["--panel-w" as string]: `${resizable.width}px` }}
        >
          <ResizeHandle
            className={styles.resizeHandle}
            label="Kéo để đổi độ rộng khung trợ lý (bấm đúp để về mặc định)"
            value={resizable.width}
            min={PANEL_MIN}
            max={maxWidth}
            edge="left"
            dragging={resizable.dragging}
            {...resizable.handleProps}
          />
          <header className={styles.panelHeader}>
            <AssistantAvatar size="md" />
            <div className={styles.panelTitle}>
              <h2 id={titleId}>Trợ lý giáo viên</h2>
              <p>{busy ? "Đang xử lý…" : "TOEICSpace AI"}</p>
            </div>
            <IconButton
              label="Cuộc trò chuyện mới"
              onClick={() => session.clear()}
              disabled={busy || messages.length === 0}
            >
              <SquarePen size={17} />
            </IconButton>
            <IconButton label="Đóng trợ lý" onClick={close}>
              <X size={18} />
            </IconButton>
          </header>

          <div className={styles.thread} aria-live="polite">
            {messages.length === 0 && orphanApprovals.length === 0 && (
              <div className={styles.empty}>
                <AssistantAvatar size="lg" />
                <p className={styles.emptyTitle}>Thầy/cô cần trợ lý giúp gì hôm nay?</p>
                <p className={styles.emptyHint}>
                  Giao bài, điểm danh, nhắn học sinh… Trợ lý soạn sẵn, thầy/cô xác nhận mới chạy.
                </p>
                <OptionChips
                  options={SUGGESTIONS.map((label) => ({ label, message: label }))}
                  disabled={busy}
                  onPick={send}
                />
              </div>
            )}
            {messages.map(renderMessage)}
            {orphanApprovals.length > 0 && (
              <section
                className={styles.assistantTurn}
                aria-label={
                  orphanApprovals.some((a) => !DECIDED.has(a.state))
                    ? "Thao tác chờ xác nhận"
                    : "Thao tác đã quyết định"
                }
              >
                <AssistantAvatar size="sm" />
                <div className={styles.assistantBody}>{orphanApprovals.map(renderCard)}</div>
              </section>
            )}
            <div ref={endRef} />
          </div>

          <form className={styles.composer} onSubmit={onSubmit}>
            {waitingTask && (
              <button type="button" className={styles.stopButton} onClick={() => session.cancel()}>
                <Square size={12} aria-hidden="true" />
                Dừng chờ
              </button>
            )}
            <div className={styles.inputRow}>
              <textarea
                ref={inputRef}
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={onKeyDown}
                maxLength={MAX_MESSAGE_LENGTH}
                rows={2}
                placeholder="Ví dụ: giao bài Part 5 30 câu cho lớp này, hạn thứ 6"
                aria-label="Tin nhắn cho trợ lý"
              />
              <button
                type="submit"
                className={styles.sendButton}
                disabled={busy || !draft.trim()}
                aria-label="Gửi"
              >
                {busy ? <Loader2 size={17} className={styles.spin} /> : <Send size={17} />}
              </button>
            </div>
          </form>
        </aside>
      )}
      {questions && (
        <AssignmentQuestionsDrawer source={questions} onClose={() => setQuestions(null)} />
      )}
    </AssistantLinksContext.Provider>
  );
}
