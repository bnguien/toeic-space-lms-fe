/**
 * How an answer was made, for the demo's per-answer badge (Docs/25 §7.13). The server sends it only when
 * HV_TEACHER_TRACE_BADGE is on, and the widget shows it only when VITE_ASSISTANT_TRACE is "true".
 */
export interface AnswerTrace {
  tier: string;
  calls: number;
  ms: number;
  inTok?: number;
  outTok?: number;
}

const FREE: Record<string, string> = {
  recipe: "công thức đã học",
  chip: "chip hỏi tiếp",
  cache: "vừa trả lời",
  template: "mẫu có sẵn",
  replay: "chạy lệnh đã duyệt",
};

function duration(ms: number): string {
  return ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(1).replace(".", ",")} s`;
}

function tokens(count: number): string {
  return count >= 1000 ? `${(count / 1000).toFixed(1).replace(".", ",")}k token` : `${count} token`;
}

/** "⚡ 0 token · 140 ms · công thức đã học" or "CLI · 1 lượt · 9,8 s · 12,3k token". */
export function traceLabel(trace: AnswerTrace): string {
  if (trace.calls === 0)
    return `⚡ 0 token · ${duration(trace.ms)} · ${FREE[trace.tier] ?? trace.tier}`;
  const engine = trace.tier === "cli" ? "CLI" : "API";
  const spent = (trace.inTok ?? 0) + (trace.outTok ?? 0);
  return [
    `${engine} · ${trace.calls} lượt`,
    duration(trace.ms),
    ...(spent ? [tokens(spent)] : []),
  ].join(" · ");
}
