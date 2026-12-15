import { useEffect, useId, useRef } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ArrowLeft, Download, FileText, Maximize2, Music2 } from "lucide-react";
import { Button } from "@/shared/components/ui";
import { materialsApi, type ClassroomMaterial } from "../api/materials.api";
import styles from "./ClassroomMaterials.module.css";

export function MaterialViewer({
  item,
  canManage,
  onClose,
}: {
  item: ClassroomMaterial;
  canManage: boolean;
  onClose: () => void;
}) {
  const headingId = useId();
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    headingRef.current?.focus();
  }, []);
  const imagePreviewRef = useRef<HTMLDivElement>(null);
  const detail = useQuery({
    queryKey: ["classroom-material", item.classId, item.id],
    queryFn: ({ signal }) => materialsApi.get(item.classId, item.id, signal),
    refetchOnMount: "always",
    retry: false,
  });
  const download = useMutation({
    mutationFn: () => materialsApi.downloadUrl(item.classId, item.id),
    onSuccess: ({ downloadUrl }) => window.location.assign(downloadUrl),
  });
  const material = detail.data;
  const available =
    !detail.isError &&
    detail.isFetchedAfterMount &&
    material?.kind === "File" &&
    (canManage || material.status === "Published");

  return (
    <section className={styles.viewer} aria-labelledby={headingId}>
      <header className={styles.viewerBar}>
        <div className={styles.viewerTitle}>
          <FileText size={20} aria-hidden="true" />
          <h2 id={headingId} ref={headingRef} tabIndex={-1}>
            {item.title}
          </h2>
        </div>
        <div className={styles.actions}>
          {available && (
            <Button
              icon={<Download size={16} />}
              disabled={download.isPending}
              onClick={() => {
                if (!download.isPending) download.mutate();
              }}
            >
              {download.isPending ? "Đang chuẩn bị…" : "Tải xuống"}
            </Button>
          )}
          <Button icon={<ArrowLeft size={16} />} aria-label="Đóng trình xem" onClick={onClose}>
            Đóng
          </Button>
        </div>
      </header>
      {item.description && <p className={styles.viewerDescription}>{item.description}</p>}
      {download.isError && (
        <p role="alert" className={styles.viewerDescription}>
          Không thể tải tài liệu.
        </p>
      )}
      <div className={styles.viewerBody}>
        {!detail.isError && !detail.isFetchedAfterMount ? (
          <p role="status">Đang mở tài liệu…</p>
        ) : !available ? (
          <p role="alert">Không thể mở tài liệu.</p>
        ) : (
          (() => {
            if (!material.accessUrl)
              return (
                <div className={styles.viewerState} role="alert">
                  Không lấy được đường dẫn tệp. Hãy thử tải lại tài liệu.
                </div>
              );
            if (material.contentType === "application/pdf")
              return (
                <iframe
                  className={styles.pdfPreview}
                  src={
                    material.accessUrl.includes("#")
                      ? material.accessUrl
                      : `${material.accessUrl}#view=FitH`
                  }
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
    </section>
  );
}
