import { ChevronRight, FolderOpen } from "lucide-react";
import { Link } from "react-router-dom";
import { useMyClasses } from "../../hooks/useStudentSpace";
import styles from "./DocumentClasses.module.css";

export function DocumentClasses({ materials = true }: { materials?: boolean }) {
  const classes = useMyClasses();
  const items = classes.data?.items ?? [];

  return (
    <main className={styles.page} aria-labelledby="document-classes-title">
      <h1 id="document-classes-title">
        {materials ? "Chọn lớp để xem tài liệu" : "Lớp học của tôi"}
      </h1>
      {classes.isPending ? (
        <p role="status">Đang tải danh sách lớp…</p>
      ) : classes.isError ? (
        <p role="alert">Không tải được danh sách lớp.</p>
      ) : items.length === 0 ? (
        <p>Bạn chưa có lớp học.</p>
      ) : (
        <ul className={styles.cards}>
          {items.map((item) => (
            <li key={item.id}>
              <Link
                to={`/my-classes/${item.id}${materials ? "?tab=materials" : ""}`}
                className={styles.card}
              >
                <span className={styles.icon} aria-hidden="true">
                  <FolderOpen size={25} />
                </span>
                <span className={styles.details}>
                  <strong>{item.name}</strong>
                  {item.code && <small>{item.code}</small>}
                </span>
                <ChevronRight size={18} aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
