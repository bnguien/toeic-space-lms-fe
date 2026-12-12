export type UserRole = "Admin" | "Teacher" | "User";

export interface AuthUser {
  id: string;
  fullName: string;
  email: string;
  role: UserRole;
  avatarUrl?: string | null;
}

export interface AuthResponse {
  accessToken: string;
  tokenType: "Bearer";
  expiresIn: number;
  expiresAt: string;
  user: AuthUser;
}

export interface FirstLoginResponse {
  requiresPasswordChange: true;
  activationToken: string;
}

export type LoginResponse = AuthResponse | FirstLoginResponse;

export interface LoginPayload {
  email: string;
  password: string;
}

export interface ActivateAccountPayload {
  token: string;
  newPassword: string;
  confirmPassword: string;
}

export type SignInResult =
  | { kind: "signedIn"; user: AuthUser }
  | { kind: "requiresPasswordChange"; activationToken: string };

export type SessionStatus = "idle" | "restoring" | "authenticated" | "anonymous";

export interface PasswordResetRequest {
  email: string;
}
export interface PasswordResetVerification extends PasswordResetRequest {
  otp: string;
}
export interface NewPasswordPayload {
  newPassword: string;
  confirmPassword: string;
}
export interface ChangePasswordPayload extends NewPasswordPayload {
  currentPassword: string;
  otp: string;
}
export interface PasswordResetResponse {
  message: string;
  cooldownSeconds: number;
}
export interface PasswordResetVerificationResponse {
  expiresAt: string;
}
