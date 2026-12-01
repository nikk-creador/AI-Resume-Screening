import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Button,
  Empty,
  Input,
  InputNumber,
  message,
  Modal,
  Popconfirm,
  Popover,
  Progress,
  Select,
  Space,
  Table,
  Tag,
  Typography,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';

import {
  ArrowRightOutlined,
  DeleteOutlined,
  DiffOutlined,
  DownloadOutlined,
  EditOutlined,
  LockOutlined,
  MessageOutlined,
  ReloadOutlined,
  SearchOutlined,
  StopOutlined,
  TeamOutlined,
  WarningOutlined,
} from '@ant-design/icons';

import InterviewQuestionPanel from './InterviewQuestionPanel';
import TeamReviewPanel from './TeamReviewPanel';
import { downloadApiFile } from '../../../services/api/client';
import { COLORS } from '../../../theme/colors';
import type {
  CandidatePipelineStage,
  CandidateRow,
  ResumeRow,
  RetryMode,
  ScreeningRankingMetrics,
} from '../../../types/screening';
import { getErrorMessage } from '../../../utils/errors';
import {
  displayName,
  formatFileSize,
  formatLocalDateTime,
  getExtension,
} from '../../../utils/screeningValidation';

const { Text, Title } = Typography;

const pipelineStageOptions: { value: CandidatePipelineStage; label: string }[] = [
  { value: 'new', label: 'New' },
  { value: 'in_review', label: 'In Review' },
  { value: 'interview', label: 'Interview' },
  { value: 'decision', label: 'Decision' },
];
const relevanceOptions = [
  { value: 0, label: '0 · No match' },
  { value: 1, label: '1 · Weak' },
  { value: 2, label: '2 · Qualified' },
  { value: 3, label: '3 · Strong' },
];

function quoteCsvCell(value: string | number): string {
  const text = String(value);
  const safeText =
    typeof value === 'string' &&
    (/^[=+\-@＝＋－＠]/u.test(value.trimStart()) || /^[\t\r\n]/u.test(value))
      ? `'${text}`
      : text;
  return `"${safeText.replace(/"/g, '""')}"`;
}

function getKeyedEvidence(criterionId: string, evidence: string[]) {
  const occurrences = new Map<string, number>();
  return evidence.map((quote) => {
    const occurrence = occurrences.get(quote) ?? 0;
    occurrences.set(quote, occurrence + 1);
    return { key: JSON.stringify([criterionId, quote, occurrence]), quote };
  });
}

function getProfileDetails(resume: CandidateRow, section: 'education' | 'work_experience') {
  const profile = resume.structuredProfile;
  const savedDetails = profile?.[section] ?? [];
  const evidenceDetails = (profile?.evidence ?? [])
    .filter((item) =>
      section === 'education'
        ? /education|academic/i.test(item.section)
        : /experience|employment|work/i.test(item.section) ||
          item.source_type === 'professional' ||
          item.source_type === 'internship',
    )
    .map((item) => item.evidence);
  const assessmentDetails = (resume.evaluation?.assessments ?? [])
    .filter((assessment) =>
      section === 'education'
        ? assessment.requirement_type === 'education'
        : assessment.requirement_type === 'experience',
    )
    .flatMap((assessment) => assessment.evidence ?? []);

  const details = [
    ...new Set(
      [...savedDetails, ...evidenceDetails, ...assessmentDetails].map((item) =>
        item.replace(/\s+/g, ' ').trim(),
      ),
    ),
  ].filter(Boolean);

  return details.slice(0, 2).map((detail) => {
    if (detail.length <= 120) return detail;
    const shortened = detail.slice(0, 117).trimEnd();
    const lastSpace = shortened.lastIndexOf(' ');
    return `${shortened.slice(0, lastSpace > 80 ? lastSpace : shortened.length)}...`;
  });
}

interface CandidateResultsProps {
  resumes: ResumeRow[];
  screeningId: string | null;
  screeningName: string;
  companyId: string;
  currentUserId: string;
  canReviewTeam: boolean;
  canEdit: boolean;
  canDownload: boolean;
  query: string;
  page: number;
  pageSize: number;
  selectedKeys: string[];
  onQueryChange: (value: string) => void;
  onPageChange: (page: number, pageSize: number) => void;
  onSelectionChange: (keys: string[]) => void;
  onDeleteSelected: () => void;
  onDeleteOne: (key: string) => void;
  deleting: boolean;
  onSave: () => void;
  canSave: boolean;
  isSaving: boolean;
  isSaved: boolean;
  onGoToSetup: () => void;
  retryingMode: RetryMode | null;
  stopping: boolean;
  onRetry: (mode: RetryMode) => void;
  onRetryOne: (resumeId: string) => Promise<void>;
  onStop: () => void;
  onReview: (resumeId: string, score: number, note: string) => Promise<void>;
  rankingMetrics: ScreeningRankingMetrics | null;
  onRelevanceChange: (resumeId: string, relevance: number | null) => Promise<void>;
  onPipelineStageChange: (resumeId: string, stage: CandidatePipelineStage) => Promise<void>;
}

