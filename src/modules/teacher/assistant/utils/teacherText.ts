/**
 * Plain-text polish for teacher-assistant answers, as data (never HTML): the view turns the pieces into React
 * elements, so model text can never inject markup.
 *
 * - `tidyAnswer`: one item per line ("Có 3 việc: • A • B" → bullets) and small wording fixes ("lớp Lớp E2E" → "Lớp E2E").
 * - `highlightPieces`: date / time words ("18/12", "21:00", "Thứ Sáu", "hôm nay", "21h") and counts ("5 học sinh",
 *   "20 câu") marked so the view can colour them.
 *
 * No app imports: the unit tests load this file directly under node.
 */

export type TextPiece = { kind: "text" | "date" | "count"; text: string };

const NOUNS = [
  "học sinh",
  "học viên",
  "câu hỏi",
  "câu",
  "bài tập",
  "bài",
  "buổi",
  "lớp",
  "em",
  "tin nhắn",
  "lượt",
  "phút",
  "giờ",
  "điểm",
  "người",
  "ngày",
  "tuần",
  "lần",
  "đề",
  "part",
];
const NOUN = `(?:${NOUNS.map((noun) => noun.replace(/ /g, "\\s+")).join("|")})`;
const WEEKDAY = "(?:Thứ\\s+(?:Hai|Ba|Tư|Năm|Sáu|Bảy|[2-7])|Chủ\\s+Nhật|CN)";
const RELATIVE =
  "(?:hôm\\s+nay|hôm\\s+qua|ngày\\s+mai|ngày\\s+kia|(?:sáng|trưa|chiều|tối)\\s+(?:nay|mai|qua)|tuần\\s+(?:này|sau|tới|trước)|tháng\\s+(?:này|sau|tới))";
const TIME = "(?:[01]?\\d|2[0-3])(?::[0-5]\\d|h(?:[0-5]\\d)?)";
const DATE = "(?:0?[1-9]|[12]\\d|3[01])\\/(?:0?[1-9]|1[0-2])(?:\\/(?:\\d{4}|\\d{2}))?";

/** Order matters: a count like "3/5 học sinh" is not the date 3 May, and "18/12/2026 21:00" is one token. */
const PATTERN = new RegExp(
  [
    `(?<count>\\d+(?:\\/\\d+)?(?:[.,]\\d+)?\\s*(?:%|${NOUN}))`,
    `(?<date>${DATE}(?:\\s+(?:lúc\\s+)?${TIME})?|${TIME}|${WEEKDAY}|${RELATIVE})`,
  ]
    .map((part) => `(?<![\\p{L}\\p{N}/:])${part}(?![\\p{L}\\p{N}]|\\/\\d)`)
    .join("|"),
  "giu",
);

/** Splits text into plain, date/time and count pieces (concatenated they give back the input exactly). */
export function highlightPieces(text: string): TextPiece[] {
  const out: TextPiece[] = [];
  let last = 0;
  for (const match of text.matchAll(PATTERN)) {
    const at = match.index ?? 0;
    if (at > last) out.push({ kind: "text", text: text.slice(last, at) });
    out.push({ kind: match.groups?.count ? "count" : "date", text: match[0] });
    last = at + match[0].length;
  }
  if (last < text.length) out.push({ kind: "text", text: text.slice(last) });
  return out;
}

/** "Có 3 việc: • A • B" → a line, then one bullet per item; "lớp Lớp E2E" → "Lớp E2E". Blocks ([[…]]) are untouched. */
export function tidyAnswer(answer: string): string {
  return answer
    .split(/\r?\n/)
    .flatMap((line) => {
      if (line.trim().startsWith("[[") || line.trim().startsWith("|")) return [line];
      const fixed = line.replace(/\b[Ll]ớp\s+(Lớp\s)/g, "$1");
      const parts = fixed.split(/\s+•\s+/);
      if (parts.length === 1) return [fixed.replace(/^(\s*)•\s+/, "$1- ")];
      const [head, ...items] = parts;
      const lead = head.replace(/^\s*•\s+/, "- ").trim();
      return [...(lead ? [lead] : []), ...items.map((item) => `- ${item.trim()}`)];
    })
    .join("\n");
}
