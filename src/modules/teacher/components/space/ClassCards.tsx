import { useMemo } from "react";
import {
  CalendarDays,
  GraduationCap,
  MoreVertical,
  Pause,
  Pencil,
  Play,
  Plus,
  UserPlus,
} from "lucide-react";
import {
  MediaCard,
  MediaCardGrid,
  MediaCardItem,
  Menu,
  cardArt,
  type MenuItem,
} from "@/shared/components/ui";
import type { WeekWork } from "../../hooks/useTeacherSpace";
import type { TeacherClassSummary } from "../../types/teacher-space.types";
import { nextSessionText } from "../../utils/classDisplay";

/** Classes teaching soonest first (today's on top), classes without a next session after, paused last. */
const byNextSession = (a: TeacherClassSummary, b: TeacherClassSummary) => {
  const paused = Number(a.status === "Paused") - Number(b.status === "Paused");
  if (paused) return paused;
  const at = (item: TeacherClassSummary) =>
    item.nextSessionAt ? Date.parse(item.nextSessionAt) : Number.POSITIVE_INFINITY;
  return at(a) - at(b) || a.name.localeCompare(b.name, "vi");
};

/** Class cards: the shared MediaCard (same size as the bank's cards), class art, workload chips. */
export function ClassCards({
  classes,
  weekWork,
  onOpen,
  onAssign,
  onEdit,
  onTogglePause,
}: {
  classes: TeacherClassSummary[];
  weekWork: Map<string, WeekWork>;
  onOpen: (item: TeacherClassSummary) => void;
  /** Opens the class with the "Giao bài" form. */
  onAssign: (item: TeacherClassSummary) => void;
  onEdit: (item: TeacherClassSummary) => void;
  onTogglePause: (item: TeacherClassSummary) => void;
}) {
  const sorted = useMemo(() => [...classes].sort(byNextSession), [classes]);
  return (
    <MediaCardGrid label="Lớp học">
      {sorted.map((item, index) => {
        const work = weekWork.get(item.classId);
        const next = nextSessionText(item.nextSessionAt);
        const paused = item.status === "Paused";
        const canAssign = item.status === "Active" || item.status === "Draft";
        const items: MenuItem[] = [
          ...(canAssign
            ? [{ label: "Giao bài", icon: <Plus size={15} />, onSelect: () => onAssign(item) }]
            : []),
          { label: "Chỉnh sửa", icon: <Pencil size={15} />, onSelect: () => onEdit(item) },
          ...(item.status === "Active" || paused
            ? [
                {
                  label: paused ? "Hoạt động lại" : "Tạm ngưng hoạt động",
                  icon: paused ? <Play size={15} /> : <Pause size={15} />,
                  onSelect: () => onTogglePause(item),
                },
              ]
            : []),
          // Adding students (by email or a new account) comes later.
          {
            label: "Thêm học viên",
            icon: <UserPlus size={15} />,
            disabled: true,
            onSelect: () => {},
          },
        ];
        return (
          <MediaCardItem key={item.classId}>
            <MediaCard
              title={item.name}
              subtitle={paused ? `Tạm ngưng · ${item.code}` : item.code}
              art={cardArt("class", index)}
              icon={<GraduationCap />}
              muted={paused}
              onOpen={() => onOpen(item)}
              corner={
                <Menu
                  portal
                  label={`Thao tác lớp ${item.name}`}
                  items={items}
                  icon={<MoreVertical size={16} />}
                  variant="secondary"
                  size="sm"
                />
              }
              chips={[
                <>
                  <b>{item.studentCount}</b> học viên
                </>,
                <>
                  <b>{work?.count ?? "–"}</b> bài tuần này
                  {work && work.count > 0 && !work.allDone ? " · chưa xong" : ""}
                </>,
                <>
                  <b>
                    {item.sessionsTaught}/{item.sessionsPlanned}
                  </b>{" "}
                  buổi đã dạy
                </>,
              ]}
              footer={
                <span data-tone={next.today ? "today" : undefined}>
                  <CalendarDays size={15} aria-hidden="true" /> {next.text}
                </span>
              }
              action="Mở lớp"
            />
          </MediaCardItem>
        );
      })}
    </MediaCardGrid>
  );
}
