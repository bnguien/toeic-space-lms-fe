import type { z } from "zod";

import type { UserRole } from "@/modules/auth";
import type {
  createUserResponseSchema,
  managedUserDetailSchema,
  managedUserSchema,
  resendActivationResponseSchema,
  userStatisticsSchema,
} from "../api/schemas";

export type ManagedUserStatus = "PendingActivation" | "Active" | "Inactive" | "Suspended";

export type AssignableUserStatus = "Active" | "Inactive" | "Suspended";

export type ManagedUserSort = "Newest" | "Oldest" | "Name" | "LastActive";

/** Row of `GET /identity/api/v1/admin/users`. */
export type ManagedUser = z.infer<typeof managedUserSchema>;

export type ManagedUserDetail = z.infer<typeof managedUserDetailSchema>;

export interface ManagedUserPage {
  items: ManagedUser[];
  pageIndex: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
}

/**
 * Every count except `deleted` excludes soft-deleted accounts.
 */
export type UserStatistics = z.infer<typeof userStatisticsSchema>;

export interface UserListFilters {
  search?: string;
  role?: UserRole;
  status?: ManagedUserStatus;
  deleted?: boolean;
  sort?: ManagedUserSort;
  page: number;
  pageSize: number;
}

export interface CreateUserPayload {
  fullName: string;
  email: string;
  phone: string | null;
  role: Extract<UserRole, "User" | "Teacher">;
}

export interface UpdateUserPayload {
  fullName: string;
  phone: string | null;
}

export type CreateUserResponse = z.infer<typeof createUserResponseSchema>;

export type ResendActivationResponse = z.infer<typeof resendActivationResponseSchema>;
