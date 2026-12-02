import { keepPreviousData, useQuery } from "@tanstack/react-query";
import {
  gradebookReportsApi,
  type ClassReportQueryParams,
} from "../api/gradebook-reports.api";

export const classReportKeys = {
  all: ["admin", "class-reports"] as const,
  list: (params: ClassReportQueryParams) => [...classReportKeys.all, "list", params] as const,
};

export function useClassReports(params: ClassReportQueryParams, enabled = true) {
  return useQuery({
    queryKey: classReportKeys.list(params),
    queryFn: ({ signal }) => gradebookReportsApi.list(params, signal),
    enabled,
    placeholderData: keepPreviousData,
  });
}

