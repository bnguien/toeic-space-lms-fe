import { FolderOpen, GraduationCap } from "lucide-react";
import emptyImage from "@/assets/mascot/oy2-empty.png";
import { BarTitle, SpacePage } from "@/shared/components/Space";
import {
  EmptyState,
  MediaCard,
  MediaCardGrid,
  MediaCardItem,
  Skeleton,
  cardArt,
} from "@/shared/components/ui";
import { dayMonthText } from "@/shared/utils/datetime";
import { useMyClasses } from "../../hooks/useStudentSpace";

/** "Lớp học của tôi" / "Tài liệu": the same class card as the teacher's class list. */
export function DocumentClasses({ materials = true }: { materials?: boolean }) {
  const classes = useMyClasses();
  const items = classes.data?.items ?? [];
  const title = materials ? "Tài liệu" : "Lớp học của tôi";

  return (
    <SpacePage
      labelledBy="document-classes-title"
      head={
        <BarTitle
          id="document-classes-title"
          title={title}
          context={materials ? "Chọn lớp để xem tài liệu" : `${items.length} lớp`}
        />
      }
    >
      {classes.isPending ? (
        <MediaCardGrid label={title}>
          {[0, 1, 2].map((key) => (
            <MediaCardItem key={key}>
              <Skeleton height={236} />
            </MediaCardItem>
          ))}
        </MediaCardGrid>
      ) : classes.isError ? (
        <EmptyState
          title="Không tải được danh sách lớp"
          description="Kiểm tra kết nối rồi tải lại trang."
        />
      ) : items.length === 0 ? (
        <EmptyState
          image={emptyImage}
          title="Bạn chưa có lớp học"
          description="Khi giáo viên thêm bạn vào lớp, lớp sẽ hiện ở đây."
        />
      ) : (
        <MediaCardGrid label={title}>
          {items.map((item, index) => (
            <MediaCardItem key={item.id}>
              <MediaCard
                title={item.name}
                subtitle={item.code || undefined}
                art={cardArt("class", index)}
                icon={materials ? <FolderOpen size={16} /> : <GraduationCap size={16} />}
                chips={[
                  `GV: ${item.teacherName || "Chưa phân công"}`,
                  ...(item.startDate ? [`Từ ${dayMonthText(item.startDate)}`] : []),
                ]}
                muted={item.status === "Paused" || item.status === "Completed"}
                action={materials ? "Xem tài liệu" : "Vào lớp"}
                to={`/my-classes/${item.id}${materials ? "?tab=materials" : ""}`}
              />
            </MediaCardItem>
          ))}
        </MediaCardGrid>
      )}
    </SpacePage>
  );
}
