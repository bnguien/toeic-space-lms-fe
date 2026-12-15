/**
 * Giao bài: Bài kiểm tra · Luyện tập · Bài tập bằng file.
 * Assessment kinds keep the existing test / Practice draw pickers. Every kind can carry
 * instructional files, attempt limits, a close policy and (file assignments) a maximum score.
 */
import { useState, type FormEvent } from "react";
import { isAxiosError } from "axios";
import {
  Check,
  Download,
  FileText,
  Layers,
  Paperclip,
  Search,
  Trash2,
  UploadCloud,
} from "lucide-react";
import { ConfirmDialog, Modal, PART_NAMES, useBankOverview } from "@/modules/admin";
import { Button } from "@/shared/components/ui";
import { DateTimePicker } from "@/shared/components/DatePicker";
import { Select } from "@/shared/components/Select";
import { useDebouncedValue } from "@/shared/hooks/useDebouncedValue";
import { classAssignmentsApi } from "../api/class-assignments.api";
import {
  assignmentKeys,
  useAssignmentAttachments,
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
import {
  ASSIGNMENT_FILE_ACCEPT,
  MAX_ASSIGNMENT_FILE_BYTES,
  MAX_INSTRUCTION_FILES,
  assignmentErrorMessage,
  buildAssignmentPayload,
  formatFileSize,
  openAssignmentDownload,
  validateAssignmentFile,
} from "../utils/assignment.utils";
import { levelsLabel } from "../utils/practiceLevels";
import { LevelPicker } from "./LevelPicker";
import { useQueryClient } from "@tanstack/react-query";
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

const sameInstant = (left: string | null, right: string | null) => {
  if (!left || !right) return left === right;
  return Date.parse(left) === Date.parse(right);
};

type LimitMode = "unlimited" | "limited";
type CloseMode = "never" | "due" | "custom";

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
  const client = useQueryClient();
  const overview = useBankOverview();
  const [working, setWorking] = useState<ClassAssignment | undefined>(assignment);

  const initialKind = assignment?.kind ?? preset?.kind ?? "Test";
  const [kind, setKind] = useState<AssignmentKind>(initialKind);
  const [testId, setTestId] = useState(
    initialKind === "Test" ? (assignment?.sourceId ?? preset?.sourceId ?? "") : "",
  );
  const [part, setPart] = useState(5);
  const [levels, setLevels] = useState<number[]>([]);
  const [count, setCount] = useState(20);
  const [title, setTitle] = useState(
    assignment?.title ?? (initialKind === "FileAssignment" ? "" : ""),
  );
  const [titleEdited, setTitleEdited] = useState(Boolean(assignment));
  const [instructions, setInstructions] = useState(assignment?.instructions ?? "");
  const [availableFrom, setAvailableFrom] = useState(assignment?.availableFrom ?? nowRounded());
  const [dueAt, setDueAt] = useState(assignment?.dueAt ?? "");
  const [limitMode, setLimitMode] = useState<LimitMode>(
    assignment?.maxAttempts ? "limited" : "unlimited",
  );
  const [maxAttempts, setMaxAttempts] = useState(
    assignment?.maxAttempts ? String(assignment.maxAttempts) : "1",
  );
  const [closeMode, setCloseMode] = useState<CloseMode>(() => {
    if (!assignment?.closeAt) return "never";
    return assignment.dueAt && sameInstant(assignment.closeAt, assignment.dueAt) ? "due" : "custom";
  });
  const [customCloseAt, setCustomCloseAt] = useState(
    assignment?.closeAt && !sameInstant(assignment.closeAt, assignment.dueAt)
      ? assignment.closeAt
      : "",
  );
  const [maxScore, setMaxScore] = useState(
    String(assignment?.maxScore ?? (initialKind === "FileAssignment" ? 100 : 100)),
  );
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [removingFile, setRemovingFile] = useState<{ id: string; name: string } | null>(null);
  const [upload, setUpload] = useState<{ name: string; percent: number } | null>(null);

  const tests = useAssignmentCatalog("Test", useDebouncedValue(search, 300));
  const drawing = kind === "PracticeSet" && !working;
  const pool = usePracticePool(classId, part, levels, drawing);
  const sourceLocked = working?.status === "Published";
  const busy = actions.create.isPending || actions.update.isPending || Boolean(upload);

  const attachments = useAssignmentAttachments("staff", classId, working?.id ?? "");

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
      : working?.kind === "Test" && working.sourceId === testId
        ? {
            id: working.sourceId,
            title: working.sourceTitle,
            questionCount: working.questionCount,
            durationMinutes: working.durationMinutes,
          }
        : undefined);

  const autoTitle =
    kind === "Test"
      ? (test?.title ?? "")
      : `Luyện Part ${part} · ${levelsLabel(levels)} · ${count} câu`;
  const shownTitle = kind === "FileAssignment" ? title : titleEdited ? title : autoTitle;

  const pickPart = (number: number) => {
    setPart(number);
    setLevels([]);
  };

  const closeAtFor = (): string | null => {
    if (closeMode === "never") return null;
    if (closeMode === "due") return dueAt || null;
    return customCloseAt || null;
  };

  const addFiles = (files: FileList | null) => {
    if (!files) return;
    const room = MAX_INSTRUCTION_FILES - (attachments.data?.length ?? 0) - pendingFiles.length;
    if (room <= 0) {
      setError(`Mỗi bài tập chỉ có tối đa ${MAX_INSTRUCTION_FILES} tệp hướng dẫn.`);
      return;
    }
    const next: File[] = [];
    for (const file of Array.from(files).slice(0, room)) {
      const invalid = validateAssignmentFile(file);
      if (invalid) {
        setError(`${file.name}: ${invalid}`);
        continue;
      }
      if (
        !pendingFiles.some(
          (item) =>
            item.name === file.name &&
            item.size === file.size &&
            item.lastModified === file.lastModified,
        )
      )
        next.push(file);
    }
    if (next.length) {
      setError("");
      setPendingFiles((current) => [...current, ...next]);
    }
  };

  const uploadPending = async (assignmentId: string) => {
    for (const file of [...pendingFiles]) {
      setUpload({ name: file.name, percent: 0 });
      try {
        await classAssignmentsApi.uploadAttachment(classId, assignmentId, file, (percent) =>
          setUpload({ name: file.name, percent }),
        );
        setPendingFiles((current) => current.filter((item) => item !== file));
      } catch (cause) {
        setUpload(null);
        throw new Error(
          isAxiosError(cause) && cause.response?.status === 413
            ? "Tệp vượt quá giới hạn 500 MB của máy chủ."
            : `${file.name}: ${assignmentErrorMessage(cause)}`,
          { cause },
        );
      }
    }
    setUpload(null);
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
    let attempts: number | null = null;
    if (limitMode === "limited") {
      attempts = Number(maxAttempts);
      if (!Number.isInteger(attempts) || attempts <= 0) {
        setError("Số lượt tối đa phải là số nguyên dương.");
        return;
      }
    }
    const score: number | null = kind === "FileAssignment" ? Number(maxScore) : null;
    if (score !== null) {
      if (!Number.isFinite(score) || score < 0.01 || score > 10000) {
        setError("Điểm tối đa phải từ 0,01 đến 10.000.");
        return;
      }
      if (Math.abs(Math.round(score * 100) - score * 100) > 1e-8) {
        setError("Điểm tối đa chỉ có tối đa 2 chữ số thập phân.");
        return;
      }
    }
    const closeAt = closeAtFor();
    if (closeMode !== "never" && !dueAt) {
      setError("Cần đặt hạn nộp trước khi chọn chính sách đóng bài.");
      return;
    }
    if (closeAt && Date.parse(closeAt) < Date.parse(dueAt)) {
      setError("Thời điểm đóng không được trước hạn nộp.");
      return;
    }
    const input: AssignmentInput = buildAssignmentPayload({
      kind,
      title: shownTitle,
      instructions,
      availableFrom,
      dueAt,
      maxAttempts: attempts,
      closeAt,
      maxScore: score,
      ...(drawing
        ? { practice: { part, levels, count } }
        : { sourceId: kind === "Test" ? testId : (working?.sourceId ?? undefined) }),
      existing: working,
    });
    setError("");
    try {
      let saved: ClassAssignment;
      if (working) {
        saved = await actions.update.mutateAsync({ id: working.id, input });
      } else {
        saved = await actions.create.mutateAsync({ ...input, status });
        setWorking(saved);
      }
      await uploadPending(saved.id);
      await client.invalidateQueries({
        queryKey: assignmentKeys.attachments("staff", classId, saved.id),
      });
      setWorking(saved);
      onSaved(saved.status);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : assignmentErrorMessage(cause));
    }
  };

  const removeAttachment = async () => {
    if (!removingFile || !working) return;
    try {
      await classAssignmentsApi.removeAttachment(classId, working.id, removingFile.id);
      setRemovingFile(null);
      await client.invalidateQueries({
        queryKey: assignmentKeys.attachments("staff", classId, working.id),
      });
    } catch (cause) {
      setError(assignmentErrorMessage(cause));
      setRemovingFile(null);
    }
  };

  const download = async (fileId: string) => {
    if (!working) return;
    try {
      openAssignmentDownload(await classAssignmentsApi.downloadFile(classId, working.id, fileId));
    } catch (cause) {
      setError(assignmentErrorMessage(cause));
    }
  };

  return (
    <>
      <Modal
        open
        width={980}
        title={assignment ? "Sửa bài tập" : "Giao bài tập"}
        onClose={onClose}
        busy={busy}
        footer={
          assignment || working ? (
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
          onSubmit={(event) => void submit(working?.status ?? "Published", event)}
        >
          <div className={styles.kinds} role="tablist" aria-label="Loại bài">
            {(
              [
                ["Test", "Bài kiểm tra", "Một đề đầy đủ", FileText],
                ["PracticeSet", "Luyện tập", "Câu ngẫu nhiên theo part", Layers],
                ["FileAssignment", "Bài tập bằng file", "Học viên tải tệp lên", Paperclip],
              ] as const
            ).map(([value, label, note, Icon]) => (
              <button
                key={value}
                type="button"
                role="tab"
                aria-selected={kind === value}
                disabled={Boolean(working) && kind !== value}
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
            {kind === "FileAssignment" ? (
              <section className={styles.pick} aria-label="Bài tập bằng file">
                <div className={styles.summary}>
                  <small>Nộp bằng tệp</small>
                  <strong>Học viên tải tệp để hoàn thành bài</strong>
                  <span>
                    Giáo viên chấm điểm và chọn phiên bản nộp chính thức. Hỗ trợ PDF, Word, Excel,
                    PowerPoint, ảnh, âm thanh và WebM.
                  </span>
                </div>
                <p className={styles.pool}>
                  Tối đa <b>{MAX_INSTRUCTION_FILES}</b> tệp hướng dẫn · mỗi tệp tối đa{" "}
                  <b>{formatFileSize(MAX_ASSIGNMENT_FILE_BYTES)}</b>
                </p>
              </section>
            ) : kind === "Test" ? (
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
                <strong>{working?.sourceTitle}</strong>
                <span>
                  {working?.questionCount} câu · {working?.durationMinutes} phút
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
                <label>
                  Hướng dẫn
                  <textarea
                    maxLength={2000}
                    rows={3}
                    placeholder="Không bắt buộc"
                    value={instructions}
                    onChange={(event) => setInstructions(event.target.value)}
                  />
                </label>

                <div className={styles.row}>
                  <label>
                    Ngày và giờ mở bài
                    <DateTimePicker value={availableFrom} onChange={setAvailableFrom} />
                  </label>
                  <label>
                    Hạn nộp
                    <DateTimePicker value={dueAt} min={availableFrom} onChange={setDueAt} />
                  </label>
                </div>

                <div className={styles.row}>
                  <label>
                    Chính sách đóng bài
                    <Select
                      value={closeMode}
                      onChange={(value) => setCloseMode(value as CloseMode)}
                      options={[
                        { value: "never", label: "Không tự động đóng" },
                        { value: "due", label: "Đóng ngay khi hết hạn nộp" },
                        { value: "custom", label: "Đóng vào thời điểm tùy chỉnh" },
                      ]}
                      aria-label="Chính sách đóng bài"
                    />
                  </label>
                  {closeMode === "custom" ? (
                    <label>
                      Đóng lúc
                      <DateTimePicker
                        value={customCloseAt}
                        min={dueAt || availableFrom}
                        onChange={setCustomCloseAt}
                      />
                    </label>
                  ) : (
                    <div className={styles.summary}>
                      <small>Đóng bài</small>
                      <strong>
                        {closeMode === "never" ? "Không tự động đóng" : "Theo hạn nộp"}
                      </strong>
                      <span>
                        {closeMode === "due" && dueAt
                          ? new Intl.DateTimeFormat("vi-VN", {
                              dateStyle: "short",
                              timeStyle: "short",
                            }).format(new Date(dueAt))
                          : "Backend vẫn kiểm soát quyền làm bài và nộp bài."}
                      </span>
                    </div>
                  )}
                </div>

                <div className={styles.row}>
                  <label>
                    {kind === "FileAssignment" ? "Số lượt nộp tối đa" : "Số lượt làm bài tối đa"}
                    <Select
                      value={limitMode}
                      onChange={(value) => setLimitMode(value as LimitMode)}
                      options={[
                        { value: "unlimited", label: "Không giới hạn" },
                        { value: "limited", label: "Giới hạn số lượt" },
                      ]}
                      aria-label="Giới hạn số lượt"
                    />
                  </label>
                  {limitMode === "limited" ? (
                    <label>
                      Số lượt
                      <input
                        type="number"
                        inputMode="numeric"
                        min={1}
                        step={1}
                        required
                        value={maxAttempts}
                        onChange={(event) => setMaxAttempts(event.target.value)}
                      />
                    </label>
                  ) : (
                    <div className={styles.summary}>
                      <small>Giới hạn</small>
                      <strong>Không giới hạn</strong>
                      <span>Backend trả về số lượt còn lại chính xác.</span>
                    </div>
                  )}
                </div>

                {kind === "FileAssignment" && (
                  <label>
                    Điểm tối đa
                    <input
                      type="number"
                      inputMode="decimal"
                      min={0.01}
                      max={10000}
                      step={0.01}
                      required
                      value={maxScore}
                      onChange={(event) => setMaxScore(event.target.value)}
                    />
                  </label>
                )}

                <div className={styles.attachments}>
                  <div className={styles.attachmentsHead}>
                    <span className={styles.label}>Tệp hướng dẫn</span>
                    <span className={styles.mutedSmall}>
                      {(attachments.data?.length ?? 0) + pendingFiles.length}/
                      {MAX_INSTRUCTION_FILES}
                    </span>
                  </div>
                  {(attachments.data?.length ?? 0) === 0 && pendingFiles.length === 0 ? (
                    <p className={styles.mutedSmall}>Chưa có tệp đính kèm.</p>
                  ) : (
                    <ul className={styles.fileList}>
                      {(attachments.data ?? []).map((file) => (
                        <li key={file.id}>
                          <Paperclip size={15} aria-hidden="true" />
                          <span>
                            <strong>{file.fileName}</strong>
                            <small>{formatFileSize(file.sizeBytes)}</small>
                          </span>
                          <button
                            type="button"
                            className={styles.fileAction}
                            aria-label={`Tải ${file.fileName}`}
                            onClick={() => void download(file.id)}
                          >
                            <Download size={15} />
                          </button>
                          <button
                            type="button"
                            className={styles.fileAction}
                            aria-label={`Xóa ${file.fileName}`}
                            onClick={() => setRemovingFile({ id: file.id, name: file.fileName })}
                          >
                            <Trash2 size={15} />
                          </button>
                        </li>
                      ))}
                      {pendingFiles.map((file) => (
                        <li key={`${file.name}-${file.lastModified}`} className={styles.pending}>
                          <UploadCloud size={15} aria-hidden="true" />
                          <span>
                            <strong>{file.name}</strong>
                            <small>{formatFileSize(file.size)} · chờ tải lên</small>
                          </span>
                          <button
                            type="button"
                            className={styles.fileAction}
                            aria-label={`Bỏ ${file.name}`}
                            onClick={() =>
                              setPendingFiles((current) => current.filter((item) => item !== file))
                            }
                          >
                            <Trash2 size={15} />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                  {upload && (
                    <div className={styles.uploadRow} role="status">
                      <span>
                        Đang tải <b>{upload.name}</b> · {upload.percent}%
                      </span>
                      <progress max={100} value={upload.percent} />
                    </div>
                  )}
                  {(attachments.data?.length ?? 0) + pendingFiles.length <
                    MAX_INSTRUCTION_FILES && (
                    <label className={styles.fileInput}>
                      <UploadCloud size={16} />
                      Chọn tệp hướng dẫn
                      <input
                        type="file"
                        multiple
                        accept={ASSIGNMENT_FILE_ACCEPT}
                        disabled={busy}
                        onChange={(event) => {
                          addFiles(event.target.files);
                          event.currentTarget.value = "";
                        }}
                      />
                    </label>
                  )}
                  {!working && pendingFiles.length > 0 && (
                    <p className={styles.mutedSmall}>
                      Tệp sẽ được tải lên ngay sau khi bài tập được lưu.
                    </p>
                  )}
                </div>
              </div>
            </section>
          </div>
        </form>
      </Modal>
      <ConfirmDialog
        open={Boolean(removingFile)}
        title="Xóa tệp hướng dẫn?"
        description={removingFile?.name}
        confirmLabel="Xóa tệp"
        tone="danger"
        pending={false}
        onClose={() => setRemovingFile(null)}
        onConfirm={() => void removeAttachment()}
      />
    </>
  );
}
