import { useNavigate } from "react-router-dom";
import { BarTitle } from "@/shared/components/Space";
import { AllClassesGradebookView } from "../components/AllClassesGradebookView";
import { useGradebookClassOptions } from "../hooks/useGradebookClassOptions";
import { ALL_CLASSES } from "../utils/allClassesGradebook";

/** Sổ điểm of every class of the teacher (/teacher/gradebook). */
export function TeacherAllGradebookPage() {
  const navigate = useNavigate();
  const { classes, options, isPending } = useGradebookClassOptions();

  return (
    <AllClassesGradebookView
      classes={classes}
      classesPending={isPending}
      classOptions={options}
      onClassChange={(value) =>
        value !== ALL_CLASSES && navigate(`/teacher/classes/${value}/gradebook`)
      }
      renderHead={({ title, context }) => (
        <BarTitle
          title={title}
          context={context}
          back={{ label: "Về danh sách lớp", to: "/teacher/classes" }}
        />
      )}
    />
  );
}
