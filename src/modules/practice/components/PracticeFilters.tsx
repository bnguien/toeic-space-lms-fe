import type { ReactNode } from "react";
import { DataToolbar } from "@/shared/components/ui";
import { practiceKinds, practiceStatuses } from "../api/practice-sets.api";
import {
  kindLabels,
  levelLabel,
  parts,
  partLabel,
  statusLabels,
  type FilterValues,
} from "../utils/practice";

/**
 * Practice-set filters on the shared toolbar: search, then Part, level, kind (and status for the
 * teacher's own sets) one click away. Picking a level means a "Theo cấp độ" set.
 */
export function PracticeFilters({
  value,
  onChange,
  management = false,
  trailing,
}: {
  value: FilterValues;
  onChange: (value: FilterValues) => void;
  management?: boolean;
  /** Right end of the toolbar (e.g. the result count). */
  trailing?: ReactNode;
}) {
  const change = (key: keyof FilterValues, next: string) =>
    onChange({
      ...value,
      [key]: next,
      ...(key === "kind" && next !== "Level" ? { level: "" } : {}),
      ...(key === "level" && next ? { kind: "Level" } : {}),
    });
  return (
    <DataToolbar
      inlineFilters
      search={value.search}
      onSearch={(next) => change("search", next)}
      placeholder="Tìm bộ luyện tập…"
      filters={[
        {
          key: "part",
          label: "TOEIC Part",
          value: value.part,
          options: [
            { value: "", label: "Mọi Part" },
            ...parts.map((part) => ({ value: part, label: partLabel(part) })),
          ],
        },
        {
          key: "level",
          label: "Cấp độ",
          value: value.level,
          options: [
            { value: "", label: "Mọi cấp độ" },
            ...[1, 2, 3, 4, 5].map((level) => ({ value: String(level), label: levelLabel(level) })),
          ],
        },
        {
          key: "kind",
          label: "Loại bộ",
          value: value.kind,
          options: [
            { value: "", label: "Mọi loại" },
            ...practiceKinds.map((kind) => ({ value: kind, label: kindLabels[kind] })),
          ],
        },
        ...(management
          ? [
              {
                key: "status",
                label: "Trạng thái",
                value: value.status,
                options: [
                  { value: "", label: "Mọi trạng thái" },
                  ...practiceStatuses.map((status) => ({
                    value: status,
                    label: statusLabels[status],
                  })),
                ],
              },
            ]
          : []),
      ]}
      onFilterChange={(key, next) => change(key as keyof FilterValues, next)}
      onClearFilters={() => onChange({ ...value, part: "", kind: "", level: "", status: "" })}
      trailing={trailing}
    />
  );
}
