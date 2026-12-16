import { httpClient } from "@/services/http";
import type {
  GradebookDto,
  GradebookQueryParams,
  StudentProgressDto,
} from "../types/gradebook.types";

const base = "/classroom/api/v1/classes";

/** The gradebook endpoint clamps pageSize to this (GradebookQueryOptions.MaxPageSize). */
export const GRADEBOOK_MAX_PAGE_SIZE = 100;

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

  /**
   * Every row of a class gradebook, unfiltered and sorted by name: the first page at the
   * server's largest page size, then the remaining pages in parallel.
   */
  getFullGradebook: async (classId: string, signal?: AbortSignal): Promise<GradebookDto> => {
    const pageSize = GRADEBOOK_MAX_PAGE_SIZE;
    const first = await gradebookApi.getGradebook(classId, { page: 1, pageSize }, signal);
    const pages = Math.ceil(first.total / pageSize);
    if (pages <= 1) return first;
    const rest = await Promise.all(
      Array.from({ length: pages - 1 }, (_, index) =>
        gradebookApi.getGradebook(classId, { page: index + 2, pageSize }, signal),
      ),
    );
    const rows = [...first.rows, ...rest.flatMap((board) => board.rows)];
    return { ...first, rows, page: 1, pageSize: rows.length };
  },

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
