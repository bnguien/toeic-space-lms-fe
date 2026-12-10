/**
 * Ngân hàng đề: the TOEIC Space question bank, with the admin exam bank's own components (library cards,
 * question table, pagination, question preview). Two ways in, like the two kinds of assignment:
 *   Đề thi   — series (left) · exam cards (centre) → one exam: Part 1-7 (left) · its questions (centre);
 *   Theo part — Part 1-7 with bank counts (left) · every question of the part (centre).
 * A question opens in a drawer. URL: ?view=parts&part=&category=&search=&test=&page=&question=.
 */
import { useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowLeft, Library, Send } from "lucide-react";
import {
  DataTable,
  Drawer,
  ExamLibraryGrid,
  PART_NAMES,
  QuestionPreview,
  questionColumns,
  useBankOverview,
  useExamDetail,
  useExams,
  useQuestions,
} from "@/modules/admin";
import { SpaceGrid, spaceStyles as styles } from "@/shared/components/Space";
import { teacherSpaceApi } from "../api/teacher-space.api";
import { AssignToClass } from "../components/space/AssignToClass";

const EXAMS_PER_PAGE = 12;
const QUESTIONS_PER_PAGE = 20;
const PARTS = [1, 2, 3, 4, 5, 6, 7];
const partNumber = (part: string) => Number(part.replace(/\D/g, "")) || 1;

type Update = (next: Record<string, string | null>) => void;

export function TeacherBankPage() {
  const [params, setParams] = useSearchParams();
  const view = params.get("view") === "parts" ? "parts" : "exams";
  const testId = params.get("test");
  const part = Number(params.get("part") ?? "1");
  const page = Math.max(1, Number(params.get("page") ?? "1"));
  const questionId = params.get("question");
  const category = params.get("category") ?? "";
  const [search, setSearch] = useState(params.get("search") ?? "");
  const update: Update = (next) => {
    const merged = new URLSearchParams(params);
    for (const [key, value] of Object.entries(next))
      if (value) merged.set(key, value);
      else merged.delete(key);
    setParams(merged, { replace: true });
  };

  if (testId)
    return (
      <ExamView testId={testId} part={part} page={page} questionId={questionId} update={update} />
    );

  const head = (
    <>
      <h1>Ngân hàng đề</h1>
      <div className={styles.headEnd}>
        <div className={styles.switch} role="group" aria-label="Xem ngân hàng">
          <button
            type="button"
            aria-pressed={view === "exams"}
            onClick={() => update({ view: null, page: null, question: null })}
          >
            Đề thi
          </button>
          <button
            type="button"
            aria-pressed={view === "parts"}
            onClick={() => update({ view: "parts", part: String(part), page: null })}
          >
            Theo part
          </button>
        </div>
        {view === "exams" && (
          <form
            role="search"
            onSubmit={(event) => {
              event.preventDefault();
              update({ search: search.trim() || null, page: null });
            }}
          >
            <input
              className={styles.headSelect}
              type="search"
              aria-label="Tìm đề"
              placeholder="Tìm đề…"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </form>
        )}
        <Link to="/teacher/practice-sets" className={styles.headButton}>
          <Library size={15} /> Bộ luyện tập của tôi
        </Link>
      </div>
    </>
  );

  return view === "parts" ? (
    <PartsView head={head} part={part} page={page} questionId={questionId} update={update} />
  ) : (
    <ExamsView
      head={head}
      category={category}
      page={page}
      search={params.get("search")}
      update={update}
    />
  );
}

