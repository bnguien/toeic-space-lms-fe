/**
 * Structured confirmations (assistant UX contract §1–§2): what an approval will do, action by action, which fields the
 * teacher may change before confirming, and the `{decision, edits, skip}` body sent back.
 *
 * Approvals in the older shape (title / summary / rows only) are turned into readable lines by `legacySummary`, so a
 * card never shows one blob of "Loại: …; Bốc câu: …; Hạn nộp: …" text.
 *
 * No app aliases: the unit tests load this file directly under node.
 */
import { dateTimeText, dayText } from "../../../../shared/utils/datetime.ts";

export const VN_OFFSET = "+07:00";
const VN_TIME_ZONE = "Asia/Ho_Chi_Minh";

const MAX_ACTIONS = 60;
const MAX_FIELDS = 20;
const MAX_OPTIONS = 12;
/** The relay caps string fields at 4000 characters (contract §2). */
export const MAX_FIELD_TEXT = 4000;

export const ACTION_KINDS = [
  "assignment",
  "message",
  "attendance",
  "post",
  "session",
  "grade",
  "material",
  "generic",
] as const;
export type ActionKind = (typeof ACTION_KINDS)[number];

export const FIELD_TYPES = ["text", "longtext", "number", "datetime", "enum", "tag"] as const;
export type FieldType = (typeof FIELD_TYPES)[number];

export interface FieldOption {
  value: string;
  label: string;
}

export interface ActionField {
  key: string;
  label: string;
  type: FieldType;
  /** Text, number, ISO date-time (with offset) or enum value as the assistant sent it. */
  value: string | number | null;
  editable: boolean;
  min?: number;
  max?: number;
  options?: FieldOption[];
}

export interface ActionTarget {
  kind: string;
  id: string | null;
  name: string;
}

export type ActionPreview =
  | { kind: "practiceSet"; id: string }
  | { kind: "test"; id: string }
  | { kind: "practicePool"; part: number | null; levels: number[]; count: number | null };

export interface ApprovalAction {
  key: string;
  tool: string;
  kind: ActionKind;
  label: string;
  target: ActionTarget | null;
  skippable: boolean;
  fields: ActionField[];
  preview: ActionPreview | null;
  /** The assistant wrote this action's text (a message, a comment): worth a second read. */
  draft: boolean;
}

