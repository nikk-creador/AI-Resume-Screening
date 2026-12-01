import { Button } from 'antd';
import { Link, Navigate, Outlet, useLocation } from 'react-router-dom';

import { DisconnectOutlined, ReloadOutlined } from '@ant-design/icons';

import { routes } from './paths';
import StatusPage from '../components/layout/StatusPage';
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
      <StatusPage
        icon={<DisconnectOutlined />}
        title="We couldn’t check your session"
        description="Try again to reconnect to your workspace."
      >
        <div className="status-page-actions">
          <Button
            type="primary"
            icon={<ReloadOutlined />}
            loading={retryingSession}
            onClick={onRetrySession}
          >
            Try again
          </Button>
          <Link to={routes.signIn} state={{ from: location }}>
            Go to sign in
          </Link>
        </div>
      </StatusPage>
    );
  }
  return <Navigate to={routes.signIn} replace state={{ from: location }} />;
}
