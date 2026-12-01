import { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Button,
  Card,
  Divider,
  Input,
  InputNumber,
  List,
  message,
  Modal,
  Select,
  Space,
  Tag,
  Typography,
} from 'antd';

import { TeamOutlined } from '@ant-design/icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { queryKeys } from '../../../services/api/queryKeys';
import {
  listCompanyReviewers,
  listScreeningTeamReviews,
  saveCandidateTeamReview,
  updateCandidateAssignments,
} from '../../../services/teamReviewApi';
import { COLORS } from '../../../theme/colors';
import type { ResumeRow } from '../../../types/screening';
import { getErrorMessage } from '../../../utils/errors';
import { displayName } from '../../../utils/screeningValidation';

const { Paragraph, Text, Title } = Typography;

interface TeamReviewPanelProps {
  open: boolean;
  onClose: () => void;
  screeningId: string | null;
  companyId: string;
  currentUserId: string;
  canAssign: boolean;
  canSubmitReview: boolean;
  resumes: ResumeRow[];
}

export default function TeamReviewPanel({
  open,
  onClose,
  screeningId,
  companyId,
  currentUserId,
  canAssign,
  canSubmitReview,
  resumes,
}: TeamReviewPanelProps) {
  const storedResumes = useMemo(() => resumes.filter((resume) => resume.id), [resumes]);
  const [preferredResumeId, setPreferredResumeId] = useState<string>();
  const selectedResumeId =
    storedResumes.find((resume) => resume.id === preferredResumeId)?.id ??
    storedResumes[0]?.id ??
    undefined;
  const [assignmentDraft, setAssignmentDraft] = useState<{
    resumeId: string;
    reviewerIds: string[];
  }>();
  const [reviewDraft, setReviewDraft] = useState<{
    resumeId: string;
    score: number | null;
    note: string;
  }>();
  const [messageApi, contextHolder] = message.useMessage();
  const queryClient = useQueryClient();
  const reviewsQuery = useQuery({
    queryKey: queryKeys.teamReviews(screeningId ?? ''),
    queryFn: () => listScreeningTeamReviews(screeningId!),
    enabled: open && Boolean(screeningId),
  });
  const reviewersQuery = useQuery({
    queryKey: queryKeys.companyReviewers(companyId),
    queryFn: () => listCompanyReviewers(companyId),
    enabled: open && canAssign && Boolean(companyId),
  });
  useEffect(() => {
    if (open && reviewsQuery.error) {
      messageApi.error(getErrorMessage(reviewsQuery.error, 'Could not load team reviews.'));
    }
  }, [messageApi, open, reviewsQuery.error]);
  useEffect(() => {
    if (open && reviewersQuery.error) {
      messageApi.error(getErrorMessage(reviewersQuery.error, 'Could not load company reviewers.'));
    }
  }, [messageApi, open, reviewersQuery.error]);
  const teamReview = reviewsQuery.data?.find((item) => item.resume_id === selectedResumeId);
  const selectedResume = storedResumes.find((resume) => resume.id === selectedResumeId);
  const canEditSelectedResume = Boolean(
    selectedResume && !selectedResume.archivedAt && canSubmitReview,
  );
  const canAssignSelectedResume = canAssign && canEditSelectedResume;
  const activeAssignments = useMemo(
    () => teamReview?.assignments.filter((item) => item.is_active) ?? [],
    [teamReview],
  );
  const ownReview = teamReview?.reviews.find((item) => item.reviewer_id === currentUserId);
  const assignedReviewerIds =
    assignmentDraft && assignmentDraft.resumeId === selectedResumeId
      ? assignmentDraft.reviewerIds
      : activeAssignments.map((assignment) => assignment.reviewer_id);
  const currentDraft = reviewDraft?.resumeId === selectedResumeId ? reviewDraft : undefined;
  const reviewScore = currentDraft ? currentDraft.score : (ownReview?.score ?? null);
  const reviewNote = currentDraft?.note ?? ownReview?.note ?? '';
  const isAssigned = activeAssignments.some((item) => item.reviewer_id === currentUserId);
  const invalidateTeamReviews = () =>
    queryClient.invalidateQueries({ queryKey: queryKeys.teamReviews(screeningId ?? '') });
  const assignmentsMutation = useMutation({
    mutationFn: (draft: NonNullable<typeof assignmentDraft>) =>
      updateCandidateAssignments(draft.resumeId, draft.reviewerIds),
    onSuccess: async (_, submittedDraft) => {
      await invalidateTeamReviews();
      setAssignmentDraft((current) => (current === submittedDraft ? undefined : current));
      messageApi.success('Candidate reviewers updated.');
    },
    onError: (error: unknown) =>
      messageApi.error(getErrorMessage(error, 'Could not update candidate reviewers.')),
  });
  const reviewMutation = useMutation({
    mutationFn: (draft: NonNullable<typeof reviewDraft>) =>
      draft.score === null
        ? Promise.reject(new Error('Enter a score and review note.'))
        : saveCandidateTeamReview(draft.resumeId, draft.score, draft.note.trim()),
    onSuccess: async (_, submittedDraft) => {
      await invalidateTeamReviews();
      setReviewDraft((current) => (current === submittedDraft ? undefined : current));
      messageApi.success('Your independent review was saved.');
    },
    onError: (error: unknown) =>
      messageApi.error(getErrorMessage(error, 'Could not save your review.')),
  });

  return (
    <Modal
      className="feature-modal team-review-modal"
      title={
        <span className="feature-modal-title">
          <span className="feature-modal-icon">
            <TeamOutlined />
          </span>
          <span>Team review</span>
        </span>
      }
      open={open}
      onCancel={onClose}
      footer={null}
      width={760}
      destroyOnHidden
    >
      {contextHolder}
      <Space className="team-review-content" direction="vertical" size="middle">
        <div className="feature-modal-intro">
          <Text type="secondary">
            Collect independent assessments alongside model results. Reviewer scores stay separate
            from the recruiter override.
          </Text>
          <Tag color={COLORS.primary}>{storedResumes.length} candidates</Tag>
        </div>
        <div className="team-review-picker">
          <Text strong>Select a candidate</Text>
          <Select
            value={selectedResumeId}
            placeholder="Choose a candidate"
            options={storedResumes.map((resume) => ({
              value: resume.id!,
              label: `${displayName(resume.name)} · ${resume.evaluation?.status ?? 'not evaluated'}`,
            }))}
            onChange={setPreferredResumeId}
            style={{ width: '100%' }}
          />
        </div>
        {selectedResume && (
          <div className="team-review-candidate">
            <span className="candidate-avatar" aria-hidden="true">
              {displayName(selectedResume.name).slice(0, 1).toUpperCase()}
            </span>
            <div className="team-review-candidate-copy">
              <Text strong>{displayName(selectedResume.name)}</Text>
              <Text type="secondary">{selectedResume.name}</Text>
            </div>
            {selectedResume.evaluation?.score !== null &&
              selectedResume.evaluation?.score !== undefined && (
                <Tag color={COLORS.primary}>Model {selectedResume.evaluation.score}/100</Tag>
              )}
            {selectedResume.archivedAt && <Tag color="default">Archived · read only</Tag>}
          </div>
        )}
        {reviewsQuery.error && (
          <Button type="link" onClick={() => void reviewsQuery.refetch()}>
            Retry loading team reviews
          </Button>
        )}
        {canAssignSelectedResume && (
          <Card className="review-assignment-card" size="small" title="Assigned reviewers">
            <Space direction="vertical" style={{ width: '100%' }}>
              {reviewersQuery.error && (
                <Button type="link" onClick={() => void reviewersQuery.refetch()}>
                  Retry loading reviewers
                </Button>
              )}
              <Select
                mode="multiple"
                value={assignedReviewerIds}
                loading={reviewersQuery.isLoading}
                options={(reviewersQuery.data ?? []).map((reviewer) => ({
                  value: reviewer.user_id,
                  label: reviewer.full_name,
                }))}
                placeholder="Select company reviewers"
                onChange={(reviewerIds) => {
                  if (selectedResumeId)
                    setAssignmentDraft({ resumeId: selectedResumeId, reviewerIds });
                }}
                style={{ width: '100%' }}
              />
              <Button
                type="primary"
                disabled={!selectedResumeId || reviewersQuery.isLoading}
                loading={assignmentsMutation.isPending}
                onClick={() => {
                  if (selectedResumeId)
                    assignmentsMutation.mutate(
                      assignmentDraft?.resumeId === selectedResumeId
                        ? assignmentDraft
                        : { resumeId: selectedResumeId, reviewerIds: assignedReviewerIds },
                    );
                }}
              >
                Save assignments
              </Button>
            </Space>
          </Card>
        )}
        {!canAssignSelectedResume && (
          <div className="team-review-readonly-assignments">
            <Text strong>Assigned reviewers</Text>
            <div className="team-review-assignees">
              {activeAssignments.length ? (
                activeAssignments.map((assignment) => (
                  <Tag key={assignment.reviewer_id}>{assignment.full_name}</Tag>
                ))
              ) : (
                <Text type="secondary">No reviewers assigned.</Text>
              )}
            </div>
          </div>
        )}
        <Divider style={{ marginBlock: 4 }} />
        <div className="team-review-assessments">
          <div className="team-review-section-heading">
            <div>
              <Title level={5}>Independent assessments</Title>
              <Text type="secondary">{teamReview?.reviews.length ?? 0} submitted</Text>
            </div>
          </div>
          {teamReview?.reviews.length ? (
            <List
              className="team-review-list"
              dataSource={teamReview.reviews}
              renderItem={(review) => (
                <List.Item key={review.reviewer_id}>
                  <div className="team-review-entry">
                    <div className="team-review-heading">
                      <Text strong>{review.full_name}</Text>
                      <Tag color={COLORS.primary}>{review.score}/100</Tag>
                    </div>
                    <Text type="secondary">
                      Updated {new Date(review.updated_at).toLocaleString()}
                    </Text>
                    <Paragraph>{review.note}</Paragraph>
                  </div>
                </List.Item>
              )}
            />
          ) : (
            <Text type="secondary">No independent reviews have been submitted.</Text>
          )}
        </div>
        {isAssigned && canEditSelectedResume ? (
          <Card
            className="review-submit-card"
            size="small"
            title={ownReview ? 'Update your assessment' : 'Submit your assessment'}
          >
            <Space direction="vertical" style={{ width: '100%' }}>
              <InputNumber
                min={0}
                max={100}
                value={reviewScore}
                onChange={(score) => {
                  if (selectedResumeId)
                    setReviewDraft({ resumeId: selectedResumeId, score, note: reviewNote });
                }}
                aria-label="Independent review score out of 100"
                style={{ width: 170 }}
              />
              <Input.TextArea
                rows={3}
                maxLength={2000}
                value={reviewNote}
                placeholder="Your independent assessment and supporting reasons"
                onChange={(event) => {
                  if (selectedResumeId)
                    setReviewDraft({
                      resumeId: selectedResumeId,
                      score: reviewScore,
                      note: event.target.value,
                    });
                }}
              />
              <Button
                type="primary"
                disabled={reviewScore === null || reviewNote.trim().length < 3}
                loading={reviewMutation.isPending}
                onClick={() => {
                  if (selectedResumeId)
                    reviewMutation.mutate(
                      currentDraft ?? {
                        resumeId: selectedResumeId,
                        score: reviewScore,
                        note: reviewNote,
                      },
                    );
                }}
              >
                Save my review
              </Button>
            </Space>
          </Card>
        ) : (
          <Alert
            type="info"
            showIcon
            title={
              selectedResume?.archivedAt
                ? 'Archived candidates are available for review only.'
                : isAssigned
                  ? 'Your access does not allow editing this review.'
                  : 'You need an assignment to submit an independent review.'
            }
          />
        )}
      </Space>
    </Modal>
  );
}
