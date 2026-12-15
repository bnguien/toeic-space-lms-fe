import { useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Clock3,
  Eye,
  FileClock,
  FileText,
  Paperclip,
  Play,
  RefreshCw,
  Send,
  Trash2,
  UploadCloud,
} from "lucide-react";
import { Badge, Button } from "@/shared/components/ui";
import { formatDueAt } from "../utils/formatAssignment";
import {
  ASSIGNMENT_FILE_ACCEPT,
  MAX_ASSIGNMENT_FILE_BYTES,
  MAX_PENDING_SUBMISSION_FILES,
  MAX_SUBMISSION_FILES,
  assignmentErrorMessage,
  assignmentKindLabels,
  availabilityLabels,
  fileIdsOf,
  formatFileSize,
  submissionStatusLabels,
  validateAssignmentFile,
} from "../utils/assignment.utils";
import {
  useAssignmentAttachments,
  useAssignmentAttemptStatus,
  useAssignmentFeedback,
  useAssignmentFileActions,
  useAssignmentSubmissionHistory,
  useStartAssignmentAttempt,
  useSubmitAssignmentFiles,
} from "../hooks/useClassAssignments";
import type { AssignmentFile, StudentAssignment } from "../types/assignment.types";
import { AssignmentFilePreview } from "./AssignmentFilePreview";
import styles from "./StudentAssignmentDetail.module.css";

const dateTime = new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short" });
const formatDateTime = (value: string | null) => (value ? dateTime.format(new Date(value)) : "—");
const requestId = () => crypto.randomUUID();

function StatusBadge({ status }: { status: string }) {
  const tone =
    status === "Published" || status === "Submitted"
      ? "green"
      : status === "Late"
        ? "rose"
        : status === "Overdue" || status === "Ungraded"
          ? "pearl"
          : "blue";
  return <Badge tone={tone}>{submissionStatusLabels[status] ?? status}</Badge>;
}

