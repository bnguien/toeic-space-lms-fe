import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { gradebookApi } from "../api/gradebook.api";
import type { GradebookQueryParams } from "../types/gradebook.types";

export const gradebookKeys = {
  all: ["teacher", "gradebook"] as const,
  class: (classId: string) => [...gradebookKeys.all, "class", classId] as const,
  detail: (classId: string, params: GradebookQueryParams) =>
    [...gradebookKeys.class(classId), "board", params] as const,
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
