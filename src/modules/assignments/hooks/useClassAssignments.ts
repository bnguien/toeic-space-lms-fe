import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { attemptsApi } from "@/modules/practice";
import {
  assessmentCatalogApi,
  classAssignmentsApi,
  myAssignmentsApi,
} from "../api/class-assignments.api";
import type {
  AssignmentAttempt,
  AssignmentFeedback,
  AssignmentInput,
  AssignmentKind,
  AssignmentStatus,
} from "../types/assignment.types";

export const assignmentKeys = {
  all: ["assignments"] as const,
  class: (classId: string) => ["assignments", "class", classId] as const,
  pool: (classId: string, part: number, levels: number[]) =>
    ["assignments", "class", classId, "pool", part, levels.join(",")] as const,
  mine: (classId: string) => ["assignments", "mine", classId] as const,
  myAttempts: ["assignments", "my-attempts"] as const,
  catalog: (kind: AssignmentKind, search: string) =>
    ["assignments", "catalog", kind, search] as const,
  attachments: (scope: "staff" | "mine", classId: string, assignmentId: string) =>
    ["assignments", scope, classId, assignmentId, "attachments"] as const,
  attemptStatus: (classId: string, assignmentId: string) =>
    ["assignments", "mine", classId, assignmentId, "attempt-status"] as const,
  submissionHistory: (classId: string, assignmentId: string) =>
    ["assignments", "mine", classId, assignmentId, "submissions"] as const,
  feedback: (scope: "staff" | "mine", classId: string, assignmentId: string, studentId?: string) =>
    ["assignments", scope, classId, assignmentId, "feedback", studentId ?? "me"] as const,
  roster: (classId: string, assignmentId: string, page: number, pageSize: number) =>
    ["assignments", "staff", classId, assignmentId, "roster", page, pageSize] as const,
  studentSubmissions: (classId: string, assignmentId: string, studentId: string) =>
    ["assignments", "staff", classId, assignmentId, "student", studentId] as const,
};

const refreshGrades = (client: ReturnType<typeof useQueryClient>) =>
  Promise.all([
    client.invalidateQueries({ queryKey: ["teacher", "gradebook"] }),
    client.invalidateQueries({ queryKey: ["student", "results"] }),
    client.invalidateQueries({ queryKey: ["admin", "class-reports"] }),
    client.invalidateQueries({ queryKey: assignmentKeys.myAttempts }),
  ]);

export const useClassAssignments = (classId: string) =>
  useQuery({
    queryKey: assignmentKeys.class(classId),
    queryFn: ({ signal }) => classAssignmentsApi.list(classId, signal),
    enabled: Boolean(classId),
  });

/** Refreshed with the class's assignments, since every practice given shrinks it. */
export const usePracticePool = (
  classId: string,
  part: number,
  levels: number[],
  enabled: boolean,
) =>
  useQuery({
    queryKey: assignmentKeys.pool(classId, part, levels),
    queryFn: ({ signal }) => classAssignmentsApi.practicePool(classId, part, levels, signal),
    enabled: enabled && Boolean(classId),
    placeholderData: (previous) => previous,
  });

export const useAssignmentCatalog = (kind: AssignmentKind, search: string) =>
  useQuery({
    queryKey: assignmentKeys.catalog(kind, search),
    queryFn: ({ signal }) => assessmentCatalogApi.search(kind, search, signal),
    staleTime: 60_000,
    enabled: kind !== "FileAssignment",
  });

/** `onChanged` lets the page refresh figures derived from assignments (gradebook, class cards). */
export const useClassAssignmentActions = (classId: string, onChanged?: () => unknown) => {
  const client = useQueryClient();
  const refresh = async () => {
    await client.invalidateQueries({ queryKey: assignmentKeys.class(classId) });
    await refreshGrades(client);
    await onChanged?.();
  };
  return {
    create: useMutation({
      mutationFn: (input: AssignmentInput & { status: AssignmentStatus }) =>
        classAssignmentsApi.create(classId, input),
      onSuccess: refresh,
    }),
    update: useMutation({
      mutationFn: ({ id, input }: { id: string; input: AssignmentInput }) =>
        classAssignmentsApi.update(classId, id, input),
      onSuccess: refresh,
    }),
    setStatus: useMutation({
      mutationFn: ({ id, status }: { id: string; status: AssignmentStatus }) =>
        classAssignmentsApi.setStatus(classId, id, status),
      onSuccess: refresh,
    }),
    remove: useMutation({
      mutationFn: (id: string) => classAssignmentsApi.remove(classId, id),
      onSuccess: refresh,
    }),
  };
};

