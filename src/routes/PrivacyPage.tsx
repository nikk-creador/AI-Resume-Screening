import { Link } from 'react-router-dom';

import { routes } from './paths';
import Brand from '../components/layout/Brand';

export default function PrivacyPage() {
  const contact = import.meta.env.VITE_PRIVACY_CONTACT_EMAIL?.trim();

  return (
    <main className="account-page">
      <header className="site-header site-width">
        <Brand />
        <Link to={routes.signIn}>Sign in</Link>
      </header>
      <article className="privacy-document site-width">
        <h1>Privacy notice</h1>
        <p>RecruitAI helps hiring teams review résumés against a role’s requirements.</p>

        <h2>Information RecruitAI handles</h2>
        <p>
          RecruitAI handles account names, email addresses, sign-in information, job descriptions,
          résumé files and extracted text, screening results, and reviewer feedback. Recruiters
          upload candidate information on behalf of their hiring organization.
        </p>

        <h2>How screening works</h2>
        <p>
          RecruitAI uses job requirements and résumé information to produce match scores and
          evidence summaries. Hiring teams can review this information, add assessments, and make
          hiring decisions. The screening score measures the match to role criteria.
        </p>
        <p>
          Depending on the workspace deployment, screening features may send relevant job and résumé
          text to a configured AI provider. Ask the hiring organization which provider it uses and
          where your information is processed.
        </p>

        <h2>Sign-in and service providers</h2>
        <p>
          RecruitAI uses a session cookie to keep you signed in and browser storage to remember
          workspace preferences. If you choose Google sign-in, RecruitAI loads Google’s sign-in
          service and uses your verified identity to sign you in. A configured email provider may
          deliver verification and password reset messages.
        </p>

        <h2>Access, retention, and deletion</h2>
        <p>
          Workspace permissions control who can view candidate files and results. Recruiters with
          edit access can delete résumés and screenings from the workspace.
        </p>
        <p>
          When a retention policy is enabled for a workspace, RecruitAI follows that policy to
          archive or delete records. Archived records remain stored. In workspaces without an
          enabled policy, records remain until manually deleted. Contact the hiring organization for
          its retention period and how it handles exported copies and backups.
        </p>

        <h2>Privacy questions and requests</h2>
        <p>
          If you applied for a role, contact the hiring organization to ask how your information was
          used or to request access, correction, or deletion. If you use RecruitAI through work,
          contact your workspace administrator about your account or workplace data.
        </p>
        {contact && (
          <p>
            For questions about this RecruitAI deployment, email{' '}
            <a href={`mailto:${contact}`}>{contact}</a>.
          </p>
        )}
      </article>
    </main>
  );
}