/** Đề thi: series on the left, the admin library cards with pagination in the centre. */
function ExamsView({
  head,
  category,
  page,
  search,
  update,
}: {
  head: ReactNode;
  category: string;
  page: number;
  search: string | null;
  update: Update;
}) {
  const categories = useQuery({
    queryKey: ["teacher", "bank", "categories"],
    queryFn: ({ signal }) => teacherSpaceApi.testCategories(signal),
    staleTime: 5 * 60_000,
  });
  // Only published exams can be given to a class.
  const exams = useExams({
    Status: "Active",
    Category: category || undefined,
    Search: search || undefined,
    Page: page,
    PageSize: EXAMS_PER_PAGE,
  });
  const series = [
    {
      category: "",
      testCount: (categories.data ?? []).reduce((sum, item) => sum + item.testCount, 0),
    },
    ...(categories.data ?? []),
  ];
  return (
    <SpaceGrid
      head={head}
      left={
        <div className={styles.leftBody}>
          <p className={styles.eyebrow}>Bộ đề</p>
          <ul className={styles.rows}>
            {series.map((item) => (
              <li key={item.category || "all"}>
                <button
                  type="button"
                  className={styles.row}
                  aria-pressed={category === item.category}
                  onClick={() => update({ category: item.category || null, page: null })}
                >
                  <span>
                    <strong>{item.category || "Tất cả đề"}</strong>
                  </span>
                  <b>{item.testCount}</b>
                </button>
              </li>
            ))}
          </ul>
        </div>
      }
      body={
        exams.isError ? (
          <p className={styles.status}>Không tải được ngân hàng đề.</p>
        ) : exams.data?.items.length === 0 ? (
          <p className={styles.status}>Không có đề phù hợp.</p>
        ) : (
          <ExamLibraryGrid
            exams={exams.data?.items}
            fetching={exams.isFetching}
            pagination={
              exams.data && {
                page,
                pages: exams.data.totalPages,
                total: exams.data.totalCount,
                pageSize: EXAMS_PER_PAGE,
                onChange: (next) => update({ page: String(next) }),
              }
            }
            onOpen={(item) => update({ test: item.id, part: "1", page: null })}
          />
        )
      }
    />
  );
}

/** Theo part: Part 1-7 with how many questions the bank holds, then every question of the part. */
function PartsView({
  head,
  part,
  page,
  questionId,
  update,
}: {
  head: ReactNode;
  part: number;
  page: number;
  questionId: string | null;
  update: Update;
}) {
  const overview = useBankOverview();
  const counts = new Map(
    (overview.data?.parts ?? []).map((item) => [partNumber(item.part), item.questions]),
  );
  return (
    <SpaceGrid
      head={head}
      left={
        <PartList
          title="Kho câu hỏi"
          total={overview.data?.totalQuestions}
          part={part}
          count={(number) => counts.get(number)}
          onPick={(number) => update({ part: String(number), page: null, question: null })}
        />
      }
      body={
        <QuestionTable
          part={part}
          page={page}
          questionId={questionId}
          subtitle="Ngân hàng câu hỏi"
          update={update}
        />
      }
    />
  );
}