export const useMyAssignments = (classId: string) =>
  useQuery({
    queryKey: assignmentKeys.mine(classId),
    queryFn: ({ signal }) => myAssignmentsApi.list(classId, signal),
    retry: false,
  });

/** The student's completed attempts (newest 100), shared by every class. */
export const useMyCompletedAttempts = (enabled: boolean) =>
  useQuery({
    queryKey: assignmentKeys.myAttempts,
    queryFn: async ({ signal }) => {
      const page = await attemptsApi.history(
        { status: "Completed", page: 1, pageSize: 100 },
        signal,
      );
      return page.items.map<AssignmentAttempt>((item) => ({
        sourceKind: item.source.kind,
        sourceId: item.source.id,
        startTime: item.startTime,
        correct: item.correct,
        questionCount: item.questionCount,
        totalScaled: item.totalScaled,
      }));
    },
    enabled,
    retry: false,
  });

/* ---- Assignment files ---- */

export const useAssignmentAttachments = (
  scope: "staff" | "mine",
  classId: string,
  assignmentId: string,
) =>
  useQuery({
    queryKey: assignmentKeys.attachments(scope, classId, assignmentId),
    queryFn: ({ signal }) =>
      (scope === "staff" ? classAssignmentsApi : myAssignmentsApi).attachments(
        classId,
        assignmentId,
        signal,
      ),
    enabled: Boolean(classId && assignmentId),
  });

export const useAssignmentFileActions = (
  scope: "staff" | "mine",
  classId: string,
  assignmentId: string,
) => {
  const client = useQueryClient();
  const refresh = () =>
    client.invalidateQueries({
      queryKey: assignmentKeys.attachments(scope, classId, assignmentId),
    });
  return {
    upload: useMutation({
      mutationFn: (file: File) =>
        scope === "staff"
          ? classAssignmentsApi.uploadAttachment(classId, assignmentId, file)
          : myAssignmentsApi.uploadSubmissionFile(classId, assignmentId, file),
      onSuccess: async () => {
        await refresh();
        if (scope === "mine")
          await client.invalidateQueries({
            queryKey: assignmentKeys.submissionHistory(classId, assignmentId),
          });
      },
    }),
    remove: useMutation({
      mutationFn: (fileId: string) =>
        scope === "staff"
          ? classAssignmentsApi.removeAttachment(classId, assignmentId, fileId)
          : myAssignmentsApi.removeSubmissionFile(classId, assignmentId, fileId),
      onSuccess: async () => {
        await refresh();
        if (scope === "mine")
          await client.invalidateQueries({
            queryKey: assignmentKeys.submissionHistory(classId, assignmentId),
          });
      },
    }),
  };
};

/* ---- Student attempt / submission workflow ---- */

export const useAssignmentAttemptStatus = (classId: string, assignmentId: string, enabled = true) =>
  useQuery({
    queryKey: assignmentKeys.attemptStatus(classId, assignmentId),
    queryFn: ({ signal }) => myAssignmentsApi.attemptStatus(classId, assignmentId, signal),
    enabled: enabled && Boolean(classId && assignmentId),
    retry: false,
  });

export const useStartAssignmentAttempt = (classId: string, assignmentId: string) => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => myAssignmentsApi.startAttempt(classId, assignmentId),
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({
          queryKey: assignmentKeys.attemptStatus(classId, assignmentId),
        }),
        client.invalidateQueries({ queryKey: assignmentKeys.mine(classId) }),
        client.invalidateQueries({ queryKey: assignmentKeys.myAttempts }),
      ]);
    },
  });
};

