import { Link } from 'react-router-dom';

import { FileSearchOutlined } from '@ant-design/icons';

import { routes } from './paths';
import StatusPage from '../components/layout/StatusPage';

interface NotFoundPageProps {
  isAuthenticated: boolean;
}

export default function NotFoundPage({ isAuthenticated }: NotFoundPageProps) {
  return (
    <StatusPage
      inWorkspace={isAuthenticated}
      icon={<FileSearchOutlined />}
      title="Page not found"
      description="The page you requested may have moved or been removed."
    >
      <div className="status-page-actions">
        {isAuthenticated ? (
          <Link to={routes.screenings} replace>
            Back to screenings
          </Link>
        ) : (
          <>
            <Link to={routes.publicHome} replace>
              Go to the welcome page
            </Link>
            <Link to={routes.signIn} replace>
              Sign in
            </Link>
          </>
        )}
      </div>
    </StatusPage>
  );
}
