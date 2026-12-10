const dateTime = new Intl.DateTimeFormat("vi-VN", {
  day: "2-digit",
  month: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});

export const formatDateTime = (value: string) => dateTime.format(new Date(value));

export const formatDueAt = (dueAt: string | null) =>
  dueAt ? `Hạn ${formatDateTime(dueAt)}` : "Không giới hạn";
