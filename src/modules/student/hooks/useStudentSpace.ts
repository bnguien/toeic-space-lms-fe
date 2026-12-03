import { useQueries, useQuery } from "@tanstack/react-query";
import {
  assignmentKeys,
  assignmentProgress,
  myAssignmentsApi,
  useMyCompletedAttempts,
  type AssignmentAttempt,
  type AssignmentProgress,
  type StudentAssignment,
} from "@/modules/assignments";
import { sessionsApi, type SessionView } from "@/modules/admin";
import { attendanceApi } from "@/modules/teacher";
import { studentClassesApi } from "../api/student-classes.api";

export interface StudentAssignmentView extends StudentAssignment {
  className: string;
  progress: AssignmentProgress;
}

export const useMyClasses = () =>
  useQuery({
    queryKey: ["student", "space", "classes"],
    queryFn: ({ signal }) => studentClassesApi.list({ page: 1, pageSize: 50 }, signal),
    retry: false,
  });

/** Sessions of the visible month grid (the backend keeps only the student's classes). */
export const useMySessions = (month: Date) => {
  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const from = new Date(first);
  from.setDate(1 - ((first.getDay() + 6) % 7));
  const to = new Date(from);
  to.setDate(from.getDate() + 42);
  return useQuery({
    queryKey: ["student", "space", "sessions", from.toISOString()],
    queryFn: async ({ signal }) => {
      const items: SessionView[] = [];
      for (let page = 1; page <= 5; page += 1) {
        const result = await sessionsApi.list(
          { from: from.toISOString(), to: to.toISOString(), page, pageSize: 100 },
          signal,
        );
        items.push(...result.items);
        if (items.length >= result.totalCount || result.items.length === 0) break;
      }
      return items.sort((a, b) => Date.parse(a.startAt) - Date.parse(b.startAt));
    },
    retry: false,
  });
};

/** Published assignments of every class, each with the student's progress from Assessment attempts. */
export const useMyAssignmentBoard = (classes: { id: string; name: string }[], now: number) => {
  const lists = useQueries({
    queries: classes.map((item) => ({
      queryKey: assignmentKeys.mine(item.id),
      queryFn: ({ signal }: { signal: AbortSignal }) => myAssignmentsApi.list(item.id, signal),
      retry: false,
    })),
  });
  const loaded = lists.flatMap((list) => list.data ?? []);
  const attempts = useMyCompletedAttempts(loaded.length > 0);
  const names = new Map(classes.map((item) => [item.id, item.name]));
  const items: StudentAssignmentView[] = loaded.map((item) => ({
    ...item,
    className: names.get(item.classId) ?? "",
    progress: assignmentProgress(item, attempts.data ?? [], now),
  }));
  return {
    items,
    attempts: attempts.data ?? [],
    isPending: lists.some((list) => list.isPending) || (loaded.length > 0 && attempts.isPending),
    isError: lists.some((list) => list.isError),
  };
};

/**
 * The student's attendance with each record's session (time + class), so figures follow the day of the
 * session rather than when the teacher recorded it. Session queries share the attendance history's cache.
 */
export const useMyAttendance = () => {
  const records = useQuery({
    queryKey: ["student", "my-attendance"],
    queryFn: ({ signal }) => attendanceApi.mine(signal),
    retry: false,
  });
  const ids = [...new Set((records.data ?? []).map((record) => record.classSessionId))];
  const sessions = useQueries({
    queries: ids.map((id) => ({
      queryKey: ["student", "class-session", id],
      queryFn: ({ signal }: { signal: AbortSignal }) => sessionsApi.get(id, signal),
      retry: false,
    })),
  });
  const byId = new Map(
    sessions.flatMap((query) => (query.data ? [[query.data.id, query.data]] : [])),
  );
  return (records.data ?? []).flatMap((record) => {
    const session = byId.get(record.classSessionId);
    return session ? [{ ...record, startAt: session.startAt, classId: session.classId }] : [];
  });
};

/** Score of an attempt on a 0-100 scale: full tests by the 990 scale, practice by correct answers. */
export const attemptPercent = (attempt: AssignmentAttempt) =>
  attempt.sourceKind === "Test" && attempt.totalScaled !== null
    ? (attempt.totalScaled * 100) / 990
    : attempt.questionCount
      ? (attempt.correct * 100) / attempt.questionCount
      : 0;
