import {
  MediaCardGrid,
  MediaCardItem,
  Pagination,
  Skeleton,
  type PaginationProps,
} from "@/shared/components/ui";
import type { Exam } from "../../types/exam-bank.types";
import { ExamLibraryItem } from "./ExamLibraryItem";
import bank from "./bank.module.css";

/** The exam cards + pagination of an exam bank list (admin and teacher). */
export function ExamLibraryGrid({
  exams,
  fetching,
  pagination,
  onOpen,
}: {
  exams: Exam[] | undefined;
  fetching?: boolean;
  pagination?: PaginationProps;
  onOpen: (exam: Exam) => void;
}) {
  return (
    <div aria-busy={fetching}>
      <MediaCardGrid label="Đề thi">
        {exams?.map((exam, index) => (
          <MediaCardItem key={exam.id}>
            <ExamLibraryItem exam={exam} index={index} onOpen={onOpen} />
          </MediaCardItem>
        )) ??
          Array.from({ length: 4 }, (_, index) => (
            <MediaCardItem key={index}>
              <Skeleton shape="block" width="100%" height={248} />
            </MediaCardItem>
          ))}
      </MediaCardGrid>
      {pagination && (
        <div className={bank.cardsPagination}>
          <Pagination {...pagination} />
        </div>
      )}
    </div>
  );
}