export default function CandidateResults({
  resumes,
  screeningId,
  screeningName,
  companyId,
  currentUserId,
  canReviewTeam,
  canEdit,
  canDownload,
  query,
  page,
  pageSize,
  selectedKeys,
  onQueryChange,
  onPageChange,
  onSelectionChange,
  onDeleteSelected,
  onDeleteOne,
  deleting,
  onSave,
  canSave,
  isSaving,
  isSaved,
  onGoToSetup,
  retryingMode,
  stopping,
  onRetry,
  onRetryOne,
  onStop,
  onReview,
  onRelevanceChange,
  onPipelineStageChange,
}: CandidateResultsProps) {
  const [retryDialogOpen, setRetryDialogOpen] = useState(false);
  const [comparisonOpen, setComparisonOpen] = useState(false);
  const [teamReviewOpen, setTeamReviewOpen] = useState(false);
  const [interviewQuestionsOpen, setInterviewQuestionsOpen] = useState(false);
  const [comparisonKeys, setComparisonKeys] = useState<string[]>([]);
  const [reviewTarget, setReviewTarget] = useState<ResumeRow | null>(null);
  const [reviewScore, setReviewScore] = useState<number | null>(null);
  const [reviewNote, setReviewNote] = useState('');
  const [savingReview, setSavingReview] = useState(false);
  const [savingRelevanceId, setSavingRelevanceId] = useState<string | null>(null);
  const [retryingResumeId, setRetryingResumeId] = useState<string | null>(null);
  const [updatingPipelineStageId, setUpdatingPipelineStageId] = useState<string | null>(null);
  const [messageApi, contextHolder] = message.useMessage();
  const reportedEvaluationFailuresRef = useRef(new Set<string>());
  useEffect(() => {
    const newFailures = resumes.flatMap((resume) => {
      const { evaluation } = resume;
      if (evaluation?.status !== 'failed') return [];
      const { updated_at: updatedAt, error_message: errorMessage } = evaluation;
      const key = `${resume.id ?? resume.key}:${updatedAt}:${errorMessage ?? ''}`;
      if (reportedEvaluationFailuresRef.current.has(key)) return [];
      reportedEvaluationFailuresRef.current.add(key);
      return [`${displayName(resume.name)}: ${errorMessage || 'Evaluation failed.'}`];
    });
    if (newFailures.length) {
      const visibleFailures = newFailures.slice(0, 3);
      const remainingCount = newFailures.length - visibleFailures.length;
      messageApi.error(
        `${visibleFailures.join(' · ')}${remainingCount > 0 ? ` · ${remainingCount} more failed` : ''}`,
      );
    }
  }, [messageApi, resumes]);
  const filteredResumes = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return resumes.filter(
      (resume) => !normalizedQuery || resume.name.toLowerCase().includes(normalizedQuery),
    );
  }, [query, resumes]);
  const { ranks, completedCount, activeCount, failedCount, stoppedCount } = useMemo(() => {
    const rankedResumes = resumes
      .filter((resume) => resume.evaluation?.status === 'completed')
      .sort((first, second) => (second.evaluation?.score ?? -1) - (first.evaluation?.score ?? -1));
    const ranks = new Map<string, number>();
    let previousScore: number | null = null;
    let currentRank = 0;
    rankedResumes.forEach((resume, index) => {
      const score = resume.evaluation?.score ?? -1;
      if (score !== previousScore) currentRank = index + 1;
      ranks.set(resume.key, currentRank);
      previousScore = score;
    });

    return {
      ranks,
      completedCount: resumes.filter((resume) => resume.evaluation?.status === 'completed').length,
      activeCount: resumes.filter(
        (resume) =>
          resume.evaluation?.status === 'queued' || resume.evaluation?.status === 'processing',
      ).length,
      failedCount: resumes.filter((resume) => resume.evaluation?.status === 'failed').length,
      stoppedCount: resumes.filter((resume) => resume.evaluation?.status === 'stopped').length,
    };
  }, [resumes]);
  const rows = useMemo(
    () =>
      filteredResumes
        .map((resume) => ({
          ...resume,
          candidate: displayName(resume.name),
          rank: ranks.get(resume.key) ?? null,
        }))
        .sort((first, second) => {
          if (first.rank !== null && second.rank !== null) return first.rank - second.rank;
          if (first.rank !== null) return -1;
          if (second.rank !== null) return 1;
          return first.candidate.localeCompare(second.candidate);
        }),
    [filteredResumes, ranks],
  );
  const retryableCount = failedCount + stoppedCount;
  const duplicateCount = resumes.filter((resume) => resume.duplicateReason).length;
  const comparableResumes = useMemo(
    () => resumes.filter((resume) => resume.id && resume.evaluation?.status === 'completed'),
    [resumes],
  );
  const comparisonResumes = comparisonKeys
    .map((key) => comparableResumes.find((resume) => resume.key === key))
    .filter((resume): resume is ResumeRow => Boolean(resume));
  const comparisonCriteria = Array.from(
    new Map(
      comparisonResumes.flatMap((resume) =>
        (resume.evaluation?.assessments ?? []).map((assessment) => [
          assessment.criterion_id,
          assessment,
        ]),
      ),
    ).values(),
  ).sort((first, second) => {
    if (first.required !== second.required) return first.required ? -1 : 1;
    return first.name.localeCompare(second.name);
  });
  const updateRelevance = async (resumeId: string, relevance: number | null) => {
    setSavingRelevanceId(resumeId);
    try {
      await onRelevanceChange(resumeId, relevance);
    } finally {
      setSavingRelevanceId(null);
    }
  };
  const downloadResume = async (resumeId: string, filename: string) => {
    try {
      await downloadApiFile(`/api/resumes/${encodeURIComponent(resumeId)}/download`, filename);
    } catch (error: unknown) {
      messageApi.error(getErrorMessage(error, 'Could not download this resume.'));
    }
  };
  const updatePipelineStage = async (resumeId: string, stage: CandidatePipelineStage) => {
    setUpdatingPipelineStageId(resumeId);
    try {
      await onPipelineStageChange(resumeId, stage);
      messageApi.success('Candidate stage updated.');
    } catch (error: unknown) {
      messageApi.error(getErrorMessage(error, 'Could not update the candidate stage.'));
    } finally {
      setUpdatingPipelineStageId(null);
    }
  };
  const retryOne = async (resumeId: string) => {
    setRetryingResumeId(resumeId);
    try {
      await onRetryOne(resumeId);
      messageApi.success('Candidate queued for parsing and evaluation.');
    } catch (error: unknown) {
      messageApi.error(getErrorMessage(error, 'Could not retry this candidate.'));
    } finally {
      setRetryingResumeId(null);
    }
  };
  const exportScorecard = () => {
    const headers = [
      'Screening',
      'Rank',
      'Candidate',
      'Resume file',
      'Uploaded at',
      'Evaluation status',
      'Final score',
      'Model score',
      'Job match score',
      'Preferred score',
      'Preferred bonus points',
      'Required checks passed',
      'Required checks and evidence',
      'Criterion assessments and evidence',
      'Evaluation explanation',
      'Reviewer override score',
      'Reviewer note',
      'Review updated at',
      'Recruiter relevance (0-3)',
    ];
    const records = [...resumes]
      .sort((first, second) => {
        const firstRank = ranks.get(first.key) ?? null;
        const secondRank = ranks.get(second.key) ?? null;
        if (firstRank !== null && secondRank !== null) return firstRank - secondRank;
        if (firstRank !== null) return -1;
        if (secondRank !== null) return 1;
        return displayName(first.name).localeCompare(displayName(second.name));
      })
      .map((resume) => {
        const { evaluation } = resume;
        const requiredChecks = (evaluation?.required_checks ?? [])
          .map(
            (check) =>
              `${check.met ? 'Passed' : 'Not verified'}: ${check.name}${check.evidence.length ? ` — evidence: ${check.evidence.map((quote) => `“${quote}”`).join('; ')}` : ''}`,
          )
          .join('\n');
        const assessments = (evaluation?.assessments ?? [])
          .map((assessment) => {
            const category = assessment.required ? 'Must-have' : 'Nice-to-have';
            const evidence = assessment.evidence.map((quote) => `“${quote}”`).join('; ');
            return `${assessment.name} (${category}) — ${assessment.score}/100, ${assessment.status || 'scored'}${evidence ? `; evidence: ${evidence}` : '; no evidence recorded'}`;
          })
          .join('\n');
        return [
          screeningName,
          ranks.get(resume.key) ?? '',
          displayName(resume.name),
          resume.name,
          resume.createdAt,
          evaluation?.status ?? (resume.id ? 'stored' : 'ready to upload'),
          evaluation?.score ?? '',
          evaluation?.model_score ?? '',
          evaluation?.job_match_score ?? '',
          evaluation?.preferred_score ?? '',
          evaluation?.bonus_points ?? '',
          evaluation?.required_checks_passed === null ||
          evaluation?.required_checks_passed === undefined
            ? ''
            : evaluation.required_checks_passed
              ? 'Yes'
              : 'No',
          requiredChecks,
          assessments,
          evaluation?.explanation ?? '',
          evaluation?.reviewer_override_score ?? '',
          evaluation?.reviewer_override_note ?? '',
          evaluation?.reviewer_updated_at ?? '',
          evaluation?.reviewer_relevance ?? '',
        ];
      });
    const csv = [headers, ...records]
      .map((record) => record.map(quoteCsvCell).join(','))
      .join('\r\n');
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const safeName = [...screeningName.trim()]
      .map((character) => {
        const codePoint = character.codePointAt(0) ?? 0;
        return /[<>:"/\\|?*]/u.test(character) || codePoint <= 31 ? '-' : character;
      })
      .join('')
      .replace(/\s+/g, '-');
    link.href = url;
    link.download = `${safeName || 'screening'}-scorecard-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const columns: ColumnsType<CandidateRow> = [
    {
      title: 'RANK',
      dataIndex: 'rank',
      key: 'rank',
      width: 64,
      render: (rank: number | null) => {
        if (rank !== null) return <Text strong>#{rank}</Text>;
        return <Text type="secondary">—</Text>;
      },
    },
    {
      title: 'Candidate file',
      dataIndex: 'candidate',
      key: 'candidate',
      width: 320,
      sorter: (a, b) => a.candidate.localeCompare(b.candidate),
      render: (name: string, resume: CandidateRow) => (
        <div className="candidate-cell">
          <span className="candidate-avatar" aria-hidden="true">
            {name.slice(0, 1).toUpperCase()}
          </span>
          <span className="candidate-details">
            <Text strong>{name}</Text>
            <Text type="secondary" className="candidate-file" title={resume.name}>
              {resume.name} · {formatFileSize(resume.size)}
              {resume.languageCode && resume.languageCode !== 'und' && (
                <Tag
                  className="language-tag"
                  title={
                    new Intl.DisplayNames(undefined, { type: 'language' }).of(
                      resume.languageCode,
                    ) || resume.languageCode
                  }
                >
                  {resume.languageCode.toUpperCase()}
                </Tag>
              )}
            </Text>
            <Text
              type="secondary"
              className="candidate-uploaded"
              title={`${formatLocalDateTime(resume.createdAt)} (${new Intl.DateTimeFormat().resolvedOptions().timeZone})`}
            >
              Uploaded {formatLocalDateTime(resume.createdAt)}
            </Text>
            {(resume.duplicateReason || resume.archivedAt) && (
              <span className="candidate-flags">
                {resume.duplicateReason && (
                  <Tag
                    className="candidate-flag candidate-flag-duplicate"
                    color={COLORS.warning}
                    icon={<WarningOutlined />}
                    title={`${resume.duplicateReason}${resume.duplicateOfFilename ? ` · Similar to ${resume.duplicateOfFilename}` : ''}`}
                  >
                    Possible duplicate
                  </Tag>
                )}
                {resume.archivedAt && (
                  <Tag
                    className="candidate-flag candidate-flag-archived"
                    color={COLORS.primary}
                    icon={<LockOutlined />}
                  >
                    Archived
                  </Tag>
                )}
              </span>
            )}
          </span>
        </div>
      ),
    },
    {
      title: 'Match score',
      key: 'score',
      width: 210,
      render: (_, resume) => {
        const { evaluation } = resume;
        if (!evaluation || evaluation.status !== 'completed') {
          if (evaluation?.status === 'failed') {
            return <Tag color="error">Evaluation failed</Tag>;
          }
          const statusLabel =
            evaluation?.status === 'processing'
              ? 'Evaluating'
              : evaluation?.status === 'queued'
                ? 'Queued'
                : evaluation?.status === 'stopped'
                  ? 'Stopped'
                  : 'Not evaluated';
          return (
            <Tag className={`status-tag status-tag-${evaluation?.status ?? 'ready'}`}>
              {statusLabel}
            </Tag>
          );
        }
        const assessments = evaluation.assessments ?? [];
        const requiredAssessments = assessments.filter((assessment) => assessment.required);
        const preferredAssessments = assessments.filter((assessment) => !assessment.required);
        const matchedCount = assessments.filter(
          (assessment) => assessment.status === 'matched',
        ).length;
        const matchedRequiredCount = requiredAssessments.filter(
          (assessment) => assessment.status === 'matched',
        ).length;
        const matchedPreferredCount = preferredAssessments.filter(
          (assessment) => assessment.status === 'matched',
        ).length;
        const matchedSkills = [
          ...new Set(
            assessments
              .filter(
                (assessment) =>
                  assessment.requirement_type === 'skill' &&
                  (assessment.status === 'matched' || assessment.status === 'partially_matched'),
              )
              .map((assessment) => assessment.name.replace(/\*/g, '').trim())
              .filter(Boolean),
          ),
        ];
        const educationDetails = getProfileDetails(resume, 'education');
        const workExperienceDetails = getProfileDetails(resume, 'work_experience');
        return (
          <div className="candidate-score">
            <div className="candidate-score-main">
              <Text strong>{evaluation.score ?? 0}</Text>
              <Text type="secondary">/100</Text>
              <Progress
                percent={evaluation.score ?? 0}
                showInfo={false}
                size="small"
                aria-label={`Match score ${evaluation.score ?? 0} out of 100`}
              />
            </div>
            <Popover
              title="Score explanation"
              trigger="click"
              content={
                <div className="candidate-evidence candidate-score-details">
                  <Text>
                    This score compares resume evidence with the job&apos;s skills, experience, and
                    qualifications. It indicates match strength, not the likelihood of success or a
                    hiring decision.
                  </Text>
                  {assessments.length ? (
                    <Text>
                      Requirements matched: {matchedCount} of {assessments.length}
                      {requiredAssessments.length > 0 &&
                        ` · Must-haves: ${matchedRequiredCount} of ${requiredAssessments.length}`}
                      {preferredAssessments.length > 0 &&
                        ` · Preferred: ${matchedPreferredCount} of ${preferredAssessments.length}`}
                    </Text>
                  ) : (
                    <Text type="secondary">No job requirements were available to compare.</Text>
                  )}
                  <div className="candidate-profile-details">
                    <Text strong>Skills with evidence</Text>
                    {matchedSkills.length ? (
                      <Text>
                        {matchedSkills.slice(0, 5).join(', ')}
                        {matchedSkills.length > 5 && `, and ${matchedSkills.length - 5} more`}
                      </Text>
                    ) : (
                      <Text type="secondary">No matching skills found.</Text>
                    )}
                    <Text strong>Education</Text>
                    {educationDetails.length ? (
                      educationDetails.map((detail) => <Text key={detail}>{detail}</Text>)
                    ) : (
                      <Text type="secondary">No education details found.</Text>
                    )}
                    <Text strong>Work experience</Text>
                    {workExperienceDetails.length ? (
                      workExperienceDetails.map((detail) => <Text key={detail}>{detail}</Text>)
                    ) : (
                      <Text type="secondary">No work experience details found.</Text>
                    )}
                  </div>
                  {evaluation.reviewer_override_score !== null &&
                    evaluation.reviewer_override_score !== undefined && (
                      <Text>Recruiter review score: {evaluation.reviewer_override_score}/100</Text>
                    )}
                  {evaluation.reviewer_override_note && (
                    <Text type="secondary">Review note: {evaluation.reviewer_override_note}</Text>
                  )}
                </div>
              }
            >
              <Button type="link" size="small">
                Details
              </Button>
            </Popover>
          </div>
        );
      },
    },
    {
      title: 'HUMAN RELEVANCE',
      key: 'relevance',
      width: 150,
      render: (_, resume) => {
        if (resume.evaluation?.status !== 'completed') {
          return <Text type="secondary">—</Text>;
        }
        if (!resume.id || !canEdit || resume.archivedAt) {
          const label = relevanceOptions.find(
            (option) => option.value === resume.evaluation?.reviewer_relevance,
          )?.label;
          return <Text type="secondary">{label ?? 'Not rated'}</Text>;
        }
        return (
          <Select<number>
            allowClear
            placeholder="Rate match"
            value={resume.evaluation.reviewer_relevance ?? undefined}
            options={relevanceOptions}
            size="small"
            loading={savingRelevanceId === resume.id}
            disabled={savingRelevanceId !== null}
            aria-label={`Recruiter relevance for ${resume.candidate}`}
            onChange={(value) => void updateRelevance(resume.id!, value ?? null)}
            style={{ width: 128 }}
          />
        );
      },
    },
    {
      title: 'Pipeline stage',
      dataIndex: 'pipelineStage',
      key: 'pipelineStage',
      width: 130,
      render: (stage: CandidatePipelineStage, resume: CandidateRow) =>
        canEdit && resume.id && !resume.archivedAt ? (
          <Select
            className={`pipeline-stage-select pipeline-stage-${stage}`}
            size="small"
            value={stage}
            loading={updatingPipelineStageId === resume.id}
            disabled={updatingPipelineStageId !== null}
            options={pipelineStageOptions}
            aria-label={`Pipeline stage for ${resume.candidate}`}
            onChange={(value: CandidatePipelineStage) =>
              void updatePipelineStage(resume.id!, value)
            }
            style={{ minWidth: 120 }}
          />
        ) : (
          <Tag className={`pipeline-stage-tag pipeline-stage-${stage}`}>
            {pipelineStageOptions.find((option) => option.value === stage)?.label ?? 'New'}
          </Tag>
        ),
    },
    {
      title: 'Status',
      key: 'status',
      width: 175,
      render: (_, resume) => {
        const status = resume.evaluation?.status ?? (resume.id ? 'stored' : 'ready');
        const zipPendingExpansion =
          !resume.id && resume.file !== null && getExtension(resume.name) === 'zip';
        const statusColor =
          status === 'completed'
            ? COLORS.success
            : status === 'failed'
              ? COLORS.danger
              : status === 'processing' || status === 'queued'
                ? COLORS.primary
                : 'default';
        return (
          <Tag className={`status-tag status-tag-${status}`} color={statusColor}>
            {resume.evaluation?.status === 'completed'
              ? 'Evaluated'
              : resume.evaluation?.status === 'failed'
                ? 'Parsing/evaluation failed'
                : resume.evaluation?.status === 'stopped'
                  ? 'Stopped'
                  : resume.evaluation?.status === 'processing'
                    ? 'Parsing and evaluating'
                    : resume.evaluation?.status === 'queued'
                      ? 'Queued for parsing'
                      : resume.id
                        ? 'Stored'
                        : zipPendingExpansion
                          ? 'ZIP — save to expand'
                          : 'Ready to upload'}
          </Tag>
        );
      },
    },
    {
      title: 'Actions',
      key: 'action',
      width: 140,
      align: 'right',
      render: (_, resume) => (
        <div className="row-actions">
          {canEdit &&
            resume.id &&
            !resume.archivedAt &&
            (resume.evaluation?.status === 'failed' || resume.evaluation?.status === 'stopped') && (
              <Button
                size="small"
                icon={<ReloadOutlined />}
                loading={retryingResumeId === resume.id}
                disabled={retryingResumeId !== null || retryingMode !== null}
                onClick={() => void retryOne(resume.id!)}
              >
                Retry file
              </Button>
            )}
          {resume.id && canDownload && (
            <Button
              type="text"
              size="middle"
              icon={<DownloadOutlined />}
              title="Download resume"
              aria-label={`Download ${resume.candidate}'s resume`}
              onClick={() => {
                if (resume.id) void downloadResume(resume.id, resume.name);
              }}
            />
          )}
          {canEdit &&
            resume.id &&
            !resume.archivedAt &&
            resume.evaluation?.status === 'completed' && (
              <Button
                type="text"
                size="middle"
                icon={<EditOutlined />}
                title="Review score"
                aria-label={`Review score for ${resume.candidate}`}
                onClick={() => {
                  setReviewTarget(resume);
                  setReviewScore(resume.evaluation?.score ?? null);
                  setReviewNote(resume.evaluation?.reviewer_override_note ?? '');
                }}
              />
            )}
          {canEdit && (
            <Button
              type="text"
              size="middle"
              icon={<DeleteOutlined />}
              danger
              title="Remove candidate"
              aria-label={`Remove ${resume.candidate}`}
              disabled={deleting}
              onClick={() => {
                onDeleteOne(resume.key);
              }}
            />
          )}
        </div>
      ),
    },
  ];

  const hasPendingFiles = resumes.some((resume) => resume.id === null && resume.file);

  return (
    <section className="section-card results-card">
      {contextHolder}
      <header className="results-header">
        <div>
          <Title level={2}>{isSaved ? 'Candidate rankings' : 'Resume files'}</Title>
          <Text type="secondary">
            {isSaved
              ? 'Candidates with the same score share a rank. Rankings update as evaluations finish.'
              : 'Review the files that will be ranked against the job description.'}
          </Text>
        </div>
        <div className="results-actions">
          {isSaved && comparableResumes.length > 1 && (
            <Button icon={<DiffOutlined />} onClick={() => setComparisonOpen(true)}>
              Compare
            </Button>
          )}
          {isSaved && resumes.length > 0 && (
            <Button icon={<DownloadOutlined />} onClick={exportScorecard}>
              Export CSV
            </Button>
          )}
          {isSaved && resumes.some((resume) => resume.id) && (
            <Button icon={<TeamOutlined />} onClick={() => setTeamReviewOpen(true)}>
              Team review
            </Button>
          )}
          {isSaved && completedCount > 0 && (
            <Button icon={<MessageOutlined />} onClick={() => setInterviewQuestionsOpen(true)}>
              Interview questions
            </Button>
          )}
          {canEdit && isSaved && resumes.length > 0 && (
            <Button
              icon={<ReloadOutlined />}
              loading={retryingMode !== null}
              disabled={retryingMode !== null}
              onClick={() => setRetryDialogOpen(true)}
            >
              Retry screening
            </Button>
          )}
          {canEdit && isSaved && activeCount > 0 && (
            <Popconfirm
              title="Stop this screening?"
              description="Queued candidates will stop. A model request already in progress may finish, but its result will be discarded."
              okText="Stop screening"
              cancelText="Keep running"
              okButtonProps={{ danger: true, loading: stopping }}
              onConfirm={onStop}
            >
              <Button
                danger
                icon={<StopOutlined />}
                loading={stopping}
                disabled={stopping || retryingMode !== null}
              >
                Stop screening
              </Button>
            </Popconfirm>
          )}
          {canEdit && hasPendingFiles && (
            <Button
              type="primary"
              className="screen-button"
              loading={isSaving}
              disabled={!canSave || isSaving}
              onClick={onSave}
            >
              {isSaving
                ? 'Uploading resumes…'
                : isSaved
                  ? 'Upload remaining resumes'
                  : 'Start screening'}
            </Button>
          )}
        </div>
      </header>

      {isSaved && duplicateCount > 0 && (
        <Alert
          className="service-notice duplicate-notice"
          type="warning"
          showIcon
          title={`${duplicateCount} possible duplicate ${duplicateCount === 1 ? 'resume' : 'resumes'} flagged`}
          description="Exact file-content matches and files with the same name and size are retained for review. Check each flag before removing a candidate."
        />
      )}

      <Modal
        className="feature-modal comparison-modal"
        title={
          <span className="feature-modal-title">
            <span className="feature-modal-icon">
              <DiffOutlined />
            </span>
            <span>Compare candidates</span>
          </span>
        }
        open={comparisonOpen}
        onCancel={() => setComparisonOpen(false)}
        footer={null}
        width={1200}
        destroyOnHidden
      >
        <Space direction="vertical" size="middle" style={{ width: '100%' }}>
          <div className="comparison-intro">
            <Text type="secondary">
              Compare completed evaluations against the same role criteria. Each score stays paired
              with its resume evidence.
            </Text>
            <Tag color={COLORS.primary}>Up to 4 candidates</Tag>
          </div>
          <Select
            className="comparison-candidate-select"
            mode="multiple"
            value={comparisonKeys}
            onChange={(keys: string[]) => {
              if (keys.length > 4) {
                messageApi.info('Compare up to four candidates at a time.');
                setComparisonKeys(keys.slice(0, 4));
                return;
              }
              setComparisonKeys(keys);
            }}
            options={comparableResumes.map((resume) => ({
              value: resume.key,
              label: `${displayName(resume.name)} · ${resume.evaluation?.score ?? '—'}/100`,
            }))}
            placeholder="Choose up to four candidates"
            maxTagCount="responsive"
            style={{ width: '100%' }}
          />
          {comparisonResumes.length > 0 ? (
            <Table
              className="candidate-comparison-table"
              rowKey="criterion_id"
              dataSource={comparisonCriteria}
              pagination={false}
              scroll={{ x: 560 + comparisonResumes.length * 260 }}
              columns={[
                {
                  title: 'JOB CRITERION',
                  dataIndex: 'name',
                  key: 'criterion',
                  fixed: 'left',
                  width: 240,
                  render: (name: string, assessment) => (
                    <Space direction="vertical" size={4}>
                      <Text strong>{name}</Text>
                      <Tag>{assessment.required ? 'Must-have' : 'Nice-to-have'}</Tag>
                    </Space>
                  ),
                },
                ...comparisonResumes.map((resume) => ({
                  title: (
                    <div className="comparison-candidate-heading">
                      <Text strong>{displayName(resume.name)}</Text>
                      <div className="comparison-final-score">
                        <Text strong>{resume.evaluation?.score ?? '—'}</Text>
                        <Text type="secondary">/100 final score</Text>
                      </div>
                      <Progress
                        percent={resume.evaluation?.score ?? 0}
                        showInfo={false}
                        size="small"
                      />
                    </div>
                  ),
                  key: resume.key,
                  width: 260,
                  render: (_: unknown, criterion: (typeof comparisonCriteria)[number]) => {
                    const assessment = resume.evaluation?.assessments?.find(
                      (item) => item.criterion_id === criterion.criterion_id,
                    );
                    if (!assessment) return <Text type="secondary">No assessment</Text>;
                    return (
                      <div className="candidate-comparison-cell">
                        <div className="comparison-criterion-score">
                          <Text strong>{assessment.score}</Text>
                          <Text type="secondary">/100</Text>
                          <Tag
                            color={
                              assessment.status === 'matched' ? COLORS.success : COLORS.warning
                            }
                          >
                            {(assessment.status || 'scored').replaceAll('_', ' ')}
                          </Tag>
                        </div>
                        {assessment.evidence.length ? (
                          getKeyedEvidence(assessment.criterion_id, assessment.evidence).map(
                            ({ key, quote }) => (
                              <blockquote className="comparison-evidence-quote" key={key}>
                                {quote}
                              </blockquote>
                            ),
                          )
                        ) : (
                          <Text type="secondary">No resume evidence recorded.</Text>
                        )}
                      </div>
                    );
                  },
                })),
              ]}
              locale={{
                emptyText: 'Selected candidates have no criterion assessments to compare.',
              }}
            />
          ) : (
            <Empty
              className="comparison-empty"
              description="Choose candidates above to compare scores and resume evidence."
            />
          )}
        </Space>
      </Modal>

      <Modal
        title={
          reviewTarget?.evaluation?.reviewer_override_score === null ||
          reviewTarget?.evaluation?.reviewer_override_score === undefined
            ? 'Record recruiter override'
            : 'Update recruiter override'
        }
        open={Boolean(reviewTarget)}
        confirmLoading={savingReview}
        okText="Save review"
        okButtonProps={{ disabled: reviewScore === null || reviewNote.trim().length < 3 }}
        onCancel={() => setReviewTarget(null)}
        onOk={async () => {
          if (!reviewTarget?.id || reviewScore === null) return;
          setSavingReview(true);
          try {
            await onReview(reviewTarget.id, reviewScore, reviewNote);
            setReviewTarget(null);
          } finally {
            setSavingReview(false);
          }
        }}
      >
        <Space direction="vertical" style={{ width: '100%' }}>
          <Text>
            Model score:{' '}
            {reviewTarget?.evaluation?.model_score ?? reviewTarget?.evaluation?.score ?? '—'}
          </Text>
          <InputNumber
            min={0}
            max={100}
            value={reviewScore}
            onChange={(value) => setReviewScore(value)}
            addonAfter="/ 100"
            style={{ width: 160 }}
          />
          <Input.TextArea
            rows={3}
            maxLength={2000}
            placeholder="Reason for changing the score"
            value={reviewNote}
            onChange={(event) => setReviewNote(event.target.value)}
          />
        </Space>
      </Modal>

      <Modal
        title="Retry screening"
        open={retryDialogOpen}
        centered
        onCancel={() => setRetryDialogOpen(false)}
        footer={
          <Space wrap>
            <Button disabled={retryingMode !== null} onClick={() => setRetryDialogOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={retryingMode !== null || retryableCount === 0}
              onClick={() => {
                setRetryDialogOpen(false);
                onRetry('failed');
              }}
            >
              Failed or stopped ({retryableCount})
            </Button>
            <Button
              type="primary"
              loading={retryingMode === 'all'}
              disabled={retryingMode !== null}
              onClick={() => {
                setRetryDialogOpen(false);
                onRetry('all');
              }}
            >
              Run all ({resumes.length})
            </Button>
          </Space>
        }
      >
        <Text>
          Failed or stopped only leaves completed rankings intact. Run all clears current results
          and evaluates every resume again.
        </Text>
      </Modal>

      {isSaved && (
        <Alert
          className="service-notice"
          type={failedCount || stoppedCount ? 'warning' : activeCount ? 'info' : 'success'}
          showIcon
          title={
            activeCount
              ? `Evaluating ${completedCount} of ${resumes.length} resumes`
              : 'Screening results'
          }
          description={
            activeCount
              ? `${activeCount} queued or processing. ${failedCount} failed. ${stoppedCount} stopped. Results refresh automatically while this screen is open.`
              : `${completedCount} evaluated. ${failedCount} failed. ${stoppedCount} stopped. Review the evidence before making any hiring decision.`
          }
        />
      )}

      {resumes.length > 0 && (
        <div className="table-toolbar">
          <div className="table-selection-summary">
            <Text strong>
              {resumes.length} {resumes.length === 1 ? 'resume' : 'resumes'}
            </Text>
            {selectedKeys.length > 0 && (
              <Text type="secondary">{selectedKeys.length} selected</Text>
            )}
          </div>
          <div className="table-tools">
            <Input
              prefix={<SearchOutlined aria-hidden="true" />}
              className="candidate-search"
              placeholder="Search resume files"
              allowClear
              value={query}
              onChange={(event) => {
                onQueryChange(event.target.value);
              }}
              aria-label="Search resumes"
            />
            {canEdit && (
              <Button
                danger
                disabled={!selectedKeys.length || deleting}
                loading={deleting}
                onClick={onDeleteSelected}
              >
                Delete selected
              </Button>
            )}
          </div>
        </div>
      )}

      {rows.length > 0 ? (
        <>
          <p className="candidate-scroll-hint">
            <ArrowRightOutlined aria-hidden="true" />
            Scroll across for scores, status, and candidate actions.
          </p>
          <Table
            className="candidate-table"
            rowKey="key"
            columns={columns}
            dataSource={rows}
            rowSelection={
              canEdit
                ? {
                    selectedRowKeys: selectedKeys,
                    preserveSelectedRowKeys: true,
                    onChange: (keys) => {
                      onSelectionChange(keys.map(String));
                    },
                  }
                : undefined
            }
            pagination={{
              current: page,
              pageSize,
              total: rows.length,
              showSizeChanger: true,
              responsive: true,
              pageSizeOptions: [5, 10, 20, 50],
              showTotal: (total, range) =>
                total ? `${range[0]}–${range[1]} of ${total}` : '0 resumes',
              onChange: onPageChange,
            }}
            scroll={{ x: 1100 }}
          />
        </>
      ) : (
        <Empty
          className="candidate-results-empty"
          image={Empty.PRESENTED_IMAGE_SIMPLE}
          description={query ? 'No files match this search.' : 'No resumes added yet'}
        >
          {!query && !isSaved && canEdit && (
            <Button onClick={onGoToSetup}>Add resumes in Role setup</Button>
          )}
        </Empty>
      )}
      {screeningId && (
        <Text className="record-hint" type="secondary">
          Screening reference: {screeningId.slice(0, 8)}
        </Text>
      )}
      <TeamReviewPanel
        open={teamReviewOpen}
        onClose={() => setTeamReviewOpen(false)}
        screeningId={screeningId}
        companyId={companyId}
        currentUserId={currentUserId}
        canAssign={canEdit}
        canSubmitReview={canReviewTeam}
        resumes={resumes}
      />
      <InterviewQuestionPanel
        open={interviewQuestionsOpen}
        onClose={() => setInterviewQuestionsOpen(false)}
        resumes={resumes}
      />
    </section>
  );
}
