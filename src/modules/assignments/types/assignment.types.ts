export type AssignmentKind = "Test" | "PracticeSet";
export type AssignmentStatus = "Draft" | "Published";

/** Staff view (Admin, current teacher). Dates are ISO UTC strings. */
export interface ClassAssignment {
  id: string;
  classId: string;
  title: string;
  instructions: string | null;
  kind: AssignmentKind;
  sourceId: string;
  sourceTitle: string;
  questionCount: number;
  durationMinutes: number;
  availableFrom: string;
  dueAt: string | null;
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
  sourceId: string;
  sourceTitle: string;
  questionCount: number;
  durationMinutes: number;
  availableFrom: string;
  dueAt: string | null;
  isOpen: boolean;
}

export interface AssignmentInput {
  title: string;
  instructions: string | null;
  kind: AssignmentKind;
  /** Tests, and the drawn set of an existing practice. */
  sourceId?: string;
  /** New practice: the questions are drawn when it is given. */
  practice?: PracticeDraw;
  availableFrom: string;
  dueAt: string | null;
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
  sourceKind: AssignmentKind;
  sourceId: string;
  startTime: string;
  correct: number;
  questionCount: number;
  totalScaled: number | null;
}

export type StudentAssignmentState = "Upcoming" | "Open" | "Done" | "Late" | "Overdue";
