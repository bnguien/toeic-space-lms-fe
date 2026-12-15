import { useId, useMemo, useState, type KeyboardEvent, type ReactNode } from "react";
import {
  BookOpenCheck,
  CalendarClock,
  Check,
  ChevronDown,
  ClipboardCheck,
  Eye,
  FileText,
  Loader2,
  Megaphone,
  MessageSquareText,
  PenLine,
  RotateCcw,
  Star,
  UserCheck,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";

import { Select } from "@/shared/components/Select";
import { Badge, Button, IconButton, TextArea, TextInput } from "@/shared/components/ui";

import type { ApprovalItem } from "../utils/assistantSession";
import {
  actionProblems,
  decidedLine,
  decisionBody,
  followedClose,
  formatFriendlyDateTime,
  fromLocalInput,
  isChanged,
  legacySummary,
  questionsParts,
  questionsRow,
  runCount,
  toLocalInput,
  type ActionField,
  type ActionKind,
  type ApprovalAction,
  type ApprovalEdits,
  type DecisionBody,
  type LegacyItem,
} from "../utils/approvalModel";
import type { ApprovalView, ChangeItem } from "../utils/teacherBlocks";
import { useAssistantLinks } from "./assistantLinks";
import { Highlighted } from "./Highlighted";
import styles from "./TeacherAssistant.module.css";

const KIND_ICON: Record<ActionKind, LucideIcon> = {
  assignment: BookOpenCheck,
  message: MessageSquareText,
  attendance: UserCheck,
  post: Megaphone,
  session: CalendarClock,
  grade: Star,
  material: FileText,
  generic: ClipboardCheck,
};

type Value = string | number;

/* ---------- one field ---------- */

function shownValue(field: ActionField, value: Value | null): ReactNode {
  if (value === null || value === "") return <span className={styles.muted}>—</span>;
  if (field.type === "datetime")
    return <span className={styles.hlDate}>{formatFriendlyDateTime(String(value))}</span>;
  if (field.type === "enum")
    return field.options?.find((option) => option.value === value)?.label ?? String(value);
  if (field.type === "longtext") return <span className={styles.longValue}>{String(value)}</span>;
  return <Highlighted text={String(value)} />;
}

function FieldEditor({
  field,
  value,
  problem,
  suffix,
  onChange,
  onDone,
}: {
  field: ActionField;
  value: Value | null;
  problem?: string;
  /** Text after a short input on the same line ("câu · Part 5 · …" after the count). */
  suffix?: ReactNode;
  onChange: (value: Value) => void;
  onDone: () => void;
}) {
  const id = useId();
  const onKey = (event: KeyboardEvent) => {
    if (event.key === "Escape") {
      event.stopPropagation();
      onDone();
    }
    if (event.key === "Enter" && field.type !== "longtext" && !problem) {
      event.preventDefault();
      onDone();
    }
  };
  const common = {
    id,
    "aria-label": field.label,
    invalid: Boolean(problem),
    "aria-describedby": problem ? `${id}-problem` : undefined,
    onKeyDown: onKey,
    autoFocus: true,
  };
  let input: ReactNode;
  if (field.type === "longtext")
    input = (
      <TextArea
        {...common}
        rows={Math.min(8, Math.max(3, String(value ?? "").split("\n").length + 1))}
        value={String(value ?? "")}
        maxLength={field.max ?? 4000}
        onChange={(event) => onChange(event.target.value)}
      />
    );
  else if (field.type === "number")
    input = (
      <TextInput
        {...common}
        type="number"
        inputMode="numeric"
        min={field.min}
        max={field.max}
        step={1}
        value={value ?? ""}
        onChange={(event) => onChange(event.target.value === "" ? "" : Number(event.target.value))}
      />
    );
  else if (field.type === "datetime")
    input = (
      <TextInput
        {...common}
        type="datetime-local"
        value={toLocalInput(value)}
        onChange={(event) => onChange(fromLocalInput(event.target.value))}
      />
    );
  else if (field.type === "enum")
    input = (
      // Escape closes the editor, not the assistant panel; Enter stays with the picker.
      <div
        className={styles.fieldSelect}
        onKeyDown={(event) => event.key === "Escape" && onKey(event)}
      >
        <Select
          id={id}
          aria-label={field.label}
          aria-describedby={problem ? `${id}-problem` : undefined}
          error={Boolean(problem)}
          value={String(value ?? "")}
          options={field.options ?? []}
          onChange={(next) => onChange(next)}
        />
      </div>
    );
  else
    input = (
      <TextInput
        {...common}
        type="text"
        value={String(value ?? "")}
        maxLength={field.max ?? 4000}
        onChange={(event) => onChange(event.target.value)}
      />
    );
  return (
    <div className={styles.fieldEditor}>
      {suffix ? (
        <div className={styles.inlineEditor}>
          {input}
          <span className={styles.inlineSuffix}>{suffix}</span>
        </div>
      ) : (
        input
      )}
      <div className={styles.fieldEditorFoot}>
        {problem ? (
          <span id={`${id}-problem`} className={styles.fieldProblem} role="alert">
            {problem}
          </span>
        ) : field.type === "longtext" && field.max ? (
          <span className={styles.muted}>
            {String(value ?? "").length}/{field.max}
          </span>
        ) : field.type === "number" && field.min !== undefined && field.max !== undefined ? (
          <span className={styles.muted}>
            Từ {field.min} đến {field.max}
          </span>
        ) : (
          <span />
        )}
        <Button size="sm" icon={<Check size={14} />} onClick={onDone} disabled={Boolean(problem)}>
          Xong
        </Button>
      </div>
    </div>
  );
}

interface FieldState {
  value: Value | null;
  changed: boolean;
  /** Moved by the server along with another edit ("Khoá bài" follows "Hạn nộp"). */
  followed?: boolean;
  problem?: string;
  editing: boolean;
}

function FieldRow({
  field,
  state,
  canEdit,
  onEdit,
  onChange,
  onReset,
  onDone,
}: {
  field: ActionField;
  state: FieldState;
  canEdit: boolean;
  onEdit: () => void;
  onChange: (value: Value) => void;
  onReset: () => void;
  onDone: () => void;
}) {
  const editable = canEdit && field.editable;
  return (
    <div className={styles.fieldRow} data-wide={field.type === "longtext" || undefined}>
      <dt>
        {field.label}
        {state.changed && <EditedBadge />}
      </dt>
      <dd>
        {state.editing && editable ? (
          <FieldEditor
            field={field}
            value={state.value}
            problem={state.problem}
            onChange={onChange}
            onDone={onDone}
          />
        ) : (
          <div className={styles.fieldValue}>
            <span className={styles.fieldText}>
              {shownValue(field, state.value)}
              {state.followed && <span className={styles.followNote}> · theo hạn nộp</span>}
            </span>
            {state.problem && <span className={styles.fieldProblem}>{state.problem}</span>}
            {editable && (
              <span className={styles.fieldTools}>
                {state.changed && (
                  <IconButton size="sm" label={`Khôi phục ${field.label}`} onClick={onReset}>
                    <RotateCcw size={14} />
                  </IconButton>
                )}
                <IconButton size="sm" label={`Sửa ${field.label}`} onClick={onEdit}>
                  <PenLine size={14} />
                </IconButton>
              </span>
            )}
          </div>
        )}
      </dd>
    </div>
  );
}

/**
 * "Câu hỏi": the question tag and its count in one row ("15 câu · Part 5 · Level 1–2 · ngẫu nhiên từ ngân hàng
 * chung"). The pencil edits the count (edit key `count`); the rest of the tag follows it.
 */
function QuestionsRow({
  tag,
  count,
  state,
  canEdit,
  onEdit,
  onChange,
  onReset,
  onDone,
}: {
  tag: ActionField;
  count: ActionField;
  state: FieldState;
  canEdit: boolean;
  onEdit: () => void;
  onChange: (value: Value) => void;
  onReset: () => void;
  onDone: () => void;
}) {
  const editable = canEdit && count.editable;
  const parts = questionsParts(tag.value, state.value);
  const rest = parts.rest ? ` · ${parts.rest}` : "";
  return (
    <div className={styles.fieldRow}>
      <dt>
        {tag.label}
        {state.changed && <EditedBadge />}
      </dt>
      <dd>
        {state.editing && editable ? (
          <FieldEditor
            field={count}
            value={state.value}
            problem={state.problem}
            suffix={`câu${rest}`}
            onChange={onChange}
            onDone={onDone}
          />
        ) : (
          <div className={styles.fieldValue}>
            <span className={styles.fieldText}>
              <span className={styles.hlCount}>{parts.count}</span>
              {rest}
            </span>
            {state.problem && <span className={styles.fieldProblem}>{state.problem}</span>}
            {editable && (
              <span className={styles.fieldTools}>
                {state.changed && (
                  <IconButton size="sm" label="Khôi phục số câu" onClick={onReset}>
                    <RotateCcw size={14} />
                  </IconButton>
                )}
                <IconButton size="sm" label="Sửa số câu" onClick={onEdit}>
                  <PenLine size={14} />
                </IconButton>
              </span>
            )}
          </div>
        )}
      </dd>
    </div>
  );
}

const EditedBadge = () => (
  <Badge tone="amber" className={styles.editedBadge}>
    Đã sửa
  </Badge>
);

/* ---------- card ---------- */

interface CardModel {
  edits: ApprovalEdits;
  skip: Set<string>;
  editing: string | null;
}

function TargetChip({ action }: { action: ApprovalAction }) {
  if (!action.target) return null;
  return (
    <Badge tone="outline" truncate title={action.target.name} className={styles.targetChip}>
      {action.target.name}
    </Badge>
  );
}

/** "Xem câu hỏi" for an action that already names its practice set or mock test. */
function PreviewLink({ action }: { action: ApprovalAction }) {
  const links = useAssistantLinks();
  const preview = action.preview;
  if (!links || !preview || preview.kind === "practicePool") return null;
  return (
    <Button
      size="sm"
      className={styles.previewButton}
      icon={<Eye size={15} />}
      onClick={() => links.showQuestions({ kind: preview.kind, id: preview.id })}
    >
      Xem câu hỏi
    </Button>
  );
}

function messageField(action: ApprovalAction) {
  return action.fields.find((field) => field.key === "message" || field.type === "longtext");
}

/**
 * One line for the folded card. "Xem câu hỏi" sits on the "Đã giao" row of the answer when the created assignment
 * is listed there; the card links the bank set itself only when nothing else does.
 */
function DecidedLine({
  approval,
  state,
  items,
}: {
  approval: ApprovalView;
  state: "approved" | "rejected" | "gone";
  items: ChangeItem[];
}) {
  const links = useAssistantLinks();
  const skipped = new Set((approval as Partial<ApprovalItem>).skipped ?? []);
  const text =
    state === "gone"
      ? "Thao tác này đã được xử lý trước đó"
      : decidedLine(state, approval.title, approval.actions, skipped);
  const titled = approval.actions.find((action) => action.kind === "assignment");
  const listed = items.some((item) => item.kind === "assignment");
  const preview =
    state === "approved" && !listed && titled?.preview && titled.preview.kind !== "practicePool"
      ? titled.preview
      : null;
  return (
    <p className={styles.decidedLine} data-state={state}>
      {state === "rejected" ? (
        <X size={15} aria-hidden="true" className={styles.decidedIcon} />
      ) : (
        <Check size={15} aria-hidden="true" className={styles.decidedIcon} />
      )}
      <span className={styles.decidedText}>{text}</span>
      {links && preview && (
        <Button
          size="sm"
          variant="ghost"
          icon={<Eye size={15} />}
          onClick={() => links.showQuestions({ kind: preview.kind, id: preview.id })}
        >
          Xem câu hỏi
        </Button>
      )}
    </p>
  );
}

function LegacyBody({ approval }: { approval: ApprovalView }) {
  const legacy = useMemo(
    () => legacySummary(approval.summary, approval.rows),
    [approval.summary, approval.rows],
  );
  const recipients = legacy.items.filter((item) => item.recipient);
  const others = legacy.items.filter((item) => !item.recipient);
  return (
    <>
      {legacy.lead && <p className={styles.approvalLead}>{legacy.lead}</p>}
      {others.map((item, index) => (
        <LegacySection key={index} item={item} />
      ))}
      {recipients.length > 0 && (
        <section className={styles.actionSection}>
          <header className={styles.actionHead}>
            <span className={styles.actionIcon} data-kind="message">
              <MessageSquareText size={15} aria-hidden="true" />
            </span>
            <strong>
              {recipients.length > 1
                ? `Gửi ${recipients.length} tin nhắn riêng`
                : "Gửi tin nhắn riêng"}
            </strong>
          </header>
          <ul className={styles.recipients}>
            {recipients.map((item, index) => (
              <RecipientRow
                key={index}
                name={item.recipient!.name}
                message={item.recipient!.message}
              />
            ))}
          </ul>
        </section>
      )}
      {approval.fields.length > 0 && (
        <dl className={styles.fieldGrid}>
          {approval.fields.map((field, index) => (
            <div key={index} className={styles.fieldRow}>
              <dt>{field.label}</dt>
              <dd>
                <Highlighted text={field.value} />
              </dd>
            </div>
          ))}
        </dl>
      )}
    </>
  );
}

function LegacySection({ item }: { item: LegacyItem }) {
  return (
    <section className={styles.actionSection}>
      {item.title && (
        <header className={styles.actionHead}>
          <span className={styles.actionIcon} data-kind="generic">
            <ClipboardCheck size={15} aria-hidden="true" />
          </span>
          <strong className={styles.actionTitle}>
            <Highlighted text={item.title} />
          </strong>
        </header>
      )}
      {item.pairs.length > 0 && (
        <dl className={styles.fieldGrid}>
          {item.pairs.map((pair, index) => (
            <div key={index} className={styles.fieldRow} data-wide={!pair.label || undefined}>
              {pair.label && <dt>{pair.label}</dt>}
              <dd>
                <Highlighted text={pair.value} />
              </dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}

function RecipientRow({
  name,
  message,
  checked,
  canSkip,
  onToggle,
  changed,
  editor,
  onEdit,
  onReset,
}: {
  name: string;
  message: string;
  checked?: boolean;
  canSkip?: boolean;
  onToggle?: () => void;
  changed?: boolean;
  /** The inline editor while this message is being edited. */
  editor?: ReactNode;
  onEdit?: () => void;
  onReset?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const off = checked === false;
  return (
    <li
      className={styles.recipient}
      data-off={off || undefined}
      data-open={open || Boolean(editor) || undefined}
    >
      <div className={styles.recipientRow}>
        {canSkip && (
          <input
            type="checkbox"
            className={styles.recipientCheck}
            checked={!off}
            onChange={onToggle}
            aria-label={`Gửi cho ${name}`}
          />
        )}
        <button
          type="button"
          className={styles.recipientToggle}
          aria-expanded={open || Boolean(editor)}
          onClick={() => setOpen((value) => !value)}
        >
          <span className={styles.recipientName}>
            {name}
            {changed && <EditedBadge />}
          </span>
          {!open && !editor && <span className={styles.recipientPreview}>{message}</span>}
          <ChevronDown size={15} aria-hidden="true" className={styles.chevron} />
        </button>
      </div>
      {editor ? (
        <div className={styles.recipientBody}>{editor}</div>
      ) : (
        open && (
          <div className={styles.recipientBody}>
            <p className={styles.longValue}>{message}</p>
            {(onEdit || (changed && onReset)) && (
              <div className={styles.recipientTools}>
                {changed && onReset && (
                  <Button
                    size="sm"
                    variant="ghost"
                    icon={<RotateCcw size={14} />}
                    onClick={onReset}
                  >
                    Khôi phục
                  </Button>
                )}
                {onEdit && (
                  <Button size="sm" icon={<PenLine size={14} />} onClick={onEdit}>
                    Sửa tin nhắn
                  </Button>
                )}
              </div>
            )}
          </div>
        )
      )}
    </li>
  );
}

/**
 * A write the assistant prepared (assignment, messages, attendance…). It runs only after "Xác nhận".
 * Structured approvals show one section per action with editable fields and skippable recipients; approvals in the
 * older shape show their summary split into readable lines. Once decided the card folds into one line.
 */
export function ApprovalCard({
  approval,
  state,
  error,
  items = [],
  onDecide,
}: {
  approval: ApprovalView;
  /** Undefined: shown inside an answer without a matching pending confirmation (read only). */
  state?: ApprovalItem["state"];
  error?: string;
  /** What executed writes created (for "Xem câu hỏi" on a folded card). */
  items?: ChangeItem[];
  onDecide?: (decision: "approve" | "reject", extra?: Omit<DecisionBody, "decision">) => void;
}) {
  const [model, setModel] = useState<CardModel>({ edits: {}, skip: new Set(), editing: null });
  const actionable = Boolean(onDecide) && (state === "pending" || state === "error");
  const deciding = state === "deciding";
  const actions = approval.actions;

  if (state === "approved" || state === "rejected" || state === "gone")
    return (
      <article
        className={styles.approval}
        data-state={state}
        aria-label={`Xác nhận: ${approval.title}`}
      >
        <DecidedLine approval={approval} state={state} items={items} />
      </article>
    );

  const problems = Object.fromEntries(
    actions.map((action) => [action.key, actionProblems(action, model.edits[action.key])]),
  );
  const hasProblem = actions.some(
    (action) => !model.skip.has(action.key) && Object.keys(problems[action.key]).length > 0,
  );
  const count = runCount(actions, model.skip);
  const editedCount = actions.reduce(
    (total, action) =>
      total +
      action.fields.filter((field) => isChanged(field, model.edits[action.key]?.[field.key]))
        .length,
    0,
  );

  const setEdit = (action: string, field: string, value: Value) =>
    setModel((current) => ({
      ...current,
      edits: { ...current.edits, [action]: { ...current.edits[action], [field]: value } },
    }));
  const reset = (action: string, field: string) =>
    setModel((current) => {
      const rest = { ...current.edits[action] };
      delete rest[field];
      return { ...current, editing: null, edits: { ...current.edits, [action]: rest } };
    });
  const toggleSkip = (action: string) =>
    setModel((current) => {
      const skip = new Set(current.skip);
      if (skip.has(action)) skip.delete(action);
      else skip.add(action);
      return { ...current, skip };
    });
  const editKey = (action: string, field: string) => `${action}.${field}`;
  const fieldState = (action: ApprovalAction, field: ActionField): FieldState => {
    const edits = model.edits[action.key];
    const edited = edits?.[field.key];
    const followed = field.key === "closeAt" ? followedClose(action, edits) : null;
    return {
      value: followed ?? edited ?? field.value,
      changed: isChanged(field, edited),
      followed: Boolean(followed),
      problem: problems[action.key]?.[field.key],
      editing: model.editing === editKey(action.key, field.key),
    };
  };
  const confirm = () => {
    const body = decisionBody("approve", actions, model.edits, model.skip);
    onDecide?.("approve", { edits: body.edits, skip: body.skip });
  };

  // Several messages read as one list of recipients; every other action gets its own section.
  const messages = actions.filter((action) => action.kind === "message" && messageField(action));
  const grouped = messages.length >= 2;
  const firstMessage = grouped ? messages[0].key : null;

  const renderSection = (action: ApprovalAction) => {
    const Icon = KIND_ICON[action.kind];
    const off = action.skippable && model.skip.has(action.key);
    const merged = questionsRow(action);
    return (
      <section key={action.key} className={styles.actionSection} data-off={off || undefined}>
        <header className={styles.actionHead}>
          {action.skippable && actionable && (
            <input
              type="checkbox"
              className={styles.recipientCheck}
              checked={!off}
              onChange={() => toggleSkip(action.key)}
              aria-label={`Thực hiện: ${action.label}`}
            />
          )}
          <span className={styles.actionIcon} data-kind={action.kind}>
            <Icon size={15} aria-hidden="true" />
          </span>
          <strong className={styles.actionTitle}>{action.label || approval.title}</strong>
          <TargetChip action={action} />
        </header>
        {!off && action.fields.length > 0 && (
          <dl className={styles.fieldGrid}>
            {action.fields.map((field) => {
              if (merged && field === merged.count) return null;
              // The count is edited from the "Câu hỏi" row.
              const edited = merged && field === merged.tag ? merged.count : field;
              const handlers = {
                state: fieldState(action, edited),
                canEdit: actionable,
                onEdit: () =>
                  setModel((current) => ({ ...current, editing: editKey(action.key, edited.key) })),
                onChange: (value: Value) => setEdit(action.key, edited.key, value),
                onReset: () => reset(action.key, edited.key),
                onDone: () => setModel((current) => ({ ...current, editing: null })),
              };
              return merged && field === merged.tag ? (
                <QuestionsRow key={field.key} tag={merged.tag} count={merged.count} {...handlers} />
              ) : (
                <FieldRow key={field.key} field={field} {...handlers} />
              );
            })}
          </dl>
        )}
        {!off && <PreviewLink action={action} />}
      </section>
    );
  };

  const renderRecipients = () => (
    <section key="recipients" className={styles.actionSection}>
      <header className={styles.actionHead}>
        <span className={styles.actionIcon} data-kind="message">
          <Users size={15} aria-hidden="true" />
        </span>
        <strong className={styles.actionTitle}>
          Gửi tin nhắn riêng · {messages.filter((m) => !model.skip.has(m.key)).length}/
          {messages.length} học sinh
        </strong>
      </header>
      <ul className={styles.recipients}>
        {messages.map((action) => {
          const field = messageField(action)!;
          const fs = fieldState(action, field);
          const editable = actionable && field.editable;
          return (
            <RecipientRow
              key={action.key}
              name={action.target?.name ?? action.label}
              message={String(fs.value ?? "")}
              checked={!model.skip.has(action.key)}
              canSkip={action.skippable && actionable}
              onToggle={() => toggleSkip(action.key)}
              changed={fs.changed}
              onEdit={
                editable
                  ? () => setModel((c) => ({ ...c, editing: editKey(action.key, field.key) }))
                  : undefined
              }
              onReset={editable ? () => reset(action.key, field.key) : undefined}
              editor={
                fs.editing && editable ? (
                  <FieldEditor
                    field={field}
                    value={fs.value}
                    problem={fs.problem}
                    onChange={(value) => setEdit(action.key, field.key, value)}
                    onDone={() => setModel((c) => ({ ...c, editing: null }))}
                  />
                ) : undefined
              }
            />
          );
        })}
      </ul>
    </section>
  );

  return (
    <article
      className={styles.approval}
      data-state={state}
      aria-label={`Xác nhận: ${approval.title}`}
    >
      <header className={styles.approvalHead}>
        <strong>{approval.title}</strong>
        {(approval.draft || actions.some((action) => action.draft)) && (
          <Badge tone="amber" icon={<PenLine size={12} aria-hidden="true" />}>
            Nháp do trợ lý soạn
          </Badge>
        )}
      </header>

      <div className={styles.approvalBody}>
        {actions.length ? (
          actions.map((action) =>
            grouped && messages.includes(action)
              ? action.key === firstMessage
                ? renderRecipients()
                : null
              : renderSection(action),
          )
        ) : (
          <LegacyBody approval={approval} />
        )}
      </div>

      {error && (
        <p className={styles.approvalError} role="alert">
          {error}
        </p>
      )}
      {(actionable || deciding) && (
        <footer className={styles.approvalActions}>
          <Button
            variant="primary"
            disabled={deciding || hasProblem || count === 0}
            onClick={confirm}
            icon={
              deciding ? (
                <Loader2 size={16} className={styles.spin} aria-hidden="true" />
              ) : (
                <Check size={16} aria-hidden="true" />
              )
            }
          >
            {actions.length > 1 ? `Xác nhận (${count})` : "Xác nhận"}
          </Button>
          <Button disabled={deciding} onClick={() => onDecide?.("reject")}>
            Huỷ
          </Button>
          {editedCount > 0 && !deciding && (
            <span className={styles.editedNote}>Đã sửa {editedCount} mục</span>
          )}
          {count === 0 && actionable && (
            <span className={styles.editedNote}>Chọn ít nhất một mục, hoặc bấm Huỷ.</span>
          )}
        </footer>
      )}
    </article>
  );
}
