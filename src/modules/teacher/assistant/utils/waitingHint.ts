/** What the waiting screen says as time goes by, so a long answer never looks stuck (owner 16/12). */
const LADDER: ReadonlyArray<readonly [number, string]> = [
  [60_000, "Hơi lâu hơn thường lệ, em vẫn đang làm, thầy/cô đợi thêm chút nhé"],
  [35_000, "Việc này nhiều bước hơn chút, em làm sắp xong rồi"],
  [20_000, "Gần xong rồi, em đang kiểm tra lại cho chính xác"],
  [10_000, "Em đang xử lý, sắp có kết quả rồi"],
  [4_000, "Thầy/cô chờ em chút nhé…"],
];

/** Steps that only say "busy": the hint replaces them instead of sitting under them. */
const GENERIC = new Set(["Đang suy nghĩ", "Đang tổng hợp kết quả"]);

export function waitingHint(elapsedMs: number): string | null {
  for (const [after, text] of LADDER) if (elapsedMs >= after) return text;
  return null;
}

export function isGenericStep(step: string): boolean {
  return GENERIC.has(step.trim());
}
