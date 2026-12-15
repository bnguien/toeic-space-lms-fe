/**
 * What the teacher's open views must reload after the assistant carried out a write ([[changes:]] block):
 * react-query key prefixes to invalidate, the `teacherDataChanged` event for views outside react-query, and whether
 * the change's link is the page the teacher is on (refresh only) or another page ("Mở" button, no auto-navigation).
 *
 * The prefixes mirror the key factories of the pages (tests compare them with the real factories):
 *   assignmentKeys (modules/assignments/hooks/useClassAssignments.ts), gradebookKeys (teacher/hooks/useGradebook.ts),
 *   spaceKeys (teacher/hooks/useTeacherSpace.ts), postKeys (classroom/api/posts.api.ts),
 *   practiceKeys (practice/hooks/usePracticeSets.ts), meetingKey (classroom/api/instantMeetings.ts),
 *   googleMeetKeys (teacher/hooks/useGoogleMeet.ts), and the inline keys of SessionAttendance, ClassSessionList,
 *   ClassLearningRoom, TeacherSchedulePage / TeacherSessionDetail, ClassroomMaterials, MaterialViewer, MaterialEditor.
 * No app imports: the unit tests load this file directly under node.
 */
import type { ChangeAction, ChangeEntity, TeacherChange } from "./teacherBlocks";

export type QueryKeyPrefix = readonly unknown[];

/** Key prefixes of the teacher views; react-query matches every query whose key starts with one. */
export const TEACHER_QUERY_KEYS = {
  /** assignmentKeys.class(classId): class assignment list (Lớp học › Bài tập, class tiles' week work, practice pool). */
  classAssignments: (classId?: string | null): QueryKeyPrefix =>
    classId ? ["assignments", "class", classId] : ["assignments", "class"],
  /** assignmentKeys staff scope: attachments, submission roster, a student's submissions, private feedback. */
  assignmentStaff: (classId?: string | null): QueryKeyPrefix =>
    classId ? ["assignments", "staff", classId] : ["assignments", "staff"],
  /** gradebookKeys.class(classId): Sổ điểm board and the student progress drawer. */
  gradebook: (classId?: string | null): QueryKeyPrefix =>
    classId ? ["teacher", "gradebook", "class", classId] : ["teacher", "gradebook"],
  /** spaceKeys.all: class summaries, stats, month sessions, per-class gradebook, session roster. */
  space: ["teacher", "space"] as QueryKeyPrefix,
  /** spaceKeys.gradebook(classId): owed / done work per student on Lịch giảng dạy and Lớp học. */
  spaceGradebook: (classId?: string | null): QueryKeyPrefix =>
    classId ? ["teacher", "space", "gradebook", classId] : ["teacher", "space", "gradebook"],
  /** spaceKeys.stats(…): teaching stats panel (attendance rate, sessions taught). */
  spaceStats: ["teacher", "space", "stats"] as QueryKeyPrefix,
  /** spaceKeys.roster(sessionId): students of a session on Lịch giảng dạy. */
  spaceRoster: ["teacher", "space", "roster"] as QueryKeyPrefix,
  /** ["teacher", "attendance", sessionId, search]: SessionAttendance roster. */
  attendance: ["teacher", "attendance"] as QueryKeyPrefix,
  /** ["teacher", "session", id]: session detail (TeacherSchedulePage, TeacherSessionDetail). */
  sessionDetail: ["teacher", "session"] as QueryKeyPrefix,
  /** ["teacher", "class-session", id]: session opened in the class learning room. */
  roomSession: ["teacher", "class-session"] as QueryKeyPrefix,
  /** ["teacher", "class-sessions", classId, …]: ClassSessionList. */
  sessionList: ["teacher", "class-sessions"] as QueryKeyPrefix,
  /** ["calendar", "class-sessions", role, from, to]: ClassScheduleCalendar. */
  calendar: ["calendar", "class-sessions"] as QueryKeyPrefix,
  /** MaterialEditor's session picker. */
  materialSessions: ["class-material-sessions"] as QueryKeyPrefix,
  materialSession: ["class-material-session"] as QueryKeyPrefix,
  /** googleMeetKeys.sessionStatus(id): Meet status of a session. */
  sessionMeet: ["class-session-meet"] as QueryKeyPrefix,
  /** meetingKey(userId, classId): the class's instant meeting. */
  instantMeeting: ["instant-meeting"] as QueryKeyPrefix,
  /** postKeys.all(classId): class posts feed, post detail, replies. */
  posts: (classId?: string | null): QueryKeyPrefix =>
    classId ? ["class-posts", classId] : ["class-posts"],
  /** ["classroom-materials", classId] list and ["classroom-material", classId, id] viewer. */
  materials: (classId?: string | null): QueryKeyPrefix =>
    classId ? ["classroom-materials", classId] : ["classroom-materials"],
  material: (classId?: string | null): QueryKeyPrefix =>
    classId ? ["classroom-material", classId] : ["classroom-material"],
  /** practiceKeys.all: practice set list and detail. */
  practiceSets: ["practice-sets"] as QueryKeyPrefix,
} as const;

