import type { ComponentType } from "react";
import type { RouteObject } from "react-router-dom";

import { RequireAuth } from "@/modules/auth";
import type { AppRouteHandle } from "@/shared/types/route-handle.types";

import { PracticeSetsPage } from "./pages/PracticeSetsPage";

const bare = { chrome: "bare" } satisfies AppRouteHandle;

/** Lazy route showing `Page` to a signed-in learner (role "User"). */
const learnerPage =
  (load: () => Promise<ComponentType>) => async (): Promise<Pick<RouteObject, "element">> => {
    const Page = await load();
    return {
      element: (
        <RequireAuth roles={["User"]}>
          <Page />
        </RequireAuth>
      ),
    };
  };

/**
 * Learner player routes ported from TOEIC Space (`toeic-space-fe` `practice/routes.tsx`). The
 * practice space (`/practice`, `/practice/exam|listening|reading|history`) is deliberately not
 * routed in the LMS; the player's exits go to `/my-classes` instead.
 */
export const practiceRoutes: RouteObject[] = [
  /* Mock exam room (FullTest) */
  {
    path: "/practice/tests/:testId/exam",
    handle: bare,
    lazy: learnerPage(async () => (await import("./pages/ExamRoomPage")).ExamRoomPage),
  },
  /* Practice workspace, its read-only review and the result page */
  {
    path: "/practice/attempts/:attemptId",
    handle: bare,
    lazy: learnerPage(
      async () => (await import("./pages/PracticeWorkspacePage")).PracticeWorkspacePage,
    ),
  },
  {
    path: "/practice/attempts/:attemptId/review",
    handle: bare,
    lazy: async () => {
      const { PracticeWorkspacePage } = await import("./pages/PracticeWorkspacePage");
      return {
        element: (
          <RequireAuth roles={["User"]}>
            <PracticeWorkspacePage reviewOnly />
          </RequireAuth>
        ),
      };
    },
  },
  {
    path: "/practice/attempts/:attemptId/result",
    handle: bare,
    lazy: learnerPage(async () => (await import("./pages/AttemptResultPage")).AttemptResultPage),
  },
  /* Practice sets: catalogue and "Góc luyện tập" (learner setup; staff keep the preview there). */
  {
    path: "/practice/parts",
    element: (
      <RequireAuth roles={["User"]}>
        <PracticeSetsPage />
      </RequireAuth>
    ),
  },
  {
    path: "/practice/parts/:id",
    lazy: async () => {
      const { PracticeSetupPage } = await import("./pages/PracticeSetupPage");
      return {
        element: (
          <RequireAuth roles={["User"]}>
            <PracticeSetupPage />
          </RequireAuth>
        ),
      };
    },
  },
];
