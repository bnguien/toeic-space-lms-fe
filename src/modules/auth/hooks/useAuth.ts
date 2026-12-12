import { useMutation } from "@tanstack/react-query";

import { authApi } from "../api/auth.api";
import { useAuthStore } from "../store/auth.store";
import type { ActivateAccountPayload } from "../types/auth.types";
import { signIn, signOut } from "../utils/session";

export const useCurrentUser = () => useAuthStore((state) => state.user);

export const useSessionStatus = () => useAuthStore((state) => state.status);

export const useLogin = () => useMutation({ mutationFn: signIn });

export const useLogout = () => useMutation({ mutationFn: signOut });

export const useActivateAccount = () =>
  useMutation({
    mutationFn: (payload: ActivateAccountPayload) => authApi.activateAccount(payload),
    gcTime: 0,
  });
