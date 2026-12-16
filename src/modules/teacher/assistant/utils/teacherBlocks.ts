/**
 * Teacher assistant: the page context sent with every message, and the blocks a teacher answer may carry on top of
 * the admin markup ([[chart:]] / [[stat:]], rendered by the admin AnswerView).
 *
 * Provisional wire format (one token per line, same style as chart/stat; a token may continue on lines starting
 * with U+2060):
 *   [[table:{"title"?, "columns": ["Học sinh", …] | [{"key","label"}], "rows": [row…]}]]
 *       row = ["Nam", "38%"] | {"cells": [...], "actions"?: [action…]} | {"<column key>": value, "actions"?: […]}
 *       action = "Nhắn tin" | {"label": "Nhắn tin", "message"?: "Nhắn tin cho Nam"}  (message defaults to label)
 *   [[options:{"question"?, "options": ["Lớp 600", {"label": "Lớp 750", "message"?: "…"}]}]]
 *   [[link:{"label": "Mở sổ điểm", "href": "/teacher/classes/<id>/gradebook"}]]     (only /teacher/… paths)
 *   [[approval:{"id"?, "title", "summary", "rows"?: [...], "fields"?: [...], "draft"?: true, "actions"?: [...]}]]
 *       "actions" / "editable": the structured shape of the UX contract §1 (see approvalModel.ts)
 *   [[changes:{"changes": [{"entity", "action", "id"?, "classId"?, "link"?: "/teacher/…"}], "items"?: [item…]}]]
 *       item = {"kind": "assignment", "id", "classId", "title", "questionCount"} | {"kind": "message", "studentId", "name"}
 *              (UX contract §3: what was created, for "Xem câu hỏi" / "Mở hội thoại")
 *       appended by SeasonedAgents after an executed write; rendered as "Đã thực hiện" and used to refresh the views
 *       entity = assignment | assignment_status | post | submission_grade | feedback | attendance | meeting |
 *                gradebook_publication | session | material | message | practice_set
 *       action = created | updated | published | cancelled | completed | sent
 *
 * One reader per block (readTable, readOptions, readLink, readApproval, readChanges) so the format is easy to adjust.
 * No app imports: the unit tests load this file directly under node.
 */

import { readActions as readApprovalActions, type ApprovalAction } from "./approvalModel.ts";

export const JOIN = "\u2060";
export const VN_TIME_ZONE = "Asia/Ho_Chi_Minh";

const MAX_ROWS = 50;
const MAX_COLUMNS = 8;
const MAX_ACTIONS = 3;
const MAX_OPTIONS = 8;
const MAX_APPROVAL_ROWS = 60;
const MAX_CHANGES = 30;

/* ---------- page context ---------- */

export interface TeacherPageContext {
  path: string;
  classId?: string;
  assignmentId?: string;
  sessionId?: string;
  studentId?: string;
}

const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SAFE_ID = /^[A-Za-z0-9_:-]{1,64}$/;
/** Route params of the teacher area (see modules/teacher/routes.tsx). */
const ROUTE_PARAMS: { pattern: RegExp; keys: (keyof TeacherPageContext)[] }[] = [
  {
    pattern: /^\/teacher\/classes\/([^/]+)\/assignments\/([^/]+)(?:\/|$)/,
    keys: ["classId", "assignmentId"],
  },
  {
    pattern: /^\/teacher\/classes\/([^/]+)\/sessions\/([^/]+)(?:\/|$)/,
    keys: ["classId", "sessionId"],
  },
  {
    pattern: /^\/teacher\/classes\/([^/]+)\/students\/([^/]+)(?:\/|$)/,
    keys: ["classId", "studentId"],
  },
  { pattern: /^\/teacher\/classes\/([^/]+)(?:\/|$)/, keys: ["classId"] },
];
/** Query parameters the teacher pages use for the same ids (?class=…&session=…&student=…). */
const QUERY_PARAMS: [string, keyof TeacherPageContext][] = [
  ["class", "classId"],
  ["classId", "classId"],
  ["assignment", "assignmentId"],
  ["assignmentId", "assignmentId"],
  ["session", "sessionId"],
  ["sessionId", "sessionId"],
  ["student", "studentId"],
  ["studentId", "studentId"],
];