/* ---------- reading ---------- */

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const SAFE_KEY = /^[A-Za-z0-9_.:-]{1,64}$/;
const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** One line of plain text: tags dropped, spaces collapsed, cut at `max`. */
function line(value: unknown, max = 200): string {
  const raw = typeof value === "number" && Number.isFinite(value) ? String(value) : value;
  if (typeof raw !== "string") return "";
  const cleaned = raw
    .replace(/<\/?[a-z][^>]*>/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned.length > max ? `${cleaned.slice(0, max - 1)}…` : cleaned;
}

const finite = (value: unknown): number | undefined =>
  typeof value === "number" && Number.isFinite(value) ? value : undefined;

function readOptions(raw: unknown): FieldOption[] {
  return (Array.isArray(raw) ? raw : [])
    .map((option) => {
      if (typeof option === "string") return { value: option, label: line(option, 60) };
      if (!isRecord(option)) return null;
      const value = typeof option.value === "string" ? option.value : line(option.value, 60);
      return value ? { value, label: line(option.label, 60) || value } : null;
    })
    .filter((option): option is FieldOption => Boolean(option?.value))
    .slice(0, MAX_OPTIONS);
}

function readField(raw: unknown): ActionField | null {
  if (!isRecord(raw)) return null;
  const key = typeof raw.key === "string" && SAFE_KEY.test(raw.key) ? raw.key : "";
  const label = line(raw.label, 60);
  if (!key || !label) return null;
  const type: FieldType = (FIELD_TYPES as readonly string[]).includes(String(raw.type))
    ? (raw.type as FieldType)
    : "text";
  let value: string | number | null = null;
  if (type === "number") value = finite(raw.value) ?? (Number(raw.value) || null);
  else if (type === "longtext")
    // Messages keep their line breaks; React escapes the text when it is drawn.
    value = typeof raw.value === "string" ? raw.value.slice(0, MAX_FIELD_TEXT) : null;
  else if (typeof raw.value === "string" || typeof raw.value === "number")
    value = type === "text" ? line(raw.value, MAX_FIELD_TEXT) : String(raw.value).trim();
  const options = type === "enum" ? readOptions(raw.options) : undefined;
  const field: ActionField = {
    key,
    label,
    type,
    value,
    // A "tag" is a summary (e.g. "20 câu · Part 5"): never an input.
    editable: raw.editable === true && type !== "tag" && !(type === "enum" && !options?.length),
  };
  const min = finite(raw.min);
  const max = finite(raw.max);
  if (min !== undefined) field.min = min;
  if (max !== undefined) field.max = max;
  if (options) field.options = options;
  return field;
}

function readTarget(raw: unknown): ActionTarget | null {
  if (typeof raw === "string") {
    const name = line(raw, 120);
    return name ? { kind: "class", id: null, name } : null;
  }
  if (!isRecord(raw)) return null;
  const name = line(raw.name ?? raw.label ?? raw.title ?? raw.displayName, 120);
  if (!name) return null;
  const id = typeof raw.id === "string" && GUID.test(raw.id) ? raw.id.toLowerCase() : null;
  return { kind: line(raw.kind ?? raw.type, 30) || "class", id, name };
}

/**
 * Where the action acts. The contract puts `target` on the action; older assistant builds sent it flat
 * (`targetKind` / `targetId` / `targetName`), as a `target` field, or in a `targets` map of the block keyed by action.
 */
function targetOf(
  item: Record<string, unknown>,
  key: string,
  index: number,
  targets: unknown,
): ActionTarget | null {
  const fromBlock = Array.isArray(targets)
    ? targets[index]
    : isRecord(targets)
      ? targets[key]
      : undefined;
  const fromField = (Array.isArray(item.fields) ? item.fields : []).find(
    (field) => isRecord(field) && field.key === "target",
  ) as Record<string, unknown> | undefined;
  return (
    readTarget(item.target) ??
    readTarget({ kind: item.targetKind, id: item.targetId, name: item.targetName }) ??
    readTarget(isRecord(item.args) ? item.args.target : undefined) ??
    readTarget(fromBlock) ??
    readTarget(fromField ? { kind: fromField.kind, id: fromField.id, name: fromField.value } : null)
  );
}

function readPreview(raw: unknown): ActionPreview | null {
  if (!isRecord(raw)) return null;
  if (
    (raw.kind === "practiceSet" || raw.kind === "test") &&
    typeof raw.id === "string" &&
    GUID.test(raw.id)
  )
    return { kind: raw.kind, id: raw.id.toLowerCase() };
  if (raw.kind === "practicePool")
    return {
      kind: "practicePool",
      part: finite(raw.part) ?? null,
      levels: (Array.isArray(raw.levels) ? raw.levels : []).filter(
        (level): level is number => typeof level === "number",
      ),
      count: finite(raw.count) ?? null,
    };
  return null;
}

/**
 * The `actions` of a structured approval; [] when absent or unreadable (the card then uses the summary).
 * `targets`: the block-level target map some assistant builds send instead of `action.target`.
 */
export function readActions(raw: unknown, targets?: unknown): ApprovalAction[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const actions: ApprovalAction[] = [];
  for (const [index, item] of raw.slice(0, MAX_ACTIONS).entries()) {
    if (!isRecord(item)) continue;
    const key = typeof item.key === "string" && SAFE_KEY.test(item.key) ? item.key : "";
    if (!key || seen.has(key)) continue;
    seen.add(key);
    const kind = (ACTION_KINDS as readonly string[]).includes(String(item.kind))
      ? (item.kind as ActionKind)
      : "generic";
    actions.push({
      key,
      tool: line(item.tool, 80),
      kind,
      label: line(item.label, 80),
      target: targetOf(item, key, index, targets),
      skippable: item.skippable === true,
      fields: (Array.isArray(item.fields) ? item.fields : [])
        .map(readField)
        .filter((field): field is ActionField => field !== null && field.key !== "target")
        .slice(0, MAX_FIELDS),
      preview: readPreview(item.preview),
      draft: item.draft === true,
    });
  }
  // Unticking only makes sense when something else still runs.
  if (actions.length < 2) actions.forEach((action) => (action.skippable = false));
  return actions;
}

/* ---------- dates ---------- */

const vnParts = new Intl.DateTimeFormat("en-GB", {
  timeZone: VN_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

interface VnParts {
  year: number;
  month: number;
  day: number;
  hour: string;
  minute: string;
}

function vnPartsOf(date: Date): VnParts {
  const parts = Object.fromEntries(
    vnParts.formatToParts(date).map((part) => [part.type, part.value]),
  );
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour: parts.hour,
    minute: parts.minute,
  };
}

const pad = (value: number) => String(value).padStart(2, "0");

/**
 * The Vietnam wall clock of an instant as a local Date, so the shared date vocabulary (spec §4, which reads local
 * fields) shows Vietnam time whatever the browser's zone.
 */
function wallClock(date: Date): Date {
  const p = vnPartsOf(date);
  return new Date(p.year, p.month - 1, p.day, Number(p.hour), Number(p.minute));
}

/** "2026-12-18T21:00:00+07:00" → "21:00 · T6 18/12" (Vietnam time; Hôm nay / Ngày mai; the year when not this year). */
export function formatFriendlyDateTime(value: string, now = new Date()): string {
  const date = new Date(value);
  if (!value || Number.isNaN(date.getTime())) return value;
  return dateTimeText(wallClock(date), wallClock(now));
}

/** "18/12/2026 21:00" (already Vietnam time) → "21:00 · T6 18/12" ("T6 18/12" without a time); else as is. */
export function friendlyVnText(value: string, now = new Date()): string {
  const match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2}))?$/.exec(value.trim());
  if (!match) return value;
  const [, d, m, y, hh, mm] = match;
  const iso = `${y}-${pad(Number(m))}-${pad(Number(d))}T${pad(Number(hh ?? 0))}:${mm ?? "00"}:00${VN_OFFSET}`;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return value;
  return hh
    ? dateTimeText(wallClock(date), wallClock(now))
    : dayText(wallClock(date), wallClock(now));
}

