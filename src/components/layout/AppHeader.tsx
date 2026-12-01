import { Button } from 'antd';
import { NavLink } from 'react-router-dom';

import { LogoutOutlined } from '@ant-design/icons';

import Brand from './Brand';
import AISettingsButton from '../../features/auth/components/AISettingsButton';
import { routes } from '../../routes/paths';
import type { AuthUser } from '../../types/auth';

import './appHeader.css';

interface AppHeaderProps {
  user: AuthUser;
  signingOut: boolean;
  onSignOut: () => void;
}

export default function AppHeader({ user, signingOut, onSignOut }: AppHeaderProps) {
  const initials = user.full_name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0))
    .join('')
    .toUpperCase();
  return (
    <header className="workspace-header">
      <div className="workspace-header-inner">
        <div className="workspace-navigation">
          <Brand to={routes.screenings} />
          <nav aria-label="Workspace">
            <NavLink className="workspace-nav-link" to={routes.screenings} end>
              Screenings
            </NavLink>
          </nav>
        </div>
        <div className="workspace-profile">
          <div className="workspace-profile-user">
            <span className="workspace-avatar" aria-hidden="true">
              {initials || 'R'}
            </span>
            <span title={user.full_name}>{user.full_name}</span>
          </div>
          <div className="workspace-profile-actions">
            <AISettingsButton userId={user.id} />
            <Button
              type="text"
              aria-label="Sign out"
              title="Sign out"
              icon={<LogoutOutlined />}
              loading={signingOut}
              onClick={onSignOut}
            >
              <span className="workspace-action-label">Sign out</span>
            </Button>
          </div>
        </div>
      </div>
    </header>
  );
}
