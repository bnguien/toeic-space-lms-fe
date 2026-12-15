import { useMemo } from "react";
import { ArrowRight, Check } from "lucide-react";
import { Link, useLocation } from "react-router-dom";

import { AnswerView } from "@/modules/admin";

import type { ApprovalItem } from "../utils/assistantSession";
import {
  splitTeacherAnswer,
  type LinkBlock,
  type OptionsBlock,
  type TableBlock,
  type TeacherChange,
} from "../utils/teacherBlocks";
import { changeLabel, changeTarget } from "../utils/teacherChanges";
import { ApprovalCard } from "./ApprovalCard";
import styles from "./TeacherAssistant.module.css";

export function OptionChips({
  options,
  question,
  disabled,
  onPick,
}: {
  options: OptionsBlock["options"];
  question?: string;
  disabled: boolean;
  onPick: (message: string) => void;
}) {
  return (
    <div className={styles.optionsBlock}>
      {question && <p>{question}</p>}
      <div className={styles.chips} role="group" aria-label="Lựa chọn">
        {options.map((option, index) => (
          <button
            key={`${option.label}-${index}`}
            type="button"
            className={styles.chip}
            disabled={disabled}
            onClick={() => onPick(option.message)}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function TableView({
  table,
  disabled,
  onSend,
}: {
  table: TableBlock;
  disabled: boolean;
  onSend: (message: string) => void;
}) {
  const withActions = table.rows.some((row) => row.actions.length > 0);
  return (
    <div className={styles.tableBlock}>
      {table.title && <h4>{table.title}</h4>}
      <div className={styles.tableScroll}>
        <table>
          {table.columns.some(Boolean) && (
            <thead>
              <tr>
                {table.columns.map((column, index) => (
                  <th key={index} scope="col">
                    {column}
                  </th>
                ))}
                {withActions && (
                  <th scope="col">
                    <span className={styles.visuallyHidden}>Thao tác</span>
                  </th>
                )}
              </tr>
            </thead>
          )}
          <tbody>
            {table.rows.map((row, r) => (
              <tr key={r}>
                {table.columns.map((_, c) => (
                  <td key={c}>{row.cells[c] ?? ""}</td>
                ))}
                {withActions && (
                  <td className={styles.rowActions}>
                    {row.actions.map((action, a) => (
                      <button
                        key={a}
                        type="button"
                        className={styles.rowAction}
                        disabled={disabled}
                        onClick={() => onSend(action.message)}
                      >
                        {action.label}
                      </button>
                    ))}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function LinkChip({ link, onNavigate }: { link: LinkBlock; onNavigate?: () => void }) {
  return (
    <Link className={styles.linkChip} to={link.href} onClick={onNavigate}>
      <ArrowRight size={14} aria-hidden="true" />
      <span>{link.label}</span>
    </Link>
  );
}

/**
 * "Đã thực hiện": what the assistant changed. The views were refreshed already; a change shown on the current page
 * gets no button, one on another page gets "Mở" (never an automatic navigation away from the teacher's work).
 */
export function ChangesList({
  changes,
  onNavigate,
}: {
  changes: TeacherChange[];
  onNavigate?: () => void;
}) {
  const location = useLocation();
  return (
    <section className={styles.changes} aria-label="Đã thực hiện">
      <h4>Đã thực hiện</h4>
      <ul>
        {changes.map((change, index) => {
          const target = changeTarget(change, location);
          return (
            <li key={`${change.entity}-${change.id ?? index}-${index}`}>
              <Check size={14} aria-hidden="true" className={styles.changeIcon} />
              <span className={styles.changeLabel}>{changeLabel(change)}</span>
              {target === "open" && change.link && (
                <Link className={styles.changeOpen} to={change.link} onClick={onNavigate}>
                  Mở
                </Link>
              )}
              {target === "current" && <span className={styles.changeHere}>Trang này</span>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/**
 * One teacher-assistant answer: admin markup (text, lists, tables, [[chart:]], [[stat:]]) plus the teacher blocks
 * [[table:]], [[options:]], [[link:]], [[approval:]] and [[changes:]]. No raw HTML is rendered.
 */
export function TeacherAnswer({
  text,
  tone,
  busy,
  approvals,
  onSend,
  onDecide,
  onNavigate,
}: {
  text: string;
  tone?: "error";
  busy: boolean;
  approvals: ApprovalItem[];
  onSend: (message: string) => void;
  onDecide: (approvalId: string, decision: "approve" | "reject") => void;
  onNavigate?: () => void;
}) {
  const segments = useMemo(() => splitTeacherAnswer(text), [text]);
  return (
    <div className={styles.answer}>
      {segments.map((segment, index) => {
        switch (segment.kind) {
          case "markup":
            return (
              <AnswerView key={index} text={segment.text} tone={tone} onNavigate={onNavigate} />
            );
          case "table":
            return <TableView key={index} table={segment.table} disabled={busy} onSend={onSend} />;
          case "options":
            return (
              <OptionChips
                key={index}
                options={segment.options.options}
                question={segment.options.question}
                disabled={busy}
                onPick={onSend}
              />
            );
          case "link":
            return (
              <div key={index} className={styles.linkRow}>
                <LinkChip link={segment.link} onNavigate={onNavigate} />
              </div>
            );
          case "changes":
            return <ChangesList key={index} changes={segment.changes} onNavigate={onNavigate} />;
          case "approval": {
            const item = segment.approval.id
              ? approvals.find((approval) => approval.id === segment.approval.id)
              : undefined;
            return (
              <ApprovalCard
                key={index}
                approval={item ?? segment.approval}
                state={item?.state}
                error={item?.error}
                onDecide={item ? (decision) => onDecide(item.id, decision) : undefined}
              />
            );
          }
        }
      })}
    </div>
  );
}
