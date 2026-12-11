import { httpClient } from "@/services/http";
import type {
  AssignmentInput,
  AssignmentKind,
  AssignmentSourceOption,
  AssignmentStatus,
  ClassAssignment,
  PracticePool,
  StudentAssignment,
} from "../types/assignment.types";

const classes = "/classroom/api/v1/classes";
const assessment = "/assessment/api/v1";

/** Admin or the class's current teacher. */
export const classAssignmentsApi = {
  list: async (classId: string, signal?: AbortSignal) =>
    (await httpClient.get<ClassAssignment[]>(`${classes}/${classId}/assignments`, { signal })).data,
  create: async (classId: string, input: AssignmentInput & { status: AssignmentStatus }) =>
    (await httpClient.post<ClassAssignment>(`${classes}/${classId}/assignments`, input)).data,
  update: async (classId: string, id: string, input: AssignmentInput) =>
    (await httpClient.put<ClassAssignment>(`${classes}/${classId}/assignments/${id}`, input)).data,
  setStatus: async (classId: string, id: string, status: AssignmentStatus) =>
    (
      await httpClient.patch<ClassAssignment>(`${classes}/${classId}/assignments/${id}/status`, {
        status,
      })
    ).data,
  remove: async (classId: string, id: string) => {
    await httpClient.delete(`${classes}/${classId}/assignments/${id}`);
  },
  /** Questions of a Part the class has not been given yet. */
  practicePool: async (classId: string, part: number, levels: number[], signal?: AbortSignal) =>
    (
      await httpClient.get<PracticePool>(`${classes}/${classId}/assignments/practice-pool`, {
        params: { part, levels },
        paramsSerializer: { indexes: null },
        signal,
      })
    ).data,
};

/** The enrolled student. */
export const myAssignmentsApi = {
  list: async (classId: string, signal?: AbortSignal) =>
    (
      await httpClient.get<StudentAssignment[]>(`${classes}/me/enrolled/${classId}/assignments`, {
        signal,
      })
    ).data,
  launchUrl: async (classId: string, id: string) =>
    (
      await httpClient.get<{ url: string }>(
        `${classes}/me/enrolled/${classId}/assignments/${id}/launch-url`,
      )
    ).data.url,
};

interface Page<T> {
  items: T[];
}

interface CatalogItem {
  id: string;
  title: string;
  totalQuestions?: number;
  questionCount?: number;
  durationMinutes: number;
}

/** Published tests and practice sets a class can be given. */
export const assessmentCatalogApi = {
  search: async (kind: AssignmentKind, search: string, signal?: AbortSignal) => {
    const path = kind === "Test" ? "tests" : "practice-sets";
    const params = { status: "Active", page: 1, pageSize: 50, search: search.trim() || undefined };
    const { items } = (
      await httpClient.get<Page<CatalogItem>>(`${assessment}/${path}`, { params, signal })
    ).data;
    return items.map<AssignmentSourceOption>((item) => ({
      id: item.id,
      title: item.title,
      questionCount: item.questionCount ?? item.totalQuestions ?? 0,
      durationMinutes: item.durationMinutes,
    }));
  },
};
