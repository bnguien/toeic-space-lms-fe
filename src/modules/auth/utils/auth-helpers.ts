import { isAxiosError } from "axios";

import type { UserRole } from "../types/auth.types";

export const CONTENT_MANAGER_ROLES: readonly UserRole[] = ["Admin", "Teacher"];

export const PORTAL_HOME: Record<UserRole, string> = {
  Admin: "/admin",
  Teacher: "/teacher",
  User: "/my-classes",
};

export const DEFAULT_AFTER_LOGIN = PORTAL_HOME.User;

const LOGIN_ERRORS: Record<string, string> = {
  AUTH_INVALID_CREDENTIALS: "Email hoặc mật khẩu không đúng.",
  AUTH_LOGIN_TEMPORARILY_LOCKED: "Bạn đã nhập sai quá nhiều lần. Vui lòng thử lại sau 15 phút.",
  AUTH_EMAIL_NOT_VERIFIED: "Tài khoản chưa kích hoạt hoặc chưa xác thực email.",
  AUTH_ACCOUNT_LOCKED: "Tài khoản đã bị khóa hoặc tạm ngưng.",
  TOKEN_EXPIRED:
    "Mật khẩu tạm đã hết hạn. Vui lòng liên hệ quản trị viên để được cấp lại mật khẩu tạm mới.",
};

export function getLoginErrorMessage(error: unknown): string {
  if (!isAxiosError(error)) {
    return "Không thể đăng nhập lúc này. Vui lòng thử lại.";
  }

  const code = (error.response?.data as { code?: unknown } | undefined)?.code;
  if (typeof code === "string" && LOGIN_ERRORS[code]) {
    return LOGIN_ERRORS[code];
  }

  if (error.response?.status === 429) {
    return "Bạn thao tác quá nhanh. Vui lòng đợi một phút rồi thử lại.";
  }

  if (!error.response) {
    return "Không kết nối được máy chủ. Vui lòng kiểm tra mạng.";
  }

  return "Không thể đăng nhập lúc này. Vui lòng thử lại.";
}

export function getLoginErrorCode(error: unknown): string | null {
  if (!isAxiosError(error)) {
    return null;
  }
  const code = (error.response?.data as { code?: unknown } | undefined)?.code;
  return typeof code === "string" ? code : null;
}

export function maskEmail(email: string): string {
  const atIndex = email.indexOf("@");
  if (atIndex <= 0) {
    return email;
  }

  const username = email.slice(0, atIndex);
  const domain = email.slice(atIndex);

  if (username.length <= 2) {
    return `${username[0] ?? ""}***${domain}`;
  }

  return `${username.slice(0, 2)}***${domain}`;
}

export const AUTH_ROUTE_PATHS = ["/login", "/admin/login"] as const;

export function isAuthPath(pathname: string): boolean {
  const lower = pathname.toLowerCase();
  const normalized = lower.length > 1 && lower.endsWith("/") ? lower.slice(0, -1) : lower;
  return AUTH_ROUTE_PATHS.some(
    (route) => normalized === route || normalized.startsWith(`${route}/`),
  );
}

/**
 * Only same-origin paths are accepted, so a crafted ?next= link cannot send users to another site.
 * All auth page routes (such as /login, /admin/login) are rejected before using next to avoid
 * redirect loops after successful authentication.
 */
export function getSafeRedirect(value: string | null, fallback = DEFAULT_AFTER_LOGIN): string {
  const safeFallback = isAuthPath(fallback) ? DEFAULT_AFTER_LOGIN : fallback;

  if (!value || !value.startsWith("/") || value.startsWith("//") || value.includes("\\")) {
    return safeFallback;
  }

  try {
    const origin = typeof window !== "undefined" ? window.location.origin : "http://localhost";
    const url = new URL(value, origin);
    if (
      url.origin !== origin ||
      url.pathname.startsWith("//") ||
      isAuthPath(decodeURIComponent(url.pathname))
    ) {
      return safeFallback;
    }
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return safeFallback;
  }
}
