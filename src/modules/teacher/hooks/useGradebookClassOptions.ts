import { useMemo } from "react";
import { ALL_CLASSES } from "../utils/allClassesGradebook";
import { useTeacherClasses } from "./useTeacherClasses";

/**
 * The teacher's classes for the gradebook class switch: "Tất cả lớp" first, then every class
 * (the gradebook pages and the schedule share this query).
 */
export function useGradebookClassOptions() {
  const query = useTeacherClasses(1, 100);
  const classes = useMemo(
    () =>
      (query.data?.items ?? []).map((item) => ({ id: item.id, code: item.code, name: item.name })),
    [query.data],
  );
  const options = useMemo(
    () => [
      { value: ALL_CLASSES, label: "Tất cả lớp" },
      ...classes.map((item) => ({ value: item.id, label: `${item.code} · ${item.name}` })),
    ],
    [classes],
  );
  return { classes, options, isPending: query.isPending };
}
