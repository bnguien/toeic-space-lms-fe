import type { ComponentType, ReactNode } from "react";
import { Link, NavLink } from "react-router-dom";
import mascotLogo from "@/assets/mascot/oy2-hello.png";
import { SpaceDecor } from "./SpaceDecor";
import styles from "./Space.module.css";

export interface SpaceTab {
  to: string;
  label: string;
  icon: ComponentType<{ size?: number; strokeWidth?: number; "aria-hidden"?: boolean }>;
  /** Active only on this exact path + search (tabs sharing one path). */
  isActive?: () => boolean;
  /** Unread counter shown on the tab (hidden when 0). */
  badge?: number;
}

/** Portal frame shared by teacher and student: one continuous top navbar (logo · tabs · account) + decor. */
export function SpaceShell({
  home,
  role,
  tabs,
  end,
  children,
}: {
  home: string;
  role: string;
  tabs: SpaceTab[];
  end: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className={styles.shell}>
      <header className={styles.nav}>
        <Link to={home} className={styles.brand} aria-label={`TOEICSpace, ${role}`}>
          <img src={mascotLogo} alt="" />
          <b>TOEICSpace</b>
          <small>{role}</small>
        </Link>
        <nav className={styles.tabs} aria-label="Mục chính">
          {tabs.map(({ to, label, icon: Icon, isActive, badge }) => (
            <NavLink
              key={label}
              to={to}
              end={Boolean(isActive)}
              className={({ isActive: routeActive }) =>
                `${styles.tab} ${(isActive ? isActive() : routeActive) ? styles.tabActive : ""}`
              }
            >
              <Icon size={17} strokeWidth={2.5} aria-hidden />
              <span className={styles.tabLabel}>{label}</span>
              {badge ? (
                <span className={styles.tabBadge} aria-label={`${badge} chưa đọc`}>
                  {badge > 99 ? "99+" : badge}
                </span>
              ) : null}
            </NavLink>
          ))}
        </nav>
        <div className={styles.navEnd}>{end}</div>
      </header>
      <SpaceDecor />
      {children}
    </div>
  );
}

/** Square avatar of the account menu: photo, or initials on pink. */
export function SpaceAvatar({ name, src }: { name: string; src?: string | null }) {
  const initials = name
    .split(/\s+/)
    .slice(-2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
  return <span className={styles.avatar}>{src ? <img src={src} alt="" /> : initials}</span>;
}
