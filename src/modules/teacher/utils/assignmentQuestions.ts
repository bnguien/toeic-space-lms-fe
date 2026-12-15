/**
 * The questions of an assignment, as the teacher reviews them: Assessment's practice-set content
 * (GET /assessment/api/v1/practice-sets/{id}/content) or a full test (GET …/tests/{id}/full?includeAnswers=true).
 * Both return parts → passages / standalone questions; this flattens them into numbered questions in order.
 *
 * No app imports: the unit tests load this file directly under node.
 */

export interface QuestionPassage {
  id: string;
  title: string;
  /** Raw content (may be markup: render it with RichText, never as HTML). */
  content: string;
  imageUrl: string | null;
  audioUrl: string | null;
}

export interface ReviewQuestion {
  id: string;
  number: number;
  part: number;
  text: string;
  options: { key: "A" | "B" | "C" | "D"; text: string }[];
  /** "A".."D", or null when the endpoint left the answers out. */
  correct: string | null;
  explanation: string;
  imageUrl: string | null;
  audioUrl: string | null;
  passage: QuestionPassage | null;
  /** True for the first question of its passage (the passage is drawn once, above it). */
  firstOfPassage: boolean;
}

export interface QuestionContent {
  questions: ReviewQuestion[];
  includesAnswers: boolean;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const str = (value: unknown) => (typeof value === "string" ? value : "");
const num = (value: unknown) =>
  typeof value === "number" && Number.isFinite(value) ? value : null;

/** "Part5", "5", 5 → 5; anything else → 0. */
export function partNumber(value: unknown): number {
  const match = /([1-7])\s*$/.exec(String(value ?? ""));
  return match ? Number(match[1]) : 0;
}

function readPassage(raw: Record<string, unknown>): QuestionPassage {
  return {
    id: str(raw.id),
    title: str(raw.title),
    content: str(raw.content),
    imageUrl: str(raw.imageUrl) || null,
    audioUrl: str(raw.audioUrl) || null,
  };
}

interface Entry {
  raw: Record<string, unknown>;
  part: number;
  passage: QuestionPassage | null;
  order: number;
}

/** Flattens a practice-set content or full-test response; unreadable input gives no questions. */
export function readQuestionContent(json: unknown): QuestionContent {
  if (!isRecord(json) || !Array.isArray(json.parts))
    return { questions: [], includesAnswers: false };
  const entries: Entry[] = [];
  json.parts.filter(isRecord).forEach((part, partIndex) => {
    const partNo = partNumber(part.part);
    const push = (raw: unknown, passage: QuestionPassage | null) => {
      if (!isRecord(raw) || typeof raw.id !== "string") return;
      const order = num(raw.questionNumber) ?? num(raw.orderIndex) ?? entries.length;
      entries.push({
        raw,
        part: partNumber(raw.part) || partNo,
        passage,
        order: partIndex * 10_000 + order,
      });
    };
    (Array.isArray(part.passages) ? part.passages : []).filter(isRecord).forEach((passage) => {
      const view = readPassage(passage);
      (Array.isArray(passage.questions) ? passage.questions : []).forEach((q) => push(q, view));
    });
    (Array.isArray(part.standaloneQuestions) ? part.standaloneQuestions : []).forEach((q) =>
      push(q, null),
    );
  });
  // Tests number their questions; practice sets keep the item order (orderIndex) within each part.
  entries.sort((a, b) => a.order - b.order);
  const numbered = entries.every((entry) => num(entry.raw.questionNumber) !== null);
  const seenPassages = new Set<string>();
  const questions = entries.map((entry, index): ReviewQuestion => {
    const { raw, passage } = entry;
    const firstOfPassage = Boolean(passage && !seenPassages.has(passage.id));
    if (passage) seenPassages.add(passage.id);
    const options = (["A", "B", "C", "D"] as const)
      .map((key) => ({ key, text: str(raw[`option${key}`]) }))
      .filter((option, i) => i < 3 || option.text.trim());
    const correct = str(raw.correctAnswer).trim().toUpperCase();
    return {
      id: raw.id as string,
      number: numbered ? (num(raw.questionNumber) as number) : index + 1,
      part: entry.part,
      text: str(raw.questionText),
      options,
      correct: /^[A-D]$/.test(correct) ? correct : null,
      explanation: str(raw.explanation),
      imageUrl: str(raw.imageUrl) || null,
      audioUrl: str(raw.audioUrl) || null,
      passage,
      firstOfPassage,
    };
  });
  return { questions, includesAnswers: json.includesAnswers === true };
}

/** "Part 5 · 20 câu" or "Part 3, 4 · 12 câu" for the drawer subtitle. */
export function contentSummary(questions: ReviewQuestion[]): string {
  const parts = [...new Set(questions.map((q) => q.part).filter(Boolean))].sort();
  const partText = parts.length ? `Part ${parts.join(", ")}` : "";
  return [partText, `${questions.length} câu`].filter(Boolean).join(" · ");
}

export const assignmentQuestionKeys = {
  content: (kind: string, sourceId: string) =>
    ["teacher", "assignment-questions", kind, sourceId] as const,
};
