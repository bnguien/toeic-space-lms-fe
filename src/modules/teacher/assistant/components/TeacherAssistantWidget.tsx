import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import { Loader2, RotateCw, Send, Sparkles, Square, Trash2, X } from "lucide-react";
import { useLocation } from "react-router-dom";

import { MAX_MESSAGE_LENGTH } from "../api/teacherAssistant.api";
import { useTeacherAssistant } from "../hooks/useTeacherAssistant";
import type { ChatMessage, SessionTiming, TeacherAssistantPort } from "../utils/assistantSession";
import { pageContext, splitTeacherAnswer } from "../utils/teacherBlocks";
import { ApprovalCard } from "./ApprovalCard";
import { OptionChips, TeacherAnswer } from "./TeacherAnswer";
import styles from "./TeacherAssistant.module.css";

const SUGGESTIONS = [
  "Tổng quan các lớp tôi đang dạy",
  "Lịch dạy tuần này",
  "Bài nào học sinh chưa nộp đủ?",
  "Em nào đang cần hỗ trợ thêm?",
];

function Typing() {
  return (
    <div className={styles.typing} role="status" aria-label="Trợ lý đang xử lý">
      <span />
      <span />
      <span />
    </div>
  );
}

/**
 * Floating "Trợ lý" button and its right-side panel (full screen on phones). Every message carries the current page
 * (path and the class / assignment / session / student it shows) so "lớp này" or "buổi này" is understood.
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
  const { session, messages, approvals, busy } = useTeacherAssistant(api, timing);
  const location = useLocation();
  const context = useMemo(
    () => pageContext(location.pathname, location.search),
    [location.pathname, location.search],
  );
  const titleId = useId();
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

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
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const send = (text: string) => {
    const value = text.trim();
    if (!value || busy) return;
    setDraft("");
    void session.send(value.slice(0, MAX_MESSAGE_LENGTH), context);
  };
  const decide = (id: string, decision: "approve" | "reject") => void session.decide(id, decision);
  const close = () => setOpen(false);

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

  // Cards referenced inside an answer are drawn there; the others (e.g. from an earlier visit) sit at the end.
  const inlineIds = useMemo(
    () =>
      new Set(
        messages
          .filter((m) => m.role === "assistant")
          .flatMap((m) => splitTeacherAnswer(m.text))
          .flatMap((segment) =>
            segment.kind === "approval" && segment.approval.id ? [segment.approval.id] : [],
          ),
      ),
    [messages],
  );
  const looseApprovals = approvals.filter((approval) => !inlineIds.has(approval.id));
  // A decided card stays visible ("Đã xác nhận") but is no longer listed under "Chờ xác nhận".
  const stillWaiting = looseApprovals.some(
    (approval) => approval.state !== "approved" && approval.state !== "rejected",
  );
  const waitingTask = messages.some((m) => m.status === "pending" && m.taskId);

  const renderMessage = (message: ChatMessage) => {
    if (message.role === "user") {
      return (
        <div key={message.id} className={styles.userTurn}>
          <p>{message.text}</p>
        </div>
      );
    }
    if (message.status === "pending" && !message.text) {
      return (
        <div key={message.id} className={styles.assistantTurn}>
          <Typing />
        </div>
      );
    }
    return (
      <div key={message.id} className={styles.assistantTurn} data-status={message.status}>
        <TeacherAnswer
          text={message.text}
          tone={message.status === "error" ? "error" : undefined}
          busy={busy}
          approvals={approvals}
          onSend={send}
          onDecide={decide}
          onNavigate={close}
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
      </div>
    );
  };

  return (
    <>
      {!open && (
        <button
          type="button"
          className={styles.fab}
          onClick={() => setOpen(true)}
          aria-haspopup="dialog"
          data-busy={busy ? "true" : undefined}
          title="Trợ lý giáo viên"
        >
          <Sparkles size={20} aria-hidden="true" />
          <span>Trợ lý</span>
          {approvals.some((approval) => approval.state === "pending") && (
            <span className={styles.fabDot} aria-label="Có thao tác chờ xác nhận" />
          )}
        </button>
      )}

      {open && (
        <aside className={styles.panel} role="dialog" aria-modal="false" aria-labelledby={titleId}>
          <header className={styles.panelHeader}>
            <span className={styles.badge} aria-hidden="true">
              <Sparkles size={18} />
            </span>
            <div className={styles.panelTitle}>
              <h2 id={titleId}>Trợ lý giáo viên</h2>
              <p>Soạn bài, điểm danh, chấm bài… Mọi thao tác ghi đều cần thầy/cô xác nhận.</p>
            </div>
            <button
              type="button"
              className={styles.iconButton}
              onClick={() => session.clear()}
              disabled={busy || messages.length === 0}
              aria-label="Xoá cuộc trò chuyện"
              title="Xoá cuộc trò chuyện"
            >
              <Trash2 size={16} />
            </button>
            <button
              type="button"
              className={styles.iconButton}
              onClick={close}
              aria-label="Đóng trợ lý"
            >
              <X size={18} />
            </button>
          </header>

          <div className={styles.thread} aria-live="polite">
            {messages.length === 0 && looseApprovals.length === 0 && (
              <div className={styles.empty}>
                <Sparkles size={22} aria-hidden="true" />
                <p>Thầy/cô cần trợ lý giúp gì hôm nay?</p>
                <OptionChips
                  options={SUGGESTIONS.map((label) => ({ label, message: label }))}
                  disabled={busy}
                  onPick={send}
                />
              </div>
            )}
            {messages.map(renderMessage)}
            {looseApprovals.length > 0 && (
              <section
                className={styles.pendingList}
                aria-label={stillWaiting ? "Thao tác chờ xác nhận" : "Thao tác đã quyết định"}
              >
                <h3>{stillWaiting ? "Chờ xác nhận" : "Đã quyết định"}</h3>
                {looseApprovals.map((approval) => (
                  <ApprovalCard
                    key={approval.id}
                    approval={approval}
                    state={approval.state}
                    error={approval.error}
                    onDecide={(decision) => decide(approval.id, decision)}
                  />
                ))}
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
    </>
  );
}
