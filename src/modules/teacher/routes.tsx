import type { ReactNode } from "react";
import { Navigate, type RouteObject } from "react-router-dom";
import { MessagingPage } from "@/modules/messaging";
import { PracticeSetEditorPage, PracticeSetManagementPage } from "@/modules/practice";
import { ChangePasswordPage, RequireAuth } from "@/modules/auth";
import { BarTitle, SpacePage, spaceStyles } from "@/shared/components/Space";
import { ButtonLink } from "@/shared/components/ui";
import { Plus } from "lucide-react";
import { AssistantBarButton } from "./assistant/components/AssistantBarButton";
import { BankBar } from "./components/space/BankBar";
import { TeacherLayout } from "./components/TeacherLayout";
import { TeacherBankPage } from "./pages/TeacherBankPage";
import { TeacherClassesPage } from "./pages/TeacherClassesPage";
import { TeacherAllGradebookPage } from "./pages/TeacherAllGradebookPage";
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
      { path: "classes/:classId/gradebook", element: <TeacherGradebookPage /> },
      { path: "gradebook", element: <TeacherAllGradebookPage /> },
      { path: "bank", element: <TeacherBankPage /> },
      {
        path: "messages",
        element: <MessagingPage portal="teacher" barActions={<AssistantBarButton />} />,
      },
      {
        path: "practice-sets",
        element: (
          <PracticeSetManagementPage
            head={
              <BankBar
                view="sets"
                actions={
                  <ButtonLink
                    to="/teacher/practice-sets/create"
                    variant="primary"
                    icon={<Plus size={16} />}
                  >
                    Tạo bộ luyện tập
                  </ButtonLink>
                }
              />
            }
          />
        ),
      },
      { path: "practice-sets/create", element: plain(<PracticeSetEditorPage />) },
      { path: "practice-sets/:id/edit", element: plain(<PracticeSetEditorPage />) },
      { path: "settings", element: <TeacherProfilePage /> },
      {
        path: "change-password",
        element: (
          <SpacePage
            head={
              <BarTitle
                title="Đổi mật khẩu"
                context="Bảo mật tài khoản"
                back={{ label: "Về hồ sơ", to: "/teacher/settings" }}
              />
            }
          >
            <ChangePasswordPage embedded />
          </SpacePage>
        ),
      },
    ],
  },
];