/** ISO value → the "YYYY-MM-DDTHH:mm" a datetime-local input shows, in Vietnam time whatever the browser zone. */
export function toLocalInput(value: string | number | null): string {
  if (typeof value !== "string" || !value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const p = vnPartsOf(date);
  return `${p.year}-${pad(p.month)}-${pad(p.day)}T${p.hour}:${p.minute}`;
}

/** Inverse of toLocalInput: "2026-12-19T21:00" → "2026-12-19T21:00:00+07:00" ("" when empty or malformed). */
export function fromLocalInput(value: string): string {
  return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value) ? `${value}:00${VN_OFFSET}` : "";
}

/* ---------- edits ---------- */

/** Edited values by action key, then field key. */
export type ApprovalEdits = Record<string, Record<string, string | number>>;

export interface DecisionBody {
  decision: "approve" | "reject";
  edits?: ApprovalEdits;
  skip?: string[];
}

const sameInstant = (a: unknown, b: unknown) =>
  typeof a === "string" &&
  typeof b === "string" &&
  !Number.isNaN(Date.parse(a)) &&
  Date.parse(a) === Date.parse(b);

/** Whether `value` differs from the field's original value (same instant written differently counts as equal). */
export function isChanged(field: ActionField, value: string | number | undefined): boolean {
  if (value === undefined) return false;
  if (field.type === "datetime") return !sameInstant(value, field.value);
  if (field.type === "number") return Number(value) !== Number(field.value);
  return String(value) !== String(field.value ?? "");
}

