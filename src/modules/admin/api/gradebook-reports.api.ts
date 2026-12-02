import { httpClient } from "@/services/http";
import type { GradebookClassStatus, GradebookSortDir } from "@/modules/teacher";

export type ClassReportSort =
  | "name"
  | "code"
  | "students"
  | "average"
  | "completion"
  | "attendance"
  | "overdue";

export interface ClassReportRow {
  classId: string;
  code: string;
  name: string;
  status: GradebookClassStatus;
  teacherName: string | null;
  studentCount: number;
  assignmentCount: number;
  averagePercent: number | null;
  completionRate: number;
  overdueCount: number;
  attendanceRate: number | null;
}

export interface ClassReportDto {
  rows: ClassReportRow[];
  total: number;
  page: number;
  pageSize: number;
}

export interface ClassReportQueryParams {
  search?: string;
  status?: GradebookClassStatus | "";
  sort?: ClassReportSort;
  dir?: GradebookSortDir;
  page?: number;
  pageSize?: number;
}

const base = "/classroom/api/v1/admin/gradebook/classes";

export const gradebookReportsApi = {
  list: async (params: ClassReportQueryParams, signal?: AbortSignal): Promise<ClassReportDto> =>
    (
      await httpClient.get<ClassReportDto>(base, {
        params: {
          search: params.search?.trim() || undefined,
          status: params.status || undefined,
          sort: params.sort || undefined,
          dir: params.dir || undefined,
          page: params.page ?? 1,
          pageSize: params.pageSize ?? 25,
        },
        signal,
      })
    ).data,

  exportExcel: async (
    params: Omit<ClassReportQueryParams, "page" | "pageSize">,
  ): Promise<Blob> =>
    (
      await httpClient.get<Blob>(`${base}/export`, {
        params: {
          search: params.search?.trim() || undefined,
          status: params.status || undefined,
          sort: params.sort || undefined,
          dir: params.dir || undefined,
        },
        responseType: "blob",
      })
    ).data,
};