export function StudentAssignmentDetail({
  assignment,
  className,
  onClose,
}: {
  assignment: StudentAssignment;
  className: string;
  onClose: () => void;
}) {
  const navigate = useNavigate();
  const location = useLocation();
  const fileAssignment = assignment.kind === "FileAssignment";
  const [error, setError] = useState("");
  const [preview, setPreview] = useState<AssignmentFile | null>(null);
  const [notice, setNotice] = useState("");
  const [upload, setUpload] = useState<{ name: string; percent: number } | null>(null);
  const [request, setRequest] = useState({ key: "", id: requestId() });

  const attachments = useAssignmentAttachments("mine", assignment.classId, assignment.id);
  const history = useAssignmentSubmissionHistory(assignment.classId, assignment.id, fileAssignment);
  const status = useAssignmentAttemptStatus(assignment.classId, assignment.id, !fileAssignment);
  const feedback = useAssignmentFeedback(
    "mine",
    assignment.classId,
    assignment.id,
    undefined,
    !fileAssignment,
  );
  const files = useAssignmentFileActions("mine", assignment.classId, assignment.id);
  const submit = useSubmitAssignmentFiles(assignment.classId, assignment.id);
  const start = useStartAssignmentAttempt(assignment.classId, assignment.id);

  const pending = history.data?.pendingFiles ?? [];
  // One request ID per exact set of pending files, so retrying the same submission is idempotent.
  const pendingKey = fileIdsOf(pending);

  const maxFiles = history.data?.canSubmit
    ? Math.min(MAX_SUBMISSION_FILES, Math.max(1, 10 - pending.length))
    : 0;

  const uploadFile = async (file: File | undefined) => {
    if (!file) return;
    const invalid = validateAssignmentFile(file);
    if (invalid) {
      setError(`${file.name}: ${invalid}`);
      return;
    }
    if (pending.length >= MAX_PENDING_SUBMISSION_FILES) {
      setError(`Chỉ giữ tối đa ${MAX_PENDING_SUBMISSION_FILES} tệp chờ nộp.`);
      return;
    }
    if (pending.length >= MAX_SUBMISSION_FILES) {
      setError(`Mỗi lần nộp tối đa ${MAX_SUBMISSION_FILES} tệp.`);
      return;
    }
    setError("");
    setNotice("");
    setUpload({ name: file.name, percent: 0 });
    try {
      await files.upload.mutateAsync(file);
      setNotice("Đã tải tệp lên. Tệp chưa được nộp cho đến khi bạn bấm Nộp bài.");
    } catch (cause) {
      setError(assignmentErrorMessage(cause));
    } finally {
      setUpload(null);
    }
  };

  const removeFile = async (fileId: string) => {
    setError("");
    try {
      await files.remove.mutateAsync(fileId);
    } catch (cause) {
      setError(assignmentErrorMessage(cause));
    }
  };

  const doSubmit = async () => {
    if (!history.data?.canSubmit) {
      setError("Bài tập hiện không nhận thêm bài nộp.");
      return;
    }
    if (pending.length === 0) {
      setError("Tải lên ít nhất một tệp trước khi nộp.");
      return;
    }
    if (pending.length > MAX_SUBMISSION_FILES) {
      setError(`Mỗi lần nộp tối đa ${MAX_SUBMISSION_FILES} tệp.`);
      return;
    }
    setError("");
    setNotice("");
    let submitRequest = request;
    if (request.key !== pendingKey) {
      submitRequest = { key: pendingKey, id: requestId() };
      setRequest(submitRequest);
    }
    try {
      await submit.mutateAsync({
        requestId: submitRequest.id,
        fileIds: pending.map((file) => file.id),
      });
      setNotice("Đã nộp bài. Giáo viên sẽ chấm và công bố kết quả.");
    } catch (cause) {
      setError(assignmentErrorMessage(cause));
    }
  };

  const beginAssessment = async () => {
    setError("");
    try {
      const attemptId =
        status.data?.canResume && status.data.activeAttemptId
          ? status.data.activeAttemptId
          : await start.mutateAsync();
      const from = `${location.pathname}${location.search}`;
      if (assignment.kind === "Test")
        navigate(`/practice/tests/${assignment.sourceId}/exam?attemptId=${attemptId}`, {
          state: { from },
        });
      else navigate(`/practice/attempts/${attemptId}`, { state: { from } });
    } catch (cause) {
      setError(assignmentErrorMessage(cause));
    }
  };

  const effective = useMemo(
    () =>
      history.data?.versions.find((item) => item.id === history.data?.effectiveSubmissionId) ??
      null,
    [history.data],
  );
  const displayGrade = effective?.grade ?? history.data?.versions.find((item) => item.grade)?.grade;
  const displayMax = history.data?.maxScore ?? assignment.maxScore ?? 100;

  const busy = Boolean(upload) || submit.isPending || start.isPending;
  const offeredQuestions =
    assignment.kind === "FileAssignment"
      ? "Nộp bằng tệp"
      : `${assignment.questionCount} câu · ${assignment.durationMinutes} phút`;

  const footer = fileAssignment ? (
    <>
      <Button
        variant="primary"
        icon={<Send size={16} />}
        disabled={busy || !history.data?.canSubmit || pending.length === 0}
        onClick={() => void doSubmit()}
      >
        {submit.isPending ? "Đang nộp…" : "Nộp bài"}
      </Button>
    </>
  ) : (
    <>
      <Button
        variant="primary"
        icon={<Play size={16} />}
        disabled={
          busy ||
          !status.data ||
          (!status.data.canStart && !status.data.canResume) ||
          assignment.availability !== "Open"
        }
        onClick={() => void beginAssessment()}
      >
        {start.isPending
          ? "Đang mở…"
          : status.data?.canResume
            ? "Tiếp tục bài đang làm"
            : status.data?.usedAttempts
              ? "Làm lại"
              : "Bắt đầu làm bài"}
      </Button>
    </>
  );
  const content = (
    <div className={styles.wrap}>
      {error && (
        <p className={styles.error} role="alert">
          <AlertCircle size={16} /> {error}
        </p>
      )}
      {notice && (
        <p className={styles.notice} role="status">
          <CheckCircle2 size={16} /> {notice}
        </p>
      )}

      <section className={styles.facts}>
        <div>
          <small>Hình thức</small>
          <strong>{offeredQuestions}</strong>
        </div>
        <div>
          <small>Mở từ</small>
          <strong>{formatDateTime(assignment.availableFrom)}</strong>
        </div>
        <div>
          <small>Hạn nộp</small>
          <strong>{formatDueAt(assignment.dueAt)}</strong>
        </div>
        <div>
          <small>Tự động đóng</small>
          <strong>{formatDateTime(assignment.closeAt)}</strong>
        </div>
        <div>
          <small>Giới hạn</small>
          <strong>
            {assignment.maxAttempts ? `${assignment.maxAttempts} lượt` : "Không giới hạn"}
          </strong>
        </div>
        <div>
          <small>{fileAssignment ? "Điểm tối đa" : "Trạng thái"}</small>
          <strong>
            {fileAssignment
              ? displayMax.toLocaleString("vi-VN", { maximumFractionDigits: 2 })
              : availabilityLabels[assignment.availability]}
          </strong>
        </div>
      </section>

      {assignment.instructions && (
        <section className={styles.section}>
          <h3>Hướng dẫn của giáo viên</h3>
          <p className={styles.prose}>{assignment.instructions}</p>
        </section>
      )}

      <section className={styles.section}>
        <h3>
          <Paperclip size={17} /> Tệp hướng dẫn
        </h3>
        {attachments.isPending ? (
          <p className={styles.muted}>Đang tải tệp…</p>
        ) : attachments.isError ? (
          <p className={styles.muted}>Không tải được danh sách tệp.</p>
        ) : (attachments.data?.length ?? 0) === 0 ? (
          <p className={styles.muted}>Bài tập không có tệp hướng dẫn.</p>
        ) : (
          <ul className={styles.files}>
            {attachments.data!.map((file) => (
              <li key={file.id}>
                <FileText size={16} aria-hidden="true" />
                <span>
                  <button
                    type="button"
                    className={styles.fileName}
                    onClick={() => setPreview(file)}
                  >
                    {file.fileName}
                  </button>
                  <small>{formatFileSize(file.sizeBytes)}</small>
                </span>
                <Button size="sm" icon={<Eye size={14} />} onClick={() => setPreview(file)}>
                  Xem
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {fileAssignment ? (
        <>
          <section className={styles.section}>
            <div className={styles.sectionHead}>
              <h3>
                <UploadCloud size={17} /> Tệp chờ nộp
              </h3>
              <Badge tone={pending.length ? "blue" : "neutral"}>
                {pending.length}/{MAX_SUBMISSION_FILES}
              </Badge>
            </div>
            <p className={styles.muted}>
              {history.isPending
                ? "Đang kiểm tra lượt nộp…"
                : history.data
                  ? `${history.data.usedAttempts} lượt đã nộp${
                      history.data.remainingAttempts === null
                        ? " · không giới hạn"
                        : ` · còn ${history.data.remainingAttempts} lượt`
                    }`
                  : "Chưa tải được thông tin nộp bài."}
            </p>
            {pending.length > 0 ? (
              <ul className={styles.files}>
                {pending.map((file) => (
                  <li key={file.id}>
                    <FileClock size={16} aria-hidden="true" />
                    <span>
                      <strong>{file.fileName}</strong>
                      <small>{formatFileSize(file.sizeBytes)} · chưa nộp</small>
                    </span>
                    <Button
                      size="sm"
                      variant="ghost"
                      icon={<Trash2 size={14} />}
                      disabled={busy}
                      onClick={() => void removeFile(file.id)}
                    >
                      Bỏ
                    </Button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className={styles.muted}>Chưa có tệp chờ nộp.</p>
            )}
            {upload && (
              <div className={styles.upload} role="status">
                <span>
                  Đang tải <b>{upload.name}</b> · {upload.percent}%
                </span>
                <progress max={100} value={upload.percent} />
              </div>
            )}
            {history.data?.canUpload && pending.length < MAX_SUBMISSION_FILES && (
              <label className={styles.uploadButton}>
                <UploadCloud size={16} />
                {upload ? "Đang tải tệp…" : "Chọn tệp để tải lên"}
                <input
                  type="file"
                  accept={ASSIGNMENT_FILE_ACCEPT}
                  disabled={busy || maxFiles === 0}
                  onChange={(event) => {
                    void uploadFile(event.target.files?.[0]);
                    event.currentTarget.value = "";
                  }}
                />
              </label>
            )}
            {!history.data?.canSubmit && history.data && (
              <p className={styles.closedNote}>
                <Clock3 size={15} /> Bài tập đã đóng hoặc bạn đã dùng hết lượt nộp. Bạn vẫn xem được
                bài đã nộp và nhận xét.
              </p>
            )}
            <p className={styles.hint}>
              Mỗi tệp tối đa {formatFileSize(MAX_ASSIGNMENT_FILE_BYTES)}; tối đa{" "}
              {MAX_SUBMISSION_FILES} tệp mỗi lần nộp. Tệp chỉ được tính là đã nộp sau khi bấm “Nộp
              bài”.
            </p>
          </section>

          <section className={styles.section}>
            <div className={styles.sectionHead}>
              <h3>Lịch sử nộp</h3>
              {displayGrade && (
                <Badge tone="green">
                  Điểm: {displayGrade.score.toLocaleString("vi-VN")} / {displayMax}
                </Badge>
              )}
            </div>
            {history.isPending ? (
              <p className={styles.muted}>Đang tải bài đã nộp…</p>
            ) : !history.data?.versions.length ? (
              <p className={styles.muted}>Bạn chưa nộp phiên bản nào.</p>
            ) : (
              <ol className={styles.versions}>
                {history.data.versions.map((version) => (
                  <li key={version.id}>
                    <div className={styles.versionHead}>
                      <strong>Phiên bản {version.version}</strong>
                      <StatusBadge status={version.status} />
                      {version.id === history.data!.effectiveSubmissionId && (
                        <Badge tone="green">Kết quả chính thức</Badge>
                      )}
                      <span>{formatDateTime(version.submittedAt)}</span>
                    </div>
                    <ul className={styles.files}>
                      {version.files.map((file) => (
                        <li key={file.id}>
                          <Paperclip size={15} aria-hidden="true" />
                          <span>
                            <button
                              type="button"
                              className={styles.fileName}
                              onClick={() => setPreview(file)}
                            >
                              {file.fileName}
                            </button>
                            <small>{formatFileSize(file.sizeBytes)}</small>
                          </span>
                          <Button
                            size="sm"
                            icon={<Eye size={14} />}
                            onClick={() => setPreview(file)}
                          >
                            Xem
                          </Button>
                        </li>
                      ))}
                    </ul>
                    {version.grade && (
                      <div className={styles.gradeBox}>
                        <strong>
                          {version.grade.score.toLocaleString("vi-VN")} / {displayMax}
                        </strong>
                        {version.grade.feedback?.text && (
                          <p>
                            <b>Nhận xét riêng:</b> {version.grade.feedback.text}
                          </p>
                        )}
                        <small>Cập nhật {formatDateTime(version.grade.gradedAt)}</small>
                      </div>
                    )}
                  </li>
                ))}
              </ol>
            )}
            {history.data?.status && (
              <p className={styles.muted}>
                Trạng thái hiện tại:{" "}
                {submissionStatusLabels[history.data.status] ?? history.data.status}
              </p>
            )}
          </section>
        </>
      ) : (
        <>
          <section className={styles.section}>
            <h3>Lượt làm bài</h3>
            {status.isPending ? (
              <p className={styles.muted}>Đang kiểm tra lượt làm bài…</p>
            ) : status.isError ? (
              <p className={styles.muted}>{assignmentErrorMessage(status.error)}</p>
            ) : status.data ? (
              <>
                <div className={styles.usage}>
                  <div>
                    <strong>{status.data.usedAttempts}</strong>
                    <small>đã dùng</small>
                  </div>
                  <div>
                    <strong>
                      {status.data.remainingAttempts === null ? "∞" : status.data.remainingAttempts}
                    </strong>
                    <small>còn lại</small>
                  </div>
                  <div>
                    <strong>{status.data.maxAttempts ?? "∞"}</strong>
                    <small>tối đa</small>
                  </div>
                </div>
                {status.data.activeAttemptId && (
                  <p className={styles.hint}>
                    <RefreshCw size={14} /> Bạn có một bài đang làm dở. Bấm nút bên dưới để tiếp
                    tục.
                  </p>
                )}
                {!status.data.canResume && !status.data.canStart && (
                  <p className={styles.closedNote}>
                    <Clock3 size={15} /> Hiện không thể bắt đầu lượt mới (hết lượt hoặc bài đã
                    đóng).
                  </p>
                )}
              </>
            ) : null}
          </section>

          <section className={styles.section}>
            <h3>Nhận xét riêng của giáo viên</h3>
            {feedback.isPending ? (
              <p className={styles.muted}>Đang tải nhận xét…</p>
            ) : feedback.data?.text ? (
              <div className={styles.feedback}>
                <p>{feedback.data.text}</p>
                <small>Cập nhật {formatDateTime(feedback.data.updatedAt)}</small>
              </div>
            ) : (
              <p className={styles.muted}>Chưa có nhận xét.</p>
            )}
          </section>
        </>
      )}
    </div>
  );

  return (
    <main className={styles.page}>
      {preview && (
        <AssignmentFilePreview
          key={preview.id}
          classId={assignment.classId}
          assignmentId={assignment.id}
          file={preview}
          onClose={() => setPreview(null)}
        />
      )}
      <div className={styles.pageToolbar}>
        <Button variant="ghost" icon={<ArrowLeft size={16} />} onClick={onClose}>
          Bài tập
        </Button>
        <div className={styles.toolbarActions}>{footer}</div>
      </div>
      <header className={styles.pageHead}>
        <div>
          <h1>{assignment.title}</h1>
          <p>
            {className} · {assignmentKindLabels[assignment.kind]} ·{" "}
            {availabilityLabels[assignment.availability]}
          </p>
        </div>
        <Badge tone="blue">{availabilityLabels[assignment.availability]}</Badge>
      </header>
      <section className={styles.pageCard}>{content}</section>
    </main>
  );
}
