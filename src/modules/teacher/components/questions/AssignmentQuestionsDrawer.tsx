import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Check, ChevronDown, Eye, EyeOff } from "lucide-react";
import emptyImage from "@/assets/mascot/oy2-empty.png";
import errorImage from "@/assets/mascot/oy2-error.png";
import { useClassAssignments, type ClassAssignment } from "@/modules/assignments";
import { httpClient } from "@/services/http";
import { RichText, toPlainText } from "@/shared/components/RichText";
import { QuestionMedia } from "@/shared/components/QuestionContent";
import { Badge, Button, EmptyState, ErrorState, Sheet, Skeleton } from "@/shared/components/ui";
import {
  assignmentQuestionKeys,
  contentSummary,
  readQuestionContent,
  type ReviewQuestion,
} from "../../utils/assignmentQuestions";
import styles from "./AssignmentQuestions.module.css";

const ASSESSMENT = "/assessment/api/v1";
const EXCERPT = 240;

/** What "Xem câu hỏi" opens: an assignment of a class, or a practice set / mock test an approval already names. */
export type QuestionSource =
  | { kind: "assignment"; classId: string; assignmentId: string; title?: string }
  | { kind: "practiceSet" | "test"; id: string; title?: string };

/** Where the questions of an assignment live: its practice set, or its test (with the answer key, as a teacher). */
function contentUrl(assignment: Pick<ClassAssignment, "kind" | "sourceId">): string | null {
  if (!assignment.sourceId) return null;
  const id = encodeURIComponent(assignment.sourceId);
  if (assignment.kind === "PracticeSet") return `${ASSESSMENT}/practice-sets/${id}/content`;
  if (assignment.kind === "Test") return `${ASSESSMENT}/tests/${id}/full?includeAnswers=true`;
  return null;
}

function Passage({ question }: { question: ReviewQuestion }) {
  const [open, setOpen] = useState(false);
  const passage = question.passage;
  if (!passage) return null;
  const plain = toPlainText(passage.content);
  const long = plain.length > EXCERPT;
  return (
    <div className={styles.passage}>
      {passage.title && <strong className={styles.passageTitle}>{passage.title}</strong>}
      <QuestionMedia
        image={passage.imageUrl}
        audio={passage.audioUrl}
        imageClassName={styles.image}
        imageAlt="Hình ảnh của đoạn"
      />
      {plain &&
        (open || !long ? (
          <RichText value={passage.content} className={styles.passageText} />
        ) : (
          <p className={styles.passageText}>{`${plain.slice(0, EXCERPT).trimEnd()}…`}</p>
        ))}
      {long && (
        <button
          type="button"
          className={styles.more}
          aria-expanded={open}
          onClick={() => setOpen((value) => !value)}
        >
          <ChevronDown size={14} aria-hidden="true" data-open={open || undefined} />
          {open ? "Thu gọn đoạn" : "Xem cả đoạn"}
        </button>
      )}
    </div>
  );
}

function QuestionCard({ question, answers }: { question: ReviewQuestion; answers: boolean }) {
  return (
    <li className={styles.question}>
      {question.firstOfPassage && <Passage question={question} />}
      <div className={styles.questionHead}>
        <span className={styles.number}>Câu {question.number}</span>
        {question.part > 0 && <Badge tone="blue">Part {question.part}</Badge>}
      </div>
      <QuestionMedia
        image={question.imageUrl}
        audio={question.audioUrl}
        shown={[question.passage?.imageUrl ?? "", question.passage?.audioUrl ?? ""]}
        imageClassName={styles.image}
      />
      {question.text.trim() && (
        <RichText value={question.text} dashBlanks className={styles.stem} lang="en" />
      )}
      <ol className={styles.options} aria-label="Các lựa chọn">
        {question.options.map((option) => {
          const correct = answers && question.correct === option.key;
          return (
            <li key={option.key} data-correct={correct || undefined}>
              <span className={styles.optionKey}>{option.key}</span>
              <span className={styles.optionText} lang="en">
                {option.text.trim() ? <RichText value={option.text} inline /> : "—"}
              </span>
              {correct && (
                <Badge tone="green" icon={<Check size={12} aria-hidden="true" />}>
                  Đáp án
                </Badge>
              )}
            </li>
          );
        })}
      </ol>
      {answers && question.explanation.trim() && (
        <details className={styles.explanation}>
          <summary>Giải thích</summary>
          <RichText value={question.explanation} />
        </details>
      )}
    </li>
  );
}