/** A GUID or a short safe id; anything else (e.g. "create") is not an id. */
export function cleanId(value: string | null | undefined): string | undefined {
  if (!value) return undefined;
  let decoded = value;
  try {
    decoded = decodeURIComponent(value);
  } catch {
    return undefined;
  }
  const trimmed = decoded.trim();
  if (GUID.test(trimmed)) return trimmed.toLowerCase();
  return SAFE_ID.test(trimmed) && /\d/.test(trimmed) ? trimmed : undefined;
}

/** The context sent with a message: the route path (no query) and the ids it names. */
export function pageContext(pathname: string, search = ""): TeacherPageContext {
  const path = pathname.split(/[?#]/)[0] || "/teacher";
  const context: TeacherPageContext = { path };
  const route = ROUTE_PARAMS.map(({ pattern, keys }) => ({ match: pattern.exec(path), keys })).find(
    ({ match }) => match,
  );
  route?.keys.forEach((key, index) => {
    const id = cleanId(route.match?.[index + 1]);
    if (id) context[key] = id;
  });
  const query = new URLSearchParams(search);
  for (const [name, key] of QUERY_PARAMS) {
    if (context[key]) continue;
    const id = cleanId(query.get(name));
    if (id) context[key] = id;
  }
  return context;
}

/* ---------- small helpers ---------- */

const TAGS = /<\/?[a-z][^>]*>/gi;

function text(value: unknown, max = 200): string {
  const raw = typeof value === "number" && Number.isFinite(value) ? String(value) : value;
  if (typeof raw !== "string") return "";
  const cleaned = raw
    .replace(TAGS, " ")
    .replace(/\s{2,}/g, " ")
    .trim();
  return cleaned.length > max ? `${cleaned.slice(0, max - 1)}…` : cleaned;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const firstOf = (record: Record<string, unknown>, keys: string[]) =>
  keys.map((key) => record[key]).find((value) => value !== undefined && value !== null);

/** In-app teacher path ("/teacher/…"), or null. External and other-area links are not rendered as links. */
export function teacherPath(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const href = value.trim();
  if (!/^\/teacher(?:[/?#]|$)/.test(href)) return null;
  if (/[\s<>"'`\\]/.test(href) || href.includes("//") || /(^|\/)\.\.(\/|$)/.test(href)) return null;
  return href;
}

/* ---------- dates (Asia/Ho_Chi_Minh, dd/MM/yyyy HH:mm) ---------- */

const ISO_DATE_TIME =
  /\b(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})(?::\d{2}(?:\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?\b/g;
const ISO_DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;

const vnParts = new Intl.DateTimeFormat("en-GB", {
  timeZone: VN_TIME_ZONE,
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** "2026-12-20T14:00:00Z" → "20/12/2026 21:00" (Vietnam time). Date-only values → "20/12/2026". */
export function formatVnDateTime(value: string | number | Date): string {
  if (typeof value === "string") {
    const dateOnly = ISO_DATE_ONLY.exec(value.trim());
    if (dateOnly) return `${dateOnly[3]}/${dateOnly[2]}/${dateOnly[1]}`;
  }
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  const parts = Object.fromEntries(
    vnParts.formatToParts(date).map((part) => [part.type, part.value]),
  );
  return `${parts.day}/${parts.month}/${parts.year} ${parts.hour}:${parts.minute}`;
}

/** ISO date-times inside a sentence shown in Vietnam time; a time without offset is already local. */
export function localizeDates(value: string): string {
  return value.replace(ISO_DATE_TIME, (match, day: string, time: string, zone?: string) => {
    if (!zone) {
      const [y, m, d] = day.split("-");
      return `${d}/${m}/${y} ${time}`;
    }
    return formatVnDateTime(match.replace(" ", "T"));
  });
}

/* ---------- blocks ---------- */

export interface BlockAction {
  label: string;
  /** Sent as the next message when the button is pressed. */
  message: string;
}

export interface TableRow {
  cells: string[];
  actions: BlockAction[];
}

export interface TableBlock {
  title: string;
  columns: string[];
  rows: TableRow[];
}

export interface OptionsBlock {
  question: string;
  options: BlockAction[];
}

export interface LinkBlock {
  label: string;
  href: string;
}

export interface ApprovalField {
  label: string;
  value: string;
}

export interface ApprovalView {
  /** Null for an approval shown inside an answer without an id (no buttons then). */
  id: string | null;
  title: string;
  summary: string;
  fields: ApprovalField[];
  rows: string[];
  /** "nháp do trợ lý soạn": the content (grades, comments) was drafted by the assistant. */
  draft: boolean;
  taskId: string | null;
  createdAt: string;
  /** Structured actions (contract §1); [] for approvals in the older shape. */
  actions: ApprovalAction[];
  /** False when nothing in the approval may be edited. */
  editable: boolean;
}

function readAction(raw: unknown): BlockAction | null {
  if (typeof raw === "string") {
    const label = text(raw, 60);
    return label ? { label, message: label } : null;
  }
  if (!isRecord(raw)) return null;
  const label = text(firstOf(raw, ["label", "title", "text"]), 60);
  const message = text(firstOf(raw, ["message", "send", "prompt", "value"]), 500) || label;
  return label ? { label, message } : null;
}

const readActions = (raw: unknown, max: number) =>
  (Array.isArray(raw) ? raw : [])
    .map(readAction)
    .filter((action): action is BlockAction => Boolean(action))
    .slice(0, max);

export function readTable(raw: unknown): TableBlock | null {
  if (!isRecord(raw) || !Array.isArray(raw.rows)) return null;
  const columnDefs = (Array.isArray(raw.columns) ? raw.columns : [])
    .map((column) =>
      typeof column === "string"
        ? { key: column, label: text(column, 60) }
        : isRecord(column)
          ? {
              key: text(firstOf(column, ["key", "field", "name"]), 60),
              label: text(firstOf(column, ["label", "title", "name", "key"]), 60),
            }
          : null,
    )
    .filter((column): column is { key: string; label: string } => Boolean(column?.label))
    .slice(0, MAX_COLUMNS);

  const rows: TableRow[] = [];
  for (const row of raw.rows.slice(0, MAX_ROWS)) {
    if (Array.isArray(row)) {
      rows.push({
        cells: row.slice(0, MAX_COLUMNS).map((cell) => localizeDates(text(cell))),
        actions: [],
      });
      continue;
    }
    if (!isRecord(row)) continue;
    const cells = Array.isArray(row.cells)
      ? row.cells.slice(0, MAX_COLUMNS).map((cell) => localizeDates(text(cell)))
      : columnDefs.map((column) => localizeDates(text(row[column.key])));
    rows.push({ cells, actions: readActions(row.actions, MAX_ACTIONS) });
  }
  if (!rows.length) return null;
  const width = Math.max(columnDefs.length, ...rows.map((row) => row.cells.length));
  const columns = Array.from({ length: width }, (_, index) => columnDefs[index]?.label ?? "");
  return { title: text(raw.title, 120), columns, rows };
}

export function readOptions(raw: unknown): OptionsBlock | null {
  if (!isRecord(raw)) return null;
  const options = readActions(raw.options, MAX_OPTIONS);
  return options.length ? { question: text(raw.question, 300), options } : null;
}

export const MAX_CHOICES = 5;
export const MAX_CHOICE_LABEL = 40;

/**
 * The chips of a question the assistant asked back (`task.choices`: [{label, message}], at most 5, labels of at most
 * 40 characters). `message` is the whole sentence sent as the teacher's next turn.
 */
export function readChoices(raw: unknown): BlockAction[] {
  return readActions(raw, MAX_CHOICES).map((choice) => ({
    label: choice.label.slice(0, MAX_CHOICE_LABEL),
    message: choice.message,
  }));
}

export function readLink(raw: unknown): LinkBlock | null {
  if (!isRecord(raw)) return null;
  const href = teacherPath(firstOf(raw, ["href", "to", "path", "url"]));
  const label = text(firstOf(raw, ["label", "title", "text"]), 80);
  return href ? { href, label: label || "Mở trang" } : null;
}

/* ---------- changes (what an executed write touched) ---------- */

export const CHANGE_ENTITIES = [
  "assignment",
  "assignment_status",
  "post",
  "submission_grade",
  "feedback",
  "attendance",
  "meeting",
  "gradebook_publication",
  "session",
  "material",
  "message",
  "practice_set",
] as const;
export const CHANGE_ACTIONS = [
  "created",
  "updated",
  "published",
  "cancelled",
  "completed",
  "sent",
] as const;
export type ChangeEntity = (typeof CHANGE_ENTITIES)[number];
export type ChangeAction = (typeof CHANGE_ACTIONS)[number];

export interface TeacherChange {
  entity: ChangeEntity;
  action: ChangeAction;
  id: string | null;
  classId: string | null;
  /** In-app teacher page showing the change, or null. */
  link: string | null;
}

/** Something an executed write created, with what the quick links need (contract §3). */
export type ChangeItem =
  | {
      kind: "assignment";
      id: string;
      classId: string | null;
      title: string;
      questionCount: number | null;
    }
  | { kind: "message"; studentId: string; name: string }
  | { kind: "other"; label: string };

export interface ChangesBlock {
  changes: TeacherChange[];
  items: ChangeItem[];
}

const ENTITY_SET = new Set<string>(CHANGE_ENTITIES);
const ACTION_SET = new Set<string>(CHANGE_ACTIONS);
const ACTION_ALIASES: Record<string, ChangeAction> = { canceled: "cancelled" };

const word = (value: unknown) =>
  typeof value === "string"
    ? value
        .trim()
        .toLowerCase()
        .replace(/[\s-]+/g, "_")
    : "";

/** One change; unknown entities or actions are dropped (the refresh map would not know them). */
export function readChange(raw: unknown): TeacherChange | null {
  if (!isRecord(raw)) return null;
  const entity = word(firstOf(raw, ["entity", "type", "kind"]));
  const action = ACTION_ALIASES[word(raw.action)] ?? word(raw.action);
  if (!ENTITY_SET.has(entity) || !ACTION_SET.has(action)) return null;
  const id = firstOf(raw, ["id", "entityId"]);
  const classId = firstOf(raw, ["classId", "class_id"]);
  return {
    entity: entity as ChangeEntity,
    action: action as ChangeAction,
    id: cleanId(typeof id === "string" ? id : undefined) ?? null,
    classId: cleanId(typeof classId === "string" ? classId : undefined) ?? null,
    link: teacherPath(firstOf(raw, ["link", "href", "path"])),
  };
}

export function readChangeItem(raw: unknown): ChangeItem | null {
  if (!isRecord(raw)) return null;
  const kind = word(raw.kind ?? raw.entity);
  if (kind === "assignment") {
    const id = cleanId(typeof raw.id === "string" ? raw.id : undefined);
    if (!id || !GUID.test(id)) return null;
    const classId = cleanId(typeof raw.classId === "string" ? raw.classId : undefined) ?? null;
    const count =
      typeof raw.questionCount === "number" && raw.questionCount > 0 ? raw.questionCount : null;
    return { kind, id, classId, title: text(raw.title, 160) || "Bài tập", questionCount: count };
  }
  if (kind === "message") {
    const studentId = cleanId(
      typeof (raw.studentId ?? raw.userId) === "string"
        ? String(raw.studentId ?? raw.userId)
        : undefined,
    );
    if (!studentId || !GUID.test(studentId)) return null;
    return { kind, studentId, name: text(raw.name, 120) || "học sinh" };
  }
  return null;
}

export function readChanges(raw: unknown): ChangesBlock | null {
  const list = Array.isArray(raw) ? raw : isRecord(raw) ? raw.changes : null;
  if (!Array.isArray(list)) return null;
  const changes = list
    .map(readChange)
    .filter((change): change is TeacherChange => Boolean(change))
    .slice(0, MAX_CHANGES);
  const items = (isRecord(raw) && Array.isArray(raw.items) ? raw.items : [])
    .map(readChangeItem)
    .filter((item): item is ChangeItem => Boolean(item))
    .slice(0, MAX_CHANGES);
  return changes.length || items.length ? { changes, items } : null;
}

function readFields(raw: unknown): ApprovalField[] {
  const entries: [unknown, unknown][] = Array.isArray(raw)
    ? raw
        .filter(isRecord)
        .map((field) => [
          firstOf(field, ["label", "name", "key"]),
          firstOf(field, ["value", "text"]),
        ])
    : isRecord(raw)
      ? Object.entries(raw)
      : [];
  return entries
    .map(([label, value]) => ({
      label: text(label, 60),
      value: localizeDates(
        text(isRecord(value) || Array.isArray(value) ? JSON.stringify(value) : value, 300),
      ),
    }))
    .filter((field) => field.label && field.value)
    .slice(0, 20);
}

function readRows(raw: unknown): string[] {
  return (Array.isArray(raw) ? raw : [])
    .slice(0, MAX_APPROVAL_ROWS)
    .map((row) => {
      if (Array.isArray(row))
        return row
          .map((cell) => text(cell))
          .filter(Boolean)
          .join(" · ");
      if (isRecord(row)) {
        const label = text(firstOf(row, ["label", "name", "student", "title"]));
        const value = text(firstOf(row, ["value", "text", "detail", "status", "summary"]), 300);
        return [label, value].filter(Boolean).join(": ");
      }
      return text(row, 300);
    })
    .map(localizeDates)
    .filter(Boolean);
}

const DRAFT_KEYS = ["draft", "aiDraft", "isDraft", "assistantDraft", "draftedByAssistant"];

/** One confirmation, from a [[approval:]] token or an item of GET approvals. Tolerant of field names. */
export function readApproval(raw: unknown): ApprovalView | null {
  if (!isRecord(raw)) return null;
  const preview = isRecord(raw.preview) ? raw.preview : {};
  const merged: Record<string, unknown> = { ...raw, ...preview };
  const idValue = firstOf(raw, ["id", "approvalId"]);
  const id = typeof idValue === "string" || typeof idValue === "number" ? String(idValue) : null;
  const title = text(firstOf(merged, ["title", "action", "label", "kind", "type"]), 120);
  const summaryValue = firstOf(merged, [
    "summary",
    "previewText",
    "description",
    "text",
    "message",
  ]);
  const summary = localizeDates(
    text(typeof raw.preview === "string" ? raw.preview : summaryValue, 1000),
  );
  const fields = readFields(firstOf(merged, ["fields", "details", "params"]));
  const rows = readRows(firstOf(merged, ["rows", "items", "lines"]));
  const actions = readApprovalActions(raw.actions, raw.targets);
  if (!title && !summary && !rows.length && !fields.length && !actions.length) return null;
  const draft = DRAFT_KEYS.some((key) => merged[key] === true) || merged.source === "assistant";
  const task = firstOf(raw, ["taskId", "task_id"]);
  const created = firstOf(raw, ["createdAt", "created_at", "requestedAt"]);
  return {
    id: id && SAFE_ID.test(id) ? id : null,
    title: title || "Xác nhận thao tác",
    summary,
    fields,
    rows,
    draft,
    taskId: typeof task === "string" || typeof task === "number" ? String(task) : null,
    createdAt: typeof created === "string" ? formatVnDateTime(created) : "",
    actions,
    editable:
      actions.length > 0 &&
      raw.editable !== false &&
      actions.some((a) => a.fields.some((f) => f.editable)),
  };
}

const DECIDED = new Set([
  "approved",
  "rejected",
  "denied",
  "cancelled",
  "expired",
  "done",
  "executed",
]);

/** GET approvals: an array, or an object wrapping it; decided items are left out. */
export function readApprovals(json: unknown): ApprovalView[] {
  const list = Array.isArray(json)
    ? json
    : isRecord(json)
      ? ((["approvals", "items", "data", "pending"]
          .map((key) => json[key])
          .find((value) => Array.isArray(value)) as unknown[] | undefined) ?? [])
      : [];
  return list
    .filter(
      (item) =>
        !(
          isRecord(item) &&
          typeof item.status === "string" &&
          DECIDED.has(item.status.toLowerCase())
        ),
    )
    .map(readApproval)
    .filter((approval): approval is ApprovalView & { id: string } => Boolean(approval?.id));
}

/* ---------- splitting an answer ---------- */

export type TeacherSegment =
  | { kind: "markup"; text: string }
  | { kind: "table"; table: TableBlock }
  | { kind: "options"; options: OptionsBlock }
  | { kind: "link"; link: LinkBlock }
  | { kind: "approval"; approval: ApprovalView }
  | { kind: "changes"; changes: TeacherChange[]; items: ChangeItem[] };

type TeacherTokenKind = "table" | "options" | "link" | "approval" | "changes";

const TEACHER_TOKEN = /^\[\[(table|options|link|approval|changes):\s*/i;

const BLOCK_READERS: Record<TeacherTokenKind, (raw: unknown) => TeacherSegment | null> = {
  table: (raw) => {
    const table = readTable(raw);
    return table && { kind: "table", table };
  },
  options: (raw) => {
    const options = readOptions(raw);
    return options && { kind: "options", options };
  },
  link: (raw) => {
    const link = readLink(raw);
    return link && { kind: "link", link };
  },
  approval: (raw) => {
    const approval = readApproval(raw);
    return approval && { kind: "approval", approval };
  },
  changes: (raw) => {
    const block = readChanges(raw);
    return block && { kind: "changes", changes: block.changes, items: block.items };
  },
};

function matchBrace(value: string, start: number): number {
  let depth = 0;
  let inString = false;
  for (let index = start; index < value.length; index += 1) {
    const char = value[index];
    if (inString) {
      if (char === "\\") index += 1;
      else if (char === '"') inString = false;
    } else if (char === '"') inString = true;
    else if (char === "{") depth += 1;
    else if (char === "}") {
      depth -= 1;
      if (depth === 0) return index;
    }
  }
  return -1;
}

/** Every teacher token of one line, or null when the line is not only teacher tokens. */
export function scanTeacherTokens(line: string): TeacherSegment[] | null {
  const out: TeacherSegment[] = [];
  let rest = line.trim();
  while (rest) {
    const head = TEACHER_TOKEN.exec(rest);
    if (!head || rest[head[0].length] !== "{") return null;
    const start = head[0].length;
    const end = matchBrace(rest, start);
    if (end < 0) return null;
    const after = rest.slice(end + 1).trimStart();
    if (!after.startsWith("]]")) return null;
    let value: unknown;
    try {
      value = JSON.parse(rest.slice(start, end + 1));
    } catch {
      return null;
    }
    const segment = BLOCK_READERS[head[1].toLowerCase() as TeacherTokenKind](value);
    if (segment) out.push(segment);
    rest = after.slice(2).trim();
  }
  return out;
}

/**
 * Splits an answer into markup (rendered by the admin AnswerView: text, lists, tables, chart, stat) and the
 * teacher blocks, in order. Malformed teacher tokens are dropped rather than shown as JSON.
 */
export function splitTeacherAnswer(answer: string): TeacherSegment[] {
  const segments: TeacherSegment[] = [];
  // [[changes:]] is appended after the answer; put it on its own line even when no line break precedes it.
  const lines = answer.replace(/([^\n])[ \t]*(\[\[changes:)/gi, "$1\n$2").split(/\r?\n/);
  let markup: string[] = [];
  const flush = () => {
    if (markup.some((line) => line.trim()))
      segments.push({ kind: "markup", text: markup.join("\n") });
    markup = [];
  };
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index].trim();
    if (!TEACHER_TOKEN.test(line)) {
      markup.push(lines[index]);
      continue;
    }
    const pieces = [line];
    while (index + 1 < lines.length && lines[index + 1].trim().startsWith(JOIN)) {
      index += 1;
      pieces.push(lines[index].trim().replaceAll(JOIN, "").trim());
    }
    flush();
    const tokens = scanTeacherTokens(pieces.join("")) ?? scanTeacherTokens(pieces.join(" ")) ?? [];
    segments.push(...tokens);
  }
  flush();
  return segments;
}

/** Every change an answer reports, in order (several [[changes:]] tokens are merged). */
export function changesOf(answer: string): TeacherChange[] {
  if (!/\[\[changes:/i.test(answer)) return [];
  return splitTeacherAnswer(answer).flatMap((segment) =>
    segment.kind === "changes" ? segment.changes : [],
  );
}

/** Plain text of an answer, for the copy button. */
export function teacherAnswerToPlainText(answer: string): string {
  return splitTeacherAnswer(answer)
    .map((segment) => {
      switch (segment.kind) {
        case "markup":
          return segment.text.trim();
        case "table":
          return [
            segment.table.title,
            segment.table.columns.join(" | "),
            ...segment.table.rows.map((row) => row.cells.join(" | ")),
          ]
            .filter(Boolean)
            .join("\n");
        case "options":
          return [
            segment.options.question,
            ...segment.options.options.map((option) => `- ${option.label}`),
          ]
            .filter(Boolean)
            .join("\n");
        case "link":
          return `${segment.link.label} (${segment.link.href})`;
        case "approval":
          return [segment.approval.title, segment.approval.summary, ...segment.approval.rows]
            .filter(Boolean)
            .join("\n");
        case "changes":
          return "";
      }
    })
    .filter(Boolean)
    .join("\n\n");
}
