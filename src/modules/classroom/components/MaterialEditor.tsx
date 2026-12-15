import { useId, useRef, useState, type FormEvent } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { isAxiosError } from "axios";
import { Modal, sessionsApi, type SessionView } from "@/modules/admin";
import { Button } from "@/shared/components/ui";
import { Select } from "@/shared/components/Select";
import { materialsApi, type ClassroomMaterial, type MaterialInput } from "../api/materials.api";
import styles from "./ClassroomMaterials.module.css";

import { formatMaterialSession, type MaterialSession } from "./materialSession";

const day = 86_400_000;

function uploadErrorMessage(cause: unknown) {
  if (!isAxiosError<{ code?: string }>(cause)) return "Không thể tải tệp lên. Vui lòng thử lại.";
  if (cause.code === "ECONNABORTED" || cause.code === "ETIMEDOUT")
    return "Tải tệp quá thời gian chờ. Kiểm tra kết nối rồi thử lại.";
  const response = cause.response;
  if (!response) return "Không kết nối được với API tải tệp. Kiểm tra kết nối rồi thử lại.";
  if (response.data?.code === "invalid_material_file")
    return "Máy chủ chỉ nhận PDF, âm thanh, ảnh hoặc video hợp lệ, tối đa 50 MB.";
  switch (response.status) {
    case 401:
      return "Phiên đăng nhập đã hết. Vui lòng đăng nhập lại.";
    case 403:
      return "Bạn không có quyền tải tài liệu lên lớp này.";
    case 404:
      return "Không tìm thấy lớp hoặc API tải tài liệu (HTTP 404).";
    case 413:
      return "Tệp vượt quá giới hạn tải lên của máy chủ (HTTP 413).";
    case 415:
      return "Máy chủ không đọc được định dạng yêu cầu tải tệp (HTTP 415).";
    default:
      return `Máy chủ trả về HTTP ${response.status} khi tải tệp. Vui lòng thử lại.`;
  }
}

async function listSessions(
  classId: string,
  startDate: string | null | undefined,
  endDate: string | null | undefined,
  signal: AbortSignal,
) {
  const result = new Map<string, SessionView>();
  const now = Date.now();
  const start = Date.parse(startDate ?? "");
  const end = Date.parse(endDate ?? "");
  const from = Number.isFinite(start) ? start - day : Math.min(now - 180 * day, end || now);
  const to = Number.isFinite(end) ? end + 2 * day : Math.max(now + 180 * day, from + 180 * day);
  for (let since = from; since < to; since += 365 * day) {
    for (let page = 1; ; page += 1) {
      const batch = await sessionsApi.list(
        {
          classId,
          from: new Date(since).toISOString(),
          to: new Date(Math.min(since + 365 * day, to)).toISOString(),
          page,
          pageSize: 100,
        },
        signal,
      );
      for (const session of batch.items) result.set(session.id, session);
      if (!batch.items.length || page * batch.pageSize >= batch.totalCount) break;
    }
  }
  return [...result.values()];
}

