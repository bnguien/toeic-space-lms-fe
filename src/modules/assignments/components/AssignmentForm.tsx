/**
 * Giao bài: two kinds of work, matching the two halves of the question bank.
 *   Bài kiểm tra — a full test; the class takes it as an exam.
 *   Luyện tập   — N random questions of a Part, from the ticked levels, drawn when the work is given and never
 *                 one the class already got in an earlier practice.
 * Left: what to give (tests / Part cards). Right: how (levels and count, or the test; then the window).
 */
import { useState, type FormEvent } from "react";
import { Check, FileText, Layers, Search } from "lucide-react";
import { Button, Modal, PART_NAMES, classErrorMessage, useBankOverview } from "@/modules/admin";
import { DateTimePicker } from "@/shared/components/DatePicker";
import { useDebouncedValue } from "@/shared/hooks/useDebouncedValue";
import {
  useAssignmentCatalog,
  useClassAssignmentActions,
  usePracticePool,
} from "../hooks/useClassAssignments";
import type {
  AssignmentInput,
  AssignmentKind,
  AssignmentStatus,
  ClassAssignment,
} from "../types/assignment.types";
import { levelsLabel } from "../utils/practiceLevels";
import { LevelPicker } from "./LevelPicker";
import styles from "./AssignmentForm.module.css";

const COUNTS = [10, 20, 30, 50];
// Assessment draws 5-200 questions.
const MIN_COUNT = 5;
const MAX_COUNT = 200;
const PARTS = [1, 2, 3, 4, 5, 6, 7];

const nowRounded = () => {
  const date = new Date();
  date.setSeconds(0, 0);
  return date.toISOString();
};

