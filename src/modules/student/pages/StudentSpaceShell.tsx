import type { ReactNode } from "react";
import {
  BarChart3,
  BookOpenCheck,
  History,
  House,
  KeyRound,
  LogOut,
  MessageCircle,
  UserRound,
} from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";
import { useCurrentUser, useLogout } from "@/modules/auth";
import { useMessagingSession } from "@/modules/messaging";
import { NotificationBell } from "@/modules/notifications";
import { normalizeAvatarUrl } from "@/modules/profile";
import { SpaceAvatar, SpaceShell } from "@/shared/components/Space";
import { Menu } from "@/shared/components/ui";

const home = "/my-classes";
export const STUDENT_MESSAGES_PATH = `${home}/messages`;

export function StudentSpaceShell({
  classId,
  children,
}: {
  classId?: string;
  children: ReactNode;
}) {
  const base = classId ? `${home}/${classId}` : home;
  const user = useCurrentUser();
  const logout = useLogout();
  const navigate = useNavigate();
  const location = useLocation();
  const tab = new URLSearchParams(location.search).get("tab");
  const inClassSpace = location.pathname === base || location.pathname === `${base}/`;
  const stats = tab === "stats" || tab === "results" || tab === "grades";
  const inMessages = location.pathname.startsWith(STUDENT_MESSAGES_PATH);
  const unreadMessages = useMessagingSession();
  const name = user?.fullName || "Học viên";
  const avatar = user?.avatarUrl ? (normalizeAvatarUrl(user.avatarUrl) ?? user.avatarUrl) : null;

  return (
    <SpaceShell
      home={home}
      role="Học viên"
      tabs={[
        {
          to: home,
          label: "Trang chủ",
          icon: House,
          isActive: () =>
            !classId &&
            !inMessages &&
            inClassSpace &&
            !stats &&
            tab !== "materials" &&
            tab !== "classes",
        },
        {
          to: `${home}?tab=classes`,
          label: "Lớp học",
          icon: BookOpenCheck,
          isActive: () => Boolean(classId) || tab === "classes",
        },
        {
          to: `${base}?tab=stats`,
          label: "Thống kê",
          icon: BarChart3,
          isActive: () => inClassSpace && stats,
        },
        {
          to: STUDENT_MESSAGES_PATH,
          label: "Tin nhắn",
          icon: MessageCircle,
          isActive: () => inMessages,
          badge: unreadMessages,
        },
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
                label: "Hồ sơ cá nhân",
                icon: <UserRound size={15} />,
                onSelect: () => navigate("/profile"),
              },
              {
                label: "Lớp học của tôi",
                icon: <BookOpenCheck size={15} />,
                onSelect: () => navigate(home),
              },
              {
                label: "Lịch sử bài làm",
                icon: <History size={15} />,
                onSelect: () => navigate(`${home}?tab=stats`),
              },
              {
                label: "Đổi mật khẩu",
                icon: <KeyRound size={15} />,
                onSelect: () => navigate("/change-password"),
              },
              {
                label: "Đăng xuất",
                icon: <LogOut size={15} />,
                tone: "danger",
                disabled: logout.isPending,
                onSelect: () => logout.mutate(),
              },
            ]}
          />
        </>
      }
    >
      {children}
    </SpaceShell>
  );
}
