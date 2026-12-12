import type {
  AssignmentAttempt,
  StudentAssignment,
  StudentAssignmentState,
} from "../types/assignment.types";

export interface AssignmentProgress {
  state: StudentAssignmentState;
  /** Latest attempt that counts for the assignment (on time first, otherwise late). */
  attempt: AssignmentAttempt | null;
}

/**
 * An attempt counts when it targets the same source and starts on or after `availableFrom`;
 * it is on time when it starts by `dueAt`. Same rule as the class gradebook.
 * File assignments use the Backend's `hasSubmitted` flag instead of Assessment attempts.
 */
export function assignmentProgress(
  assignment: StudentAssignment,
  attempts: AssignmentAttempt[],
  now: number,
): AssignmentProgress {
  if (assignment.kind === "FileAssignment") {
    if (assignment.hasSubmitted) return { state: "Done", attempt: null };
    if (assignment.availability === "Closed") return { state: "Closed", attempt: null };
    if (assignment.availability === "NotYetOpen") return { state: "Upcoming", attempt: null };
    if (assignment.dueAt && Date.parse(assignment.dueAt) < now)
      return { state: "Overdue", attempt: null };
    return { state: "Open", attempt: null };
  }

  const from = Date.parse(assignment.availableFrom);
  const due = assignment.dueAt ? Date.parse(assignment.dueAt) : null;
  const counted = attempts
    .filter(
      (attempt) =>
        attempt.sourceKind === assignment.kind &&
        attempt.sourceId === assignment.sourceId &&
        Date.parse(attempt.startTime) >= from,
    )
    .sort((a, b) => Date.parse(b.startTime) - Date.parse(a.startTime));
  const onTime = counted.find((attempt) => due === null || Date.parse(attempt.startTime) <= due);
  if (onTime) return { state: "Done", attempt: onTime };
  if (counted[0]) return { state: "Late", attempt: counted[0] };
  if (assignment.availability === "Closed") return { state: "Closed", attempt: null };
  if (assignment.availability === "NotYetOpen") return { state: "Upcoming", attempt: null };
  if (!assignment.isOpen && from > now) return { state: "Upcoming", attempt: null };
  if (due !== null && due < now) return { state: "Overdue", attempt: null };
  return { state: "Open", attempt: null };
}

export function attemptScore(attempt: AssignmentAttempt) {
  if (attempt.sourceKind === "Test" && attempt.totalScaled !== null)
    return `${attempt.totalScaled}`;
  return `${attempt.correct}/${attempt.questionCount}`;
}
