/** Responses of GET /classroom/api/v1/teachers/me/{teaching-stats,class-summaries}. Dates are ISO UTC. */
export interface TeachingStats {
  from: string | null;
  to: string | null;
  classCount: number;
  studentCount: number;
  sessions: { planned: number; taught: number; upcoming: number; cancelled: number };
  minutesTaught: number;
  attendance: { present: number; late: number; absent: number; excused: number; recorded: number };
  assignments: { given: number; due: number };
}

export interface TeacherClassSummary {
  classId: string;
  code: string;
  name: string;
  description: string | null;
  status: "Draft" | "Active" | "Paused" | "Completed" | "Archived";
  startDate: string | null;
  endDate: string | null;
  studentCount: number;
  sessionsPlanned: number;
  sessionsTaught: number;
  nextSessionAt: string | null;
  assignmentsPublished: number;
  assignmentsOpen: number;
}

export type StatsPeriod = "week" | "month" | "all";

/**
 * GET /classroom/api/v1/classes/{classId}/gradebook (branch feature/class-gradebook-progress).
 * Only the fields this workspace reads; names follow GradebookModels.cs. Percents and rates are 0-100.
 */
export type GradebookCellStatus = "NotStarted" | "Completed" | "Late" | "Overdue" | "Pending";

export interface GradebookCell {
  assignmentId: string;
  status: GradebookCellStatus;
  scorePercent: number | null;
  correct: number | null;
  total: number | null;
  submittedAt: string | null;
}

export interface GradebookRow {
  studentId: string;
  name: string;
  email: string;
  assigned: number;
  completed: number;
  overdue: number;
  completionRate: number;
  averagePercent: number | null;
  attendanceRate: number | null;
  cells: GradebookCell[];
}

export interface GradebookAssignment {
  id: string;
  title: string;
  dueAt: string | null;
  completedCount: number;
  overdueCount: number;
  averagePercent: number | null;
}

export interface Gradebook {
  summary: {
    studentCount: number;
    assignmentCount: number;
    averagePercent: number | null;
    completionRate: number;
    overdueCount: number;
    attendanceRate: number | null;
  };
  assignments: GradebookAssignment[];
  rows: GradebookRow[];
  /** True while the gradebook API is not deployed: figures are generated from the real roster. */
  isSample?: boolean;
}
