import {
  keepPreviousData,
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
  type UseQueryResult,
} from "@tanstack/react-query";
import { useMemo } from "react";
import { gradebookApi } from "../api/gradebook.api";
import type { GradebookDto, GradebookQueryParams } from "../types/gradebook.types";

export const gradebookKeys = {
  all: ["teacher", "gradebook"] as const,
  class: (classId: string) => [...gradebookKeys.all, "class", classId] as const,
  detail: (classId: string, params: GradebookQueryParams) =>
    [...gradebookKeys.class(classId), "board", params] as const,
  /** Every row of the class, for the all-classes view. */
  full: (classId: string) => [...gradebookKeys.class(classId), "full"] as const,
  studentProgress: (classId: string, studentId: string) =>
    [...gradebookKeys.class(classId), "student", studentId] as const,
};

export function useClassGradebook(classId: string, params: GradebookQueryParams) {
  return useQuery({
    queryKey: gradebookKeys.detail(classId, params),
    queryFn: ({ signal }) => gradebookApi.getGradebook(classId, params, signal),
    enabled: Boolean(classId),
    placeholderData: keepPreviousData,
  });
}

/** Loaded boards in class order, plus what is still loading and what failed. */
function combineBoards(classIds: string[]) {
  return (results: UseQueryResult<GradebookDto>[]) => ({
    boards: results.flatMap((result) => (result.data ? [result.data] : [])),
    pending: results.filter((result) => result.isPending).length,
    failed: classIds.filter((_, index) => results[index]?.isError),
    refetchFailed: () =>
      results.forEach((result) => {
        if (result.isError) void result.refetch();
      }),
  });
}

/**
 * The full gradebook of each class, loaded in parallel and in full (no all-classes endpoint
 * exists), so that figures across classes are exact.
 */
export function useAllClassesGradebook(classIds: string[]) {
  const key = classIds.join();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the ids, not the array identity
  const combine = useMemo(() => combineBoards(classIds), [key]);
  return useQueries({
    queries: classIds.map((classId) => ({
      queryKey: gradebookKeys.full(classId),
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        gradebookApi.getFullGradebook(classId, signal),
      staleTime: 60_000,
    })),
    combine,
  });
}

export function useStudentProgress(classId: string, studentId: string | null) {
  return useQuery({
    queryKey: gradebookKeys.studentProgress(classId, studentId ?? ""),
    queryFn: ({ signal }) => gradebookApi.getStudentProgress(classId, studentId!, signal),
    enabled: Boolean(classId && studentId),
  });
}

export function useToggleGradebookPublication(classId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ assignmentId, published }: { assignmentId: string; published: boolean }) =>
      gradebookApi.setPublication(classId, assignmentId, published),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: gradebookKeys.class(classId) });
    },
  });
}
