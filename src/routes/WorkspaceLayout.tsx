import { lazy, useEffect, useEffectEvent, useReducer, useRef, useState } from 'react';
import {
  Alert,
  App as AntApp,
  Button,
  Col,
  Input,
  message,
  Result,
  Row,
  Tabs,
  Typography,
  Upload,
} from 'antd';
import type { Key } from 'react';
import {
  Link,
  matchPath,
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from 'react-router-dom';

import { ArrowLeftOutlined } from '@ant-design/icons';
import { useQueryClient } from '@tanstack/react-query';

import NotFoundPage from './NotFoundPage';
import { routes, screeningDetailRoute } from './paths';
import {
  JOB_DESCRIPTION_EXTENSIONS,
  MAX_FILE_SIZE_BYTES,
  RESUME_UPLOAD_BATCH_SIZE,
  SCREENING_STORAGE_KEY,
  SCREENING_TAB_LABELS,
} from '../constants/screening';
import JobDescriptionInput from '../features/screening/components/JobDescriptionInput';
import ResumeUploader from '../features/screening/components/ResumeUploader';
import ScreeningCriteriaEditor from '../features/screening/components/ScreeningCriteriaEditor';
import ScreeningSummary from '../features/screening/components/ScreeningSummary';
import ScreeningTemplateControls from '../features/screening/components/ScreeningTemplateControls';
import { useScreeningActions, useScreeningDetail } from '../features/screening/hooks/useScreenings';
import {
  createScreeningDraft,
  screeningDraftReducer,
} from '../features/screening/state/screeningDraft';
import WorkspaceShell from '../layouts/WorkspaceShell';
import { getActiveCompanyId } from '../services/api/client';
import { queryKeys } from '../services/api/queryKeys';
import { ApiError, loadScreening } from '../services/screeningApi';
import type { AuthUser } from '../types/auth';
import type { ResumeRow, RetryMode, ScreeningApiRecord, ScreeningState } from '../types/screening';
import { getErrorMessage } from '../utils/errors';
import { getExtension, validateJobDescription, validateResume } from '../utils/screeningValidation';

const { Paragraph, Text, Title } = Typography;
const CandidateResults = lazy(() => import('../features/screening/components/CandidateResults'));
const ScreeningsList = lazy(() => import('../features/screening/components/ScreeningsList'));

function localResume(file: File): ResumeRow {
  return {
    key: `local-${crypto.randomUUID()}`,
    id: null,
    name: file.name,
    size: file.size,
    createdAt: new Date().toISOString(),
    file,
    stored: false,
    languageCode: null,
    pipelineStage: 'new',
    duplicateOfResumeId: null,
    duplicateOfFilename: null,
    duplicateReason: null,
    structuredProfile: null,
    archivedAt: null,
    evaluation: null,
  };
}

function normalizeScreening(data: ScreeningApiRecord): ScreeningState {
  return {
    id: data.id,
    name: data.name,
    archivedAt: data.archived_at,
    resumes: data.resumes.map((resume) => ({
      key: resume.id,
      id: resume.id,
      name: resume.filename,
      size: resume.size_bytes,
      createdAt: resume.created_at,
      file: null,
      stored: true,
      languageCode: resume.language_code,
      pipelineStage: resume.pipeline_stage,
      duplicateOfResumeId: resume.duplicate_of_resume_id,
      duplicateOfFilename: resume.duplicate_of_filename,
      duplicateReason: resume.duplicate_reason,
      structuredProfile: resume.structured_profile,
      archivedAt: resume.archived_at,
      evaluation: resume.evaluation,
    })),
    jobFile: data.job_description_filename
      ? { name: data.job_description_filename, stored: true }
      : null,
    jobText: data.job_description_text || '',
    criteria: data.criteria,
    jobRequirements: data.job_requirements || [],
    scoringConfig: data.scoring_config,
  };
}

interface WorkspaceLayoutProps {
  user: AuthUser;
  signingOut: boolean;
  onSignOut: () => void;
}

export default function WorkspaceLayout({
  user,
  user: { companies },
  signingOut,
  onSignOut,
}: WorkspaceLayoutProps) {
  const [activeCompanyId, setActiveCompanyId] = useState(() => {
    const savedCompanyId = getActiveCompanyId();
    if (savedCompanyId && user.companies.some((company) => company.id === savedCompanyId)) {
      return savedCompanyId;
    }
    return user.default_company_id ?? user.companies[0]?.id ?? '';
  });
  const activeCompany = companies.find((company) => company.id === activeCompanyId) ?? companies[0];
  const [draft, dispatchDraft] = useReducer(screeningDraftReducer, null, createScreeningDraft);
  const {
    screeningId,
    resumes,
    jobFile,
    jobText,
    screeningName,
    criteria,
    jobRequirements,
    scoringConfig,
    archivedAt,
  } = draft;
  const resumesRef = useRef<ResumeRow[]>(resumes);
  const setupPanelRef = useRef<HTMLDivElement>(null);
  const saveInProgressRef = useRef(false);
  const location = useLocation();
  const isNewScreeningRoute = location.pathname === routes.newScreening;
  const routeScreeningId = isNewScreeningRoute
    ? null
    : (matchPath(`${routes.screening}/:id`, location.pathname)?.params.id ?? null);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const screeningActions = useScreeningActions();
  const [openingScreening, setOpeningScreening] = useState(false);
  const [saving, setSaving] = useState(false);
  const [screeningTab, setScreeningTab] = useState<{ path: string; key: string } | null>(null);
  const activeScreeningTab =
    screeningTab?.path === location.pathname
      ? screeningTab.key
      : isNewScreeningRoute
        ? 'setup'
        : 'candidates';
  const [suggestingCriteria, setSuggestingCriteria] = useState(false);
  const [retryingMode, setRetryingMode] = useState<RetryMode | null>(null);
  const [stopping, setStopping] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  const [messageApi, contextHolder] = message.useMessage();
  const { modal } = AntApp.useApp();
  useEffect(() => {
    const handleActiveCompanyChange = (event: Event) => {
      const companyId = (event as CustomEvent<string | null>).detail;
      const currentUser = queryClient.getQueryData<AuthUser | null>(queryKeys.auth.currentUser);
      if (!companyId || !currentUser?.companies.some((company) => company.id === companyId)) return;
      setActiveCompanyId(companyId);
      queryClient.removeQueries({ queryKey: queryKeys.screenings.root });
      window.localStorage.removeItem(SCREENING_STORAGE_KEY);
      resumesRef.current = [];
      dispatchDraft({ type: 'reset' });
      navigate(routes.screenings);
    };
    window.addEventListener('recruitai:active-company-change', handleActiveCompanyChange);
    return () =>
      window.removeEventListener('recruitai:active-company-change', handleActiveCompanyChange);
  }, [navigate, queryClient]);
  const screeningQuery = useScreeningDetail(screeningId, { pollWhileEvaluating: true });
  const loading =
    !draft.initialized || openingScreening || Boolean(screeningId && screeningQuery.isPending);
  const fetchScreening = (id: string) =>
    queryClient.fetchQuery({
      queryKey: queryKeys.screenings.detail(id),
      queryFn: ({ signal }) => loadScreening(id, signal),
    });

  const updateResumes = (next: ResumeRow[]) => {
    resumesRef.current = next;
    dispatchDraft({ type: 'resumes', value: next });
  };
  const setJobFile = (value: typeof jobFile) => dispatchDraft({ type: 'job-file', value });
  const setJobText = (value: string) => dispatchDraft({ type: 'job-text', value });
  const setScreeningName = (value: string) => dispatchDraft({ type: 'screening-name', value });
  const setCriteria = (value: typeof criteria) => dispatchDraft({ type: 'criteria', value });
  const setJobRequirements = (value: typeof jobRequirements) =>
    dispatchDraft({ type: 'job-requirements', value });
  const setScoringConfig = (value: typeof scoringConfig) =>
    dispatchDraft({ type: 'scoring-config', value });
  const hydrateScreening = (screening: ScreeningState, pendingResumes: ResumeRow[] = []) => {
    resumesRef.current = [...screening.resumes, ...pendingResumes];
    dispatchDraft({ type: 'hydrate', screening, pendingResumes });
  };
  const syncSavedScreening = useEffectEvent(
    (data: ScreeningApiRecord | undefined, error: Error | null, isPending: boolean) => {
      if (!screeningId || isPending) return;
      if (error) {
        if (error instanceof ApiError && error.status === 404) {
          window.localStorage.removeItem(SCREENING_STORAGE_KEY);
          if (!routeScreeningId) {
            resumesRef.current = [];
            dispatchDraft({ type: 'reset' });
          }
        }
        return;
      }
      if (!data) return;

      const pendingResumes = resumesRef.current.filter(
        (resume) => resume.id === null && resume.file,
      );
      hydrateScreening(normalizeScreening(data), pendingResumes);
    },
  );
  const initializeDraft = useEffectEvent((nextScreeningId: string | null) => {
    if (screeningId !== nextScreeningId) resumesRef.current = [];
    dispatchDraft({ type: 'initialize', value: nextScreeningId });
  });
  useEffect(() => {
    initializeDraft(
      isNewScreeningRoute
        ? null
        : (routeScreeningId ?? window.localStorage.getItem(SCREENING_STORAGE_KEY)),
    );
  }, [isNewScreeningRoute, routeScreeningId]);
  useEffect(() => {
    const clearDeniedWorkspace = (event: Event, notice: string) => {
      const deniedCompanyId = (event as CustomEvent<string | null>).detail;
      if (!deniedCompanyId || deniedCompanyId !== activeCompanyId) return;
      queryClient.removeQueries({ queryKey: queryKeys.screenings.root });
      window.localStorage.removeItem(SCREENING_STORAGE_KEY);
      resumesRef.current = [];
      dispatchDraft({ type: 'reset' });
      messageApi.error(notice);
    };
    const handleCompanyAccessDenied = (event: Event) =>
      clearDeniedWorkspace(
        event,
        'Your access to this company changed. Contact your organization administrator.',
      );
    const handleCompanyViewDenied = (event: Event) =>
      clearDeniedWorkspace(
        event,
        'Your screening view permission was removed. Contact a company administrator.',
      );
    window.addEventListener('recruitai:company-access-denied', handleCompanyAccessDenied);
    window.addEventListener('recruitai:company-view-access-denied', handleCompanyViewDenied);
    return () => {
      window.removeEventListener('recruitai:company-access-denied', handleCompanyAccessDenied);
      window.removeEventListener('recruitai:company-view-access-denied', handleCompanyViewDenied);
    };
  }, [activeCompanyId, messageApi, queryClient]);
  useEffect(() => {
    syncSavedScreening(screeningQuery.data, screeningQuery.error, screeningQuery.isPending);
  }, [screeningId, screeningQuery.data, screeningQuery.error, screeningQuery.isPending]);

  const addResume = (file: File): typeof Upload.LIST_IGNORE => {
    const error = validateResume(file, resumesRef.current);
    if (error) {
      messageApi.error(error);
      return Upload.LIST_IGNORE;
    }
    const next = [...resumesRef.current, localResume(file)];
    updateResumes(next);
    setSelectedKeys([]);
    return Upload.LIST_IGNORE;
  };

  const addJobFile = async (file: File): Promise<typeof Upload.LIST_IGNORE> => {
    const allowed: readonly string[] = JOB_DESCRIPTION_EXTENSIONS;
    const extension = getExtension(file.name);
    if (!allowed.includes(extension)) {
      messageApi.error('Choose a PDF, DOCX, or TXT job description.');
      return Upload.LIST_IGNORE;
    }
    if (file.size === 0) {
      messageApi.error('This job description file is empty.');
      return Upload.LIST_IGNORE;
    }
    if (file.size > MAX_FILE_SIZE_BYTES) {
      messageApi.error('The maximum job description file size is 10 MB.');
      return Upload.LIST_IGNORE;
    }
    setJobFile(file);
    if (extension === 'txt') {
      try {
        const text = await file.text();
        setJobText(text);
        const validationError = validateJobDescription(text, file);
        if (validationError) messageApi.error(validationError);
      } catch {
        setJobText('');
        messageApi.error('Could not read this text file. Try pasting the job description instead.');
      }
    } else {
      setJobText('');
    }
    return Upload.LIST_IGNORE;
  };

  const saveScreening = async () => {
    if (saveInProgressRef.current) return;
    const descriptionError = validateJobDescription(jobText, jobFile);
    if (descriptionError) {
      messageApi.error(descriptionError);
      return;
    }
    if (resumes.length === 0) {
      messageApi.error('Add at least one resume before saving this screening.');
      return;
    }
    if (screeningName.trim().length < 2) {
      messageApi.error('Enter a screening name with at least two characters.');
      return;
    }
    if (criteria.some((criterion) => criterion.name.trim().length < 2)) {
      messageApi.error('Add a name of at least two characters for each preferred qualification.');
      return;
    }

    const requestCompanyId = getActiveCompanyId();
    const isSameWorkspace = () => getActiveCompanyId() === requestCompanyId;
    saveInProgressRef.current = true;
    setSaving(true);
    try {
      const confirmed = await modal.confirm({
        title: 'Confirm you can upload these résumés',
        content: (
          <p>
            Confirm that your organization has notified applicants about AI-assisted screening and
            is authorized to submit these files. RecruitAI processes résumés in your workspace to
            generate match scores and evidence summaries.{' '}
            <Link to={routes.privacy} target="_blank" rel="noopener noreferrer">
              Privacy notice
            </Link>
          </p>
        ),
        okText: 'Confirm and upload',
      });
      if (!confirmed || !isSameWorkspace() || window.location.pathname !== location.pathname)
        return;

      let activeScreeningId = screeningId;
      if (!activeScreeningId) {
        const data = await screeningActions.create({
          name: screeningName.trim(),
          jobFile,
          jobText,
          criteria,
          jobRequirements,
          scoringConfig,
        });
        if (!isSameWorkspace()) return;
        const saved = normalizeScreening(data);
        activeScreeningId = saved.id;
        hydrateScreening(
          saved,
          resumesRef.current.filter((resume) => resume.id === null && resume.file),
        );
        window.localStorage.setItem(SCREENING_STORAGE_KEY, saved.id);
      }

      const pendingResumes = resumesRef.current.filter(
        (resume) => resume.id === null && resume.file,
      );
      for (let offset = 0; offset < pendingResumes.length; offset += RESUME_UPLOAD_BATCH_SIZE) {
        const batch = pendingResumes.slice(offset, offset + RESUME_UPLOAD_BATCH_SIZE);
        const batchFiles = batch
          .map((resume) => resume.file)
          .filter((file): file is File => file !== null);
        const data = await screeningActions.upload({
          screeningId: activeScreeningId,
          files: batchFiles,
          authorizationConfirmed: true,
        });
        if (!isSameWorkspace()) return;
        const saved = normalizeScreening(data);
        const batchKeys = new Set(batch.map((resume) => resume.key));
        const remainingLocal = resumesRef.current.filter(
          (resume) => resume.id === null && resume.file && !batchKeys.has(resume.key),
        );
        hydrateScreening(saved, remainingLocal);
      }
      setSelectedKeys([]);
      if (isNewScreeningRoute && window.location.pathname === routes.newScreening) {
        setScreeningTab(null);
        navigate(screeningDetailRoute(activeScreeningId), { replace: true });
      }
      messageApi.success('Resumes queued for local evaluation.');
    } catch (error: unknown) {
      messageApi.error(
        getErrorMessage(
          error,
          'Could not upload the full batch. Saved resumes are retained; retry to continue.',
        ),
      );
    } finally {
      saveInProgressRef.current = false;
      setSaving(false);
    }
  };

  const suggestCriteria = async () => {
    const descriptionError = validateJobDescription(jobText, jobFile);
    if (descriptionError) {
      messageApi.error(descriptionError);
      return;
    }
    setSuggestingCriteria(true);
    try {
      setCriteria(
        await screeningActions.suggestCriteria({
          jobText,
          jobFile: jobFile instanceof File ? jobFile : null,
        }),
      );
    } catch (error: unknown) {
      messageApi.error(
        getErrorMessage(error, 'Could not suggest criteria. Add them manually and try again.'),
      );
    } finally {
      setSuggestingCriteria(false);
    }
  };

  const retryScreening = async (mode: RetryMode) => {
    if (!screeningId) return;
    setRetryingMode(mode);
    try {
      const result = await screeningActions.retry({ screeningId, mode });
      messageApi.success(
        result.queued_count === 0
          ? 'There are no candidates to retry.'
          : `${result.queued_count} ${result.queued_count === 1 ? 'resume' : 'resumes'} queued for evaluation.`,
      );
    } catch (error: unknown) {
      messageApi.error(getErrorMessage(error, 'Could not retry this screening.'));
    } finally {
      setRetryingMode(null);
    }
  };

  const stopCurrentScreening = async () => {
    if (!screeningId) return;
    setStopping(true);
    try {
      const result = await screeningActions.stop(screeningId);
      messageApi.success(
        result.stopped_count === 0
          ? 'There are no active candidates to stop.'
          : `${result.stopped_count} ${result.stopped_count === 1 ? 'candidate' : 'candidates'} stopped.`,
      );
    } catch (error: unknown) {
      messageApi.error(getErrorMessage(error, 'Could not stop this screening.'));
    } finally {
      setStopping(false);
    }
  };

  const removeResumes = async (keys: string[]): Promise<void> => {
    const targets = resumesRef.current.filter((resume) => keys.includes(resume.key));
    if (!targets.length) return;
    const storedIds = targets.map((resume) => resume.id).filter((id): id is string => id !== null);
    setDeleting(true);
    try {
      if (storedIds.length) {
        await screeningActions.deleteResumes({ screeningId, resumeIds: storedIds });
      }
      const targetKeys = new Set(targets.map((resume) => resume.key));
      const remaining = resumesRef.current.filter((resume) => !targetKeys.has(resume.key));
      updateResumes(remaining);
      setSelectedKeys((current) => current.filter((key) => !targetKeys.has(key)));
      setPage((current) => Math.min(current, Math.max(1, Math.ceil(remaining.length / pageSize))));
      messageApi.success(
        targets.length === 1 ? 'Resume removed.' : `${targets.length} resumes removed.`,
      );
    } catch (error: unknown) {
      messageApi.error(getErrorMessage(error, 'Could not remove the selected resumes. Try again.'));
    } finally {
      setDeleting(false);
    }
  };

  function startNewScreening() {
    window.localStorage.removeItem(SCREENING_STORAGE_KEY);
    resumesRef.current = [];
    dispatchDraft({ type: 'reset' });
    setQuery('');
    setPage(1);
    setSelectedKeys([]);
  }

  const handleScreeningDeleted = (deletedScreeningId: string) => {
    if (deletedScreeningId === screeningId) startNewScreening();
  };

  const handleNewScreening = () => {
    if (saveInProgressRef.current) {
      messageApi.warning('Wait for the current upload to finish before starting a new screening.');
      return;
    }
    startNewScreening();
    setScreeningTab(null);
    navigate(routes.newScreening);
  };

  const openSavedScreening = async (id: string): Promise<boolean> => {
    if (resumesRef.current.some((resume) => resume.id === null && resume.file)) {
      messageApi.warning('Upload or remove the pending resumes before opening another screening.');
      return false;
    }
    setOpeningScreening(true);
    try {
      const saved = normalizeScreening(await fetchScreening(id));
      hydrateScreening(saved);
      window.localStorage.setItem(SCREENING_STORAGE_KEY, saved.id);
      setQuery('');
      setPage(1);
      setSelectedKeys([]);
      return true;
    } catch (error: unknown) {
      messageApi.error(getErrorMessage(error, 'Could not open this screening.'));
      return false;
    } finally {
      setOpeningScreening(false);
    }
  };

  const openScreeningInList = async (id: string) => {
    if (await openSavedScreening(id)) {
      setScreeningTab(null);
      navigate(screeningDetailRoute(id));
    }
  };

  const hasPendingResumes = resumes.some((resume) => resume.id === null && resume.file);
  const saveDisabled = loading || saving || (Boolean(screeningId) && !hasPendingResumes);
  const screeningNotFound =
    screeningQuery.error instanceof ApiError && screeningQuery.error.status === 404;
  if (!activeCompany) {
    return (
      <main className="main-content">
        {contextHolder}
        <Result
          status="info"
          title="No workspace available"
          subTitle="Ask your organization administrator for access to a company workspace."
          extra={
            <Button loading={signingOut} onClick={onSignOut}>
              Sign out
            </Button>
          }
        />
      </main>
    );
  }
  return (
    <WorkspaceShell
      user={user}
      notificationHolder={contextHolder}
      signingOut={signingOut}
      onSignOut={onSignOut}
    >
      <Routes>
        <Route index element={<Navigate to={routes.screenings} replace />} />
        <Route
          path={`${routes.screening.slice(1)}/:id`}
          element={
            routeScreeningId && screeningNotFound ? (
              <NotFoundPage isAuthenticated />
            ) : routeScreeningId && screeningQuery.error && !screeningQuery.data ? (
              <main id="main" tabIndex={-1} className="main-content">
                <Result
                  className="screening-load-failure"
                  status="error"
                  title="Couldn’t load this screening"
                  subTitle={getErrorMessage(screeningQuery.error, 'Try again to reconnect.')}
                  extra={
                    <Button
                      type="primary"
                      loading={screeningQuery.isFetching}
                      onClick={() => void screeningQuery.refetch()}
                    >
                      Try again
                    </Button>
                  }
                />
              </main>
            ) : (
              <main id="main" tabIndex={-1} className="main-content">
                <Link className="screening-back-link" to={routes.screenings}>
                  <ArrowLeftOutlined aria-hidden="true" />
                  All screenings
                </Link>
                <header className="page-heading">
                  <div>
                    <Title level={1}>
                      {screeningId ? screeningName || 'Resume screening' : 'New screening'}
                    </Title>
                    <Paragraph className="page-description">
                      {screeningId
                        ? 'Review role criteria, applicants, and candidate evidence.'
                        : 'Add candidate resumes and define the requirements for this role.'}
                    </Paragraph>
                  </div>
                  {isNewScreeningRoute &&
                  activeScreeningTab === 'setup' &&
                  activeCompany.permissions.edit &&
                  (!screeningId || hasPendingResumes || saving) ? (
                    <Button
                      type="primary"
                      loading={saving}
                      disabled={saveDisabled}
                      onClick={saveScreening}
                    >
                      {saving
                        ? 'Uploading resumes…'
                        : screeningId
                          ? 'Upload remaining resumes'
                          : 'Start screening'}
                    </Button>
                  ) : screeningId ? (
                    <span className="step-indicator" data-archived={Boolean(archivedAt)}>
                      {archivedAt ? 'Archived' : 'Saved'}
                    </span>
                  ) : null}
                </header>

                {archivedAt && (
                  <Alert
                    className="service-notice"
                    type="info"
                    showIcon
                    title="This screening is archived"
                    description={`Archived on ${new Date(archivedAt).toLocaleString()}. The screening and its candidate records are retained for review.`}
                  />
                )}

                <Tabs
                  key={location.pathname}
                  className="screening-tabs"
                  activeKey={activeScreeningTab}
                  onChange={(key) => setScreeningTab({ path: location.pathname, key })}
                  items={[
                    {
                      key: 'setup',
                      label: SCREENING_TAB_LABELS.setup,
                      children: (
                        <div
                          className="screening-tab-content screening-setup-content"
                          ref={setupPanelRef}
                          tabIndex={-1}
                        >
                          {!loading && (
                            <ScreeningSummary
                              resumeCount={resumes.length}
                              hasJobDescription={Boolean(jobFile || jobText.trim())}
                            />
                          )}

                          {!screeningId && (
                            <div className="screening-name-control">
                              <label htmlFor="screening-name">
                                Screening name{' '}
                                <Text type="danger" aria-hidden="true">
                                  *
                                </Text>
                              </label>
                              <Input
                                id="screening-name"
                                aria-required="true"
                                placeholder="e.g. Senior backend engineer"
                                maxLength={160}
                                value={screeningName}
                                onChange={(event) => setScreeningName(event.target.value)}
                              />
                            </div>
                          )}

                          <ScreeningTemplateControls
                            companyId={activeCompany.id}
                            screeningName={screeningName}
                            criteria={criteria}
                            jobRequirements={jobRequirements}
                            scoringConfig={scoringConfig}
                            canManage={activeCompany.permissions.edit}
                            canApply={!screeningId && !loading}
                            onApply={(template) => {
                              setScreeningName(template.name);
                              setCriteria(template.criteria);
                              setJobRequirements(template.job_requirements);
                              setScoringConfig(template.scoring_config);
                            }}
                          />

                          <Row gutter={[16, 16]} className="intake-row">
                            <Col xs={24} lg={12}>
                              <ResumeUploader
                                disabled={
                                  !activeCompany.permissions.edit || loading || Boolean(screeningId)
                                }
                                onBeforeUpload={addResume}
                                resumes={resumes}
                                onRemove={
                                  activeCompany.permissions.edit && !saving && !loading && !deleting
                                    ? (key) => void removeResumes([key])
                                    : undefined
                                }
                              />
                            </Col>
                            <Col xs={24} lg={12}>
                              <JobDescriptionInput
                                disabled={
                                  !activeCompany.permissions.edit || loading || Boolean(screeningId)
                                }
                                jobFile={jobFile}
                                jobText={jobText}
                                onFile={addJobFile}
                                onRemoveFile={() => {
                                  setJobFile(null);
                                  setJobText('');
                                }}
                                onTextChange={(value) => {
                                  setJobText(value);
                                  if (value.trim()) setJobFile(null);
                                }}
                                screeningId={screeningId}
                                canDownload={activeCompany.permissions.download}
                              />
                            </Col>
                          </Row>

                          <ScreeningCriteriaEditor
                            criteria={criteria}
                            disabled={
                              !activeCompany.permissions.edit || loading || Boolean(screeningId)
                            }
                            canSuggest={Boolean(jobFile || jobText.trim())}
                            isSuggesting={suggestingCriteria}
                            onChange={setCriteria}
                            onSuggest={suggestCriteria}
                          />
                        </div>
                      ),
                    },
                    {
                      key: 'candidates',
                      label: SCREENING_TAB_LABELS.candidates,
                      children: (
                        <div className="screening-tab-content">
                          <CandidateResults
                            resumes={resumes}
                            screeningId={screeningId}
                            screeningName={screeningName}
                            companyId={activeCompany.id}
                            currentUserId={user.id}
                            canReviewTeam={activeCompany.permissions.edit && !archivedAt}
                            canEdit={activeCompany.permissions.edit && !archivedAt}
                            canDownload={activeCompany.permissions.download}
                            query={query}
                            page={page}
                            pageSize={pageSize}
                            selectedKeys={selectedKeys}
                            onQueryChange={(value) => {
                              setQuery(value);
                              setPage(1);
                              setSelectedKeys([]);
                            }}
                            onPageChange={(nextPage: number, nextPageSize: number) => {
                              setPage(nextPage);
                              setPageSize(nextPageSize);
                            }}
                            onSelectionChange={(keys: Key[]) => {
                              setSelectedKeys(keys.map(String));
                            }}
                            onDeleteSelected={() => removeResumes(selectedKeys)}
                            onDeleteOne={(key) => removeResumes([key])}
                            deleting={deleting}
                            onSave={saveScreening}
                            canSave={!saveDisabled}
                            isSaving={saving}
                            isSaved={Boolean(screeningId)}
                            onGoToSetup={() => {
                              setScreeningTab({ path: location.pathname, key: 'setup' });
                              requestAnimationFrame(() => setupPanelRef.current?.focus());
                            }}
                            retryingMode={retryingMode}
                            stopping={stopping}
                            onRetry={retryScreening}
                            onRetryOne={async (resumeId) => {
                              if (!screeningId) return;
                              await screeningActions.retryResume({ screeningId, resumeId });
                            }}
                            onStop={stopCurrentScreening}
                            onPipelineStageChange={async (resumeId, stage) => {
                              if (!screeningId) return;
                              await screeningActions.updatePipelineStage({
                                screeningId,
                                resumeId,
                                stage,
                              });
                            }}
                            onReview={async (resumeId, score, note) => {
                              try {
                                await screeningActions.review({
                                  resumeId,
                                  score,
                                  note,
                                  screeningId,
                                });
                                messageApi.success('Recruiter score and reason saved.');
                              } catch (error: unknown) {
                                messageApi.error(
                                  getErrorMessage(error, 'Could not save the review.'),
                                );
                                throw error;
                              }
                            }}
                            rankingMetrics={screeningQuery.data?.ranking_metrics ?? null}
                            onRelevanceChange={async (resumeId, relevance) => {
                              if (!screeningId) return;
                              try {
                                await screeningActions.reviewRelevance({
                                  resumeId,
                                  relevance,
                                  screeningId,
                                });
                                messageApi.success(
                                  relevance === null
                                    ? 'Recruiter relevance rating cleared.'
                                    : 'Recruiter relevance rating saved.',
                                );
                              } catch (error: unknown) {
                                messageApi.error(
                                  getErrorMessage(error, 'Could not save the relevance rating.'),
                                );
                                throw error;
                              }
                            }}
                          />
                        </div>
                      ),
                    },
                  ]}
                />
                <footer className="page-footer">
                  AI output supports recruiter review. Final hiring decisions remain with people.
                </footer>
              </main>
            )
          }
        />

        <Route
          path={routes.screenings.slice(1)}
          element={
            <main id="main" tabIndex={-1} className="main-content screenings-page">
              <ScreeningsList
                onOpen={openScreeningInList}
                onNewScreening={handleNewScreening}
                onDeleted={handleScreeningDeleted}
                canEdit={activeCompany.permissions.edit}
              />
            </main>
          }
        />
        <Route path={routes.notFound} element={<NotFoundPage isAuthenticated />} />
      </Routes>
    </WorkspaceShell>
  );
}
