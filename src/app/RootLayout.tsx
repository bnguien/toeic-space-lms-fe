import { useCurrentUser } from "@/modules/auth";
import { StudentSpaceShell } from "@/modules/student";
import { NotificationProvider } from "@/modules/notifications";
import { Outlet, useLocation, useMatches } from "react-router-dom";
import { BackToTop } from "@/shared/components/BackToTop/BackToTop";
import { DocumentTitleReset } from "@/shared/components/DocumentTitle/DocumentTitleReset";
import { ToastViewport } from "@/shared/components/ui";
import { isAppRouteHandle } from "@/shared/types/route-handle.types";
import { Navbar } from "@/shared/components/Navbar/Navbar";

export const RootLayout = () => {
  const location = useLocation();
  const matches = useMatches();
  const user = useCurrentUser();
  const isStudentAccountPage =
    user?.role === "User" && /^\/(?:profile|change-password)\/?$/i.test(location.pathname);
  const isAdminRoute =
    location.pathname.startsWith("/admin") && location.pathname !== "/admin/login";
  const isTeacherRoute = location.pathname.startsWith("/teacher");
  const isBare = matches.some(
    (match) => isAppRouteHandle(match.handle) && match.handle.chrome === "bare",
  );

  return (
    <NotificationProvider>
      {/* Before Outlet: resets the tab title first, then the routed page can set its own. */}
      <DocumentTitleReset />
      {!isAdminRoute && !isTeacherRoute && !isBare && !isStudentAccountPage && <Navbar />}
      {isStudentAccountPage ? (
        <StudentSpaceShell>
          <Outlet />
        </StudentSpaceShell>
      ) : (
        <Outlet />
      )}
      {!isBare && <BackToTop />}

      <ToastViewport />
    </NotificationProvider>
  );
};
