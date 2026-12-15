/**
 * Splits a generated title into a clean title and its facts, so cards show the name on its own line
 * and the facts as chips (spec §10):
 *
 *   "Luyện Part 5 · Trung cấp 650+ · 20 câu"      → "Luyện Part 5"              + ["Trung cấp 650+", "20 câu"]
 *   "Part 5 – Luyện tập (20 câu)"                 → "Part 5 – Luyện tập"        + ["20 câu"]
 *   "Part 1 Luyện Tập Căn bản (Mục tiêu 450+)"    → "Part 1 Luyện Tập Căn bản"  + ["Mục tiêu 450+"]
 *
 * Plain titles come back unchanged. No app imports: the unit tests load this file under node.
 */
export function titleParts(title: string): { title: string; facts: string[] } {
  const clean = title.replace(/\s+/g, " ").trim();
  const parts = clean
    .split(/\s+[·•|]\s+/)
    .map((part) => part.trim())
    .filter(Boolean);
  let head = parts[0] ?? clean;
  const facts = parts.slice(1);

  // A trailing "(…)" on the main part is a fact too: "(20 câu)", "(Mục tiêu 450+)", "(Tuần 3)".
  const bracket = /\s*\(([^()]{1,40})\)\s*$/.exec(head);
  if (bracket && bracket.index > 0) {
    facts.unshift(bracket[1].trim());
    head = head.slice(0, bracket.index).trim();
  }
  return { title: head || clean, facts };
}
