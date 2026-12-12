export { authRoutes } from "./routes";
export { AuthLayout } from "./components/AuthLayout";
export { RequireAuth } from "./components/RequireAuth";
export {
  useActivateAccount,
  useCurrentUser,
  useLogin,
  useLogout,
  useSessionStatus,
} from "./hooks/useAuth";
export { ChangePasswordPage } from "./pages/ChangePasswordPage";
export { CONTENT_MANAGER_ROLES, PORTAL_HOME } from "./utils/auth-helpers";
export { setupAuthSession, broadcastUserUpdate, restoreSession } from "./utils/session";
export { useAuthStore } from "./store/auth.store";
export type { ActivateAccountPayload, AuthUser, SignInResult, UserRole } from "./types/auth.types";
