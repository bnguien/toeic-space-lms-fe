import { Pagination, type PaginationProps } from "../ui/Pagination";
import uiStyles from "../ui/ui.module.css";
import type { Exam } from "../../types/exam-bank.types";
import bank from "./bank.module.css";
import library from "./ExamLibrary.module.css";
import { ExamLibraryItem } from "./ExamLibraryItem";

/** The exam library cards + pagination of the exam bank list, for pages outside the admin shell. */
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
    <div className={library.library}>
      <div className={library.results} aria-busy={fetching}>
        {exams?.map((exam) => <ExamLibraryItem key={exam.id} exam={exam} onOpen={onOpen} />) ??
          Array.from({ length: 4 }, (_, index) => (
            <span
              key={index}
              className={uiStyles.skeleton}
              style={{ width: "100%", height: 260 }}
            />
          ))}
      </div>
      {pagination && (
        <div className={`${uiStyles.tableCard} ${bank.cardsPagination}`}>
          <Pagination {...pagination} />
        </div>
      )}
    </div>
  );
}
