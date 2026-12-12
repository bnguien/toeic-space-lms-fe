export type AssignmentKind = "Test" | "PracticeSet" | "FileAssignment";
export type AssignmentStatus = "Draft" | "Published";
export type AssignmentAvailability = "Open" | "NotYetOpen" | "Closed";
export type AssignmentSubmissionStatus = "NotSubmitted" | "Submitted" | "Late" | "Overdue" | string;
export type AssignmentGradingStatus =
  "Ungraded" | "GradedNotSelected" | "GradedUnpublished" | "Published" | "AwaitingResult";

/** Staff view (Admin, current teacher). Dates are ISO UTC strings. */
export interface ClassAssignment {
  id: string;
  classId: string;
  title: string;
  instructions: string | null;
  kind: AssignmentKind;
  sourceId: string | null;
  sourceTitle: string;
  questionCount: number;
  durationMinutes: number;
  availableFrom: string;
  dueAt: string | null;
  closeAt: string | null;
  maxAttempts: number | null;
  maxScore: number | null;
  status: AssignmentStatus;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface StudentAssignment {
  id: string;
  classId: string;
  title: string;
  instructions: string | null;
  kind: AssignmentKind;
  sourceId: string | null;
  sourceTitle: string;
  questionCount: number;
  durationMinutes: number;
  availableFrom: string;
  dueAt: string | null;
  closeAt: string | null;
  maxAttempts: number | null;
  maxScore: number | null;
  isOpen: boolean;
  hasSubmitted: boolean;
  availability: AssignmentAvailability;
}

/**
 * `maxAttempts` / `closeAt` are optional so an update can omit unchanged fields. The Backend
 * distinguishes an omitted field (keep the current value) from an explicit `null` (clear it).
 */
export interface AssignmentInput {
  title: string;
  instructions: string | null;
  kind: AssignmentKind;
  /** Tests, and the drawn set of an existing practice. Omitted for file assignments. */
  sourceId?: string;
  /** New practice: the questions are drawn when it is given. */
  practice?: PracticeDraw;
  availableFrom: string;
  dueAt: string | null;
  maxAttempts?: number | null;
  closeAt?: string | null;
  maxScore?: number | null;
}

/** `count` random questions of `part`, from `levels` (empty = all), none the class already got. */
export interface PracticeDraw {
  part: number;
  levels: number[];
  count: number;
}

/** What is left to draw for a class: for the chosen levels, and per level of the Part. */
export interface PracticePool {
  available: number;
  levels: { level: number; targetScore: number | null; available: number }[];
}

export interface AssignmentSourceOption {
  id: string;
  title: string;
  questionCount: number;
  durationMinutes: number;
}

/** The student's completed attempt, as listed by Assessment. */
export interface AssignmentAttempt {
  sourceKind: "Test" | "PracticeSet";
  sourceId: string;
  startTime: string;
  correct: number;
  questionCount: number;
  totalScaled: number | null;
}

export type StudentAssignmentState = "Upcoming" | "Open" | "Done" | "Late" | "Overdue" | "Closed";

export interface AssignmentFile {
  id: string;
  fileName: string;
  contentType: string;
  sizeBytes: number;
}

export interface AssignmentFeedback {
  text: string;
  authorId: string;
  updatedAt: string;
}

export interface AssignmentSubmissionGrade {
  score: number;
  gradedBy: string;
  gradedAt: string;
  feedback: AssignmentFeedback | null;
}

export interface AssignmentSubmission {
  id: string;
  version: number;
  submittedAt: string;
  status: AssignmentSubmissionStatus;
  files: AssignmentFile[];
  grade: AssignmentSubmissionGrade | null;
}

export interface AssignmentSubmissionHistory {
  maxAttempts: number | null;
  usedAttempts: number;
  remainingAttempts: number | null;
  canSubmit: boolean;
  canUpload: boolean;
  status: AssignmentSubmissionStatus;
  versions: AssignmentSubmission[];
  pendingFiles: AssignmentFile[];
  isGradePublished: boolean;
  effectiveSubmissionId: string | null;
  maxScore: number | null;
}

export interface AssignmentAttemptStatus {
  maxAttempts: number | null;
  usedAttempts: number;
  remainingAttempts: number | null;
  activeAttemptId: string | null;
  canResume: boolean;
  canStart: boolean;
}

export interface AssignmentSubmissionRosterRow {
  studentId: string;
  name: string;
  usedAttempts: number;
  lastSubmittedAt: string | null;
  status: AssignmentSubmissionStatus;
  latestSubmissionId: string | null;
  latestIsGraded: boolean;
  effectiveSubmissionId: string | null;
}

export interface SavedAssignmentGrade {
  submission: AssignmentSubmission;
  effectiveSubmissionId: string | null;
  maxScore: number;
  isGradePublished: boolean;
}