export function AssignmentForm({
  classId,
  assignment,
  preset,
  onClose,
  onSaved,
}: {
  classId: string;
  assignment?: ClassAssignment;
  /** A test chosen elsewhere (e.g. the question bank) for a new assignment. */
  preset?: {
    kind: AssignmentKind;
    sourceId: string;
    title: string;
    questionCount: number;
    durationMinutes: number;
  };
  onClose: () => void;
  onSaved: (status: AssignmentStatus) => void;
}) {
  const actions = useClassAssignmentActions(classId);
  const overview = useBankOverview();

  const [kind, setKind] = useState<AssignmentKind>(assignment?.kind ?? preset?.kind ?? "Test");
  const [testId, setTestId] = useState(
    (assignment?.kind ?? preset?.kind) === "Test"
      ? (assignment?.sourceId ?? preset?.sourceId ?? "")
      : "",
  );
  const [part, setPart] = useState(5);
  const [levels, setLevels] = useState<number[]>([]);
  const [count, setCount] = useState(20);
  const [title, setTitle] = useState(assignment?.title ?? "");
  const [titleEdited, setTitleEdited] = useState(Boolean(assignment));
  const [instructions, setInstructions] = useState(assignment?.instructions ?? "");
  const [availableFrom, setAvailableFrom] = useState(assignment?.availableFrom ?? nowRounded());
  const [dueAt, setDueAt] = useState(assignment?.dueAt ?? "");
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const tests = useAssignmentCatalog("Test", useDebouncedValue(search, 300));
  const drawing = kind === "PracticeSet" && !assignment;
  const pool = usePracticePool(classId, part, levels, drawing);
  const sourceLocked = assignment?.status === "Published";
  const busy = actions.create.isPending || actions.update.isPending;

  const available = pool.data?.available;
  const maxCount = Math.min(MAX_COUNT, available ?? MAX_COUNT);
  const bankCount = (number: number) =>
    overview.data?.parts.find((item) => Number(item.part.replace(/\D/g, "")) === number)?.questions;
  const test =
    tests.data?.find((item) => item.id === testId) ??
    (preset?.kind === "Test" && preset.sourceId === testId
      ? {
          id: preset.sourceId,
          title: preset.title,
          questionCount: preset.questionCount,
          durationMinutes: preset.durationMinutes,
        }
      : assignment?.kind === "Test" && assignment.sourceId === testId
        ? {
            id: assignment.sourceId,
            title: assignment.sourceTitle,
            questionCount: assignment.questionCount,
            durationMinutes: assignment.durationMinutes,
          }
        : undefined);

  const autoTitle =
    kind === "Test"
      ? (test?.title ?? "")
      : `Luyện Part ${part} · ${levelsLabel(levels)} · ${count} câu`;
  const shownTitle = titleEdited ? title : autoTitle;

  const pickPart = (number: number) => {
    setPart(number);
    setLevels([]);
  };

  const submit = async (status: AssignmentStatus, event?: FormEvent) => {
    event?.preventDefault();
    if (busy) return;
    if (kind === "Test" && !testId) {
      setError("Chọn một đề kiểm tra.");
      return;
    }
    if (drawing && (count < MIN_COUNT || count > maxCount)) {
      setError(
        available !== undefined && available < MIN_COUNT
          ? "Lớp đã được giao hết câu của lựa chọn này."
          : `Số câu từ ${MIN_COUNT} đến ${maxCount}.`,
      );
      return;
    }
    if (!shownTitle.trim()) {
      setError("Nhập tiêu đề.");
      return;
    }
    if (dueAt && Date.parse(dueAt) <= Date.parse(availableFrom)) {
      setError("Hạn nộp phải sau thời gian mở.");
      return;
    }
    const input: AssignmentInput = {
      title: shownTitle.trim(),
      instructions: instructions.trim() || null,
      kind,
      ...(drawing
        ? { practice: { part, levels, count } }
        : { sourceId: kind === "Test" ? testId : assignment?.sourceId }),
      availableFrom,
      dueAt: dueAt || null,
    };
    setError("");
    try {
      if (assignment) await actions.update.mutateAsync({ id: assignment.id, input });
      else await actions.create.mutateAsync({ ...input, status });
      onSaved(status);
    } catch (cause) {
      setError(classErrorMessage(cause));
    }
  };

  return (
    <Modal
      open
      width={980}
      title={assignment ? "Sửa bài tập" : "Giao bài tập"}
      onClose={onClose}
      busy={busy}
      footer={
        assignment ? (
          <>
            <Button onClick={onClose} disabled={busy}>
              Hủy
            </Button>
            <Button type="submit" form="assignment-form" variant="primary" disabled={busy}>
              Lưu
            </Button>
          </>
        ) : (
          <>
            <Button onClick={() => void submit("Draft")} disabled={busy}>
              Lưu nháp
            </Button>
            <Button type="submit" form="assignment-form" variant="primary" disabled={busy}>
              Giao bài
            </Button>
          </>
        )
      }
    >
      <form
        id="assignment-form"
        className={styles.form}
        onSubmit={(event) => void submit(assignment?.status ?? "Published", event)}
      >
        <div className={styles.kinds} role="tablist" aria-label="Loại bài">
          {(
            [
              ["Test", "Bài kiểm tra", "Một đề đầy đủ", FileText],
              ["PracticeSet", "Luyện tập", "Câu ngẫu nhiên theo part", Layers],
            ] as const
          ).map(([value, label, note, Icon]) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={kind === value}
              disabled={Boolean(assignment) && kind !== value}
              className={styles.kind}
              onClick={() => {
                setKind(value);
                setError("");
              }}
            >
              <Icon size={20} aria-hidden="true" />
              <span>
                <strong>{label}</strong>
                <small>{note}</small>
              </span>
            </button>
          ))}
        </div>

        {error && (
          <p role="alert" className={styles.error}>
            {error}
          </p>
        )}

        <div className={styles.columns}>
          {kind === "Test" ? (
            <section className={styles.pick} aria-label="Chọn đề">
              <label className={styles.search}>
                <Search size={15} aria-hidden="true" />
                <input
                  value={search}
                  disabled={sourceLocked}
                  placeholder="Tìm đề…"
                  aria-label="Tìm đề"
                  onChange={(event) => setSearch(event.target.value)}
                />
              </label>
              <ul className={styles.list}>
                {tests.isPending ? (
                  <li className={styles.muted}>Đang tải…</li>
                ) : (
                  (tests.data ?? []).map((item) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        className={styles.option}
                        aria-pressed={item.id === testId}
                        disabled={sourceLocked}
                        onClick={() => setTestId(item.id)}
                      >
                        <span>
                          <strong>{item.title}</strong>
                          <small>
                            {item.questionCount} câu · {item.durationMinutes} phút
                          </small>
                        </span>
                        {item.id === testId && <Check size={16} aria-hidden="true" />}
                      </button>
                    </li>
                  ))
                )}
              </ul>
            </section>
          ) : drawing ? (
            <section className={styles.pick} aria-label="Chọn part">
              <ul className={styles.parts}>
                {PARTS.map((number) => (
                  <li key={number}>
                    <button
                      type="button"
                      className={styles.part}
                      aria-pressed={number === part}
                      data-reading={number >= 5 || undefined}
                      onClick={() => pickPart(number)}
                    >
                      <b>{number}</b>
                      <span>
                        <strong>{PART_NAMES[number - 1]}</strong>
                        <small>
                          {bankCount(number)?.toLocaleString("vi-VN") ?? "–"} câu trong kho
                        </small>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ) : (
            <div className={styles.summary}>
              <small>Bộ câu đã rút</small>
              <strong>{assignment?.sourceTitle}</strong>
              <span>
                {assignment?.questionCount} câu · {assignment?.durationMinutes} phút
              </span>
            </div>
          )}

          <section className={styles.setup} aria-label="Thiết lập">
            {kind === "Test" && (
              <div className={styles.summary}>
                {test ? (
                  <>
                    <small>Đề đã chọn</small>
                    <strong>{test.title}</strong>
                    <span>
                      {test.questionCount} câu · {test.durationMinutes} phút · làm như thi thật
                    </span>
                  </>
                ) : (
                  <span>Chọn một đề ở bên trái.</span>
                )}
              </div>
            )}

            {drawing && (
              <>
                <div className={styles.group}>
                  <span className={styles.label}>Mức độ</span>
                  <LevelPicker
                    levels={pool.data?.levels ?? []}
                    value={levels}
                    onChange={setLevels}
                  />
                </div>
                <fieldset className={styles.group}>
                  <legend>Số câu</legend>
                  <div className={styles.chips}>
                    {COUNTS.map((value) => (
                      <button
                        key={value}
                        type="button"
                        aria-pressed={count === value}
                        disabled={value > maxCount}
                        onClick={() => setCount(value)}
                      >
                        {value}
                      </button>
                    ))}
                    <input
                      type="number"
                      min={MIN_COUNT}
                      max={maxCount}
                      aria-label="Số câu khác"
                      placeholder="Khác"
                      value={COUNTS.includes(count) ? "" : count}
                      onChange={(event) => setCount(Number(event.target.value) || 20)}
                    />
                  </div>
                </fieldset>
                <p className={styles.pool} aria-live="polite">
                  <b>{available?.toLocaleString("vi-VN") ?? "…"}</b> câu chưa giao cho lớp
                </p>
              </>
            )}

            <div className={styles.fields}>
              {!drawing && (
                <label>
                  Tiêu đề
                  <input
                    required
                    maxLength={200}
                    value={shownTitle}
                    onChange={(event) => {
                      setTitleEdited(true);
                      setTitle(event.target.value);
                    }}
                  />
                </label>
              )}
              <div className={styles.row}>
                <label>
                  Mở lúc
                  <DateTimePicker value={availableFrom} onChange={setAvailableFrom} />
                </label>
                <label>
                  Hạn nộp
                  <DateTimePicker value={dueAt} min={availableFrom} onChange={setDueAt} />
                </label>
              </div>
              {kind === "Test" && (
                <label>
                  Hướng dẫn
                  <textarea
                    maxLength={2000}
                    rows={2}
                    placeholder="Không bắt buộc"
                    value={instructions}
                    onChange={(event) => setInstructions(event.target.value)}
                  />
                </label>
              )}
            </div>
          </section>
        </div>
      </form>
    </Modal>
  );
}
