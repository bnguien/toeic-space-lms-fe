/**
 * Student portal: one screen, two tabs in the top navbar — Vào học (calendar + today's assignments) and
 * Thống kê (results, attendance). Same space style as the teacher portal. URL: /my-classes[?tab=stats],
 * /my-classes/:id filters to one class (notices link there).
 */
import { BarChart3, BookOpenCheck, LogOut, UserRound } from "lucide-react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { useCurrentUser, useLogout } from "@/modules/auth";
import { NotificationBell } from "@/modules/notifications";
import { normalizeAvatarUrl } from "@/modules/profile";
import { SpaceAvatar, SpaceShell } from "@/shared/components/Space";
import { Menu } from "@/shared/components/ui";
import { LearnView } from "../components/space/LearnView";
import { StatsView } from "../components/space/StatsView";

export function StudentSpacePage() {
  const user = useCurrentUser();
  const logout = useLogout();
  const navigate = useNavigate();
  const location = useLocation();
  const { id: classId } = useParams();
  const stats = new URLSearchParams(location.search).get("tab") === "stats";
  const name = user?.fullName || "Học viên";
  const avatar = user?.avatarUrl ? (normalizeAvatarUrl(user.avatarUrl) ?? user.avatarUrl) : null;
  const base = classId ? `/my-classes/${classId}` : "/my-classes";

  return (
    <SpaceShell
      home="/my-classes"
      role="Học viên"
      tabs={[
        { to: base, label: "Vào học", icon: BookOpenCheck, isActive: () => !stats },
        { to: `${base}?tab=stats`, label: "Thống kê", icon: BarChart3, isActive: () => stats },
      ]}
      end={
        <>
          <NotificationBell />
          <Menu
            portal
            label={`Tài khoản ${name}`}
            variant="ghost"
            icon={<SpaceAvatar name={name} src={avatar} />}
            items={[
              {
                label: "Hồ sơ",
                icon: <UserRound size={15} />,
                onSelect: () => navigate("/profile"),
              },
              {
                label: "Đăng xuất",
                icon: <LogOut size={15} />,
                tone: "danger",
                onSelect: () => logout.mutate(),
              },
            ]}
          />
        </>
      }
    >
      {stats ? <StatsView classId={classId ?? null} /> : <LearnView classId={classId ?? null} />}
    </SpaceShell>
  );
}