/** Vietnamese problem of one value, or null when it may be sent. */
export function fieldProblem(field: ActionField, value: string | number): string | null {
  switch (field.type) {
    case "number": {
      const n = typeof value === "number" ? value : Number(String(value).trim());
      if (String(value).trim() === "" || !Number.isInteger(n)) return "Nhập một số nguyên.";
      if (field.min !== undefined && n < field.min) return `Ít nhất ${field.min}.`;
      if (field.max !== undefined && n > field.max) return `Nhiều nhất ${field.max}.`;
      return null;
    }
    case "datetime":
      return typeof value === "string" &&
        !Number.isNaN(Date.parse(value)) &&
        /[+-]\d{2}:\d{2}$|Z$/.test(value)
        ? null
        : "Chọn ngày và giờ.";
    case "enum":
      return field.options?.some((option) => option.value === value) ? null : "Chọn một giá trị.";
    default: {
      const text = String(value);
      if (!text.trim()) return "Không được để trống.";
      const max = Math.min(field.max ?? MAX_FIELD_TEXT, MAX_FIELD_TEXT);
      if (text.length > max) return `Tối đa ${max} ký tự (đang có ${text.length}).`;
      if (field.min !== undefined && text.trim().length < field.min)
        return `Ít nhất ${field.min} ký tự.`;
      return null;
    }
  }
}

/** An instant as "YYYY-MM-DDTHH:mm:00+07:00". */
function vnIso(ms: number): string {
  return fromLocalInput(toLocalInput(new Date(ms).toISOString()));
}

/**
 * "Khoá bài" as the server will apply it: when only "Hạn nộp" is edited, the close moves by the same amount
 * (contract §2), so the card shows the moved value instead of a stale one. Null when nothing follows.
 */
export function followedClose(
  action: ApprovalAction,
  edits: Record<string, string | number> = {},
): string | null {
  const due = action.fields.find((field) => field.key === "dueAt");
  const close = action.fields.find((field) => field.key === "closeAt");
  if (!due || !close || !isChanged(due, edits.dueAt) || isChanged(close, edits.closeAt))
    return null;
  const shift = Date.parse(String(edits.dueAt)) - Date.parse(String(due.value));
  const from = Date.parse(String(close.value));
  if (!Number.isFinite(shift) || !Number.isFinite(from)) return null;
  return vnIso(from + shift);
}

/** A read-only "15 câu · Part 5 · …" tag with the edited question count in front. */
export function tagWithCount(tag: string, count: string | number | undefined): string {
  if (count === undefined || String(count).trim() === "") return tag;
  return /^\d+\s+câu/.test(tag) ? tag.replace(/^\d+(?=\s+câu)/, String(count)) : tag;
}

/**
 * The read-only "Câu hỏi" tag and the editable "Số câu" of one action, shown as ONE row: "15 câu · Part 5 · Level 1–2
 * · ngẫu nhiên từ ngân hàng chung", where the count is the editable part. Null when the action lacks either field.
 */
export function questionsRow(
  action: ApprovalAction,
): { tag: ActionField; count: ActionField } | null {
  const count = action.fields.find((field) => field.key === "count" && field.type === "number");
  const tag = action.fields.find(
    (field) =>
      field.type === "tag" && (field.key === "questions" || /^câu hỏi$/i.test(field.label)),
  );
  return tag && count ? { tag, count } : null;
}

/**
 * The two parts of the merged "Câu hỏi" value: "15 câu" (the count, edited or not) and the rest of the tag
 * ("Part 5 · Level 1–2 · ngẫu nhiên từ ngân hàng chung"; "bốc ngẫu nhiên" is said "ngẫu nhiên").
 */
export function questionsParts(
  tag: string | number | null,
  count: string | number | null | undefined,
): { count: string; rest: string } {
  const text = String(tag ?? "").trim();
  const lead = /^(\d+)\s+câu\s*(?:·\s*)?/.exec(text);
  const rest = (lead ? text.slice(lead[0].length) : text).replace(/\bbốc\s+(?=ngẫu nhiên)/giu, "");
  const n =
    count === undefined || count === null || String(count).trim() === "" ? lead?.[1] : count;
  return { count: n === undefined ? "" : `${n} câu`, rest: rest.trim() };
}

/** Problems of one action keyed by field key, including "Khoá bài" not before "Hạn nộp". */
export function actionProblems(
  action: ApprovalAction,
  edits: Record<string, string | number> = {},
): Record<string, string> {
  const problems: Record<string, string> = {};
  for (const field of action.fields) {
    if (!field.editable || !(field.key in edits)) continue;
    const problem = fieldProblem(field, edits[field.key]);
    if (problem) problems[field.key] = problem;
  }
  const value = (key: string) =>
    edits[key] ?? action.fields.find((field) => field.key === key)?.value;
  const due = value("dueAt");
  const close = followedClose(action, edits) ?? value("closeAt");
  if (
    !problems.closeAt &&
    typeof due === "string" &&
    typeof close === "string" &&
    Date.parse(close) < Date.parse(due)
  )
    problems.closeAt = "Khoá bài phải sau hạn nộp.";
  return problems;
}

