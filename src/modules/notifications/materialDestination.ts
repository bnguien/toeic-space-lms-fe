import { isAxiosError } from "axios";
import type { Notice } from "./inbox";

export function isMaterialNotice(type: string) {
  return type === "ClassroomMaterialAdded" || type === "ClassroomMaterialPublished";
}

export async function materialDestination(item: Notice, role: string, signal?: AbortSignal) {
  const student = role === "User";
  if (!student && role !== "Teacher") return null;
  const root = student ? "/my-classes?tab=materials" : "/teacher/classes";
  const materialId = item.relatedEntityId;
  if (!materialId || !/^[\w-]+$/.test(materialId)) return root;

  // Current events carry a material ID. Resolve it only within classes available to the recipient.
  const classIds: string[] = [];
  const requestSignal = signal ?? new AbortController().signal;
  if (student) {
    const { studentClassesApi } = await import("@/modules/student");
    for (let page = 1; ; page++) {
      const result = await studentClassesApi.list({ page, pageSize: 50 }, requestSignal);
      classIds.push(...result.items.map(({ id }) => id));
      if (!result.items.length || classIds.length >= result.totalCount) break;
    }
  } else {
    const { teacherSpaceApi } = await import("@/modules/teacher");
    classIds.push(
      ...(await teacherSpaceApi.classSummaries(requestSignal)).map(({ classId }) => classId),
    );
  }
  const { materialsApi } = await import("@/modules/classroom");
  for (const classId of new Set(classIds)) {
    try {
      await materialsApi.get(classId, materialId, requestSignal);
      return student
        ? `/my-classes/${classId}?tab=materials`
        : `/teacher/classes?class=${classId}&view=materials`;
    } catch (cause) {
      if (!isAxiosError(cause) || ![403, 404].includes(cause.response?.status ?? 0)) throw cause;
    }
  }
  return root;
}
