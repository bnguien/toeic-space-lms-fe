import { useLocation, useParams } from "react-router-dom";
import { DocumentClasses } from "../components/space/DocumentClasses";
import { LearnView } from "../components/space/LearnView";
import { StatsView } from "../components/space/StatsView";
import { StudentSpaceShell } from "./StudentSpaceShell";

export function StudentSpacePage() {
  const { search } = useLocation();
  const { id: classId } = useParams();
  const tab = new URLSearchParams(search).get("tab");

  return (
    <StudentSpaceShell classId={classId}>
      {tab === "stats" ? (
        <StatsView classId={classId ?? null} />
      ) : tab === "materials" && !classId ? (
        <DocumentClasses />
      ) : (
        <LearnView classId={classId ?? null} />
      )}
    </StudentSpaceShell>
  );
}