/** Actions that will run: all of them minus the unticked ones (at least one card button = 1 for old approvals). */
export function runCount(actions: ApprovalAction[], skip: ReadonlySet<string>): number {
  if (!actions.length) return 1;
  return actions.filter((action) => !(action.skippable && skip.has(action.key))).length;
}

/**
 * The decide body: only changed values of editable fields of actions that still run, numbers as numbers, and the
 * unticked skippable actions. `edits` / `skip` are left out when empty, so an old server sees `{decision}` only.
 */
export function decisionBody(
  decision: "approve" | "reject",
  actions: ApprovalAction[],
  edits: ApprovalEdits = {},
  skip: ReadonlySet<string> = new Set(),
): DecisionBody {
  if (decision === "reject") return { decision };
  const body: DecisionBody = { decision };
  const skipped = actions.filter((action) => action.skippable && skip.has(action.key));
  const out: ApprovalEdits = {};
  for (const action of actions) {
    if (skipped.includes(action)) continue;
    const changes = edits[action.key] ?? {};
    for (const field of action.fields) {
      const value = changes[field.key];
      if (!field.editable || !isChanged(field, value)) continue;
      (out[action.key] ??= {})[field.key] = field.type === "number" ? Number(value) : value;
    }
  }
  if (Object.keys(out).length) body.edits = out;
  if (skipped.length) body.skip = skipped.map((action) => action.key);
  return body;
}

/* ---------- older approvals: readable lines from the summary ---------- */

export interface LegacyPair {
  label: string;
  value: string;
}

export interface LegacyItem {
  /** "Tạo bài tập «Part 5 – Luyện tập (20 câu)»", "Điểm danh Lê Hoàng Dũng: vắng". */
  title: string;
  pairs: LegacyPair[];
  /** "Nhắn riêng cho X: «…»" becomes a recipient row. */
  recipient?: { name: string; message: string };
}

export interface LegacySummary {
  /** "Xác nhận 5 thao tác:" style lead-ins are dropped; anything else before the list stays. */
  lead: string;
  items: LegacyItem[];
}

/** Pairs that only repeat the obvious ("Trạng thái: giao ngay"). */
const NOISE_PAIRS: [RegExp, RegExp][] = [
  [/^trạng thái$/i, /^(giao ngay|đang mở|published|mở ngay)$/i],
  [/^(mã|id|revision|source ?id)$/i, /.*/],
];
const NOISE_TEXT = [/\s*cho lớp \(chưa đọc được tên\)/gi, /\s*\(chưa đọc được tên\)/gi];
const RECIPIENT = /^Nhắn(?: tin)?(?: riêng)? cho (.+?):\s*[«"“](.+)[»"”]\s*$/s;

/** Splits on `separator` outside «quoted titles» and "quoted messages". */
function splitOutside(text: string, separator: RegExp): string[] {
  const out: string[] = [];
  let depth = 0;
  let start = 0;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (char === "«" || char === "“") depth += 1;
    else if ((char === "»" || char === "”") && depth > 0) depth -= 1;
    else if (depth === 0) {
      const match = separator.exec(text.slice(index));
      if (match && match.index === 0) {
        out.push(text.slice(start, index));
        index += match[0].length - 1;
        start = index + 1;
      }
    }
  }
  out.push(text.slice(start));
  return out;
}

/** "dd/MM/yyyy HH:mm" (Vietnam time) as a timestamp, or NaN. */
function vnTextTime(value: string): number {
  const match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) return Number.NaN;
  const [, d, m, y, hh, mm] = match;
  return Date.parse(
    `${y}-${pad(Number(m))}-${pad(Number(d))}T${pad(Number(hh))}:${mm}:00${VN_OFFSET}`,
  );
}

