import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';

import { publicPaths, routes } from './paths';
import PrivacyPage from './PrivacyPage';
import PublicHomePage from './PublicHomePage';
import RequireAuth from './RequireAuth';
import TermsPage from './TermsPage';
import type { AuthMode } from '../features/auth/components/SignIn';
import SignIn from '../features/auth/components/SignIn';
import AcceptInvitationPage from '../features/organization/components/AcceptInvitationPage';
import type { AuthActionResponse } from '../services/authApi';
import type { AuthUser } from '../types/auth';
const WorkspaceLayout = lazy(() => import('./WorkspaceLayout'));

interface AppRouterProps {
  user: AuthUser | null;
  checkingSession: boolean;
  sessionError: boolean;
  retryingSession: boolean;
  onRetrySession: () => void;
  signingIn: boolean;
  authError: string;
  onClearAuthError: () => void;
  onSignIn: (email: string, password: string) => Promise<void>;
  onGoogleSignIn: (credential: string, acceptedTerms: boolean) => Promise<void>;
  signingOut: boolean;
  onSignOut: () => void;
  onRegister: (
    fullName: string,
    email: string,
    password: string,
    acceptedTerms: boolean,
  ) => Promise<AuthActionResponse>;
  onVerifyEmail: (token: string) => Promise<AuthActionResponse>;
  onRequestPasswordReset: (email: string) => Promise<AuthActionResponse>;
  onResetPassword: (token: string, password: string) => Promise<AuthActionResponse>;
}

function RouteLoading({ label }: { label: string }) {
  return (
    <main className="auth-loading">
      <div className="route-loading-status" role="status">
        <span className="brand-mark" aria-hidden="true">
          R
        </span>
        <span>{label}</span>
        <span className="route-loading-track" aria-hidden="true" />
      </div>
    </main>
  );
}

export default function AppRouter({
  user,
  checkingSession,
  sessionError,
  retryingSession,
  onRetrySession,
  signingIn,
  authError,
  onClearAuthError,
  onSignIn,
  onGoogleSignIn,
  signingOut,
  onSignOut,
  onRegister,
  onVerifyEmail,
  onRequestPasswordReset,
  onResetPassword,
}: AppRouterProps) {
  const location = useLocation();
  const requestedLocation = (
    location.state as {
      from?: { pathname?: string; search?: string; hash?: string };
    } | null
  )?.from;
  const requestedPath = requestedLocation?.pathname;
  const returnTo =
    requestedPath?.startsWith('/') &&
    !requestedPath.startsWith('//') &&
    !publicPaths.includes(requestedPath)
      ? {
          pathname: requestedPath,
          search: requestedLocation?.search ?? '',
          hash: requestedLocation?.hash ?? '',
        }
      : routes.home;

  if (
    checkingSession &&
    location.pathname !== routes.publicHome &&
    location.pathname !== routes.privacy &&
    location.pathname !== routes.terms
  ) {
    return <RouteLoading label="Checking your session…" />;
  }

  const authPage = (mode: AuthMode) =>
    user ? (
      <Navigate to={returnTo} replace />
    ) : (
      <SignIn
        key={mode}
        mode={mode}
        error={authError}
        loading={signingIn}
        onClearError={onClearAuthError}
        onSubmit={onSignIn}
        onGoogleSignIn={onGoogleSignIn}
        onRegister={onRegister}
        onVerifyEmail={onVerifyEmail}
        onRequestPasswordReset={onRequestPasswordReset}
        onResetPassword={onResetPassword}
      />
    );

  return (
    <Routes>
      <Route path={routes.signIn} element={authPage('signin')} />
      <Route path={routes.register} element={authPage('register')} />
      <Route path={routes.forgotPassword} element={authPage('forgot')} />
      <Route path={routes.verifyEmail} element={authPage('verify')} />
      <Route path={routes.resetPassword} element={authPage('reset')} />
      <Route path={routes.acceptInvitation} element={<AcceptInvitationPage user={user} />} />
      <Route path={routes.publicHome} element={<PublicHomePage />} />
      <Route path={routes.privacy} element={<PrivacyPage />} />
      <Route path={routes.terms} element={<TermsPage />} />
      <Route
        element={
          <RequireAuth
            user={user}
            sessionError={sessionError}
            retryingSession={retryingSession}
            onRetrySession={onRetrySession}
          />
        }
      >
        <Route
          path="*"
          element={
            user && (
              <Suspense fallback={<RouteLoading label="Loading your workspace…" />}>
                <WorkspaceLayout
                  key={user.id}
                  user={user}
                  signingOut={signingOut}
                  onSignOut={onSignOut}
                />
              </Suspense>
            )
          }
        />
      </Route>
    </Routes>
  );
}
