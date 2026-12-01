import { useEffect, useState } from 'react';
import { App as AntApp } from 'antd';
import { useLocation, useNavigate } from 'react-router-dom';

import {
  clearSession,
  useCurrentUser,
  useGoogleSignIn,
  useRegister,
  useRequestPasswordReset,
  useResetPassword,
  useSignIn,
  useSignOut,
  useVerifyEmail,
} from './hooks/useAuth';
import { queryClient } from './lib/queryClient';
import AppRouter from './routes/AppRouter';
import { routes } from './routes/paths';
import type { AuthActionResponse } from './services/authApi';
import { getErrorMessage } from './utils/errors';

export default function App() {
  const location = useLocation();
  const navigate = useNavigate();
  const currentUser = useCurrentUser();
  const signInMutation = useSignIn();
  const googleSignInMutation = useGoogleSignIn();
  const signOutMutation = useSignOut();
  const registerMutation = useRegister();
  const verifyEmailMutation = useVerifyEmail();
  const requestPasswordResetMutation = useRequestPasswordReset();
  const resetPasswordMutation = useResetPassword();
  const [authError, setAuthError] = useState('');
  const { message } = AntApp.useApp();

  useEffect(() => {
    const handleUnauthorized = () => {
      void clearSession(queryClient);
      setAuthError('Your session has expired. Sign in again.');
      if (location.pathname !== routes.signIn) {
        navigate(routes.signIn, { replace: true, state: { from: location } });
      }
    };

    window.addEventListener('recruitai:unauthorized', handleUnauthorized);
    return () => window.removeEventListener('recruitai:unauthorized', handleUnauthorized);
  }, [location, navigate]);

  const runAuthAction = async <T,>(action: () => Promise<T>, fallback: string): Promise<T> => {
    setAuthError('');
    try {
      return await action();
    } catch (error: unknown) {
      setAuthError(getErrorMessage(error, fallback));
      throw error;
    }
  };

  return (
    <AppRouter
      user={currentUser.data ?? null}
      checkingSession={currentUser.isPending}
      sessionError={currentUser.isError && !currentUser.data}
      retryingSession={currentUser.isFetching}
      onRetrySession={() => void currentUser.refetch()}
      signingIn={signInMutation.isPending || googleSignInMutation.isPending}
      authError={
        authError ||
        (currentUser.error
          ? getErrorMessage(currentUser.error, 'Could not check your sign-in session.')
          : '')
      }
      onClearAuthError={() => setAuthError('')}
      onSignIn={(email, password) =>
        runAuthAction(
          () => signInMutation.mutateAsync({ email, password }),
          'Could not sign in. Check your details and try again.',
        ).then(() => undefined)
      }
      onGoogleSignIn={(credential, acceptedTerms) =>
        runAuthAction(
          () => googleSignInMutation.mutateAsync({ credential, acceptedTerms }),
          'Could not sign in with Google. Try again.',
        ).then(() => undefined)
      }
      signingOut={signOutMutation.isPending}
      onSignOut={() => {
        if (signOutMutation.isPending) return;
        signOutMutation.mutate(undefined, {
          onSuccess: () => {
            setAuthError('');
            navigate(routes.signIn, { replace: true, state: null });
          },
          onError: (error) => {
            void message.error(getErrorMessage(error, 'Could not sign out. Try again.'));
          },
        });
      }}
      onRegister={(fullName, email, password, acceptedTerms): Promise<AuthActionResponse> =>
        runAuthAction(
          () => registerMutation.mutateAsync({ fullName, email, password, acceptedTerms }),
          'Could not create your account. Try again.',
        )
      }
      onVerifyEmail={(token) =>
        runAuthAction(
          () => verifyEmailMutation.mutateAsync(token),
          'Could not verify your email address. Try again.',
        )
      }
      onRequestPasswordReset={(email) =>
        runAuthAction(
          () => requestPasswordResetMutation.mutateAsync(email),
          'Could not request a password reset. Try again.',
        )
      }
      onResetPassword={(token, password) =>
        runAuthAction(
          () => resetPasswordMutation.mutateAsync({ token, password }),
          'Could not reset your password. Try again.',
        )
      }
    />
  );
}
