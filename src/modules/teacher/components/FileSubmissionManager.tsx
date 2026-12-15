import { useMemo, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ArrowLeft,
  Eye,
  ExternalLink,
  FileText,
  Lock,
  RefreshCw,
  Save,
  Search,
} from "lucide-react";
import { Badge, Button, Pagination } from "@/shared/components/ui";
import type { Gradebook } from "../types/teacher-space.types";
import {
  assignmentErrorMessage,
  AssignmentFilePreview,
  formatFileSize,
  gradingStatusLabels,
  submissionStatusLabels,
  useAssignmentSubmissionRoster,
  useGradeAssignmentSubmission,
  useStudentAssignmentSubmissions,
  type AssignmentSubmission,
  type AssignmentFile,
  type ClassAssignment,
} from "@/modules/assignments";
import styles from "./FileSubmissionManager.module.css";

const dateTime = new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short" });
const at = (value: string | null) => (value ? dateTime.format(new Date(value)) : "—");
const PAGE_SIZE = 25;

function GradeForm({
  classId,
  assignmentId,
  studentId,
  version,
  effectiveId,
  published,
  maxScore,
  latestId,
  onSelectVersion,
  onChanged,
}: {
  classId: string;
  assignmentId: string;
  studentId: string;
  version: AssignmentSubmission;
  effectiveId: string | null;
  published: boolean;
  maxScore: number;
  latestId: string | null;
  onSelectVersion: (id: string) => void;
  onChanged?: () => unknown;
}) {
  const grade = useGradeAssignmentSubmission(classId, assignmentId);
  const [score, setScore] = useState(version.grade ? String(version.grade.score) : "");
  const [feedback, setFeedback] = useState(version.grade?.feedback?.text ?? "");
  const [selectEffective, setSelectEffective] = useState(version.id === effectiveId);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const locked = published && version.id === effectiveId;

  const save = async () => {
    const numeric = Number(score);
    if (score.trim() === "" || !Number.isFinite(numeric) || numeric < 0 || numeric > maxScore) {
      setError(`Nhập điểm từ 0 đến ${maxScore}, có tối đa 2 chữ số thập phân.`);
      return;
    }
    if (Math.abs(Math.round(numeric * 100) - numeric * 100) > 1e-8) {
      setError("Điểm chỉ có tối đa 2 chữ số thập phân.");
      return;
    }
    if (feedback.trim().length > 2000) {
      setError("Nhận xét tối đa 2.000 ký tự.");
      return;
    }
    setError("");
    setNotice("");
    try {
      await grade.mutateAsync({
        studentId,
        submissionId: version.id,
        score: numeric,
        feedback: feedback.trim() || null,
        selectEffective,
      });
      setNotice("Đã lưu điểm và nhận xét.");
      await onChanged?.();
    } catch (cause) {
      setError(assignmentErrorMessage(cause));
    }
  };

  return (
    <div className={styles.gradeForm}>
      {(error || notice) && (
        <p className={error ? styles.error : styles.notice} role={error ? "alert" : "status"}>
          {error ? <AlertCircle size={15} /> : <CheckCircle2 size={15} />}
          {error || notice}
        </p>
      )}
      <div className={styles.gradeRow}>
        <label>
          Điểm (0–{maxScore})
          <input
            type="number"
            min={0}
            max={maxScore}
            step={0.01}
            inputMode="decimal"
            value={score}
            onChange={(event) => setScore(event.target.value)}
          />
        </label>
        <label className={styles.check}>
          <input
            type="checkbox"
            checked={selectEffective}
            disabled={published}
            onChange={(event) => setSelectEffective(event.target.checked)}
          />
          Chọn làm kết quả chính thức
        </label>
      </div>
      <label>
        Nhận xét riêng cho học viên (tối đa 2.000 ký tự)
        <textarea
          rows={5}
          maxLength={2000}
          value={feedback}
          onChange={(event) => setFeedback(event.target.value)}
        />
      </label>
      {locked && (
        <p className={styles.warning}>
          <Lock size={15} /> Phiên bản này đang là kết quả công bố. Gỡ công bố ở Sổ điểm rồi quay
          lại để sửa.
        </p>
      )}
      <div className={styles.gradeActions}>
        {latestId && latestId !== version.id && (
          <Button
            size="sm"
            icon={<ExternalLink size={14} />}
            onClick={() => onSelectVersion(latestId)}
          >
            Mở bản mới nhất
          </Button>
        )}
        <Button
          variant="primary"
          icon={<Save size={15} />}
          disabled={grade.isPending || locked}
          onClick={() => void save()}
        >
          {grade.isPending ? "Đang lưu…" : "Lưu điểm"}
        </Button>
      </div>
      <p className={styles.mutedSmall}>
        Điểm 0 là điểm hợp lệ và khác với “chưa chấm”. Việc chọn bản chính thức chỉ áp dụng khi bài
        chưa công bố.
      </p>
    </div>
  );
}

