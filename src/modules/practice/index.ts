export { PracticeSetManagementPage } from "./pages/PracticeSetManagementPage";
export { PracticeSetEditorPage } from "./pages/PracticeSetEditorPage";
export { attemptsApi } from "./api/attempts.api";

/* Learner exam / practice player (ported from TOEIC Space). Wire `practiceRoutes` in the router. */
export { practiceRoutes } from "./routes";
export { ExamConfigDialog } from "./components/space/ExamConfigDialog";
export type { ExamConfigDialogProps } from "./components/space/ExamConfigDialog";
export { practiceExamKeys } from "./api/practice-exam.query-keys";
export {
  useActiveSetAttempt,
  useActiveTestAttempt,
  useAttemptHistory,
  usePracticeStats,
  useSetsProgress,
  useTest,
  useTestsProgress,
} from "./hooks/usePracticeExamQueries";
export { useStartSetAttempt, useStartTestAttempt } from "./hooks/usePracticeExamMutations";
export type {
  Attempt,
  AttemptSummary,
  PracticeStats,
  SetProgress,
  TestProgress,
  ToeicTest,
  ToeicTestDetail,
} from "./types/practice-exam.types";
