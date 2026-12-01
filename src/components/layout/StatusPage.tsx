import type { ReactNode } from 'react';

import Brand from './Brand';

import './statusPage.css';

interface StatusPageProps {
  inWorkspace?: boolean;
  busy?: boolean;
  icon?: ReactNode;
  title: string;
  description?: ReactNode;
  children?: ReactNode;
}

export default function StatusPage({
  inWorkspace = false,
  busy = false,
  icon,
  title,
  description,
  children,
}: StatusPageProps) {
  const content = (
    <main
      className="status-page-content"
      id="main"
      tabIndex={-1}
      aria-labelledby="status-page-title"
    >
      <div className="status-page-card">
        {icon && (
          <span className="status-page-icon" aria-hidden="true">
            {icon}
          </span>
        )}
        <h1 id="status-page-title">{title}</h1>
        {description && <p className="status-page-description">{description}</p>}
        {busy && (
          <div className="status-page-progress" role="status" aria-label={title}>
            <span className="route-loading-track" aria-hidden="true" />
          </div>
        )}
        {children}
      </div>
    </main>
  );

  if (inWorkspace) return content;

  return (
    <div className="status-page">
      <header className="site-header site-width">
        <Brand />
      </header>
      {content}
    </div>
  );
}
