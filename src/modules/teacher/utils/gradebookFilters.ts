import type { FilterField } from "@/shared/components/ui";
import type { SelectOption } from "@/shared/components/Select";
import type { GradebookFilter, GradebookSort, GradebookSortDir } from "../types/gradebook.types";

export interface GradebookListState {
  filter: GradebookFilter;
  sort: GradebookSort;
  dir: GradebookSortDir;
}

export const DEFAULT_LIST_STATE: GradebookListState = { filter: "all", sort: "name", dir: "asc" };

// In the toolbar the default of each field is "" (no chip, not counted as a filter in use).
const filterOptions: SelectOption[] = [
  { value: "", label: "Tất cả học viên" },
  { value: "overdue", label: "Có bài quá hạn" },
  { value: "incomplete", label: "Chưa hoàn thành hết" },
  { value: "lowAttendance", label: "Chuyên cần dưới 80%" },
];

const sortOptions: SelectOption[] = [
  { value: "", label: "Tên học viên" },
  { value: "average", label: "Điểm trung bình" },
  { value: "completion", label: "Tỷ lệ hoàn thành" },
  { value: "attendance", label: "Chuyên cần" },
  { value: "overdue", label: "Số bài quá hạn" },
];

const dirOptions: SelectOption[] = [
  { value: "", label: "Tăng dần" },
  { value: "desc", label: "Giảm dần" },
];

/**
 * The "Bộ lọc" fields of both gradebook views: Lớp (a scope, when classes are offered), Học viên,
 * Sắp xếp and Thứ tự.
 */
export function gradebookFilterFields(
  state: GradebookListState,
  classField?: { value: string; options: SelectOption[] },
): FilterField[] {
  return [
    ...(classField
      ? [{ key: "class", label: "Lớp", scope: true, ...classField } satisfies FilterField]
      : []),
    {
      key: "filter",
      label: "Học viên",
      value: state.filter === "all" ? "" : state.filter,
      options: filterOptions,
    },
    {
      key: "sort",
      label: "Sắp xếp",
      value: state.sort === "name" ? "" : state.sort,
      options: sortOptions,
    },
    {
      key: "dir",
      label: "Thứ tự",
      value: state.dir === "asc" ? "" : state.dir,
      options: dirOptions,
    },
  ];
}

/** The list state after a change in one of the fields above ("class" is handled by the caller). */
export function nextListState(
  state: GradebookListState,
  key: string,
  value: string,
): GradebookListState {
  if (key === "filter") return { ...state, filter: (value || "all") as GradebookFilter };
  if (key === "sort") return { ...state, sort: (value || "name") as GradebookSort };
  if (key === "dir") return { ...state, dir: (value || "asc") as GradebookSortDir };
  return state;
}
