import { useQuery } from "@tanstack/react-query";
import { studentResultsApi } from "../api/student-results.api";

export const studentResultKeys = {
  all: ["student", "results"] as const,
  byClass: (classId: string) => [...studentResultKeys.all, classId] as const,
};

export function useStudentClassResults(classId: string) {
  return useQuery({
    queryKey: studentResultKeys.byClass(classId),
    queryFn: ({ signal }) => studentResultsApi.getClassResults(classId, signal),
    enabled: Boolean(classId),
  });
}

