import { useEffect, useRef, useState } from 'react';
import type { CSSProperties, MouseEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';

import {
  ArrowRightOutlined,
  DiffOutlined,
  FileSearchOutlined,
  FileTextOutlined,
  MessageOutlined,
  PauseOutlined,
  PlayCircleOutlined,
  PlusOutlined,
  TeamOutlined,
  UploadOutlined,
} from '@ant-design/icons';

import { routes } from './paths';
import Brand from '../components/layout/Brand';
import { SCREENING_TAB_LABELS } from '../constants/screening';

import './publicHome.css';

const previewStages = [
  { label: 'Role setup', duration: 2900 },
  { label: 'Match score', duration: 2800 },
  { label: 'Score explanation', duration: 4000 },
];

const workflow = [
  {
    icon: <FileTextOutlined />,
    title: 'Set up the role',
    description:
      'Add a job description in Role setup. Add preferred qualifications or apply a saved screening template.',
  },
  {
    icon: <UploadOutlined />,
    title: 'Add résumés',
    description:
      'Upload files and select Start screening. Follow evaluation progress in Candidates.',
  },
  {
    icon: <TeamOutlined />,
    title: 'Review candidate rankings',
    description:
      'Open Details to understand a match score or use Compare to look at evidence side by side.',
  },
];

const reviewTools = [
  {
    icon: <DiffOutlined />,
    title: 'Compare candidates',
    description:
      'Put candidate results side by side and examine the evidence for the same role requirements.',
  },
  {
    icon: <TeamOutlined />,
    title: 'Team review',
    description: 'Assign reviewers and read their assessments alongside the screening results.',
  },
  {
    icon: <MessageOutlined />,
    title: 'Interview questions',
    description:
      'Draft follow-up questions grounded in the role criteria and evidence from a candidate’s résumé.',
  },
];

const questions = [
  {
    question: 'What files can I upload?',
    answer:
      'Upload résumés as PDF, DOCX, PNG, JPEG, or TIFF files. For batch uploads, group résumés in a ZIP archive. Paste a job description or upload it as a PDF, DOCX, or TXT file.',
  },
  {
    question: 'Can I reuse the same screening criteria?',
    answer:
      'Yes. Save a screening template with your criteria and use it when setting up another role.',
  },
  {
    question: 'How should I interpret a ranking?',
    answer:
      'Use the ranking to decide where to look first. Check the underlying résumé excerpts against the job requirements and add your own review before making a hiring decision.',
  },
];

export default function PublicHomePage() {
  const navigate = useNavigate();
  const scrollToSection = (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0)
      return;

    const { hash } = event.currentTarget;
    const section = document.getElementById(hash.slice(1));
    if (!section) return;

    event.preventDefault();
    if (window.location.hash !== hash) void navigate({ hash }, { preventScrollReset: true });
    section.focus({ preventScroll: true });
    section.scrollIntoView({
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
        ? 'instant'
        : 'smooth',
      block: 'start',
    });
  };

  const [year] = useState(() => new Date().getFullYear());
  const [previewStep, setPreviewStep] = useState(0);
  const [previewPlaying, setPreviewPlaying] = useState(
    () =>
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: no-preference)').matches,
  );
  const previewTab = previewStep === 0 ? 'setup' : 'candidates';
  const showDetails = previewStep === 2;
  const playbackLabel = previewPlaying ? 'Pause preview' : 'Play preview';

  useEffect(() => {
    if (!previewPlaying) return;
    const timeout = window.setTimeout(
      setPreviewStep,
      previewStages[previewStep].duration,
      (previewStep + 1) % previewStages.length,
    );
    return () => window.clearTimeout(timeout);
  }, [previewPlaying, previewStep]);

  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const pauseForReducedMotion = (event: MediaQueryListEvent) => {
      if (event.matches) setPreviewPlaying(false);
    };
    preference.addEventListener('change', pauseForReducedMotion);
    return () => preference.removeEventListener('change', pauseForReducedMotion);
  }, []);

  const selectPreviewStep = (step: number) => {
    setPreviewPlaying(false);
    setPreviewStep(step);
  };

  const pageRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!pageRef.current || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          entry.target.classList.add('is-revealed');
          observer.unobserve(entry.target);
        }
      },
      { threshold: 0.14 },
    );

    pageRef.current
      .querySelectorAll('.site-reveal')
      .forEach((element) => observer.observe(element));
    return () => observer.disconnect();
  }, []);

  return (
    <div className="public-home" ref={pageRef}>
      <header className="site-header site-width">
        <Brand />
        <nav aria-label="Main navigation">
          <a className="site-workflow-link" href="#screening-film" onClick={scrollToSection}>
            Watch the film
          </a>
          <a className="site-workflow-link" href="#workflow" onClick={scrollToSection}>
            How it works
          </a>
          <a className="site-workflow-link" href="#questions" onClick={scrollToSection}>
            FAQ
          </a>
        </nav>
        <Link className="site-sign-in" to={routes.signIn}>
          Sign in <ArrowRightOutlined aria-hidden="true" />
        </Link>
      </header>

      <main>
        <section className="site-hero site-width" aria-labelledby="landing-title">
          <div className="site-hero-copy">
            <h1 id="landing-title">
              A match score is just the start. <span>What supports it?</span>
            </h1>
            <p>
              Set up a role, screen résumés, and see which qualifications and résumé evidence
              support each candidate’s score.
            </p>
            <div className="site-actions">
              <Link className="site-button" to={routes.register}>
                Create an account <ArrowRightOutlined aria-hidden="true" />
              </Link>
              {__DEMO_LOGIN__ ? (
                <Link className="site-button site-button-secondary" to={routes.signIn}>
                  Try the demo
                </Link>
              ) : (
                <a
                  className="site-button site-button-secondary"
                  href="#screening-film"
                  onClick={scrollToSection}
                >
                  <PlayCircleOutlined aria-hidden="true" /> Watch the film
                </a>
              )}
            </div>
          </div>
          <div
            className="site-product"
            role="group"
            aria-label="Interactive screening example"
            data-preview-step={previewStep}
            onFocusCapture={(event) => {
              if (
                event.target.matches(':focus-visible') &&
                !event.target.closest('.site-preview-playback')
              ) {
                setPreviewPlaying(false);
              }
            }}
          >
            <div className="site-product-glow" aria-hidden="true" />
            <div className="site-preview">
              <div className="site-preview-header" aria-hidden="true">
                <span className="brand-mark">R</span>
                <strong>RecruitAI</strong>
              </div>
              <div className="site-preview-content">
                <div className="site-preview-heading">
                  <div>
                    <span>Example screening</span>
                    <h2>Senior product designer</h2>
                  </div>
                  <span className="site-review-tag">Saved</span>
                </div>
                <div className="site-preview-tabs" role="group" aria-label="Screening example view">
                  {(['setup', 'candidates'] as const).map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      aria-pressed={previewTab === tab}
                      onClick={() => selectPreviewStep(tab === 'setup' ? 0 : 1)}
                    >
                      {SCREENING_TAB_LABELS[tab]}
                    </button>
                  ))}
                </div>
                <div className="site-preview-panel">
                  <div className="site-preview-evidence" inert={previewTab !== 'setup'}>
                    <ul>
                      <li>
                        <UploadOutlined aria-hidden="true" />
                        <strong>Upload résumés</strong>
                        <span>1 added</span>
                      </li>
                      <li>
                        <FileTextOutlined aria-hidden="true" />
                        <strong>Job description</strong>
                        <span>Added</span>
                      </li>
                      <li>
                        <PlusOutlined aria-hidden="true" />
                        <strong>Preferred qualifications</strong>
                        <span>Design systems</span>
                      </li>
                    </ul>
                  </div>
                  <div className="site-preview-evidence" inert={previewTab !== 'candidates'}>
                    <h3>Candidate rankings</h3>
                    <div className="site-preview-candidate">
                      <span className="site-preview-candidate-name">
                        <strong>Taylor Morgan</strong>
                        <small>Example candidate</small>
                      </span>
                      <span className="site-preview-score" aria-label="Match score: 84 out of 100">
                        84<small>/100</small>
                        <span className="site-preview-score-meter" aria-hidden="true" />
                      </span>
                      <button
                        type="button"
                        className="site-preview-details"
                        aria-expanded={showDetails}
                        aria-controls="welcome-score-explanation"
                        onClick={() => selectPreviewStep(showDetails ? 1 : 2)}
                      >
                        Details
                      </button>
                    </div>
                    <div
                      id="welcome-score-explanation"
                      className="site-preview-score-explanation"
                      inert={!showDetails}
                    >
                      <strong>Score explanation</strong>
                      <p>Requirements matched: 2 of 3</p>
                      <p>
                        Skills with evidence: <mark>Product discovery, design systems</mark>
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
            <div className="site-preview-sequence">
              <div className="site-preview-sequence-steps" role="group" aria-label="Preview steps">
                {previewStages.map(({ label, duration }, step) => (
                  <button
                    type="button"
                    key={label}
                    aria-pressed={step === previewStep}
                    data-playing={step === previewStep && previewPlaying}
                    style={{ '--preview-step-duration': `${duration}ms` } as CSSProperties}
                    onClick={() => selectPreviewStep(step)}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <button
                className="site-preview-playback"
                type="button"
                aria-label={playbackLabel}
                title={playbackLabel}
                onClick={() => setPreviewPlaying((playing) => !playing)}
              >
                {previewPlaying ? (
                  <PauseOutlined aria-hidden="true" />
                ) : (
                  <PlayCircleOutlined aria-hidden="true" />
                )}
              </button>
            </div>
          </div>
        </section>

        <section
          id="screening-film"
          tabIndex={-1}
          className="site-film-band"
          aria-labelledby="demo-title"
        >
          <div className="site-demo site-width">
            <div className="site-demo-copy site-reveal">
              <h2 id="demo-title">Watch the product film</h2>
              <p>
                Follow a screening from role setup to the evidence behind a match score in 24
                seconds.
              </p>
            </div>
            <div className="site-film-frame site-reveal">
              <video
                className="site-demo-video"
                aria-labelledby="demo-title"
                controls
                playsInline
                preload="metadata"
                poster="/media/screening-demo-poster.jpg"
              >
                <source src="/media/screening-demo.mp4" type="video/mp4" />
                <track
                  kind="captions"
                  src="/media/screening-demo.vtt"
                  srcLang="en"
                  label="English"
                />
                <a href="/media/screening-demo.mp4">Open the RecruitAI product film</a>
              </video>
            </div>
          </div>
        </section>

        <section
          id="workflow"
          tabIndex={-1}
          className="site-workflow site-width"
          aria-labelledby="workflow-title"
        >
          <h2 id="workflow-title" className="site-reveal">
            From role to review
          </h2>
          <div className="site-workflow-grid">
            {workflow.map(({ icon, title, description }) => (
              <article className="site-reveal" key={title}>
                <span aria-hidden="true">{icon}</span>
                <h3>{title}</h3>
                <p>{description}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="site-evidence" aria-labelledby="evidence-title">
          <div className="site-evidence-inner site-width">
            <div className="site-evidence-copy site-reveal">
              <h2 id="evidence-title">Evidence behind each match</h2>
              <p>
                Open Details for a match score summary. In Compare, review how candidates matched
                the same criteria and read supporting excerpts where available.
              </p>
            </div>
            <figure className="site-evidence-example site-reveal">
              <figcaption>
                <FileSearchOutlined aria-hidden="true" /> Example evidence
              </figcaption>
              <p className="site-evidence-requirement">Work across design and engineering</p>
              <blockquote>
                <mark>Partnered with engineering</mark> to design, test, and release a shared
                onboarding flow.
              </blockquote>
              <p className="site-evidence-source">Illustrative résumé excerpt</p>
            </figure>
          </div>
        </section>

        <section className="site-review-tools site-width" aria-labelledby="review-tools-title">
          <h2 id="review-tools-title" className="site-reveal">
            Tools for candidate review
          </h2>
          <div className="site-review-grid">
            {reviewTools.map(({ icon, title, description }) => (
              <article className="site-review-tool site-reveal" key={title}>
                <span className="site-review-icon" aria-hidden="true">
                  {icon}
                </span>
                <h3>{title}</h3>
                <p>{description}</p>
              </article>
            ))}
          </div>
        </section>

        <section
          id="questions"
          tabIndex={-1}
          className="site-questions site-width"
          aria-labelledby="questions-title"
        >
          <h2 id="questions-title" className="site-reveal">
            Common questions
          </h2>
          <div className="site-question-list">
            {questions.map(({ question, answer }) => (
              <details key={question}>
                <summary>
                  {question}
                  <PlusOutlined aria-hidden="true" />
                </summary>
                <p>{answer}</p>
              </details>
            ))}
          </div>
        </section>

        <section className="site-final site-width site-reveal" aria-labelledby="site-final-title">
          <h2 id="site-final-title">Set up your first screening</h2>
          <Link className="site-button" to={routes.register}>
            Create an account <ArrowRightOutlined aria-hidden="true" />
          </Link>
        </section>
      </main>

      <footer className="site-footer site-width">
        <Brand />
        <span>© {year} RecruitAI</span>
        <Link to={routes.privacy}>Privacy</Link>
        <Link to={routes.terms}>Terms of Use</Link>
        <Link to={routes.register}>Create an account</Link>
      </footer>
    </div>
  );
}
