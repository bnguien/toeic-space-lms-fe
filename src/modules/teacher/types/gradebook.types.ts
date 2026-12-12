export type AssignmentKind = "Test" | "PracticeSet" | "FileAssignment";

export type CellStatus = "NotStarted" | "Completed" | "Late" | "Overdue" | "Pending" | "Submitted";

export type GradebookFilter = "all" | "overdue" | "incomplete" | "lowAttendance";

export type GradebookSort = "name" | "average" | "completion" | "attendance" | "overdue";

export type GradebookSortDir = "asc" | "desc";

export type GradebookClassStatus = "Draft" | "Active" | "Completed" | "Archived" | "Deleted";

export type AttendanceStatus = "Present" | "Absent" | "Late" | "Excused";

export interface GradebookClassInfo {
  classId: string;
  code: string;
  name: string;
  status: GradebookClassStatus;
  startDate: string | null;
  endDate: string | null;
  teacherName: string | null;
}

export interface GradebookAssignment {
  id: string;
  title: string;
  kind: AssignmentKind;
  dueAt: string | null;
  requiresPublication: boolean;
  isPublished: boolean;
  completedCount: number;
  overdueCount: number;
  averagePercent: number | null;
  maxScore: number | null;
}

export interface GradebookCell {
  assignmentId: string;
  status: CellStatus;
  scorePercent: number | null;
  rawScore: number | null;
  correct: number | null;
  total: number | null;
  attemptId: string | null;
  submittedAt: string | null;
  attemptCount: number;
  manualScore: number | null;
  maxScore: number | null;
  effectiveSubmissionId: string | null;
  latestSubmissionId: string | null;
  submissionCount: number | null;
  gradingStatus: string | null;
  isLate: boolean | null;
  latestIsGraded: boolean | null;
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
  attendanceRecorded: number;
  cells: GradebookCell[];
}

export interface GradebookSummary {
  studentCount: number;
  assignmentCount: number;
  averagePercent: number | null;
  completionRate: number;
  overdueCount: number;
  attendanceRate: number | null;
}

export interface GradebookDto {
  class: GradebookClassInfo;
  summary: GradebookSummary;
  assignments: GradebookAssignment[];
  rows: GradebookRow[];
  total: number;
  page: number;
  pageSize: number;
}

export interface AttemptHistoryItem {
  attemptId: string;
  assignmentId: string;
  assignmentTitle: string;
  title: string;
  submittedAt: string;
  isLate: boolean;
  scoreVisible: boolean;
  scorePercent: number | null;
  rawScore: number | null;
  correct: number | null;
  total: number | null;
  durationSeconds: number;
}

export interface TrendPoint {
  at: string;
  scorePercent: number;
  assignmentTitle: string;
}

export interface AttendanceEntry {
  sessionId: string;
  title: string;
  startAt: string;
  status: AttendanceStatus;
  note: string | null;
}

export interface AttendanceSummary {
  present: number;
  late: number;
  absent: number;
  excused: number;
  recorded: number;
  rate: number | null;
  history: AttendanceEntry[];
}

export interface StudentProgressDto {
  class: GradebookClassInfo;
  studentId: string;
  studentName: string;
  studentEmail: string;
  summary: GradebookRow;
  assignments: GradebookAssignment[];
  history: AttemptHistoryItem[];
  trend: TrendPoint[];
  attendance: AttendanceSummary;
}

export interface GradebookQueryParams {
  search?: string;
  filter?: GradebookFilter;
  sort?: GradebookSort;
  dir?: GradebookSortDir;
  page?: number;
  pageSize?: number;
}