const K = TEACHER_QUERY_KEYS;

/** Entities whose views are not in react-query: they refresh through `teacherDataChanged` only. */
export const EVENT_ONLY_ENTITIES: ReadonlySet<ChangeEntity> = new Set(["message"]);

const ASSIGNMENT_KEYS = (c: string | null) => [K.classAssignments(c), K.gradebook(c), K.space];
const GRADING_KEYS = (c: string | null) => [
  K.assignmentStaff(c),
  K.gradebook(c),
  K.spaceGradebook(c),
];
const SESSION_KEYS: QueryKeyPrefix[] = [
  K.space,
  K.sessionDetail,
  K.roomSession,
  K.sessionList,
  K.calendar,
  K.materialSessions,
  K.materialSession,
  K.sessionMeet,
];

const ENTITY_KEYS: Record<ChangeEntity, (change: TeacherChange) => QueryKeyPrefix[]> = {
  // Same refresh as the page's own create / update / status actions (assignments, grades, space).
  assignment: ({ classId }) => [...ASSIGNMENT_KEYS(classId), K.assignmentStaff(classId)],
  assignment_status: ({ classId }) => ASSIGNMENT_KEYS(classId),
  post: ({ classId }) => [K.posts(classId)],
  submission_grade: ({ classId }) => GRADING_KEYS(classId),
  feedback: ({ classId }) => GRADING_KEYS(classId),
  attendance: () => [K.attendance, K.spaceRoster, K.spaceStats],
  meeting: () => [K.instantMeeting, K.sessionMeet],
  gradebook_publication: ({ classId }) => GRADING_KEYS(classId),
  session: () => SESSION_KEYS,
  material: ({ classId }) => [K.materials(classId), K.material(classId)],
  message: () => [],
  practice_set: () => [K.practiceSets],
};

export function invalidationKeys(change: TeacherChange): QueryKeyPrefix[] {
  return ENTITY_KEYS[change.entity]?.(change) ?? [];
}

const startsWith = (key: QueryKeyPrefix, prefix: QueryKeyPrefix) =>
  prefix.length <= key.length && prefix.every((part, index) => key[index] === part);

/** The distinct key prefixes for a set of changes; a key already covered by a shorter prefix is left out. */
export function invalidationPlan(changes: readonly TeacherChange[]): QueryKeyPrefix[] {
  const unique = new Map<string, QueryKeyPrefix>();
  for (const change of changes)
    for (const key of invalidationKeys(change)) unique.set(JSON.stringify(key), key);
  const keys = [...unique.values()].sort((a, b) => a.length - b.length);
  return keys.filter(
    (key, index) => !keys.slice(0, index).some((other) => other !== key && startsWith(key, other)),
  );
}

export interface InvalidatingClient {
  invalidateQueries: (filters: { queryKey: QueryKeyPrefix }) => Promise<unknown>;
}

/** Refreshes every open view touched by the changes: react-query invalidation, then the event for the others. */
export async function applyTeacherChanges(
  client: InvalidatingClient,
  changes: readonly TeacherChange[],
  emit: (changes: readonly TeacherChange[]) => void,
): Promise<void> {
  if (!changes.length) return;
  emit(changes);
  await Promise.all(
    invalidationPlan(changes).map((queryKey) =>
      client.invalidateQueries({ queryKey }).catch(() => undefined),
    ),
  );
}

