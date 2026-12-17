import { useEffect, useState, type ReactNode } from "react";
import { MoreVertical, Plus, Trash2 } from "lucide-react";
import { ConfirmDialog } from "@/modules/admin";
import { useCurrentUser } from "@/modules/auth";
import emptyImage from "@/assets/mascot/oy2-empty.png";
import { BarActions, BarTitle, SpacePage, SpaceSection } from "@/shared/components/Space";
import {
  Badge,
  ButtonLink,
  EmptyState,
  MediaCardGrid,
  MediaCardItem,
  Menu,
  Pagination,
} from "@/shared/components/ui";
import { PracticeSetCard } from "../components/PracticeSetCard";
import { practiceSetsApi, type PracticeSet } from "../api/practice-sets.api";
import { usePracticeFilters } from "../hooks/usePracticeFilters";
import { PracticeFilters } from "../components/PracticeFilters";
import { PracticeState } from "../components/PracticeState";
import { usePracticeMutation, usePracticeSets } from "../hooks/usePracticeSets";
import { canManageSet, practiceError, statusLabels } from "../utils/practice";
import styles from "../components/Practice.module.css";

const createLink = (
  <ButtonLink to="/teacher/practice-sets/create" variant="primary" icon={<Plus size={16} />}>
    Tạo bộ luyện tập
  </ButtonLink>
);

const defaultHead = (
  <>
    <BarTitle title="Bộ luyện tập của tôi" />
    <BarActions>{createLink}</BarActions>
  </>
);

/** "Bộ luyện tập của tôi" inside the teacher's bank: `head` is the bank's page bar. */
export function PracticeSetManagementPage({ head = defaultHead }: { head?: ReactNode }) {
  const user = useCurrentUser();
  const { filters, setFilters, page, setPage, search } = usePracticeFilters();
  const [deleting, setDeleting] = useState<PracticeSet | null>(null);
  const query = usePracticeSets({
    ownedOnly: true,
    page,
    pageSize: 12,
    search: search || undefined,
    part: filters.part || undefined,
    kind: filters.kind || undefined,
    level: filters.kind === "Level" && filters.level ? Number(filters.level) : undefined,
    status: filters.status || undefined,
  });
  const remove = usePracticeMutation((id: string) => practiceSetsApi.remove(id));
  const totalPages = query.data?.totalPages;
  const publishedCount = query.data?.items.filter((set) => set.status === "Active").length;
  const draftCount = query.data?.items.filter((set) => set.status === "Draft").length;
  useEffect(() => {
    if (totalPages != null && page > Math.max(1, totalPages)) setPage(Math.max(1, totalPages));
  }, [totalPages, page, setPage]);
  const total = query.data?.totalCount;
  const filtered = Boolean(search || filters.part || filters.kind || filters.status);
  return (
    <SpacePage head={head}>
      <SpaceSection label="Bộ luyện tập của tôi">
        <PracticeFilters
          value={filters}
          onChange={setFilters}
          management
          trailing={
            <span className={styles.count}>
              {total == null ? "…" : <b>{total}</b>} bộ
              {query.data && !query.isPending
                ? ` · ${publishedCount} đã xuất bản · ${draftCount} nháp`
                : ""}
            </span>
          }
        />
        <PracticeState
          pending={query.isPending}
          error={query.error}
          retry={() => void query.refetch()}
        />
        {query.data && query.data.items.length === 0 && (
          <EmptyState
            size="sm"
            image={emptyImage}
            title={filtered ? "Không có bộ nào khớp bộ lọc" : "Bạn chưa có bộ luyện tập"}
            description={
              filtered
                ? "Thử bỏ bớt bộ lọc hoặc đổi từ khoá."
                : "Tạo bộ đầu tiên: chọn Part, chọn câu từ ngân hàng rồi xuất bản cho học viên."
            }
            action={filtered ? undefined : createLink}
          />
        )}
        {query.data && query.data.items.length > 0 && (
          <>
            <MediaCardGrid label="Bộ luyện tập của tôi">
              {query.data.items.map((set, index) => (
                <MediaCardItem key={set.id}>
                  <PracticeSetCard
                    set={set}
                    index={index}
                    to={`/teacher/practice-sets/${set.id}/edit`}
                    action="Chỉnh sửa"
                    corner={
                      <>
                        <Badge
                          tone={
                            set.status === "Active"
                              ? "green"
                              : set.status === "Draft"
                                ? "neutral"
                                : "pearl"
                          }
                          dot
                        >
                          {statusLabels[set.status]}
                        </Badge>
                        {canManageSet(user, set) && (
                          <Menu
                            portal
                            label={`Thao tác ${set.title}`}
                            variant="secondary"
                            icon={<MoreVertical size={16} />}
                            items={[
                              {
                                label: "Xóa",
                                icon: <Trash2 size={15} />,
                                tone: "danger",
                                onSelect: () => {
                                  remove.reset();
                                  setDeleting(set);
                                },
                              },
                            ]}
                          />
                        )}
                      </>
                    }
                  />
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
      </SpaceSection>
      <ConfirmDialog
        open={Boolean(deleting)}
        title="Xóa bộ luyện tập?"
        description={
          deleting?.status === "Active"
            ? `Bộ “${deleting.title}” đang xuất bản. Xóa sẽ khiến học viên không thể mở bộ này.`
            : deleting?.title
        }
        confirmLabel="Xóa"
        tone="danger"
        pending={remove.isPending}
        error={remove.error ? practiceError(remove.error) : null}
        onClose={() => setDeleting(null)}
        onConfirm={() => {
          if (deleting) remove.mutate(deleting.id, { onSuccess: () => setDeleting(null) });
        }}
      />
    </SpacePage>
  );
}
