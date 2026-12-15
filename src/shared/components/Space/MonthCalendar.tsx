import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button, IconButton } from "../ui/Button/Button";
import { dayKey } from "./space";
import styles from "./Space.module.css";

const WEEKDAYS = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];
const MAX_CHIPS = 3;

export interface CalendarItem {
  id: string;
  startAt: string;
  label: string;
  status: "Scheduled" | "Completed" | "Cancelled";
}

const time = new Intl.DateTimeFormat("vi-VN", { hour: "2-digit", minute: "2-digit" });
const monthTitle = new Intl.DateTimeFormat("vi-VN", { month: "long", year: "numeric" });

/** Month grid (Monday first) with session chips; the selected day and item are highlighted. */
export function MonthCalendar({
  month,
  items,
  selectedDay,
  selectedItem,
  onMonth,
  onPickDay,
  onPickItem,
}: {
  month: Date;
  items: CalendarItem[];
  selectedDay: string | null;
  selectedItem: string | null;
  onMonth: (month: Date) => void;
  onPickDay: (day: string) => void;
  onPickItem: (id: string, day: string) => void;
}) {
  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const start = new Date(first);
  start.setDate(1 - ((first.getDay() + 6) % 7));
  const today = dayKey(new Date());
  const byDay = new Map<string, CalendarItem[]>();
  for (const item of items) {
    const key = dayKey(new Date(item.startAt));
    byDay.set(key, [...(byDay.get(key) ?? []), item]);
  }
  const days = Array.from({ length: 42 }, (_, index) => {
    const date = new Date(start);
    date.setDate(start.getDate() + index);
    return date;
  });
  const shift = (delta: number) =>
    onMonth(new Date(month.getFullYear(), month.getMonth() + delta, 1));

  return (
    <div className={styles.calendar}>
      <div className={styles.calHead}>
        <h2>{monthTitle.format(month).replace(/^./, (c) => c.toUpperCase())}</h2>
        <div className={styles.calNav}>
          <IconButton variant="secondary" size="sm" label="Tháng trước" onClick={() => shift(-1)}>
            <ChevronLeft size={16} />
          </IconButton>
          <Button
            size="sm"
            onClick={() => {
              onMonth(new Date());
              onPickDay(today);
            }}
          >
            Hôm nay
          </Button>
          <IconButton variant="secondary" size="sm" label="Tháng sau" onClick={() => shift(1)}>
            <ChevronRight size={16} />
          </IconButton>
        </div>
      </div>
      <div className={styles.calGrid} role="grid" aria-label="Lịch tháng">
        {WEEKDAYS.map((name, index) => (
          <span
            key={name}
            className={styles.weekday}
            role="columnheader"
            data-weekend={index > 4 || undefined}
          >
            {name}
          </span>
        ))}
        {days.map((date) => {
          const key = dayKey(date);
          const list = byDay.get(key) ?? [];
          return (
            // A div with role button: the chips inside are buttons too.
            <div
              key={key}
              role="button"
              tabIndex={0}
              className={styles.day}
              aria-pressed={selectedDay === key}
              aria-label={`Ngày ${date.getDate()}/${date.getMonth() + 1}, ${list.length} buổi`}
              data-out={date.getMonth() !== month.getMonth() || undefined}
              data-today={key === today || undefined}
              onClick={() => onPickDay(key)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  onPickDay(key);
                }
              }}
            >
              <span className={styles.dayNum}>{date.getDate()}</span>
              {list.slice(0, MAX_CHIPS).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={styles.chip}
                  data-status={item.status}
                  data-picked={selectedItem === item.id || undefined}
                  title={`${time.format(new Date(item.startAt))} · ${item.label}`}
                  onClick={(event) => {
                    event.stopPropagation();
                    onPickItem(item.id, key);
                  }}
                >
                  <b>{time.format(new Date(item.startAt))}</b>
                  <span>{item.label}</span>
                </button>
              ))}
              {list.length > MAX_CHIPS && (
                <span className={styles.more}>+{list.length - MAX_CHIPS} buổi</span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
