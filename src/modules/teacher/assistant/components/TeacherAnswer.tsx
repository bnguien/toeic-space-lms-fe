import { useMemo } from "react";
import { ArrowRight, BookOpenCheck, Check, Eye, MessageCircle } from "lucide-react";
import { useLocation } from "react-router-dom";

import { AnswerView } from "@/modules/admin";
import { Button, ButtonLink } from "@/shared/components/ui";

import type { DecisionBody } from "../utils/approvalModel";
import type { ApprovalItem } from "../utils/assistantSession";
import {
  splitTeacherAnswer,
  type ChangeItem,
  type LinkBlock,
  type OptionsBlock,
  type TableBlock,
  type TeacherChange,
} from "../utils/teacherBlocks";
import { changeLabel, changeTarget } from "../utils/teacherChanges";
import { tidyAnswer } from "../utils/teacherText";
import { ApprovalCard } from "./ApprovalCard";
import { useAssistantLinks } from "./assistantLinks";
import { Highlighted } from "./Highlighted";
import styles from "./TeacherAssistant.module.css";

const highlight = (text: string) => <Highlighted text={text} />;

/** Text without markdown marks or extra spaces, to compare what was already said. */
const plainOf = (text: string) =>
  text
    .replace(/[*_`#>]/g, "")
    .replace(/\s+/g, " ")
    .trim();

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
                  <td key={c}>
                    <Highlighted text={row.cells[c] ?? ""} />
                  </td>
                ))}
                {withActions && (
                  <td className={styles.rowActions}>
                    {row.actions.map((action, a) => (
                      <Button
                        key={a}
                        size="sm"
                        disabled={disabled}
                        onClick={() => onSend(action.message)}
                      >
                        {action.label}
                      </Button>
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
    <ButtonLink size="sm" icon={<ArrowRight size={15} />} to={link.href} onClick={onNavigate}>
      {link.label}
    </ButtonLink>
  );
}

/**
 * "Đã thực hiện": what the assistant changed. The views were refreshed already; a change shown on the current page
 * gets no button, one on another page gets "Mở" (never an automatic navigation away from the teacher's work).
 */
export function ChangesList({
  changes,
  items = [],
  onNavigate,
}: {
  changes: TeacherChange[];
  items?: ChangeItem[];
  onNavigate?: () => void;
}) {
  const location = useLocation();
  const links = useAssistantLinks();
  // With items (contract §3) each created thing gets its own row and quick link; the generic rows of the same
  // entity would only repeat them.
  const covered = new Set(items.map((item) => item.kind));
  const rest = changes.filter((change) => !covered.has(change.entity as ChangeItem["kind"]));
  return (
    <section className={styles.changes} aria-label="Đã thực hiện">
      <ul>
        {items.map((item, index) =>
          item.kind === "assignment" ? (
            <li key={`a-${item.id}-${index}`}>
              <BookOpenCheck size={14} aria-hidden="true" className={styles.changeIcon} />
              <span className={styles.changeLabel}>
                Đã giao «{item.title}»
                {item.questionCount ? (
                  <span className={styles.muted}> · {item.questionCount} câu</span>
                ) : null}
              </span>
              {links && item.classId && (
                <Button
                  size="sm"
                  icon={<Eye size={15} />}
                  onClick={() =>
                    links.showQuestions({
                      kind: "assignment",
                      classId: item.classId!,
                      assignmentId: item.id,
                      title: item.title,
                    })
                  }
                >
                  Xem câu hỏi
                </Button>
              )}
            </li>
          ) : item.kind === "message" ? (
            <li key={`m-${item.studentId}-${index}`}>
              <MessageCircle size={14} aria-hidden="true" className={styles.changeIcon} />
              <span className={styles.changeLabel}>Đã nhắn {item.name}</span>
              <ButtonLink
                size="sm"
                to={`/teacher/messages?with=${encodeURIComponent(item.studentId)}`}
                onClick={onNavigate}
              >
                Mở hội thoại
              </ButtonLink>
            </li>
          ) : null,
        )}
        {rest.map((change, index) => {
          const target = changeTarget(change, location);
          return (
            <li key={`${change.entity}-${change.id ?? index}-${index}`}>
              <Check size={14} aria-hidden="true" className={styles.changeIcon} />
              <span className={styles.changeLabel}>{changeLabel(change)}</span>
              {target === "open" && change.link && (
                <ButtonLink size="sm" to={change.link} onClick={onNavigate}>
                  Mở
                </ButtonLink>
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
  items,
}: {
  text: string;
  tone?: "error";
  busy: boolean;
  approvals: ApprovalItem[];
  onSend: (message: string) => void;
  onDecide: (
    approvalId: string,
    decision: "approve" | "reject",
    extra?: Omit<DecisionBody, "decision">,
  ) => void;
  onNavigate?: () => void;
  /** Everything executed writes created so far (folded cards link to them). */
  items?: ChangeItem[];
}) {
  const segments = useMemo(() => splitTeacherAnswer(tidyAnswer(text)), [text]);
  // the model often repeats its question inside [[options:]]: shown once, as the text above the chips
  const said = useMemo(
    () =>
      plainOf(segments.map((segment) => (segment.kind === "markup" ? segment.text : "")).join(" ")),
    [segments],
  );
  return (
    <div className={styles.answer}>
      {segments.map((segment, index) => {
        switch (segment.kind) {
          case "markup":
            return (
              <AnswerView
                key={index}
                text={segment.text}
                tone={tone}
                onNavigate={onNavigate}
                decorate={tone === "error" ? undefined : highlight}
                variant="flat"
              />
            );
          case "table":
            return <TableView key={index} table={segment.table} disabled={busy} onSend={onSend} />;
          case "options":
            return (
              <OptionChips
                key={index}
                options={segment.options.options}
                question={
                  segment.options.question && !said.includes(plainOf(segment.options.question))
                    ? plainOf(segment.options.question)
                    : undefined
                }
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
            return (
              <ChangesList
                key={index}
                changes={segment.changes}
                items={segment.items}
                onNavigate={onNavigate}
              />
            );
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
                items={items}
                onDecide={
                  item ? (decision, extra) => onDecide(item.id, decision, extra) : undefined
                }
              />
            );
          }
        }
      })}
    </div>
  );
}
