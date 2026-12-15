import { useParams } from "react-router-dom";
import { BarActions, BarTitle, SpacePage } from "@/shared/components/Space";
import { ButtonLink, EmptyState } from "@/shared/components/ui";
import { ClassGradebookView } from "../components/ClassGradebookView";

/** Sổ điểm: the same dark page bar as the class space, back to the class it belongs to. */
export function TeacherGradebookPage() {
  const { classId } = useParams<{ classId: string }>();
  const back = {
    label: "Quay lại lớp học",
    to: classId ? `/teacher/classes?class=${classId}` : "/teacher/classes",
  };

  if (!classId) {
    return (
      <SpacePage head={<BarTitle title="Sổ điểm" back={back} />}>
        <EmptyState
          title="Thiếu mã lớp học"
          description="Chọn một lớp trong danh sách lớp để mở sổ điểm."
          action={<ButtonLink to="/teacher/classes">Danh sách lớp</ButtonLink>}
        />
      </SpacePage>
    );
  }

  return (
    <ClassGradebookView
      classId={classId}
      renderHead={({ title, context, actions }) => (
        <>
          <BarTitle title={title} context={context} back={back} />
          {actions && <BarActions>{actions}</BarActions>}
        </>
      )}
    />
  );
}
