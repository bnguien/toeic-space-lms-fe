import { ArrowLeft, BookOpenCheck } from "lucide-react";
import { useParams } from "react-router-dom";
import teamMascot from "@/assets/mascot/oy2-teamwork.png";
import { AdminPage, ButtonLink, EmptyState, ListHero } from "@/modules/admin";
import { ClassGradebookView } from "../components/ClassGradebookView";

export function TeacherGradebookPage() {
  const { classId } = useParams<{ classId: string }>();

  return (
    <AdminPage
      theme="blue"
      hero={
        <ListHero
          eyebrow="Sổ điểm & Tiến độ"
          icon={<BookOpenCheck size={14} />}
          title="Sổ điểm"
          highlight="lớp học"
          description="Theo dõi điểm bài tập, tỷ lệ hoàn thành, chuyên cần từng học viên và công bố kết quả cho lớp."
          mascot={teamMascot}
          actions={
            <ButtonLink
              to={classId ? `/teacher/classes?class=${classId}` : "/teacher/classes"}
              icon={<ArrowLeft size={15} />}
            >
              Quay lại lớp học
            </ButtonLink>
          }
        />
      }
    >
      {classId ? (
        <ClassGradebookView classId={classId} />
      ) : (
        <EmptyState
          framed
          title="Thiếu mã lớp học"
          description="Vui lòng chọn một lớp từ danh sách lớp được phân công để mở sổ điểm."
          action={<ButtonLink to="/teacher/classes">Danh sách lớp</ButtonLink>}
        />
      )}
    </AdminPage>
  );
}
