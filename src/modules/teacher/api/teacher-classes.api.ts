import { httpClient } from "@/services/http";
import { repairVietnameseText } from "@/shared/utils/text";
import type {
  TeacherClassDetail,
  TeacherClassPage,
  TeacherClassStudentPage,
} from "../types/teacher.types";

const base = "/classroom/api/v1/classes";

export const teacherClassesApi = {
  list: async (page: number, pageSize: number, signal: AbortSignal) =>
    repairClassPage(
      (
        await httpClient.get<TeacherClassPage>(`${base}/me`, {
          params: { page, pageSize },
          signal,
        })
      ).data,
    ),
  detail: async (id: string, signal: AbortSignal) =>
    repairClassDetail((await httpClient.get<TeacherClassDetail>(`${base}/${id}`, { signal })).data),
  /** Name and description; the class's teacher may change only these. */
  updateInfo: async (id: string, input: { name: string; description: string | null }) =>
    repairClassDetail(
      (await httpClient.patch<TeacherClassDetail>(`${base}/${id}/info`, input)).data,
    ),
  pause: async (id: string) =>
    (await httpClient.post<TeacherClassDetail>(`${base}/${id}/pause`)).data,
  resume: async (id: string) =>
    (await httpClient.post<TeacherClassDetail>(`${base}/${id}/resume`)).data,
  students: async (id: string, page: number, pageSize: number, signal: AbortSignal) =>
    (
      await httpClient.get<TeacherClassStudentPage>(`${base}/${id}/students`, {
        params: { page, pageSize },
        signal,
      })
    ).data,
};

const repairClassDetail = (detail: TeacherClassDetail): TeacherClassDetail => ({
  ...detail,
  class: {
    ...detail.class,
    code: repairVietnameseText(detail.class.code),
    name: repairVietnameseText(detail.class.name),
    description: detail.class.description ? repairVietnameseText(detail.class.description) : null,
  },
});

const repairClassPage = (page: TeacherClassPage): TeacherClassPage => ({
  ...page,
  items: page.items.map((item) => ({
    ...item,
    code: repairVietnameseText(item.code),
    name: repairVietnameseText(item.name),
    description: item.description ? repairVietnameseText(item.description) : null,
  })),
});
