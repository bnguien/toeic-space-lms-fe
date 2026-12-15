import { dateTimeText, dueText } from "@/shared/utils/datetime";

/** 21:00 · T6 18/12 (shared date/time vocabulary, spec §4). */
export const formatDateTime = (value: string) => dateTimeText(value);

/** Hạn 21:00 · T6 18/12, or "Không hạn". */
export const formatDueAt = (dueAt: string | null) => dueText(dueAt);
