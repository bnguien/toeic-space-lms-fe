import { httpClient } from "@/services/http";
import type {
  AssignmentAttemptStatus,
  AssignmentFeedback,
  AssignmentFile,
  AssignmentInput,
  AssignmentKind,
  AssignmentSourceOption,
  AssignmentStatus,
  AssignmentSubmission,
  AssignmentSubmissionHistory,
  AssignmentSubmissionRosterRow,
  ClassAssignment,
  PracticePool,
  SavedAssignmentGrade,
  StudentAssignment,
} from "../types/assignment.types";

const classes = "/classroom/api/v1/classes";
const mine = `${classes}/me/enrolled`;
const assessment = "/assessment/api/v1";

export interface AssignmentSubmissionPage {
  items: AssignmentSubmissionRosterRow[];
  page: number;
  pageSize: number;
  totalCount: number;
}

type UploadProgress = (percent: number) => void;

const uploadBody = (file: File) => {
  const body = new FormData();
  body.append("file", file);
  return body;
};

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

  /* ---- Instructional files ---- */
  attachments: async (classId: string, assignmentId: string, signal?: AbortSignal) =>
    (
      await httpClient.get<AssignmentFile[]>(
        `${classes}/${classId}/assignments/${assignmentId}/attachments`,
        { signal },
      )
    ).data,
  uploadAttachment: async (
    classId: string,
    assignmentId: string,
    file: File,
    onProgress?: UploadProgress,
  ) =>
    (
      await httpClient.post<AssignmentFile>(
        `${classes}/${classId}/assignments/${assignmentId}/attachments`,
        uploadBody(file),
        {
          headers: { "Content-Type": undefined },
          timeout: 0, // Large assignment files must not inherit the short JSON request timeout.
          onUploadProgress: onProgress
            ? (event) => {
                if (event.total) onProgress(Math.round((event.loaded * 100) / event.total));
              }
            : undefined,
        },
      )
    ).data,
  removeAttachment: async (classId: string, assignmentId: string, fileId: string) => {
    await httpClient.delete(
      `${classes}/${classId}/assignments/${assignmentId}/attachments/${fileId}`,
    );
  },
  downloadFile: async (classId: string, assignmentId: string, fileId: string) =>
    (
      await httpClient.get<{ url: string }>(
        `${classes}/${classId}/assignments/${assignmentId}/files/${fileId}/download`,
      )
    ).data.url,

  /* ---- File submissions & grading ---- */
  submissionRoster: async (
    classId: string,
    assignmentId: string,
    page = 1,
    pageSize = 25,
    signal?: AbortSignal,
  ) =>
    (
      await httpClient.get<AssignmentSubmissionPage>(
        `${classes}/${classId}/assignments/${assignmentId}/submissions`,
        { params: { page, pageSize }, signal },
      )
    ).data,
  studentSubmissions: async (
    classId: string,
    assignmentId: string,
    studentId: string,
    signal?: AbortSignal,
  ) =>
    (
      await httpClient.get<AssignmentSubmission[]>(
        `${classes}/${classId}/assignments/${assignmentId}/submissions/${studentId}`,
        { signal },
      )
    ).data,
  gradeSubmission: async (
    classId: string,
    assignmentId: string,
    studentId: string,
    submissionId: string,
    input: { score: number; feedback?: string | null; selectEffective: boolean },
  ) =>
    (
      await httpClient.put<SavedAssignmentGrade>(
        `${classes}/${classId}/assignments/${assignmentId}/submissions/${studentId}/versions/${submissionId}/grade`,
        input,
      )
    ).data,
  saveFeedback: async (
    classId: string,
    assignmentId: string,
    studentId: string,
    text: string | null,
  ) =>
    (
      await httpClient.put<AssignmentFeedback | null>(
        `${classes}/${classId}/assignments/${assignmentId}/students/${studentId}/feedback`,
        { text },
      )
    ).data,
  feedback: async (
    classId: string,
    assignmentId: string,
    studentId: string,
    signal?: AbortSignal,
  ) =>
    (
      await httpClient.get<AssignmentFeedback | null>(
        `${classes}/${classId}/assignments/${assignmentId}/students/${studentId}/feedback`,
        { signal },
      )
    ).data,
};

/** The enrolled student. */
export const myAssignmentsApi = {
  list: async (classId: string, signal?: AbortSignal) =>
    (
      await httpClient.get<StudentAssignment[]>(`${mine}/${classId}/assignments`, {
        signal,
      })
    ).data,
  attemptStatus: async (classId: string, assignmentId: string, signal?: AbortSignal) =>
    (
      await httpClient.get<AssignmentAttemptStatus>(
        `${mine}/${classId}/assignments/${assignmentId}/attempts/status`,
        { signal },
      )
    ).data,
  startAttempt: async (classId: string, assignmentId: string) =>
    (
      await httpClient.post<{ attemptId: string }>(
        `${mine}/${classId}/assignments/${assignmentId}/attempts`,
        {},
        { timeout: 245_000 },
      )
    ).data.attemptId,
  attachments: async (classId: string, assignmentId: string, signal?: AbortSignal) =>
    (
      await httpClient.get<AssignmentFile[]>(
        `${mine}/${classId}/assignments/${assignmentId}/attachments`,
        { signal },
      )
    ).data,
  uploadSubmissionFile: async (
    classId: string,
    assignmentId: string,
    file: File,
    onProgress?: UploadProgress,
  ) =>
    (
      await httpClient.post<AssignmentFile>(
        `${mine}/${classId}/assignments/${assignmentId}/submission-files`,
        uploadBody(file),
        {
          headers: { "Content-Type": undefined },
          timeout: 0,
          onUploadProgress: onProgress
            ? (event) => {
                if (event.total) onProgress(Math.round((event.loaded * 100) / event.total));
              }
            : undefined,
        },
      )
    ).data,
  removeSubmissionFile: async (classId: string, assignmentId: string, fileId: string) => {
    await httpClient.delete(
      `${mine}/${classId}/assignments/${assignmentId}/submission-files/${fileId}`,
    );
  },
  submissions: async (classId: string, assignmentId: string, signal?: AbortSignal) =>
    (
      await httpClient.get<AssignmentSubmissionHistory>(
        `${mine}/${classId}/assignments/${assignmentId}/submissions`,
        { signal },
      )
    ).data,
  submitFiles: async (
    classId: string,
    assignmentId: string,
    requestId: string,
    fileIds: string[],
  ) =>
    (
      await httpClient.post<AssignmentSubmission>(
        `${mine}/${classId}/assignments/${assignmentId}/submissions`,
        { requestId, fileIds },
      )
    ).data,
  downloadFile: async (classId: string, assignmentId: string, fileId: string) =>
    (
      await httpClient.get<{ url: string }>(
        `${mine}/${classId}/assignments/${assignmentId}/files/${fileId}/download`,
      )
    ).data.url,
  feedback: async (classId: string, assignmentId: string, signal?: AbortSignal) =>
    (
      await httpClient.get<AssignmentFeedback | null>(
        `${mine}/${classId}/assignments/${assignmentId}/feedback`,
        { signal },
      )
    ).data,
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
    if (kind === "FileAssignment") return [];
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