/** One exam: Part 1-7 of the exam (left), its questions (centre), "Giao cho lớp" in the bar. */
function ExamView({
  testId,
  part,
  page,
  questionId,
  update,
}: {
  testId: string;
  part: number;
  page: number;
  questionId: string | null;
  update: Update;
}) {
  const [assigning, setAssigning] = useState(false);
  const exam = useExamDetail(testId);
  const detail = exam.data;
  const parts = new Map((detail?.parts ?? []).map((item) => [partNumber(item.part), item]));
  return (
    <>
      <SpaceGrid
        head={
          <>
            <button
              type="button"
              className={styles.back}
              aria-label="Về danh sách đề"
              onClick={() => update({ test: null, part: null, question: null, page: null })}
            >
              <ArrowLeft size={17} />
            </button>
            <h1>
              {detail?.title ?? "Đề thi"}
              <span>
                {[
                  detail?.code,
                  detail && `${detail.questionCount} câu · ${detail.durationMinutes} phút`,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            </h1>
            <div className={styles.headEnd}>
              <button
                type="button"
                className={styles.headButton}
                disabled={detail?.status !== "Active"}
                onClick={() => setAssigning(true)}
              >
                <Send size={15} /> Giao cho lớp
              </button>
            </div>
          </>
        }
        left={
          <PartList
            title="Cấu trúc đề"
            total={detail?.questionCount}
            part={part}
            count={(number) => {
              const item = parts.get(number);
              return item ? `${item.questionCount}/${item.expectedQuestionCount}` : undefined;
            }}
            onPick={(number) => update({ part: String(number), page: null, question: null })}
          />
        }
        body={
          <QuestionTable
            part={part}
            page={page}
            questionId={questionId}
            testId={testId}
            subtitle={detail?.title}
            update={update}
          />
        }
      />
      {assigning && detail && (
        <AssignToClass
          source={{
            kind: "Test",
            sourceId: detail.id,
            title: detail.title,
            questionCount: detail.questionCount,
            durationMinutes: detail.durationMinutes,
          }}
          onClose={() => setAssigning(false)}
        />
      )}
    </>
  );
}

function PartList({
  title,
  total,
  part,
  count,
  onPick,
}: {
  title: string;
  total: number | undefined;
  part: number;
  count: (part: number) => number | string | undefined;
  onPick: (part: number) => void;
}) {
  return (
    <div className={styles.leftBody}>
      <p className={styles.eyebrow}>{title}</p>
      <p className={styles.total}>
        <b>{total?.toLocaleString("vi-VN") ?? "–"}</b>câu hỏi
      </p>
      <ul className={styles.rows}>
        {PARTS.map((number) => (
          <li key={number}>
            <button
              type="button"
              className={styles.row}
              aria-pressed={number === part}
              data-tone={number >= 5 ? "pink" : undefined}
              onClick={() => onPick(number)}
            >
              <span>
                <strong>Part {number}</strong>
                <small>{PART_NAMES[number - 1]}</small>
              </span>
              <b>{count(number)?.toLocaleString("vi-VN") ?? "–"}</b>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** The admin question table of a part (of one exam, or of the whole bank), paged, opening a drawer. */
function QuestionTable({
  part,
  page,
  questionId,
  testId,
  subtitle,
  update,
}: {
  part: number;
  page: number;
  questionId: string | null;
  testId?: string;
  subtitle?: string;
  update: Update;
}) {
  const questions = useQuestions({
    TestId: testId,
    Part: `Part${part}`,
    Page: page,
    PageSize: QUESTIONS_PER_PAGE,
  });
  return (
    <>
      <div className={styles.tableWrap} data-section={part >= 5 ? "reading" : "listening"}>
        <DataTable
          id={`teacher-bank-part-${part}`}
          label={`Câu hỏi Part ${part}`}
          columns={questionColumns(part)}
          rows={questions.data?.items}
          getRowId={(question) => question.id}
          onRowClick={(question) => update({ question: question.id })}
          activeRowId={questionId}
          loading={questions.isPending}
          fetching={questions.isFetching}
          error={questions.isError ? "Không tải được câu hỏi." : undefined}
          onRetry={() => void questions.refetch()}
          emptyTitle={testId ? `Đề này chưa có câu Part ${part}` : "Chưa có câu hỏi"}
          pagination={
            questions.data && {
              page,
              pages: questions.data.totalPages,
              total: questions.data.totalCount,
              pageSize: QUESTIONS_PER_PAGE,
              onChange: (next) => update({ page: String(next) }),
            }
          }
        />
      </div>
      <Drawer
        open={Boolean(questionId)}
        size="lg"
        title={`Part ${part} · ${PART_NAMES[part - 1]}`}
        subtitle={subtitle}
        onClose={() => update({ question: null })}
      >
        {questionId && (
          <QuestionPreview
            key={questionId}
            id={questionId}
            part={part}
            onSelect={(id) => update({ question: id })}
          />
        )}
      </Drawer>
    </>
  );
}