export function MaterialEditor({
  classId,
  item,
  session,
  itemSessionLabel,
  startDate,
  endDate,
  onClose,
  onSaved,
}: {
  classId: string;
  item?: ClassroomMaterial;
  session?: MaterialSession;
  itemSessionLabel?: string;
  startDate?: string | null;
  endDate?: string | null;
  onClose: () => void;
  onSaved: (item: ClassroomMaterial) => Promise<void>;
}) {
  const formId = useId();
  const scopeId = useId();
  const [title, setTitle] = useState(item?.title ?? "");
  const [description, setDescription] = useState(item?.description ?? "");
  const [sessionId, setSessionId] = useState(session?.id ?? item?.classSessionId ?? "");
  const [file, setFile] = useState<File | null>(null);
  const [url, setUrl] = useState(item?.externalUrl ?? "");
  const [error, setError] = useState("");
  const submitting = useRef(false);
  const uploaded = useRef<{
    file: File;
    data: Awaited<ReturnType<typeof materialsApi.upload>>;
  } | null>(null);
  const sessions = useQuery({
    queryKey: ["class-material-sessions", classId, startDate, endDate],
    queryFn: ({ signal }) => listSessions(classId, startDate, endDate, signal),
    enabled: !session,
    staleTime: 30_000,
    retry: false,
  });
  const save = useMutation({
    mutationFn: async (status: ClassroomMaterial["status"]) => {
      if (file && uploaded.current?.file !== file) {
        try {
          uploaded.current = { file, data: await materialsApi.upload(classId, file) };
        } catch (cause) {
          throw new Error(uploadErrorMessage(cause), { cause });
        }
      }
      const attachment = file ? uploaded.current?.data : undefined;
      const kind = file || !url.trim() ? "File" : "Link";
      const payload: MaterialInput = {
        title: title.trim(),
        description: description.trim() || null,
        classSessionId: sessionId || null,
        kind,
        objectKey: attachment?.objectKey ?? null,
        fileName: attachment?.fileName ?? null,
        contentType: attachment?.contentType ?? null,
        sizeBytes: attachment?.sizeBytes ?? null,
        externalUrl: kind === "Link" ? url.trim() : null,
        status,
      };
      try {
        return await (item
          ? materialsApi.edit(classId, item.id, payload)
          : materialsApi.create(classId, payload));
      } catch {
        throw new Error("Không thể lưu tài liệu. Kiểm tra quyền truy cập, phạm vi hoặc thử lại.");
      }
    },
    onSuccess: onSaved,
    onError: (cause) => setError(cause.message),
    onSettled: () => {
      submitting.current = false;
    },
  });

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting.current) return;
    const status =
      (event.nativeEvent as SubmitEvent).submitter?.getAttribute("value") === "Published"
        ? "Published"
        : "Draft";
    if (!title.trim()) return setError("Nhập tên tài liệu.");
    if (!file && !url.trim() && item?.kind !== "File")
      return setError("Chọn tệp hoặc nhập liên kết tài liệu.");
    if (file && (!file.size || file.size > 50 * 1024 * 1024))
      return setError("Chọn tệp có dung lượng lớn hơn 0 và tối đa 50 MB.");
    if (!file && url.trim() && !/^https?:\/\//i.test(url.trim()))
      return setError("Nhập liên kết HTTP hoặc HTTPS.");
    submitting.current = true;
    setError("");
    save.mutate(status);
  };

  return (
    <Modal
      open
      wide
      title={item ? "Cập nhật tài liệu" : session ? "Chia sẻ tài liệu" : "Thêm tài liệu"}
      busy={save.isPending}
      onClose={onClose}
      footer={
        <>
          {save.isPending && <span role="status">Đang xử lý…</span>}
          <Button disabled={save.isPending} onClick={onClose}>
            Hủy
          </Button>
          <Button type="submit" form={formId} value="Draft" disabled={save.isPending}>
            Lưu bản nháp
          </Button>
          <Button
            type="submit"
            form={formId}
            value="Published"
            variant="primary"
            disabled={save.isPending}
          >
            Xuất bản
          </Button>
        </>
      }
    >
      <form id={formId} className={styles.editorForm} onSubmit={submit}>
        <fieldset disabled={save.isPending}>
          <label>
            Tên tài liệu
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
          <div className={styles.scopeField}>
            <label htmlFor={scopeId}>Phạm vi tài liệu</label>
            {session ? (
              <input id={scopeId} readOnly value={formatMaterialSession(session)} />
            ) : (
              <Select
                id={scopeId}
                value={sessionId}
                onChange={setSessionId}
                disabled={save.isPending}
                options={[
                  { value: "", label: "Tài liệu chung" },
                  ...(item?.classSessionId &&
                  !sessions.data?.some((entry) => entry.id === item.classSessionId)
                    ? [
                        {
                          value: item.classSessionId,
                          label: itemSessionLabel ?? "Buổi học hiện tại",
                        },
                      ]
                    : []),
                  ...(sessions.data ?? []).map((entry) => ({
                    value: entry.id,
                    label: formatMaterialSession(entry),
                  })),
                ]}
              />
            )}
          </div>
          {!session && sessions.isPending && <p role="status">Đang tải danh sách buổi học…</p>}
          {!session && sessions.isError && (
            <p role="alert">
              Không tải được danh sách buổi học.{" "}
              <button type="button" onClick={() => void sessions.refetch()}>
                Thử lại
              </button>
            </p>
          )}
          <label>
            Tệp PDF, audio, ảnh hoặc video (tối đa 50 MB)
            <input
              type="file"
              accept="application/pdf,audio/*,image/*,video/*"
              onChange={(e) => {
                const next = e.target.files?.[0] ?? null;
                setFile(next);
                if (next) setUrl("");
              }}
            />
            {item?.fileName && !file && !url && <small>Tệp hiện tại · {item.fileName}</small>}
          </label>
          <label>
            Hoặc liên kết ngoài
            <input
              type="url"
              placeholder="https://…"
              maxLength={2048}
              value={url}
              onChange={(e) => {
                setUrl(e.target.value);
                if (!e.target.value) return;
                setFile(null);
                const input =
                  e.currentTarget.form?.querySelector<HTMLInputElement>('input[type="file"]');
                if (input) input.value = "";
              }}
            />
          </label>
        </fieldset>
        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}
      </form>
    </Modal>
  );
}
