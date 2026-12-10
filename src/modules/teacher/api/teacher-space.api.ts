import { isAxiosError } from "axios";
import { httpClient } from "@/services/http";
import type { ClassAssignment } from "@/modules/assignments";
import type {
  Gradebook,
  GradebookCell,
  GradebookRow,
  TeacherClassSummary,
  TeachingStats,
} from "../types/teacher-space.types";
import type { TeacherClassStudent } from "../types/teacher.types";

const teachers = "/classroom/api/v1/teachers/me";
const classes = "/classroom/api/v1/classes";

export const teacherSpaceApi = {
  stats: async (query: { classId?: string; from?: string; to?: string }, signal?: AbortSignal) =>
    (await httpClient.get<TeachingStats>(`${teachers}/teaching-stats`, { params: query, signal }))
      .data,
  /** Test series of the question bank (ETS 2024, …) with their test counts. */
  testCategories: async (signal?: AbortSignal) =>
    (
      await httpClient.get<{ category: string; testCount: number; years: number[] }[]>(
        "/assessment/api/v1/tests/categories",
        { signal },
      )
    ).data,
  classSummaries: async (signal?: AbortSignal) =>
    (await httpClient.get<TeacherClassSummary[]>(`${teachers}/class-summaries`, { signal })).data,
  /**
   * The gradebook ships in another branch. Until it is deployed (404) the same shape is generated
   * from the real roster and assignments so the workspace can be designed and tested end to end.
   */
  gradebook: async (
    classId: string,
    fallback: () => Promise<{ students: TeacherClassStudent[]; assignments: ClassAssignment[] }>,
    signal?: AbortSignal,
  ): Promise<Gradebook> => {
    try {
      return (
        await httpClient.get<Gradebook>(`${classes}/${classId}/gradebook`, {
          params: { page: 1, pageSize: 100 },
          signal,
        })
      ).data;
    } catch (error) {
      if (!isAxiosError(error) || error.response?.status !== 404) throw error;
      const { students, assignments } = await fallback();
      return sampleGradebook(students, assignments, Date.now());
    }
  },
};

// Same input always gives the same figures, so the sample does not jump between renders.
const hash = (text: string) => {
  let value = 2166136261;
  for (let index = 0; index < text.length; index += 1)
    value = Math.imul(value ^ text.charCodeAt(index), 16777619);
  return (value >>> 0) / 4294967295;
};

export function sampleGradebook(
  students: TeacherClassStudent[],
  assignments: ClassAssignment[],
  now: number,
): Gradebook {
  const given = assignments.filter(
    (item) => item.status === "Published" && Date.parse(item.availableFrom) <= now,
  );
  const rows = students.map<GradebookRow>((student) => {
    const cells = given.map<GradebookCell>((item) => {
      const roll = hash(`${student.studentId}:${item.id}`);
      const due = item.dueAt ? Date.parse(item.dueAt) : null;
      const total = item.questionCount || 30;
      if (roll < 0.68) {
        const scorePercent = Math.round(45 + hash(`${item.id}:${student.studentId}`) * 50);
        const late = due !== null && roll > 0.6;
        return {
          assignmentId: item.id,
          status: late ? "Late" : "Completed",
          scorePercent,
          correct: Math.round((total * scorePercent) / 100),
          total,
          submittedAt: new Date(
            late && due ? due + 3_600_000 : Date.parse(item.availableFrom) + 86_400_000,
          ).toISOString(),
        };
      }
      return {
        assignmentId: item.id,
        status: due !== null && due < now ? "Overdue" : "NotStarted",
        scorePercent: null,
        correct: null,
        total: null,
        submittedAt: null,
      };
    });
    const done = cells.filter((cell) => cell.scorePercent !== null);
    return {
      studentId: student.studentId,
      name: student.studentName?.trim() || "Chưa có tên",
      email: student.studentEmail ?? "",
      assigned: cells.length,
      completed: done.length,
      overdue: cells.filter((cell) => cell.status === "Overdue").length,
      completionRate: cells.length ? (done.length * 100) / cells.length : 0,
      averagePercent: average(done.map((cell) => cell.scorePercent!)),
      attendanceRate: Math.round(70 + hash(student.studentId) * 30),
      cells,
    };
  });
  const cells = rows.flatMap((row) => row.cells);
  const scored = cells.filter((cell) => cell.scorePercent !== null);
  return {
    summary: {
      studentCount: rows.length,
      assignmentCount: given.length,
      averagePercent: average(scored.map((cell) => cell.scorePercent!)),
      completionRate: cells.length ? (scored.length * 100) / cells.length : 0,
      overdueCount: cells.filter((cell) => cell.status === "Overdue").length,
      attendanceRate: average(rows.map((row) => row.attendanceRate ?? 0)),
    },
    assignments: given.map((item) => {
      const own = rows.map((row) => row.cells.find((cell) => cell.assignmentId === item.id)!);
      return {
        id: item.id,
        title: item.title,
        dueAt: item.dueAt,
        completedCount: own.filter((cell) => cell.scorePercent !== null).length,
        overdueCount: own.filter((cell) => cell.status === "Overdue").length,
        averagePercent: average(
          own.filter((cell) => cell.scorePercent !== null).map((cell) => cell.scorePercent!),
        ),
      };
    }),
    rows,
    isSample: true,
  };
}

function average(values: number[]) {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
}
