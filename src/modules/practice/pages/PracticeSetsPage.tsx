import { useEffect } from "react";
import { MediaCardGrid, MediaCardItem, Pagination } from "@/shared/components/ui";
import { PracticeSetCard } from "../components/PracticeSetCard";

import { usePracticeFilters } from "../hooks/usePracticeFilters";
import { PracticeFilters } from "../components/PracticeFilters";
import { PracticeState } from "../components/PracticeState";
import { usePracticeSets } from "../hooks/usePracticeSets";
import styles from "../components/Practice.module.css";

export function PracticeSetsPage() {
  const { filters, setFilters, page, setPage, search } = usePracticeFilters();
  const query = usePracticeSets({
    page,
    pageSize: 12,
    status: "Active",
    search: search || undefined,
    part: filters.part || undefined,
    kind: filters.kind || undefined,
    level: filters.kind === "Level" && filters.level ? Number(filters.level) : undefined,
  });
  const totalPages = query.data?.totalPages;
  useEffect(() => {
    if (totalPages != null && page > Math.max(1, totalPages)) setPage(Math.max(1, totalPages));
  }, [totalPages, page, setPage]);
  return (
    <>
      <main className={`${styles.page} ${styles.student}`}>
        <p className={styles.eyebrow}>LUYỆN THI / LUYỆN THEO PART</p>
        <h1>Bộ luyện tập TOEIC</h1>
        <p>Chọn Part, chủ đề hoặc cấp độ và xem câu hỏi kèm lời giải.</p>
        <PracticeFilters
          value={filters}
          onChange={setFilters}
          trailing={
            query.data ? (
              <span className={styles.count}>
                <b>{query.data.totalCount}</b> bộ
              </span>
            ) : undefined
          }
        />
        <PracticeState
          pending={query.isPending}
          error={query.error}
          retry={() => void query.refetch()}
        />
        {query.data && (
          <>
            {query.data.items.length === 0 && (
              <PracticeState empty="Chưa có bộ luyện tập phù hợp." />
            )}
            <MediaCardGrid label="Bộ luyện tập">
              {query.data.items.map((set, index) => (
                <MediaCardItem key={set.id}>
                  <PracticeSetCard set={set} index={index} to={`/practice/parts/${set.id}`} />
                </MediaCardItem>
              ))}
            </MediaCardGrid>
            <div className={styles.pager}>
              <Pagination
                page={page}
                pages={query.data.totalPages}
                total={query.data.totalCount}
                pageSize={12}
                onChange={setPage}
              />
            </div>
          </>
        )}
      </main>
    </>
  );
}