export const useAssignmentSubmissionHistory = (
  classId: string,
  assignmentId: string,
  enabled = true,
) =>
  useQuery({
    queryKey: assignmentKeys.submissionHistory(classId, assignmentId),
    queryFn: ({ signal }) => myAssignmentsApi.submissions(classId, assignmentId, signal),
    enabled: enabled && Boolean(classId && assignmentId),
    retry: false,
  });

export const useSubmitAssignmentFiles = (classId: string, assignmentId: string) => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ requestId, fileIds }: { requestId: string; fileIds: string[] }) =>
      myAssignmentsApi.submitFiles(classId, assignmentId, requestId, fileIds),
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({
          queryKey: assignmentKeys.submissionHistory(classId, assignmentId),
        }),
        client.invalidateQueries({ queryKey: assignmentKeys.mine(classId) }),
        client.invalidateQueries({ queryKey: assignmentKeys.myAttempts }),
        refreshGrades(client),
      ]);
    },
  });
};

/* ---- Staff submission management / grading ---- */

export const useAssignmentSubmissionRoster = (
  classId: string,
  assignmentId: string,
  page: number,
  pageSize: number,
  enabled = true,
) =>
  useQuery({
    queryKey: assignmentKeys.roster(classId, assignmentId, page, pageSize),
    queryFn: ({ signal }) =>
      classAssignmentsApi.submissionRoster(classId, assignmentId, page, pageSize, signal),
    enabled: enabled && Boolean(classId && assignmentId),
    retry: false,
  });

export const useStudentAssignmentSubmissions = (
  classId: string,
  assignmentId: string,
  studentId: string | null,
) =>
  useQuery({
    queryKey: assignmentKeys.studentSubmissions(classId, assignmentId, studentId ?? ""),
    queryFn: ({ signal }) =>
      classAssignmentsApi.studentSubmissions(classId, assignmentId, studentId!, signal),
    enabled: Boolean(classId && assignmentId && studentId),
    retry: false,
  });

export const useGradeAssignmentSubmission = (classId: string, assignmentId: string) => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({
      studentId,
      submissionId,
      score,
      feedback,
      selectEffective,
    }: {
      studentId: string;
      submissionId: string;
      score: number;
      feedback?: string | null;
      selectEffective: boolean;
    }) =>
      classAssignmentsApi.gradeSubmission(classId, assignmentId, studentId, submissionId, {
        score,
        feedback,
        selectEffective,
      }),
    onSuccess: async (_, input) => {
      await Promise.all([
        client.invalidateQueries({
          queryKey: assignmentKeys.studentSubmissions(classId, assignmentId, input.studentId),
        }),
        client.invalidateQueries({
          queryKey: ["assignments", "staff", classId, assignmentId, "roster"],
        }),
        refreshGrades(client),
      ]);
    },
  });
};

/* ---- Private feedback (Assessment assignments) ---- */

export const useAssignmentFeedback = (
  scope: "staff" | "mine",
  classId: string,
  assignmentId: string,
  studentId?: string,
  enabled = true,
) =>
  useQuery({
    queryKey: assignmentKeys.feedback(scope, classId, assignmentId, studentId),
    queryFn: ({ signal }) =>
      scope === "staff"
        ? classAssignmentsApi.feedback(classId, assignmentId, studentId!, signal)
        : myAssignmentsApi.feedback(classId, assignmentId, signal),
    enabled: enabled && Boolean(classId && assignmentId && (scope === "mine" || studentId)),
    retry: false,
  });

export const useSaveAssignmentFeedback = (
  scope: "staff" | "mine",
  classId: string,
  assignmentId: string,
  studentId?: string,
) => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (text: string | null): Promise<AssignmentFeedback | null> =>
      classAssignmentsApi.saveFeedback(classId, assignmentId, studentId!, text),
    onSuccess: async (feedback) => {
      client.setQueryData(
        assignmentKeys.feedback(scope, classId, assignmentId, studentId),
        feedback,
      );
      await Promise.all([
        client.invalidateQueries({
          queryKey: assignmentKeys.feedback(scope, classId, assignmentId, studentId),
        }),
        refreshGrades(client),
      ]);
    },
  });
};
