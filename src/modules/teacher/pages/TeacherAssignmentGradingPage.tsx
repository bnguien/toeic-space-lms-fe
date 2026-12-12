import { Navigate, useParams, useSearchParams } from "react-router-dom";

export function TeacherAssignmentGradingPage() {
  const { classId = "", assignmentId = "" } = useParams();
  const [params] = useSearchParams();
  const target = new URLSearchParams({
    class: classId,
    view: "assignments",
    assignment: assignmentId,
  });
  const student = params.get("student");
  if (student) target.set("student", student);
  return <Navigate replace to={`/teacher/classes?${target.toString()}`} />;
}
