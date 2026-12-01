import { Button } from 'antd';

import { LogoutOutlined } from '@ant-design/icons';

import Brand from './Brand';
import AISettingsButton from '../../features/auth/components/AISettingsButton';
import { routes } from '../../routes/paths';
import type { AuthUser } from '../../types/auth';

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
        <Brand to={routes.screenings} />
        <div className="workspace-profile">
          <div className="workspace-profile-user">
            <span className="workspace-avatar" aria-hidden="true">
              {initials || 'R'}
            </span>
            <span title={user.full_name}>{user.full_name}</span>
          </div>
          <AISettingsButton userId={user.id} />
          <Button type="text" icon={<LogoutOutlined />} loading={signingOut} onClick={onSignOut}>
            Sign out
          </Button>
        </div>
      </div>
    </header>
  );
}
