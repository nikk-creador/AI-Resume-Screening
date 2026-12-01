import { Link } from 'react-router-dom';

import { routes } from './paths';
import Brand from '../components/layout/Brand';

import './privacyPage.css';

export default function TermsPage() {
  return (
    <div className="privacy-page">
      <header className="site-header site-width">
        <Brand />
        <Link to={routes.register}>Create an account</Link>
      </header>
      <main className="privacy-page-content site-width">
        <div className="privacy-page-intro">
          <h1>Terms of Use</h1>
          <p>
            These terms apply when you create an account and use RecruitAI to review candidates.
          </p>
        </div>
        <article className="privacy-page-article terms-page-article">
          <section className="privacy-page-section">
            <h2>Account and workspace access</h2>
            <p>
              Keep your sign-in details private. Access workspaces, candidate files, and results
              only when your hiring organization has authorized you to do so.
            </p>
          </section>
          <section className="privacy-page-section">
            <h2>Candidate information</h2>
            <p>
              Upload only the candidate information you are authorized to process for the role.
              Handle candidate files and exported results according to your hiring organization’s
              policies. The <Link to={routes.privacy}>Privacy Notice</Link> explains how RecruitAI
              handles information.
            </p>
          </section>
          <section className="privacy-page-section">
            <h2>Reviewing screening results</h2>
            <p>
              Review the evidence and check scores before relying on them. Your hiring team is
              responsible for screening decisions and for following its applicable hiring and
              privacy requirements.
            </p>
          </section>
        </article>
      </main>
    </div>
  );
}
