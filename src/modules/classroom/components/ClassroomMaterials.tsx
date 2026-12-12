import { useId, useMemo, useState } from "react";
import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { ExternalLink, FileText, Link2, Music2, Plus, Trash2 } from "lucide-react";
import { Button, ConfirmDialog, Modal, sessionsApi } from "@/modules/admin";
import { Select } from "@/shared/components/Select";
import { spaceStyles } from "@/shared/components/Space";
import { Segmented } from "@/shared/components/ui";
import { materialsApi, type ClassroomMaterial } from "../api/materials.api";
import { MaterialEditor } from "./MaterialEditor";
import { formatMaterialSession, type MaterialSession } from "./materialSession";
import { MaterialViewer } from "./MaterialViewer";
import styles from "./ClassroomMaterials.module.css";

const scopes = [
  { value: "all", label: "Tất cả" },
  { value: "general", label: "Tài liệu chung" },
  { value: "session", label: "Theo buổi" },
] as const;

export function ClassroomMaterials({
  classId,
  canManage,
  session,
  startDate,
  endDate,
  bare = false,
}: {
  classId: string;
  canManage: boolean;
  session?: MaterialSession;
  startDate?: string | null;
  endDate?: string | null;
  bare?: boolean;
}) {
  const headingId = useId();
  const client = useQueryClient();
  const [scope, setScope] = useState<(typeof scopes)[number]["value"]>("all");
  const [sessionFilter, setSessionFilter] = useState("");
  const [editor, setEditor] = useState<ClassroomMaterial | "new" | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<ClassroomMaterial | null>(null);
  const queryKey = ["classroom-materials", classId];
  const materials = useQuery({
    queryKey,
    queryFn: ({ signal }) => materialsApi.list(classId, signal),
    refetchInterval: canManage ? false : 30_000,
    retry: false,
  });
  const visible = useMemo(
    () => (materials.data ?? []).filter((item) => canManage || item.status === "Published"),
    [materials.data, canManage],
  );
  const groups = useMemo(() => {
    const bySession = new Map<string, ClassroomMaterial[]>();
    for (const item of visible) {
      if (!item.classSessionId) continue;
      const group = bySession.get(item.classSessionId) ?? [];
      group.push(item);
      bySession.set(item.classSessionId, group);
    }
    return bySession;
  }, [visible]);
  const details = useQueries({
    queries: session
      ? []
      : [...groups.keys()].map((id) => ({
          queryKey: ["class-material-session", id],
          queryFn: ({ signal }: { signal: AbortSignal }) => sessionsApi.get(id, signal),
          staleTime: 60_000,
          retry: false,
        })),
  });
  const sessionChoices = [...groups.keys()]
    .map((id, index) => ({
      id,
      detail: details[index]?.data,
      label: details[index]?.data ? formatMaterialSession(details[index].data) : `Buổi học · ${id}`,
    }))
    .sort((a, b) => (a.detail?.startAt ?? "").localeCompare(b.detail?.startAt ?? ""));
  const labels = new Map(sessionChoices.map(({ id, label }) => [id, label]));
  if (session) labels.set(session.id, formatMaterialSession(session));
  const activeFilter = groups.has(sessionFilter) ? sessionFilter : "";
  const shown = visible.filter((item) => {
    if (session) return item.classSessionId === session.id;
    if (scope === "general") return item.classSessionId === null;
    if (scope === "session")
      return item.classSessionId && (!activeFilter || item.classSessionId === activeFilter);
    return true;
  });
  const current = !materials.isError ? shown.find((item) => item.id === selected) : undefined;

  const refresh = async (item?: ClassroomMaterial, removedId?: string) => {
    await client.cancelQueries({ queryKey });
    client.setQueryData<ClassroomMaterial[]>(queryKey, (rows) => {
      if (!rows) return rows;
      if (!item) return rows.filter((row) => row.id !== removedId);
      return rows.some((row) => row.id === item.id)
        ? rows.map((row) => (row.id === item.id ? item : row))
        : [item, ...rows];
    });
    await Promise.all([
      client.invalidateQueries({ queryKey }),
      client.invalidateQueries({
        queryKey: ["classroom-material", classId, item?.id ?? removedId],
      }),
    ]);
  };
  const changeStatus = useMutation({
    mutationFn: (item: ClassroomMaterial) =>
      materialsApi.setStatus(classId, item.id, item.status === "Draft" ? "Published" : "Draft"),
    onSuccess: (item) => refresh(item),
  });
  const remove = useMutation({
    mutationFn: (id: string) => materialsApi.remove(classId, id),
    onSuccess: async (_, id) => {
      await refresh(undefined, id);
      setDeleting(null);
    },
  });
  const busy = changeStatus.isPending || remove.isPending;

  const renderRow = (item: ClassroomMaterial) => {
    const url = item.externalUrl;
    const audio = item.contentType?.startsWith("audio/");
    const type =
      item.kind === "Link"
        ? "Liên kết"
        : (item.fileName?.match(/\.([^.]+)$/)?.[1]?.toUpperCase() ?? item.contentType ?? "Tệp");
    return (
      <article className={styles.item} key={item.id}>
        <span className={styles.icon} aria-hidden="true">
          {item.kind === "Link" ? (
            <Link2 size={18} />
          ) : audio ? (
            <Music2 size={18} />
          ) : (
            <FileText size={18} />
          )}
        </span>
        <div className={styles.info}>
          {item.kind === "File" ? (
            <button type="button" className={styles.fileName} onClick={() => setSelected(item.id)}>
              {item.title}
            </button>
          ) : (
            <strong>{item.title}</strong>
          )}
          <small>
            {type} · {item.classSessionId ? labels.get(item.classSessionId) : "Tài liệu chung"}
          </small>
          {item.description && <small>{item.description}</small>}
        </div>
        {canManage && (
          <span className={styles.status}>
            {item.status === "Draft" ? "Bản nháp" : "Đã xuất bản"}
          </span>
        )}
        <div className={styles.actions}>
          {item.kind === "Link" && url && /^https?:\/\//i.test(url) && (
            <a className={styles.viewButton} href={url} target="_blank" rel="noreferrer">
              <ExternalLink size={15} /> Mở liên kết
            </a>
          )}
          {item.kind === "File" && (
            <Button size="sm" onClick={() => setSelected(item.id)}>
              {audio ? "Nghe" : "Xem / tải"}
            </Button>
          )}
          {canManage && (
            <>
              <Button size="sm" disabled={busy} onClick={() => setEditor(item)}>
                Sửa
              </Button>
              <Button
                size="sm"
                disabled={busy}
                onClick={() => {
                  if (!busy) changeStatus.mutate(item);
                }}
              >
                {item.status === "Draft" ? "Xuất bản" : "Thu hồi"}
              </Button>
              <Button
                size="sm"
                variant="danger-outline"
                disabled={busy}
                aria-label={`Xóa ${item.title}`}
                icon={<Trash2 size={15} />}
                onClick={() => {
                  remove.reset();
                  setDeleting(item);
                }}
              />
            </>
          )}
        </div>
      </article>
    );
  };

  const viewer = current && (
    <MaterialViewer
      key={current.id}
      item={current}
      canManage={canManage}
      onClose={() => setSelected(null)}
    />
  );
  if (viewer && !session) return viewer;

  return (
    <section
      className={`${styles.panel} ${bare ? styles.bare : ""}`}
      aria-labelledby={bare ? undefined : headingId}
      aria-label={bare ? "Tài liệu lớp học" : undefined}
    >
      {(!bare || canManage) && (
        <header className={styles.heading}>
          {!bare && <h2 id={headingId}>Tài liệu</h2>}
          {canManage && (
            <button
              type="button"
              className={spaceStyles.headButton}
              disabled={busy}
              onClick={() => setEditor("new")}
            >
              <Plus size={15} /> {session ? "Chia sẻ tài liệu" : "Thêm tài liệu"}
            </button>
          )}
        </header>
      )}
      {!session && (
        <div className={styles.scopeTabs}>
          <Segmented
            label="Phạm vi tài liệu"
            options={scopes}
            value={scope}
            onChange={setScope}
            className={`${styles.scopeOptions} ${bare ? styles.scopeFilter : ""}`}
          />
          {scope === "session" && (
            <Select
              aria-label="Chọn buổi học"
              className={styles.sessionFilter}
              value={activeFilter}
              onChange={setSessionFilter}
              options={[
                { value: "", label: "Tất cả buổi học" },
                ...sessionChoices.map(({ id, label }) => ({ value: id, label })),
              ]}
            />
          )}
        </div>
      )}
      {changeStatus.isError && (
        <p role="alert" className={styles.error}>
          Không thể cập nhật trạng thái tài liệu.
        </p>
      )}
      {materials.isPending ? (
        <p role="status">Đang tải tài liệu…</p>
      ) : materials.isError ? (
        <p role="alert" className={styles.error}>
          Không thể tải tài liệu.{" "}
          <button type="button" onClick={() => void materials.refetch()}>
            Thử lại
          </button>
        </p>
      ) : !shown.length ? (
        <p className={styles.empty}>
          {canManage
            ? "Chưa có tài liệu trong phạm vi này."
            : "Chưa có tài liệu được xuất bản trong phạm vi này."}
        </p>
      ) : !session && scope === "session" ? (
        <div className={styles.list}>
          {sessionChoices
            .filter(({ id }) => !activeFilter || id === activeFilter)
            .map(({ id, label }) => (
              <section className={styles.list} key={id}>
                <h3 className={styles.groupTitle}>{label}</h3>
                {groups.get(id)?.map(renderRow)}
              </section>
            ))}
        </div>
      ) : (
        <div className={styles.list}>{shown.map(renderRow)}</div>
      )}
      {canManage && editor && (
        <MaterialEditor
          classId={classId}
          item={editor === "new" ? undefined : editor}
          session={session}
          startDate={startDate}
          endDate={endDate}
          itemSessionLabel={
            editor !== "new" && editor.classSessionId
              ? labels.get(editor.classSessionId)
              : undefined
          }
          onClose={() => setEditor(null)}
          onSaved={async (item) => {
            await refresh(item);
            setEditor(null);
          }}
        />
      )}
      {canManage && deleting && (
        <ConfirmDialog
          open
          title="Xóa tài liệu?"
          description={deleting.title}
          confirmLabel="Xóa"
          tone="danger"
          pending={remove.isPending}
          error={remove.isError ? "Không thể xóa tài liệu." : undefined}
          onClose={() => setDeleting(null)}
          onConfirm={() => {
            if (!busy) remove.mutate(deleting.id);
          }}
        />
      )}
      {viewer && session && (
        <Modal open title="Tài liệu buổi học" onClose={() => setSelected(null)} width={1260}>
          {viewer}
        </Modal>
      )}
    </section>
  );
}