export function FileSubmissionManager({
  classId,
  assignment,
  gradebook,
  initialStudentId,
  onClose,
  onChanged,
  embedded = false,
  selectedStudentId,
}: {
  classId: string;
  assignment: ClassAssignment;
  gradebook?: Gradebook;
  initialStudentId?: string | null;
  onClose: () => void;
  onChanged?: () => unknown;
  embedded?: boolean;
  selectedStudentId?: string | null;
}) {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const roster = useAssignmentSubmissionRoster(classId, assignment.id, page, PAGE_SIZE, true);
  const [studentId, setStudentId] = useState(initialStudentId ?? null);
  const [versionId, setVersionId] = useState<string | null>(null);
  const [preview, setPreview] = useState<AssignmentFile | null>(null);

  const assignmentProgress = gradebook?.assignments.find((item) => item.id === assignment.id);
  const published = Boolean(assignmentProgress?.isPublished);
  const maxScore =
    assignment.maxScore ??
    gradebook?.rows.flatMap((row) => row.cells).find((item) => item.assignmentId === assignment.id)
      ?.maxScore ??
    100;
  const rows = useMemo(() => roster.data?.items ?? [], [roster.data]);
  const filtered = useMemo(
    () =>
      search.trim()
        ? rows.filter((row) =>
            row.name.toLocaleLowerCase("vi").includes(search.trim().toLocaleLowerCase("vi")),
          )
        : rows,
    [rows, search],
  );
  const autoStudent = rows.find((row) => row.latestSubmissionId) ?? rows[0];
  const activeStudentId = embedded
    ? (selectedStudentId ?? null)
    : (studentId ?? autoStudent?.studentId ?? null);
  const submissions = useStudentAssignmentSubmissions(classId, assignment.id, activeStudentId);
  const selectedRow = rows.find((row) => row.studentId === activeStudentId);
  const selectedName =
    selectedRow?.name ?? gradebook?.rows.find((row) => row.studentId === activeStudentId)?.name;
  const cell = gradebook?.rows
    .find((row) => row.studentId === activeStudentId)
    ?.cells.find((item) => item.assignmentId === assignment.id);
  const versions = useMemo(
    () => [...(submissions.data ?? [])].sort((a, b) => b.version - a.version),
    [submissions.data],
  );
  const effectiveId = selectedRow?.effectiveSubmissionId ?? cell?.effectiveSubmissionId ?? null;
  const selectedVersion = versions.find((item) => item.id === versionId) ?? versions[0] ?? null;

  const pages = roster.data ? Math.max(1, Math.ceil(roster.data.totalCount / PAGE_SIZE)) : 1;

  return (
    <main className={embedded ? styles.embedded : styles.page}>
      {preview && (
        <AssignmentFilePreview
          key={preview.id}
          scope="staff"
          classId={classId}
          assignmentId={assignment.id}
          file={preview}
          onClose={() => setPreview(null)}
        />
      )}
      <header className={styles.pageHead}>
        <Button variant="ghost" icon={<ArrowLeft size={16} />} onClick={onClose}>
          Về bài tập của lớp
        </Button>
        <h1>Chấm bài · {assignment.title}</h1>
        <p>
          Điểm tối đa {maxScore.toLocaleString("vi-VN")} ·{" "}
          {published ? "Bài đã công bố điểm" : "Chưa công bố điểm"}
        </p>
      </header>
      <div className={styles.wrap}>
        {published && (
          <p className={styles.warning}>
            <Lock size={16} /> Kết quả đang công bố. Gỡ công bố trong Sổ điểm trước khi sửa điểm của
            phiên bản chính thức; giáo viên vẫn có thể chấm các phiên bản khác.
          </p>
        )}

        <div className={embedded ? styles.singleColumn : styles.columns}>
          {!embedded && (
            <section className={styles.roster} aria-label="Danh sách bài nộp">
              <div className={styles.rosterHead}>
                <strong>Học viên</strong>
                <label className={styles.search}>
                  <Search size={14} aria-hidden="true" />
                  <input
                    value={search}
                    placeholder="Tìm trong trang…"
                    aria-label="Tìm học viên trong trang"
                    onChange={(event) => setSearch(event.target.value)}
                  />
                </label>
              </div>
              {roster.isPending ? (
                <p className={styles.muted}>Đang tải danh sách…</p>
              ) : roster.isError ? (
                <p className={styles.muted}>{assignmentErrorMessage(roster.error)}</p>
              ) : filtered.length === 0 ? (
                <p className={styles.muted}>Không có học viên trong trang này.</p>
              ) : (
                <ul className={styles.students}>
                  {filtered.map((row) => {
                    const gc = gradebook?.rows
                      .find((item) => item.studentId === row.studentId)
                      ?.cells.find((item) => item.assignmentId === assignment.id);
                    return (
                      <li key={row.studentId}>
                        <button
                          type="button"
                          className={styles.student}
                          aria-pressed={row.studentId === activeStudentId}
                          onClick={() => setStudentId(row.studentId)}
                        >
                          <span className={styles.studentName}>
                            <strong>{row.name}</strong>
                            <small>
                              {row.usedAttempts} lượt nộp · {at(row.lastSubmittedAt)}
                            </small>
                          </span>
                          <span className={styles.studentStatus}>
                            <Badge
                              tone={
                                row.status === "Submitted"
                                  ? "green"
                                  : row.status === "Late"
                                    ? "rose"
                                    : row.status === "Overdue"
                                      ? "pearl"
                                      : "neutral"
                              }
                            >
                              {submissionStatusLabels[row.status] ?? row.status}
                            </Badge>
                            {gc?.gradingStatus && (
                              <small>
                                {gradingStatusLabels[gc.gradingStatus ?? ""] ?? gc.gradingStatus}
                              </small>
                            )}
                            {gc?.manualScore != null && (
                              <b>
                                {gc.manualScore.toLocaleString("vi-VN")}/{gc.maxScore ?? maxScore}
                              </b>
                            )}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
              <Pagination
                page={page}
                pages={pages}
                total={roster.data?.totalCount ?? 0}
                pageSize={PAGE_SIZE}
                onChange={(next) => {
                  setPage(next);
                  setStudentId(null);
                }}
              />
            </section>
          )}

          <section className={styles.detail} aria-label="Bài nộp của học viên">
            {!activeStudentId ? (
              <p className={styles.muted}>Chọn một học viên.</p>
            ) : submissions.isPending ? (
              <p className={styles.muted}>
                <RefreshCw size={14} /> Đang tải bài nộp…
              </p>
            ) : submissions.isError ? (
              <p className={styles.muted}>{assignmentErrorMessage(submissions.error)}</p>
            ) : !versions.length ? (
              <p className={styles.muted}>{selectedName ?? "Học viên"} chưa nộp bài.</p>
            ) : (
              <>
                <div className={styles.detailHead}>
                  <div>
                    <strong>{selectedName}</strong>
                    <small>
                      {versions.length} phiên bản · trạng thái{" "}
                      {submissionStatusLabels[selectedRow?.status ?? ""] ?? selectedRow?.status}
                    </small>
                  </div>
                  {effectiveId && (
                    <Badge tone="green">
                      Hiệu lực: phiên bản{" "}
                      {versions.find((item) => item.id === effectiveId)?.version ?? "—"}
                    </Badge>
                  )}
                </div>

                <div className={styles.versionTabs} role="tablist" aria-label="Phiên bản bài nộp">
                  {versions.map((version) => (
                    <button
                      key={version.id}
                      type="button"
                      role="tab"
                      aria-selected={version.id === selectedVersion?.id}
                      onClick={() => setVersionId(version.id)}
                    >
                      <span>V{version.version}</span>
                      <small>{at(version.submittedAt)}</small>
                      {version.id === effectiveId && <Badge tone="green">Chính thức</Badge>}
                    </button>
                  ))}
                </div>

                {selectedVersion && (
                  <>
                    <ul className={styles.files}>
                      {selectedVersion.files.map((file) => (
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

                    {activeStudentId && (
                      <GradeForm
                        key={selectedVersion.id}
                        classId={classId}
                        assignmentId={assignment.id}
                        studentId={activeStudentId}
                        version={selectedVersion}
                        effectiveId={effectiveId}
                        published={published}
                        maxScore={maxScore}
                        latestId={cell?.latestSubmissionId ?? null}
                        onSelectVersion={setVersionId}
                        onChanged={onChanged}
                      />
                    )}
                  </>
                )}
              </>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}
