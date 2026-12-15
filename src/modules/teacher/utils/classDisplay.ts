import { dateTimeText, dayText, timeText } from "@/shared/utils/datetime";

const weekday = new Intl.DateTimeFormat("vi-VN", { weekday: "long" });

export const weekdayText = (value: Date) =>
  weekday.format(value).replace(/^./, (c) => c.toUpperCase());

/** 21:00 · T6 18/12 (the shared table format). */
export const shortDateTime = (value: string) => dateTimeText(value);

/** "Hôm nay · 18:30" (flagged as today) or "Buổi tới: T6 18/12 · 18:30". */
export function nextSessionText(at: string | null, now = new Date()) {
  if (!at) return { text: "Chưa có buổi tới", today: false };
  const day = dayText(at, now);
  if (day === "Hôm nay") return { text: `Hôm nay dạy · ${timeText(at)}`, today: true };
  return { text: `Buổi tới: ${day} · ${timeText(at)}`, today: false };
}
