import type { QueryClient } from '@tanstack/react-query';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { SCREENING_STORAGE_KEY } from '../constants/screening';
import { setActiveCompanyId } from '../services/api/client';
import { queryKeys } from '../services/api/queryKeys';
import {
  completeEmailVerification,
  completePasswordReset,
  loadCurrentUser,
  registerAccount,
  requestPasswordReset,
  signIn,
  signInWithGoogle,
  signOut,
} from '../services/authApi';

const currentUserKey = queryKeys.auth.currentUser;

export async function clearSession(queryClient: QueryClient): Promise<void> {
  await queryClient.cancelQueries({ queryKey: currentUserKey, exact: true });
  setActiveCompanyId(null);
  window.localStorage.removeItem(SCREENING_STORAGE_KEY);
  queryClient.setQueryData(currentUserKey, null);
  queryClient.removeQueries({
    predicate: (query) => query.queryKey[0] !== currentUserKey[0],
  });
}

export function useCurrentUser() {
  return useQuery({
    queryKey: currentUserKey,
    queryFn: ({ signal }) => loadCurrentUser(signal),
    retry: false,
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: true,
  });
}

export function useSignIn() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ email, password }: { email: string; password: string }) =>
      signIn(email, password),
    onSuccess: (user) => queryClient.setQueryData(currentUserKey, user),
  });
}

export function useGoogleSignIn() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: signInWithGoogle,
    onSuccess: (user) => queryClient.setQueryData(currentUserKey, user),
  });
}

export function useSignOut() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: signOut,
    onSuccess: () => clearSession(queryClient),
  });
}

export const useRegister = () =>
  useMutation({
    mutationFn: ({
      fullName,
      email,
      password,
      acceptedTerms,
    }: {
      fullName: string;
      email: string;
      password: string;
      acceptedTerms: boolean;
    }) => registerAccount(fullName, email, password, acceptedTerms),
  });
export const useVerifyEmail = () => useMutation({ mutationFn: completeEmailVerification });
export const useRequestPasswordReset = () => useMutation({ mutationFn: requestPasswordReset });
export const useResetPassword = () =>
  useMutation({
    mutationFn: ({ token, password }: { token: string; password: string }) =>
      completePasswordReset(token, password),
  });
