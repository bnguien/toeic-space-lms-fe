import { zodResolver } from "@hookform/resolvers/zod";
import { useContext, useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import {
  Link,
  Navigate,
  UNSAFE_DataRouterContext,
  matchRoutes,
  useLocation,
  useSearchParams,
} from "react-router-dom";

import helloMascot from "@/assets/mascot/oy2-hello.png";

import styles from "../components/AuthScreen.module.css";
import { PasswordField } from "../components/PasswordField";
import { SessionScreen } from "../components/SessionScreen";
import { useActivateAccount, useCurrentUser, useLogin, useSessionStatus } from "../hooks/useAuth";
import { loginSchema, type LoginFormValues } from "../schemas/login.schema";
import { newPasswordSchema, type NewPasswordValues } from "../schemas/password.schema";
import { getLoginErrorMessage, getSafeRedirect, PORTAL_HOME } from "../utils/auth-helpers";
import { getActivateAccountErrorMessage } from "../utils/password-errors";
import { restoreSession } from "../utils/session";

interface LoginPageProps {
  isAdmin?: boolean;
}

export function LoginPage({ isAdmin = false }: LoginPageProps) {
  const context = useContext(UNSAFE_DataRouterContext);
  const status = useSessionStatus();
  const currentUser = useCurrentUser();
  const [params] = useSearchParams();
  const location = useLocation();

  const defaultTarget = currentUser ? PORTAL_HOME[currentUser.role] : PORTAL_HOME.User;
  const requestedNext = getSafeRedirect(params.get("next"), defaultTarget);
  const path = requestedNext.split(/[?#]/)[0].toLowerCase();
  const inPortal = path === defaultTarget || path.startsWith(defaultTarget + "/");
  const allowed =
    context &&
    matchRoutes(context.router.routes, path) &&
    (inPortal || (currentUser?.role === "User" && ["/profile", "/change-password"].includes(path)));
  const next = allowed ? requestedNext : defaultTarget;

  const [showPassword, setShowPassword] = useState(false);
  const [activationToken, setActivationToken] = useState<string | null>(null);
  const [activationError, setActivationError] = useState<string | null>(null);
  const [activationSessionError, setActivationSessionError] = useState<string | null>(null);
  const [activationSuccess, setActivationSuccess] = useState(false);

  const login = useLogin();
  const activateAccount = useActivateAccount();

  const {
    register,
    handleSubmit,
    resetField,
    formState: { errors },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    mode: "onBlur",
    defaultValues: { email: "", password: "" },
  });

  const activateForm = useForm<NewPasswordValues>({
    resolver: zodResolver(newPasswordSchema),
    mode: "onBlur",
    defaultValues: { newPassword: "", confirmPassword: "" },
  });

  useEffect(() => {
    void restoreSession();
  }, []);

  if (status === "authenticated") {
    return <Navigate to={next} replace />;
  }

  if (status === "idle" || status === "restoring") {
    return <SessionScreen variant="loading" />;
  }

  const returnToLogin = () => {
    setActivationToken(null);
    setActivationError(null);
    setActivationSessionError(null);
    activateForm.reset({ newPassword: "", confirmPassword: "" });
    activateAccount.reset();
    login.reset();
  };

  const onSubmit = handleSubmit((values) => {
    setActivationSuccess(false);
    login.mutate(values, {
      onSuccess: (result) => {
        if (result.kind === "requiresPasswordChange") {
          resetField("password");
          setActivationToken(result.activationToken);
          setActivationError(null);
          setActivationSessionError(null);
          activateForm.reset({ newPassword: "", confirmPassword: "" });
          activateAccount.reset();
        }
      },
      // The password never stays in the form after a failed attempt.
      onError: () => resetField("password"),
    });
  });

  const onActivateSubmit = activateForm.handleSubmit((values) => {
    if (!activationToken || activateAccount.isPending) return;
    setActivationError(null);
    activateAccount.mutate(
      {
        token: activationToken,
        newPassword: values.newPassword,
        confirmPassword: values.confirmPassword,
      },
      {
        onSuccess: () => {
          setActivationToken(null);
          setActivationError(null);
          setActivationSessionError(null);
          setActivationSuccess(true);
          activateForm.reset({ newPassword: "", confirmPassword: "" });
          activateAccount.reset();
          login.reset();
        },
        onError: (failure) => {
          activateForm.reset({ newPassword: "", confirmPassword: "" });
          const parsed = getActivateAccountErrorMessage(failure);
          if (parsed.sessionInvalid) {
            setActivationToken(null);
            setActivationError(null);
            setActivationSessionError(parsed.message);
          } else {
            setActivationError(parsed.message);
          }
          activateAccount.reset();
        },
      },
    );
  });

  if (activationToken !== null || activationSessionError !== null) {
    return (
      <main className={styles.screen}>
        <section className={styles.card} aria-labelledby="activate-title">
          <header className={styles.header}>
            <img className={styles.mascot} src={helloMascot} alt="" width="112" height="112" />
            <span className={styles.eyebrow}>TOEICSpace · KÍCH HOẠT TÀI KHOẢN</span>
            <h1 id="activate-title">Đặt mật khẩu mới</h1>
            <p>Vui lòng đặt mật khẩu mới cho lần đăng nhập đầu tiên để kích hoạt tài khoản.</p>
          </header>

          {activationSessionError ? (
            <div className={styles.form}>
              <p className={styles.alert} role="alert">
                {activationSessionError}
              </p>
              <button type="button" className={styles.submit} onClick={returnToLogin}>
                Quay lại đăng nhập
              </button>
            </div>
          ) : (
            <form className={styles.form} onSubmit={onActivateSubmit} noValidate>
              <p className={styles.alertInfo} role="status">
                Phiên đặt mật khẩu có hiệu lực tối đa 10 phút. Mật khẩu cần 8–128 ký tự, ít nhất một
                chữ in hoa (A-Z) và một ký tự đặc biệt.
              </p>

              {activationError && (
                <p className={styles.alert} role="alert">
                  {activationError}
                </p>
              )}

              <PasswordField
                id="activate-new-password"
                label="Mật khẩu mới"
                registration={activateForm.register("newPassword")}
                error={activateForm.formState.errors.newPassword?.message}
                disabled={activateAccount.isPending}
              />

              <PasswordField
                id="activate-confirm-password"
                label="Xác nhận mật khẩu mới"
                registration={activateForm.register("confirmPassword")}
                error={activateForm.formState.errors.confirmPassword?.message}
                disabled={activateAccount.isPending}
              />

              <button type="submit" className={styles.submit} disabled={activateAccount.isPending}>
                {activateAccount.isPending ? "Đang kích hoạt..." : "Đặt mật khẩu mới"}
              </button>

              <footer className={styles.footerNav}>
                <button
                  type="button"
                  className={styles.resendBtn}
                  disabled={activateAccount.isPending}
                  onClick={returnToLogin}
                >
                  Quay lại đăng nhập
                </button>
              </footer>
            </form>
          )}
        </section>
      </main>
    );
  }

  return (
    <main className={styles.screen}>
      <section className={styles.card} aria-labelledby="login-title">
        <header className={styles.header}>
          <img className={styles.mascot} src={helloMascot} alt="" width="112" height="112" />
          <span className={styles.eyebrow}>
            {isAdmin ? "TOEICSpace · ADMIN CMS" : "TOEICSpace · ĐĂNG NHẬP"}
          </span>
          <h1 id="login-title">{isAdmin ? "Đăng nhập quản trị" : "Đăng nhập"}</h1>
          <p>
            {isAdmin
              ? "Dành cho quản trị viên và giáo viên của TOEICSpace."
              : "Chào mừng bạn quay trở lại với TOEICSpace."}
          </p>
        </header>

        <form className={styles.form} onSubmit={onSubmit} noValidate>
          {activationSuccess && (
            <p className={styles.alertSuccess} role="status">
              Đã đặt mật khẩu mới. Vui lòng đăng nhập lại.
            </p>
          )}
          {(location.state as { passwordChanged?: boolean } | null)?.passwordChanged && (
            <p className={styles.alertSuccess} role="status">
              Mật khẩu đã được cập nhật thành công. Vui lòng đăng nhập bằng mật khẩu mới.
            </p>
          )}

          {login.isError && (
            <div className={styles.alert} role="alert">
              <span>{getLoginErrorMessage(login.error)}</span>
            </div>
          )}

          <div className={styles.field}>
            <label htmlFor="login-email">Email</label>
            <input
              id="login-email"
              type="email"
              autoComplete="username"
              inputMode="email"
              autoCapitalize="none"
              spellCheck={false}
              maxLength={254}
              aria-invalid={Boolean(errors.email)}
              aria-describedby={errors.email ? "login-email-error" : undefined}
              {...register("email")}
            />
            {errors.email && (
              <small id="login-email-error" className={styles.fieldError}>
                {errors.email.message}
              </small>
            )}
          </div>

          <div className={styles.field}>
            <label htmlFor="login-password">Mật khẩu</label>
            <div className={styles.passwordBox}>
              <input
                id="login-password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                maxLength={128}
                aria-invalid={Boolean(errors.password)}
                aria-describedby={errors.password ? "login-password-error" : undefined}
                {...register("password")}
              />
              <button
                type="button"
                className={styles.reveal}
                aria-pressed={showPassword}
                aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                onClick={() => setShowPassword((visible) => !visible)}
              >
                {showPassword ? "Ẩn" : "Hiện"}
              </button>
            </div>
            {errors.password && (
              <small id="login-password-error" className={styles.fieldError}>
                {errors.password.message}
              </small>
            )}
          </div>

          <Link to="/forgot-password" className={styles.footerLink}>
            Quên mật khẩu?
          </Link>
          <button type="submit" className={styles.submit} disabled={login.isPending}>
            {login.isPending ? "Đang đăng nhập..." : "Đăng nhập"}
          </button>
        </form>

        {isAdmin && (
          <>
            <p className={styles.note}>
              Phiên đăng nhập tự kết thúc sau 24 giờ không hoạt động. Không đăng nhập trên máy dùng
              chung.
            </p>
            <footer className={styles.footerNav}>
              <Link to="/login" className={styles.footerLink}>
                ← Đến trang đăng nhập học viên
              </Link>
            </footer>
          </>
        )}
      </section>
    </main>
  );
}
