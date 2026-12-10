import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { attemptsApi } from "@/modules/practice";
import {
  assessmentCatalogApi,
  classAssignmentsApi,
  myAssignmentsApi,
} from "../api/class-assignments.api";
import type {
  AssignmentAttempt,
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
};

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
  });

/** `onChanged` lets the page refresh figures derived from assignments (gradebook, class cards). */
export const useClassAssignmentActions = (classId: string, onChanged?: () => unknown) => {
  const client = useQueryClient();
  const refresh = async () => {
    await client.invalidateQueries({ queryKey: assignmentKeys.class(classId) });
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
