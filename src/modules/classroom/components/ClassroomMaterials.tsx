import { useEffect, useRef, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Download,
  ExternalLink,
  Eye,
  FileText,
  Link2,
  LoaderCircle,
  Maximize2,
  Music2,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { sessionsApi } from "@/modules/admin";
import { materialsApi, type ClassroomMaterial, type MaterialInput } from "../api/materials.api";
import styles from "./ClassroomMaterials.module.css";

export function ClassroomMaterials({
  classId,
  canManage,
}: {
  classId: string;
  canManage: boolean;
}) {
  const client = useQueryClient();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [externalUrl, setExternalUrl] = useState("");
  const [sessionId, setSessionId] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [status, setStatus] = useState<"Draft" | "Published">("Draft");
  const [error, setError] = useState("");
  const [downloadError, setDownloadError] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingMaterial, setEditingMaterial] = useState<ClassroomMaterial | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editSessionId, setEditSessionId] = useState("");
  const [editFile, setEditFile] = useState<File | null>(null);
  const [editUrl, setEditUrl] = useState("");
  const [editStatus, setEditStatus] = useState<"Draft" | "Published">("Draft");
  const [formKey, setFormKey] = useState(0);
  const [selectedMaterial, setSelectedMaterial] = useState<ClassroomMaterial | null>(null);
  const [scope, setScope] = useState("");
  const imagePreviewRef = useRef<HTMLDivElement>(null);
  const materials = useQuery({
    queryKey: ["classroom-materials", classId],
    queryFn: ({ signal }) => materialsApi.list(classId, signal),
  });
  const sessions = useQuery({
    queryKey: ["class-material-sessions", classId],
    queryFn: ({ signal }) => {
      const now = Date.now();
      const windowMs = 180 * 24 * 60 * 60 * 1000;
      return sessionsApi.list(
        {
          classId,
          from: new Date(now - windowMs).toISOString(),
          to: new Date(now + windowMs).toISOString(),
          page: 1,
          pageSize: 100,
        },
        signal,
      );
    },
    enabled: true,
  });
  const selectedQuery = useQuery({
    queryKey: ["classroom-material", classId, selectedMaterial?.id],
    queryFn: ({ signal }) => materialsApi.get(classId, selectedMaterial!.id, signal),
    enabled: selectedMaterial !== null,
    staleTime: 0,
  });
  const download = useMutation({
    mutationFn: (id: string) => materialsApi.downloadUrl(classId, id),
    onSuccess: ({ downloadUrl }) => window.location.assign(downloadUrl),
    onError: () => setDownloadError("Không thể tải học liệu. Hãy đóng cửa sổ và thử lại."),
  });
  useEffect(() => {
    if (!selectedMaterial && !editingMaterial) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setSelectedMaterial(null);
        setEditingMaterial(null);
      }
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [selectedMaterial, editingMaterial]);
  const refresh = () => client.invalidateQueries({ queryKey: ["classroom-materials", classId] });
  const visibleMaterials = (materials.data ?? []).filter(
    (item) => !scope || item.classSessionId === scope,
  );
  const create = useMutation({
    mutationFn: async () => {
      let objectKey: string | null = null;
      let uploadedFile: Awaited<ReturnType<typeof materialsApi.upload>> | null = null;
      if (file) {
        uploadedFile = await materialsApi.upload(classId, file);
        objectKey = uploadedFile.objectKey;
      }
      const payload: MaterialInput = {
        title,
        description: description || null,
        kind: file ? "File" : "Link",
        classSessionId: sessionId || null,
        objectKey,
        fileName: uploadedFile?.fileName ?? null,
        contentType: uploadedFile?.contentType ?? null,
        sizeBytes: uploadedFile?.sizeBytes ?? null,
        externalUrl: file ? null : externalUrl,
        status,
      };
      return materialsApi.create(classId, payload);
    },
    onSuccess: async () => {
      setTitle("");
      setDescription("");
      setExternalUrl("");
      setSessionId("");
      setFile(null);
      setStatus("Draft");
      setError("");
      setFormKey((k) => k + 1);
      await refresh();
    },
    onError: (cause) =>
      setError(cause instanceof Error ? cause.message : "Không thể lưu học liệu."),
  });
  const remove = useMutation({
    mutationFn: (id: string) => materialsApi.remove(classId, id),
    onSuccess: () => void refresh(),
    onError: () => setError("Không thể xóa học liệu."),
  });
  const changeStatus = useMutation({
    mutationFn: ({ item, next }: { item: ClassroomMaterial; next: "Draft" | "Published" }) =>
      materialsApi.setStatus(classId, item.id, next),
    onSuccess: () => void refresh(),
    onError: () => setError("Không thể cập nhật trạng thái."),
  });
  const edit = useMutation({
    mutationFn: async () => {
      if (!editingMaterial) throw new Error("No material selected");
      const uploaded = editFile ? await materialsApi.upload(classId, editFile) : null;
      return materialsApi.edit(classId, editingMaterial.id, {
        title: editTitle,
        description: editDescription || null,
        classSessionId: editSessionId || null,
        kind: editFile ? "File" : editUrl ? "Link" : editingMaterial.kind,
        objectKey: uploaded?.objectKey ?? null,
        fileName: uploaded?.fileName ?? null,
        contentType: uploaded?.contentType ?? null,
        sizeBytes: uploaded?.sizeBytes ?? null,
        externalUrl: editUrl || null,
        status: editStatus,
      });
    },
    onSuccess: async () => {
      setEditingMaterial(null);
      setEditingId(null);
      await refresh();
    },
    onError: () => {
      setEditingId(null);
      setError("Không thể cập nhật học liệu.");
    },
  });
  const startEdit = (item: ClassroomMaterial) => {
    setEditingMaterial(item);
    setEditTitle(item.title);
    setEditDescription(item.description ?? "");
    setEditSessionId(item.classSessionId ?? "");
    setEditFile(null);
    setEditUrl(item.kind === "Link" ? (item.externalUrl ?? "") : "");
    setEditStatus(item.status);
    setEditingId(item.id);
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    setError("");
    if (!file && !externalUrl.trim()) {
      setError("Chọn tệp hoặc nhập liên kết học liệu.");
      return;
    }
    create.mutate();
  };
  return (
    <section className={styles.panel} aria-labelledby="materials-title">
      <header className={styles.heading}>
        <div>
          <span>CLASSROOM</span>
          <h2 id="materials-title">Học liệu</h2>
        </div>
        <p>Tài liệu theo lớp và từng buổi học</p>
      </header>
      {canManage && (
        <form key={formKey} className={styles.form} onSubmit={submit}>
          <label>
            Tên học liệu
            <input
              required
              maxLength={200}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </label>
          <label>
            Mô tả
            <input
              maxLength={2000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </label>
          <label>
            Phạm vi học liệu
            <select value={sessionId} onChange={(e) => setSessionId(e.target.value)}>
              <option value="">Áp dụng cho cả lớp</option>
              {sessions.data?.items.map((session) => (
                <option key={session.id} value={session.id}>
                  {session.title} ·{" "}
                  {new Intl.DateTimeFormat("vi-VN", { dateStyle: "medium" }).format(
                    new Date(session.startAt),
                  )}
                </option>
              ))}
            </select>
          </label>
          <label>
            Tệp PDF, audio, ảnh hoặc video
            <input
              type="file"
              accept="application/pdf,audio/*,image/*,video/*"
              onChange={(e) => {
                setFile(e.target.files?.[0] ?? null);
                if (e.target.files?.length) {
                  setExternalUrl("");
                }
              }}
            />
          </label>
          <label>
            Hoặc liên kết
            <input
              type="url"
              value={externalUrl}
              onChange={(e) => {
                setExternalUrl(e.target.value);
                if (e.target.value) {
                  setFile(null);
                  const input =
                    e.currentTarget.form?.querySelector<HTMLInputElement>('input[type="file"]');
                  if (input) input.value = "";
                }
              }}
              placeholder="https://..."
            />
          </label>
          <label>
            Trạng thái
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as "Draft" | "Published")}
            >
              <option value="Draft">Bản nháp</option>
              <option value="Published">Đã công bố</option>
            </select>
          </label>
          <button type="submit" disabled={create.isPending}>
            <Plus size={16} />
            {create.isPending ? "Đang lưu..." : "Thêm học liệu"}
          </button>
        </form>
      )}
      {canManage && editingMaterial && (
        <div
          className={styles.editorBackdrop}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setEditingMaterial(null);
          }}
        >
          <section
            className={styles.editorDialog}
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-material-title"
          >
            <header>
              <div>
                <span>CHỈNH SỬA</span>
                <h3 id="edit-material-title">Cập nhật học liệu</h3>
              </div>
              <button type="button" aria-label="Đóng" onClick={() => setEditingMaterial(null)}>
                <X size={20} />
              </button>
            </header>
            <form
              className={styles.editorForm}
              onSubmit={(e) => {
                e.preventDefault();
                if (editingMaterial.kind === "Link" && !editFile && !editUrl.trim()) {
                  setError("Nhập liên kết hoặc chọn tệp thay thế.");
                  return;
                }
                edit.mutate();
              }}
            >
              <label>
                Tên học liệu
                <input
                  required
                  maxLength={200}
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                />
              </label>
              <label>
                Mô tả
                <input
                  maxLength={2000}
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                />
              </label>
              <label>
                Phạm vi
                <select value={editSessionId} onChange={(e) => setEditSessionId(e.target.value)}>
                  <option value="">Áp dụng cho cả lớp</option>
                  {sessions.data?.items.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.title} ·{" "}
                      {new Intl.DateTimeFormat("vi-VN", { dateStyle: "medium" }).format(
                        new Date(s.startAt),
                      )}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Thay bằng tệp
                <input
                  type="file"
                  accept="application/pdf,audio/*,image/*,video/*"
                  onChange={(e) => {
                    setEditFile(e.target.files?.[0] ?? null);
                    if (e.target.files?.length) setEditUrl("");
                  }}
                />
                <small>
                  {editFile
                    ? editFile.name
                    : editingMaterial.fileName || "Để trống để giữ tệp hiện tại"}
                </small>
              </label>
              <label>
                Hoặc liên kết
                <input
                  type="url"
                  value={editUrl}
                  onChange={(e) => {
                    setEditUrl(e.target.value);
                    if (e.target.value) {
                      setEditFile(null);
                      const input =
                        e.currentTarget.form?.querySelector<HTMLInputElement>('input[type="file"]');
                      if (input) input.value = "";
                    }
                  }}
                  placeholder="https://..."
                />
              </label>
              <label>
                Trạng thái
                <select
                  value={editStatus}
                  onChange={(e) => setEditStatus(e.target.value as "Draft" | "Published")}
                >
                  <option value="Draft">Bản nháp</option>
                  <option value="Published">Đã công bố</option>
                </select>
              </label>
              {error && (
                <p className={styles.error} role="alert">
                  {error}
                </p>
              )}
              <footer>
                <button type="button" onClick={() => setEditingMaterial(null)}>
                  Hủy
                </button>
                <button type="submit" disabled={edit.isPending}>
                  {edit.isPending ? "Đang lưu…" : "Lưu thay đổi"}
                </button>
              </footer>
            </form>
          </section>
        </div>
      )}
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
      <div className={styles.scopeTabs}>
        <button type="button" aria-pressed={scope === ""} onClick={() => setScope("")}>
          Toàn khóa
        </button>
        <label htmlFor="material-session-filter">Chọn buổi học</label>
        <select
          id="material-session-filter"
          aria-label="Chọn buổi học"
          value={scope || "__select__"}
          onChange={(e) => setScope(e.target.value === "__select__" ? "" : e.target.value)}
        >
          <option value="__select__">Chọn buổi học</option>
          {sessions.data?.items.map((s) => (
            <option key={s.id} value={s.id}>
              {s.title} ·{" "}
              {new Intl.DateTimeFormat("vi-VN", { dateStyle: "medium" }).format(
                new Date(s.startAt),
              )}
            </option>
          ))}
        </select>
      </div>
      {materials.isPending ? (
        <p role="status">Đang tải học liệu...</p>
      ) : materials.isError ? (
        <p role="alert">Không thể tải học liệu.</p>
      ) : materials.data.length === 0 ? (
        <p className={styles.empty}>Chưa có học liệu được công bố.</p>
      ) : visibleMaterials.length === 0 ? (
        <p className={styles.empty}>Không có học liệu trong phạm vi đã chọn.</p>
      ) : (
        <div className={styles.list}>
          {visibleMaterials.map((item) => (
            <article className={styles.item} key={item.id}>
              <span className={styles.icon}>
                {item.kind === "File" ? <FileText size={18} /> : <Link2 size={18} />}
              </span>
              <div className={styles.info}>
                <strong>{item.title}</strong>
                <small>
                  {item.description || item.fileName || "Học liệu lớp học"}
                  {item.classSessionId ? " · Theo buổi học" : " · Cả lớp"}
                </small>
              </div>
              {canManage && (
                <span className={styles.status}>
                  {item.status === "Draft" ? "Bản nháp" : "Đã công bố"}
                </span>
              )}
              {item.kind === "Link" && item.externalUrl ? (
                <a
                  className={styles.viewButton}
                  href={item.externalUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  <ExternalLink size={15} /> Mở liên kết
                </a>
              ) : (
                <button
                  className={styles.viewButton}
                  type="button"
                  onClick={() => setSelectedMaterial(item)}
                >
                  <Eye size={15} /> {item.contentType?.startsWith("audio/") ? "Nghe" : "Xem"}
                </button>
              )}
              {canManage && (
                <div className={styles.actions}>
                  <button type="button" disabled={edit.isPending} onClick={() => startEdit(item)}>
                    {editingId === item.id ? "Đang sửa..." : "Sửa"}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      changeStatus.mutate({
                        item,
                        next: item.status === "Draft" ? "Published" : "Draft",
                      })
                    }
                  >
                    {item.status === "Draft" ? "Công bố" : "Thu hồi"}
                  </button>
                  <button
                    type="button"
                    aria-label={`Xóa ${item.title}`}
                    onClick={() => remove.mutate(item.id)}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              )}
            </article>
          ))}
        </div>
      )}
      {selectedMaterial && (
        <div
          className={styles.viewerBackdrop}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setSelectedMaterial(null);
          }}
        >
          <section
            className={styles.viewer}
            role="dialog"
            aria-modal="true"
            aria-labelledby="material-viewer-title"
          >
            <header className={styles.viewerHeader}>
              <div className={styles.viewerHeading}>
                <span>
                  {selectedMaterial.kind === "File" ? selectedMaterial.fileName : "LIÊN KẾT NGOÀI"}
                </span>
                <h3 id="material-viewer-title">{selectedMaterial.title}</h3>
                {selectedMaterial.description && <p>{selectedMaterial.description}</p>}
              </div>
              <button
                className={styles.closeViewer}
                type="button"
                autoFocus
                aria-label="Đóng trình xem"
                onClick={() => setSelectedMaterial(null)}
              >
                <X size={20} />
              </button>
            </header>
            <div className={styles.viewerContent}>
              {selectedQuery.isFetching ? (
                <div className={styles.viewerState}>
                  <LoaderCircle className={styles.spinner} size={24} />
                  <span>Đang mở học liệu…</span>
                </div>
              ) : selectedQuery.isError ? (
                <div className={styles.viewerState} role="alert">
                  Không thể mở học liệu. Hãy đóng cửa sổ và thử lại.
                </div>
              ) : (
                (() => {
                  const material = selectedQuery.data;
                  if (!material) return null;
                  if (material.kind === "Link" && material.externalUrl)
                    return (
                      <div className={styles.externalPreview}>
                        <span className={styles.externalIcon}>
                          <ExternalLink size={24} />
                        </span>
                        <strong>Học liệu này được lưu ở một trang web bên ngoài.</strong>
                        <a href={material.externalUrl} target="_blank" rel="noreferrer">
                          Mở liên kết <ExternalLink size={15} />
                        </a>
                      </div>
                    );
                  if (!material.accessUrl)
                    return (
                      <div className={styles.viewerState} role="alert">
                        Không lấy được đường dẫn tệp. Hãy thử tải lại học liệu.
                      </div>
                    );
                  if (material.contentType === "application/pdf")
                    return (
                      <iframe
                        className={styles.pdfPreview}
                        src={material.accessUrl}
                        title={`PDF: ${material.title}`}
                      />
                    );
                  if (material.contentType?.startsWith("image/"))
                    return (
                      <div ref={imagePreviewRef} className={styles.imagePreview}>
                        <img src={material.accessUrl} alt={material.title} />
                        <button
                          className={styles.fullscreenButton}
                          type="button"
                          onClick={() => void imagePreviewRef.current?.requestFullscreen?.()}
                        >
                          <Maximize2 size={16} /> Toàn màn hình
                        </button>
                      </div>
                    );
                  if (material.contentType?.startsWith("audio/"))
                    return (
                      <div className={styles.mediaPreview}>
                        <span className={styles.mediaIcon}>
                          <Music2 size={28} />
                        </span>
                        <strong>{material.fileName}</strong>
                        <audio controls preload="metadata" src={material.accessUrl}>
                          Trình duyệt không hỗ trợ phát audio.
                        </audio>
                      </div>
                    );
                  if (material.contentType?.startsWith("video/"))
                    return (
                      <div className={styles.videoPreview}>
                        <video controls playsInline preload="metadata" src={material.accessUrl}>
                          Trình duyệt không hỗ trợ phát video.
                        </video>
                      </div>
                    );
                  return (
                    <div className={styles.externalPreview}>
                      <span className={styles.externalIcon}>
                        <FileText size={24} />
                      </span>
                      <strong>Định dạng này chưa có xem trước.</strong>
                      <span>{material.fileName}</span>
                    </div>
                  );
                })()
              )}
            </div>
            <footer className={styles.viewerFooter}>
              <span>
                {selectedMaterial.kind === "File"
                  ? `${selectedMaterial.contentType ?? "Tệp"}${selectedMaterial.sizeBytes ? ` · ${formatSize(selectedMaterial.sizeBytes)}` : ""}`
                  : "Liên kết web"}
              </span>
              <div className={styles.viewerActions}>
                {downloadError && (
                  <span className={styles.downloadError} role="alert">
                    {downloadError}
                  </span>
                )}
                {selectedQuery.data?.kind === "File" && (
                  <button
                    className={styles.downloadButton}
                    type="button"
                    disabled={download.isPending}
                    onClick={() => {
                      setDownloadError("");
                      download.mutate(selectedMaterial.id);
                    }}
                  >
                    <Download size={16} /> {download.isPending ? "Đang chuẩn bị…" : "Tải xuống"}
                  </button>
                )}
              </div>
            </footer>
          </section>
        </div>
      )}
    </section>
  );
}

function formatSize(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
