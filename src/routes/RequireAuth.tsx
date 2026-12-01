import { Button, Result } from 'antd';
import { Link, Navigate, Outlet, useLocation } from 'react-router-dom';

import { routes } from './paths';
import Brand from '../components/layout/Brand';
import type { AuthUser } from '../types/auth';

interface RequireAuthProps {
  user: AuthUser | null;
  sessionError: boolean;
  retryingSession: boolean;
  onRetrySession: () => void;
}

export default function RequireAuth({
  user,
  sessionError,
  retryingSession,
  onRetrySession,
}: RequireAuthProps) {
  const location = useLocation();
  if (user) return <Outlet />;
  if (sessionError) {
    return (
      <main className="account-page">
        <header className="site-header site-width">
          <Brand />
        </header>
        <div className="account-content">
          <Result
            className="session-recovery"
            status="info"
            title="We couldn’t check your session"
            subTitle="Try again to reconnect to your workspace."
            extra={[
              <Button key="retry" type="primary" loading={retryingSession} onClick={onRetrySession}>
                Try again
              </Button>,
              <Link key="signin" to={routes.signIn} state={{ from: location }}>
                Go to sign in
              </Link>,
            ]}
          />
        </div>
      </main>
    );
  }
  return <Navigate to={routes.signIn} replace state={{ from: location }} />;
}
