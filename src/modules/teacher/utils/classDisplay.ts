import { dayKey } from "@/shared/components/Space";

const weekday = new Intl.DateTimeFormat("vi-VN", { weekday: "long" });
const date = new Intl.DateTimeFormat("vi-VN", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});
const short = new Intl.DateTimeFormat("vi-VN", {
  day: "2-digit",
  month: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});

/** 18h, 18h30 */
export const hourText = (value: Date) =>
  `${value.getHours()}h${value.getMinutes() ? String(value.getMinutes()).padStart(2, "0") : ""}`;

export const weekdayText = (value: Date) =>
  weekday.format(value).replace(/^./, (c) => c.toUpperCase());

export const shortDateTime = (value: string) => short.format(new Date(value));

/** "Hôm nay dạy lúc 18h" (alert) or "Buổi tới: Thứ Tư, 03/12/2026, 18h". */
export function nextSessionText(at: string | null, now = new Date()) {
  if (!at) return { text: "Chưa có buổi tới", today: false };
  const value = new Date(at);
  if (dayKey(value) === dayKey(now))
    return { text: `Hôm nay dạy lúc ${hourText(value)}`, today: true };
  return {
    text: `Buổi tới: ${weekdayText(value)}, ${date.format(value)}, ${hourText(value)}`,
    today: false,
  };
}