function pairsOf(text: string, now: Date): LegacyPair[] {
  return splitOutside(text, /^\s*;\s*/)
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      // "Hạn nộp: 18/12" (a space after the colon), never the colon of a time like "21:00".
      const colon = /^([^:«»]{1,40}?):\s+(.+)$/s.exec(part);
      return colon
        ? { label: colon[1].trim(), value: colon[2].trim() }
        : { label: "", value: part };
    })
    .filter(
      (pair) =>
        !NOISE_PAIRS.some(([label, value]) => label.test(pair.label) && value.test(pair.value)) &&
        // "Mở: <now>" only says the work opens at once.
        !(
          /^(mở|mở lúc|giao lúc)$/i.test(pair.label) &&
          vnTextTime(pair.value) <= now.getTime() + 5 * 60_000
        ),
    )
    .map((pair) => ({ ...pair, value: friendlyVnText(pair.value, now) }));
}

function legacyItem(raw: string, now: Date): LegacyItem {
  let text = raw.trim();
  for (const noise of NOISE_TEXT) text = text.replace(noise, "");
  const recipient = RECIPIENT.exec(text);
  if (recipient) {
    const name = recipient[1].trim();
    return { title: name, pairs: [], recipient: { name, message: recipient[2].trim() } };
  }
  // "Tạo bài tập «Part 5 – Luyện tập» — Loại: …; Hạn nộp: …": the head, then label: value pairs.
  const [head, ...tail] = splitOutside(text, /^\s+[—–]\s+/);
  if (tail.length) return { title: head.trim(), pairs: pairsOf(tail.join(" – "), now) };
  const pairs = pairsOf(text, now);
  if (pairs.length > 1 || pairs[0]?.label)
    return pairs[0]?.label
      ? { title: "", pairs }
      : { title: pairs[0]?.value ?? "", pairs: pairs.slice(1) };
  return { title: text, pairs: [] };
}

/** Summary and rows of an approval in the older shape → one item per action, each with its label: value pairs. */
export function legacySummary(
  summary: string,
  rows: string[] = [],
  now = new Date(),
): LegacySummary {
  const lines = summary
    .split(/\r?\n|\s+(?=•\s)/)
    .map((part) => part.trim())
    .filter(Boolean);
  const bullets = lines.filter((part) => /^[•\-*]\s+/.test(part));
  const others = lines.filter((part) => !/^[•\-*]\s+/.test(part));
  const pieces = [...bullets.map((part) => part.replace(/^[•\-*]\s+/, "")), ...rows];
  let lead = others.join(" ");
  if (/^xác nhận \d+ thao tác:?$/i.test(lead)) lead = "";
  if (!pieces.length) return { lead: "", items: lead ? [legacyItem(lead, now)] : [] };
  return { lead, items: pieces.map((piece) => legacyItem(piece, now)) };
}

/* ---------- what the collapsed card says ---------- */

const fieldValue = (action: ApprovalAction | undefined, key: string) =>
  action?.fields.find((field) => field.key === key)?.value;

/** One line for a decided card: "Đã giao «Part 5 – Luyện tập (20 câu)»", "Đã gửi 5 tin nhắn", "Đã huỷ". */
export function decidedLine(
  state: "approved" | "rejected",
  title: string,
  actions: ApprovalAction[],
  skip: ReadonlySet<string> = new Set(),
): string {
  if (state === "rejected") return title ? `Đã huỷ «${title}»` : "Đã huỷ";
  const running = actions.filter((action) => !(action.skippable && skip.has(action.key)));
  const kinds = new Set(running.map((action) => action.kind));
  if (running.length && kinds.size === 1) {
    const [kind] = kinds;
    const first = running[0];
    const name = String(fieldValue(first, "title") ?? "").trim();
    if (kind === "assignment" && running.length === 1 && name) return `Đã giao «${name}»`;
    if (kind === "message")
      return running.length === 1 && first.target
        ? `Đã gửi tin nhắn cho ${first.target.name}`
        : `Đã gửi ${running.length} tin nhắn`;
    if (kind === "attendance") return "Đã cập nhật điểm danh";
    if (kind === "post" && name) return `Đã đăng «${name}»`;
  }
  return title ? `Đã xác nhận «${title}»` : "Đã xác nhận";
}
