import { Badge, MediaCard, cardArt } from "@/shared/components/ui";
import { IconExams } from "@/shared/components/icons";
import type { Exam } from "../../types/exam-bank.types";
import { STATUS_LABELS } from "./bank.constants";

/**
 * Exam card: the shared MediaCard with the clay study art. A plain click opens the summary
 * (drawer or exam view); modified clicks keep the link, so an exam still opens in a new tab.
 */
export function ExamLibraryItem({
  exam,
  index = 0,
  onOpen,
}: {
  exam: Exam;
  /** Position in the grid: alternates the two art tones. */
  index?: number;
  onOpen: (exam: Exam) => void;
}) {
  return (
    <MediaCard
      title={exam.title}
      art={cardArt("exam", index)}
      icon={<IconExams size={18} />}
      corner={
        <Badge tone={exam.status === "Active" ? "green" : "neutral"} dot>
          {STATUS_LABELS[exam.status] ?? exam.status}
        </Badge>
      }
      chips={[
        <>
          <b>{exam.durationMinutes}</b> phút
        </>,
        <>
          <b>{exam.totalQuestions}</b> câu
        </>,
        <>
          LC <b>{exam.totalListeningQuestions}</b>· RC <b>{exam.totalReadingQuestions}</b>
        </>,
      ]}
      action="Xem chi tiết"
      to={`/admin/exams/list/${encodeURIComponent(exam.id)}/part-1`}
      onOpen={() => onOpen(exam)}
    />
  );
}
