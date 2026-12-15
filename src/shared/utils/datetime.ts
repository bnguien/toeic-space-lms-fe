/**
 * The one date/time vocabulary of the teacher and student spaces (spec §4): 24 h times, weekdays
 * as T2…T7 / CN, day/month without the year, "Hôm nay" for today.
 *
 *   session   T4 16/12 · 18:30–20:00     (today: Hôm nay · 18:30–20:00)
 *   due       Hạn 21:00 · T6 18/12
 *   table     21:00 · T6 18/12
 *   heading   Thứ Tư, 16/12
 *
 * No app imports: the unit tests load this file directly under node.
 */

const WEEKDAYS_SHORT = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];
const WEEKDAYS_LONG = ["Chủ nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"];

const pad = (value: number) => String(value).padStart(2, "0");
const toDate = (value: Date | string) => (typeof value === "string" ? new Date(value) : value);

const sameDay = (left: Date, right: Date) =>
  left.getFullYear() === right.getFullYear() &&
  left.getMonth() === right.getMonth() &&
  left.getDate() === right.getDate();

/** 18:30 */
export const timeText = (value: Date | string) => {
  const date = toDate(value);
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
};

/** 16/12 (with the year when it is not the current one: 16/12/2025). */
export const dayMonthText = (value: Date | string, now = new Date()) => {
  const date = toDate(value);
  const base = `${pad(date.getDate())}/${pad(date.getMonth() + 1)}`;
  return date.getFullYear() === now.getFullYear() ? base : `${base}/${date.getFullYear()}`;
};

/** T4 · CN */
export const weekdayShort = (value: Date | string) => WEEKDAYS_SHORT[toDate(value).getDay()];

/** T4 16/12, or "Hôm nay". */
export const dayText = (value: Date | string, now = new Date()) => {
  const date = toDate(value);
  if (sameDay(date, now)) return "Hôm nay";
  const tomorrow = new Date(now);
  tomorrow.setDate(now.getDate() + 1);
  if (sameDay(date, tomorrow)) return "Ngày mai";
  return `${weekdayShort(date)} ${dayMonthText(date, now)}`;
};

/** Thứ Tư, 16/12 */
export const dayTitle = (value: Date | string, now = new Date()) => {
  const date = toDate(value);
  return `${WEEKDAYS_LONG[date.getDay()]}, ${dayMonthText(date, now)}`;
};

/** 21:00 · T6 18/12 (tables, lists). */
export const dateTimeText = (value: Date | string, now = new Date()) =>
  `${timeText(value)} · ${dayText(value, now)}`;

/** Hạn 21:00 · T6 18/12, or "Không hạn". */
export const dueText = (value: Date | string | null | undefined, now = new Date()) =>
  value ? `Hạn ${dateTimeText(value, now)}` : "Không hạn";

/** T4 16/12 · 18:30–20:00, or "Hôm nay · 18:30–20:00". */
export const sessionText = (start: Date | string, end: Date | string, now = new Date()) =>
  `${dayText(start, now)} · ${timeText(start)}–${timeText(end)}`;

/** True when the instant is already past. */
export const isPast = (value: Date | string | null | undefined, now = Date.now()) =>
  Boolean(value) && toDate(value as string).getTime() < now;
