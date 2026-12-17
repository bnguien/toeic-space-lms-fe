import type { RouteObject } from "react-router-dom";
import { RequireAuth } from "@/modules/auth";
import { MessagingPage } from "@/modules/messaging";
import type { AppRouteHandle } from "@/shared/types/route-handle.types";
import { StudentSessionLinkPage } from "./pages/StudentSessionLinkPage";
import { StudentSpacePage } from "./pages/StudentSpacePage";
import { StudentClassSpacePage } from "./pages/StudentClassSpacePage";
import { StudentSpaceShell } from "./pages/StudentSpaceShell";

// The student space draws its own navbar, so the site navbar is hidden.
const bare: AppRouteHandle = { chrome: "bare" };

export const studentRoutes: RouteObject[] = [
  {
    path: "/my-classes",
    handle: bare,
    element: (
      <RequireAuth roles={["User"]}>
        <StudentSpacePage />
      </RequireAuth>
    ),
  },
  {
    // Static segment: ranks above /my-classes/:id.
    path: "/my-classes/messages",
    handle: bare,
    element: (
      <RequireAuth roles={["User"]}>
        <StudentSpaceShell>
          <MessagingPage portal="student" />
        </StudentSpaceShell>
      </RequireAuth>
    ),
  },
  {
    path: "/my-classes/sessions/:sessionId",
    element: (
      <RequireAuth roles={["User"]}>
        <StudentSessionLinkPage />
      </RequireAuth>
    ),
  },
  {
    path: "/my-classes/:id",
    handle: bare,
    element: (
      <RequireAuth roles={["User"]}>
        <StudentClassSpacePage />
      </RequireAuth>
    ),
  },
  {
    path: "/my-classes/:id/assignments/:assignmentId",
    handle: bare,
    element: (
      <RequireAuth roles={["User"]}>
        <StudentClassSpacePage />
      </RequireAuth>
    ),
  },
];
