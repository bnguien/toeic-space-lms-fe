import { BookOpen, CalendarDays, MoreVertical, Pause, Pencil, Play, UserPlus } from "lucide-react";
import { Menu, type MenuItem } from "@/shared/components/ui";
import { spaceStyles as styles } from "@/shared/components/Space";
import type { WeekWork } from "../../hooks/useTeacherSpace";
import type { TeacherClassSummary } from "../../types/teacher-space.types";
import { nextSessionText } from "../../utils/classDisplay";

/** Class tiles with weekly workload, upcoming sessions, and management actions. */
export function ClassCards({
  classes,
  weekWork,
  onOpen,
  onEdit,
  onTogglePause,
}: {
  classes: TeacherClassSummary[];
  weekWork: Map<string, WeekWork>;
  onOpen: (item: TeacherClassSummary) => void;
  onEdit: (item: TeacherClassSummary) => void;
  onTogglePause: (item: TeacherClassSummary) => void;
}) {
  return (
    <ul className={styles.classRows}>
      {classes.map((item) => {
        const work = weekWork.get(item.classId);
        const next = nextSessionText(item.nextSessionAt);
        const paused = item.status === "Paused";
        const items: MenuItem[] = [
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
          <li key={item.classId} className={styles.classRow} data-paused={paused || undefined}>
            <button type="button" className={styles.classMain} onClick={() => onOpen(item)}>
              <span className={styles.classCardHeading}>
                <span className={styles.classCardIcon} aria-hidden="true">
                  <BookOpen size={24} />
                </span>
                <span className={styles.className}>
                  <strong>{item.name}</strong>
                  <small>{paused ? "Tạm ngưng" : item.code}</small>
                </span>
              </span>
              <span className={styles.classFact}>
                <b>{item.studentCount}</b> học viên
              </span>
              <span
                className={styles.classFact}
                data-tone={work && work.count > 0 ? (work.allDone ? "done" : "due") : undefined}
              >
                <b>{work?.count ?? "–"}</b> bài tập tuần này
              </span>
              <span className={styles.classNext} data-today={next.today || undefined}>
                <CalendarDays size={15} aria-hidden="true" />
                {next.text}
              </span>
            </button>
            <Menu
              portal
              className={styles.classCardMenu}
              label={`Thao tác lớp ${item.name}`}
              items={items}
              icon={<MoreVertical size={16} />}
              variant="outline"
            />
          </li>
        );
      })}
    </ul>
  );
}
