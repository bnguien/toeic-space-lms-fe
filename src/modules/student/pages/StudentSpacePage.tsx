import { useLocation, useParams } from "react-router-dom";
import { spaceStyles } from "@/shared/components/Space";
import { StudentResultsTab } from "../components/StudentResultsTab";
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
      {tab === "classes" ? (
        <DocumentClasses materials={false} />
      ) : tab === "stats" ? (
        <StatsView classId={classId ?? null} />
      ) : (tab === "results" || tab === "grades") && classId ? (
        <div className={spaceStyles.plain}>
          <StudentResultsTab classId={classId} />
        </div>
      ) : tab === "materials" && !classId ? (
        <DocumentClasses />
      ) : (
        <LearnView classId={classId ?? null} />
      )}
    </StudentSpaceShell>
  );
}
