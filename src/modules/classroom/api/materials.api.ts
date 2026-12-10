import { httpClient } from "@/services/http";

export type ClassroomMaterial = {
  id: string;
  classId: string;
  classSessionId: string | null;
  title: string;
  description: string | null;
  kind: "File" | "Link";
  fileName: string | null;
  contentType: string | null;
  sizeBytes: number | null;
  externalUrl: string | null;
  status: "Draft" | "Published";
  createdAt: string;
  updatedAt: string;
  accessUrl: string | null;
};

type MaterialInput = Omit<
  ClassroomMaterial,
  "id" | "classId" | "createdAt" | "updatedAt" | "accessUrl"
> & {
  objectKey: string | null;
};

const base = (classId: string) => `/classroom/api/v1/classes/${classId}/materials`;

export const materialsApi = {
  list: async (classId: string, signal?: AbortSignal) =>
    (await httpClient.get<ClassroomMaterial[]>(base(classId), { signal })).data,
  get: async (classId: string, id: string, signal?: AbortSignal) =>
    (await httpClient.get<ClassroomMaterial>(`${base(classId)}/${id}`, { signal })).data,
  downloadUrl: async (classId: string, id: string) =>
    (await httpClient.get<{ downloadUrl: string }>(`${base(classId)}/${id}/download-url`)).data,
  upload: async (classId: string, file: File) => {
    const body = new FormData();
    body.append("file", file);
    return (
      await httpClient.post<{
        objectKey: string;
        fileName: string;
        contentType: string;
        sizeBytes: number;
      }>(`${base(classId)}/uploads`, body, { headers: { "Content-Type": undefined } })
    ).data;
  },
  create: async (classId: string, input: MaterialInput) =>
    (await httpClient.post<ClassroomMaterial>(base(classId), input)).data,
  update: async (classId: string, id: string, input: MaterialInput) =>
    (await httpClient.put<ClassroomMaterial>(`${base(classId)}/${id}`, input)).data,
  setStatus: async (classId: string, id: string, status: "Draft" | "Published") =>
    (await httpClient.patch<ClassroomMaterial>(`${base(classId)}/${id}/status`, { status })).data,
  edit: async (
    classId: string,
    id: string,
    input: {
      title: string;
      description: string | null;
      classSessionId: string | null;
      kind: "File" | "Link";
      objectKey: string | null;
      fileName: string | null;
      contentType: string | null;
      sizeBytes: number | null;
      externalUrl: string | null;
      status: "Draft" | "Published";
    },
  ) => (await httpClient.patch<ClassroomMaterial>(`${base(classId)}/${id}`, input)).data,
  remove: async (classId: string, id: string) => httpClient.delete(`${base(classId)}/${id}`),
};

export type { MaterialInput };
