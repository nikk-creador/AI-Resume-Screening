import type { ReactNode } from 'react';

import AppHeader from '../components/layout/AppHeader';
import type { AuthUser } from '../types/auth';

interface WorkspaceShellProps {
  user: AuthUser;
  notificationHolder: ReactNode;
  signingOut: boolean;
  onSignOut: () => void;
  children: ReactNode;
}

export default function WorkspaceShell({
  user,
  notificationHolder,
  signingOut,
  onSignOut,
  children,
}: WorkspaceShellProps) {
  return (
    <div className="app-shell">
      <a className="workspace-skip-link" href="#main">
        Skip to content
      </a>
      {notificationHolder}
      <AppHeader user={user} signingOut={signingOut} onSignOut={onSignOut} />
      <div className="workspace-content">{children}</div>
    </div>
  );
}