/* ---------- navigation: the page the teacher is on, or a "Mở" button ---------- */

export interface PageLocation {
  pathname: string;
  search: string;
}

/** Defaults the teacher pages apply when a parameter is absent, so "/teacher/classes?class=x" = "…&view=assignments". */
const PAGE_DEFAULTS: Record<string, Record<string, string>> = {
  "/teacher/classes": { view: "assignments" },
};
/** Parameters that make a different page even when only the current URL has them (the class grid vs one class). */
const PAGE_IDENTITY: Record<string, string[]> = {
  "/teacher/classes": ["class", "view"],
};

function normalizePath(pathname: string) {
  const trimmed = pathname.replace(/\/+$/, "") || "/";
  return trimmed === "/teacher" ? "/teacher/schedule" : trimmed;
}

function parse(href: string): { path: string; params: URLSearchParams } | null {
  try {
    const url = new URL(href, "http://teacher.local");
    return { path: normalizePath(url.pathname), params: url.searchParams };
  } catch {
    return null;
  }
}

/**
 * True when `link` shows what the teacher is looking at: same page, every parameter of the link has the same value on
 * the current page (which may carry more, e.g. a selected student), and the page-identity parameters agree.
 */
export function isCurrentPage(link: string, location: PageLocation): boolean {
  const target = parse(link);
  const current = parse(`${location.pathname}${location.search}`);
  if (!target || !current || target.path !== current.path) return false;
  const defaults = PAGE_DEFAULTS[target.path] ?? {};
  const value = (params: URLSearchParams, key: string) =>
    (params.get(key) || defaults[key] || "").toLowerCase();
  const keys = new Set([...target.params.keys(), ...(PAGE_IDENTITY[target.path] ?? [])]);
  return [...keys].every((key) => value(target.params, key) === value(current.params, key));
}

/** "current": refreshed in place, no button; "open": show "Mở"; "none": no link to show. */
export function changeTarget(
  change: Pick<TeacherChange, "link">,
  location: PageLocation,
): "current" | "open" | "none" {
  if (!change.link) return "none";
  return isCurrentPage(change.link, location) ? "current" : "open";
}

/* ---------- labels ---------- */

const ENTITY_LABELS: Record<ChangeEntity, string> = {
  assignment: "bài tập",
  assignment_status: "trạng thái bài tập",
  post: "bài đăng",
  submission_grade: "điểm bài nộp",
  feedback: "nhận xét",
  attendance: "điểm danh",
  meeting: "phòng họp trực tuyến",
  gradebook_publication: "điểm trong sổ điểm",
  session: "buổi học",
  material: "tài liệu",
  message: "tin nhắn",
  practice_set: "bộ luyện tập",
};

const ACTION_LABELS: Record<ChangeAction, string> = {
  created: "Đã tạo",
  updated: "Đã cập nhật",
  published: "Đã công bố",
  cancelled: "Đã huỷ",
  completed: "Đã hoàn thành",
  sent: "Đã gửi",
};

const SPECIAL_LABELS: Partial<Record<`${ChangeEntity}:${ChangeAction}`, string>> = {
  "assignment:published": "Đã giao bài tập",
  "assignment_status:published": "Đã giao bài tập",
  "assignment_status:updated": "Đã đổi trạng thái bài tập",
  "submission_grade:updated": "Đã chấm điểm bài nộp",
  "submission_grade:created": "Đã chấm điểm bài nộp",
  "feedback:created": "Đã gửi nhận xét",
  "attendance:created": "Đã điểm danh",
  "attendance:updated": "Đã cập nhật điểm danh",
  "meeting:created": "Đã mở phòng họp trực tuyến",
  "gradebook_publication:published": "Đã công bố điểm trong sổ điểm",
  "post:published": "Đã đăng bài",
  "post:created": "Đã đăng bài",
};

/** Short Vietnamese label of a change ("Đã tạo bài tập"). */
export function changeLabel(change: Pick<TeacherChange, "entity" | "action">): string {
  return (
    SPECIAL_LABELS[`${change.entity}:${change.action}`] ??
    `${ACTION_LABELS[change.action]} ${ENTITY_LABELS[change.entity]}`
  );
}
