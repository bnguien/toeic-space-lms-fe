import { httpClient } from "@/services/http";
import type { StudentProgressDto } from "@/modules/teacher";

export const studentResultsApi = {
  getClassResults: async (
    classId: string,
    signal?: AbortSignal,
  ): Promise<StudentProgressDto> =>
    (
      await httpClient.get<StudentProgressDto>(
        `/classroom/api/v1/students/me/classes/${classId}/results`,
        { signal },
      )
    ).data,
};

