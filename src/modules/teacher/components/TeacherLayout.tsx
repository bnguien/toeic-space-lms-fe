/**
 * Teacher portal shell: one continuous top navbar (Lịch giảng dạy · Lớp học · Ngân hàng đề · Tin nhắn) over a workspace
 * in the StudyChill vocabulary-space style. Profile, password and sign-out sit in the account menu.
 */
import {
  CalendarDays,
  GraduationCap,
  Library,
  LogOut,
  MessageCircle,
  Settings,
  Shield,
} from "lucide-react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { useCurrentUser, useLogout } from "@/modules/auth";
import { useMessagingSession } from "@/modules/messaging";
import { NotificationBell } from "@/modules/notifications";
import { normalizeAvatarUrl } from "@/modules/profile";
import { SpaceAvatar, SpaceShell } from "@/shared/components/Space";
import { Menu } from "@/shared/components/ui";
import { TeacherAssistant } from "../assistant/components/TeacherAssistant";

export function TeacherLayout() {
  const { pathname } = useLocation();
  // The teacher's own practice sets are part of the bank.
  const inBank =
    pathname.startsWith("/teacher/bank") || pathname.startsWith("/teacher/practice-sets");
  const unreadMessages = useMessagingSession();
  const tabs = [
    { to: "/teacher/schedule", label: "Lịch giảng dạy", icon: CalendarDays },
    { to: "/teacher/classes", label: "Lớp học", icon: GraduationCap },
    { to: "/teacher/bank", label: "Ngân hàng đề", icon: Library, isActive: () => inBank },
    { to: "/teacher/messages", label: "Tin nhắn", icon: MessageCircle, badge: unreadMessages },
  ];
  const user = useCurrentUser();
  const logout = useLogout();
  const navigate = useNavigate();
  const name = user?.fullName || "Giáo viên";
  const avatar = user?.avatarUrl ? (normalizeAvatarUrl(user.avatarUrl) ?? user.avatarUrl) : null;

  return (
    <SpaceShell
      home="/teacher/schedule"
      role="Giáo viên"
      tabs={tabs}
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
                icon: <Settings size={15} />,
                onSelect: () => navigate("/teacher/settings"),
              },
              {
                label: "Đổi mật khẩu",
                icon: <Shield size={15} />,
                onSelect: () => navigate("/teacher/change-password"),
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
      <Outlet />
      <TeacherAssistant />
    </SpaceShell>
  );
}