/**
 * "Xem câu hỏi": the actual questions an assignment gave (number, part, passage excerpt, options, answer marked).
 * Reached from the assistant's quick links and from Lớp học › Bài tập. Reads Assessment as the teacher.
 */
export function AssignmentQuestionsDrawer({
  source,
  onClose,
}: {
  source: QuestionSource;
  onClose: () => void;
}) {
  const [answers, setAnswers] = useState(true);
  const byAssignment = source.kind === "assignment";
  const assignments = useClassAssignments(byAssignment ? source.classId : "");
  const assignment = byAssignment
    ? assignments.data?.find((item) => item.id === source.assignmentId)
    : ({
        kind: source.kind === "test" ? "Test" : "PracticeSet",
        sourceId: source.id,
        title: source.title,
      } as const);
  const url = assignment ? contentUrl(assignment) : null;
  const title = source.title;
  const content = useQuery({
    queryKey: assignmentQuestionKeys.content(assignment?.kind ?? "", assignment?.sourceId ?? ""),
    enabled: Boolean(url),
    staleTime: 5 * 60_000,
    queryFn: async ({ signal }) =>
      readQuestionContent((await httpClient.get(url!, { signal })).data),
  });
  const questions = content.data?.questions ?? [];
  const missing = byAssignment && assignments.isSuccess && !assignment;
  const instructions = assignment && "instructions" in assignment ? assignment.instructions : null;

  let body;
  if ((byAssignment && assignments.isPending) || (url && content.isPending)) {
    body = (
      <div className={styles.skeleton} aria-label="Đang tải câu hỏi">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} shape="block" height={120} />
        ))}
      </div>
    );
  } else if ((byAssignment && assignments.isError) || content.isError) {
    body = (
      <ErrorState
        size="sm"
        image={errorImage}
        title="Không tải được câu hỏi của bài này."
        onRetry={() => void (assignments.isError ? assignments.refetch() : content.refetch())}
      />
    );
  } else if (missing) {
    body = (
      <EmptyState
        size="sm"
        image={emptyImage}
        title="Không tìm thấy bài tập này trong lớp. Có thể bài đã bị xoá."
      />
    );
  } else if (!url) {
    body = (
      <>
        <EmptyState
          size="sm"
          image={emptyImage}
          title="Bài nộp file: học sinh nộp bài làm, không có câu hỏi trắc nghiệm."
        />
        {instructions && <p className={styles.instructions}>{instructions}</p>}
      </>
    );
  } else if (!questions.length) {
    body = <EmptyState size="sm" image={emptyImage} title="Bài này chưa có câu hỏi nào." />;
  } else {
    body = (
      <ol className={styles.list}>
        {questions.map((question) => (
          <QuestionCard key={question.id} question={question} answers={answers} />
        ))}
      </ol>
    );
  }

  const summary = questions.length
    ? `${contentSummary(questions)}${assignment?.kind === "Test" ? " · Đề thi" : ""}`
    : null;
  return (
    <Sheet
      open
      className={styles.sheet}
      title={assignment?.title ?? title ?? "Câu hỏi của bài"}
      header={
        summary ? (
          <div className={styles.sheetMeta}>
            <span>{summary}</span>
            {content.data?.includesAnswers && (
              <Button
                size="sm"
                variant="ghost"
                aria-pressed={!answers}
                icon={answers ? <EyeOff size={15} /> : <Eye size={15} />}
                onClick={() => setAnswers((value) => !value)}
              >
                {answers ? "Ẩn đáp án" : "Hiện đáp án"}
              </Button>
            )}
          </div>
        ) : undefined
      }
      onClose={onClose}
    >
      {body}
    </Sheet>
  );
}
