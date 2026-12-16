import { useNavigate, useParams } from "react-router-dom";
import { BarActions, BarTitle, SpacePage } from "@/shared/components/Space";
import { ButtonLink, EmptyState } from "@/shared/components/ui";
import { ClassGradebookView } from "../components/ClassGradebookView";
import { useGradebookClassOptions } from "../hooks/useGradebookClassOptions";
import { ALL_CLASSES } from "../utils/allClassesGradebook";

/** Sổ điểm: the same dark page bar as the class space, back to the class it belongs to. */
export function TeacherGradebookPage() {
  const { classId } = useParams<{ classId: string }>();
  const navigate = useNavigate();
  // "Tất cả lớp" and every class of the teacher, for the class switch.
  const { options: classOptions } = useGradebookClassOptions();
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
      // A new class starts with fresh search, filters and page.
      key={classId}
      classId={classId}
      // Wait for the list, so the switch never offers only the current class.
      classOptions={classOptions.length > 1 ? classOptions : undefined}
      onClassChange={(next) =>
        navigate(next === ALL_CLASSES ? "/teacher/gradebook" : `/teacher/classes/${next}/gradebook`)
      }
      renderHead={({ title, context, actions }) => (
        <>
          <BarTitle title={title} context={context} back={back} />
          {actions && <BarActions>{actions}</BarActions>}
        </>
      )}
    />
  );
}
