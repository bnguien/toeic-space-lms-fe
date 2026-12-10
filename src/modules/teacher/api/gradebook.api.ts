import { httpClient } from "@/services/http";
import type {
  GradebookDto,
  GradebookQueryParams,
  StudentProgressDto,
} from "../types/gradebook.types";

const base = "/classroom/api/v1/classes";

export const gradebookApi = {
  getGradebook: async (
    classId: string,
    params: GradebookQueryParams,
    signal?: AbortSignal,
  ): Promise<GradebookDto> =>
    (
      await httpClient.get<GradebookDto>(`${base}/${classId}/gradebook`, {
        params: {
          search: params.search?.trim() || undefined,
          filter: params.filter && params.filter !== "all" ? params.filter : undefined,
          sort: params.sort || undefined,
          dir: params.dir || undefined,
          page: params.page ?? 1,
          pageSize: params.pageSize ?? 25,
        },
        signal,
      })
    ).data,

  getStudentProgress: async (
    classId: string,
    studentId: string,
    signal?: AbortSignal,
  ): Promise<StudentProgressDto> =>
    (
      await httpClient.get<StudentProgressDto>(
        `${base}/${classId}/gradebook/students/${studentId}/progress`,
        { signal },
      )
    ).data,

  setPublication: async (
    classId: string,
    assignmentId: string,
    published: boolean,
  ): Promise<void> => {
    const url = `${base}/${classId}/gradebook/assignments/${assignmentId}/publication`;
    if (published) {
      await httpClient.put(url);
    } else {
      await httpClient.delete(url);
    }
  },

  exportGradebook: async (
    classId: string,
    params: Omit<GradebookQueryParams, "page" | "pageSize">,
  ): Promise<Blob> =>
    (
      await httpClient.get<Blob>(`${base}/${classId}/gradebook/export`, {
        params: {
          search: params.search?.trim() || undefined,
          filter: params.filter && params.filter !== "all" ? params.filter : undefined,
          sort: params.sort || undefined,
          dir: params.dir || undefined,
        },
        responseType: "blob",
      })
    ).data,
};
