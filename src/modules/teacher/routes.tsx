import type { ReactNode } from "react";
import { Navigate, type RouteObject } from "react-router-dom";
import { MessagingPage } from "@/modules/messaging";
import { PracticeSetEditorPage, PracticeSetManagementPage } from "@/modules/practice";
import { ChangePasswordPage, RequireAuth } from "@/modules/auth";
import { spaceStyles } from "@/shared/components/Space";
import { TeacherLayout } from "./components/TeacherLayout";
import { TeacherBankPage } from "./pages/TeacherBankPage";
import { TeacherClassesPage } from "./pages/TeacherClassesPage";
import { TeacherGradebookPage } from "./pages/TeacherGradebookPage";
import { TeacherSchedulePage } from "./pages/TeacherSchedulePage";
import { TeacherProfilePage } from "./pages/TeacherProfilePage";
import { TeacherAssignmentGradingPage } from "./pages/TeacherAssignmentGradingPage";

/** Single-column pages (question bank, profile) inside the teacher shell. */
const plain = (page: ReactNode) => <div className={spaceStyles.plain}>{page}</div>;

export const teacherRoutes: RouteObject[] = [
  {
    path: "/teacher",
    element: (
      <RequireAuth roles={["Teacher"]}>
        <TeacherLayout />
      </RequireAuth>
    ),
    children: [
      { index: true, element: <Navigate to="schedule" replace /> },
      { path: "schedule", element: <TeacherSchedulePage /> },
      { path: "classes", element: <TeacherClassesPage /> },
      {
        path: "classes/:classId/assignments/:assignmentId/grading",
        element: <TeacherAssignmentGradingPage />,
      },
      { path: "classes/:classId/gradebook", element: plain(<TeacherGradebookPage />) },
      { path: "bank", element: <TeacherBankPage /> },
      { path: "messages", element: <MessagingPage portal="teacher" /> },
      { path: "practice-sets", element: plain(<PracticeSetManagementPage />) },
      { path: "practice-sets/create", element: plain(<PracticeSetEditorPage />) },
      { path: "practice-sets/:id/edit", element: plain(<PracticeSetEditorPage />) },
      { path: "settings", element: plain(<TeacherProfilePage />) },
      { path: "change-password", element: plain(<ChangePasswordPage embedded />) },
    ],
  },
];
