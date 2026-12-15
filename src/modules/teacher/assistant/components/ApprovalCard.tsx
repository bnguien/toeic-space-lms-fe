import { Check, ClipboardCheck, Loader2, PenLine, X } from "lucide-react";

import type { ApprovalItem } from "../utils/assistantSession";
import type { ApprovalView } from "../utils/teacherBlocks";
import styles from "./TeacherAssistant.module.css";

const STATE_TEXT: Partial<Record<ApprovalItem["state"], string>> = {
  deciding: "Đang gửi…",
  approved: "Đã xác nhận",
  rejected: "Đã huỷ",
};

/**
 * A write the assistant prepared (assignment, post, grades, attendance…). It only runs after "Xác nhận".
 * Dates are already shown in Vietnam time (dd/MM/yyyy HH:mm) by the parser.
 */
export function ApprovalCard({
  approval,
  state,
  error,
  onDecide,
}: {
  approval: ApprovalView;
  /** Undefined: shown inside an answer without a matching pending confirmation (read only). */
  state?: ApprovalItem["state"];
  error?: string;
  onDecide?: (decision: "approve" | "reject") => void;
}) {
  const actionable = Boolean(onDecide) && (state === "pending" || state === "error");
  const done = state === "approved" || state === "rejected";
  return (
    <article
      className={styles.approval}
      data-state={state}
      aria-label={`Xác nhận: ${approval.title}`}
    >
      <header className={styles.approvalHead}>
        <ClipboardCheck size={17} aria-hidden="true" />
        <strong>{approval.title}</strong>
        {approval.draft && (
          <span className={styles.draftBadge}>
            <PenLine size={12} aria-hidden="true" />
            Nháp do trợ lý soạn
          </span>
        )}
      </header>
      {approval.summary && <p className={styles.approvalSummary}>{approval.summary}</p>}
      {approval.fields.length > 0 && (
        <dl className={styles.approvalFields}>
          {approval.fields.map((field, index) => (
            <div key={index}>
              <dt>{field.label}</dt>
              <dd>{field.value}</dd>
            </div>
          ))}
        </dl>
      )}
      {approval.rows.length > 0 && (
        <ul className={styles.approvalRows}>
          {approval.rows.map((row, index) => (
            <li key={index}>{row}</li>
          ))}
        </ul>
      )}
      {approval.createdAt && <p className={styles.approvalMeta}>Soạn lúc {approval.createdAt}</p>}
      {error && (
        <p className={styles.approvalError} role="alert">
          {error}
        </p>
      )}
      {(actionable || state === "deciding") && (
        <div className={styles.approvalActions}>
          <button
            type="button"
            className={styles.confirmButton}
            disabled={state === "deciding"}
            onClick={() => onDecide?.("approve")}
          >
            {state === "deciding" ? (
              <Loader2 size={15} className={styles.spin} aria-hidden="true" />
            ) : (
              <Check size={15} aria-hidden="true" />
            )}
            Xác nhận
          </button>
          <button
            type="button"
            className={styles.cancelButton}
            disabled={state === "deciding"}
            onClick={() => onDecide?.("reject")}
          >
            <X size={15} aria-hidden="true" />
            Huỷ
          </button>
        </div>
      )}
      {done && <p className={styles.approvalDone}>{STATE_TEXT[state]}</p>}
    </article>
  );
}
