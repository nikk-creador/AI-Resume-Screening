import { Link } from 'react-router-dom';

import { routes } from '../../routes/paths';

export default function Brand({ to = routes.publicHome }: { to?: string }) {
  return (
    <Link className="brand" to={to} aria-label="RecruitAI">
      <span className="brand-mark" aria-hidden="true">
        R
      </span>
      <span className="brand-name">RecruitAI</span>
    </Link>
  );
}
