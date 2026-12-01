import type { QueryClient } from '@tanstack/react-query';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { queryKeys } from '../../../services/api/queryKeys';
import {
  createScreening,
  deleteResumes,
  deleteScreening,
  listScreenings,
  loadScreening,
  retryResume,
  retryScreening,
  reviewResumeRelevance,
  reviewResumeScore,
  stopScreening,
  suggestScreeningCriteria,
  updateCandidatePipelineStage,
  updateScreening,
  uploadResumeBatch,
} from '../../../services/screeningApi';
import type {
  CandidatePipelineStage,
  EvaluationCriterion,
  RetryMode,
  ScreeningApiRecord,
  ScreeningCreateInput,
} from '../../../types/screening';

async function cacheScreening(queryClient: QueryClient, screening: ScreeningApiRecord) {
  const queryKey = queryKeys.screenings.detail(screening.id);
  await queryClient.cancelQueries({ queryKey, exact: true });
  queryClient.setQueryData(queryKey, screening);
  void queryClient.invalidateQueries({ queryKey: queryKeys.screenings.lists() });
}

export function useScreenings(skip: number, limit: number, search: string) {
  return useQuery({
    queryKey: queryKeys.screenings.list(skip, limit, search),
    queryFn: ({ signal }) => listScreenings(skip, limit, search, signal),
  });
}

export function useScreeningDetail(
  screeningId: string | null,
  options: { pollWhileEvaluating?: boolean } = {},
) {
  return useQuery({
    queryKey: queryKeys.screenings.detail(screeningId ?? ''),
    queryFn: ({ signal }) => loadScreening(screeningId!, signal),
    enabled: Boolean(screeningId),
    refetchInterval: (query) => {
      if (!options.pollWhileEvaluating) return false;
      const hasActiveEvaluations = query.state.data?.resumes.some(
        (resume) =>
          resume.evaluation?.status === 'queued' || resume.evaluation?.status === 'processing',
      );
      return hasActiveEvaluations ? 2500 : false;
    },
  });
}

export function useScreeningMutations() {
  const queryClient = useQueryClient();

  const duplicateMutation = useMutation({
    mutationFn: (screening: ScreeningApiRecord) =>
      createScreening({
        name: `Copy of ${screening.name}`.slice(0, 160),
        jobFile: null,
        jobText: screening.job_description_text,
        criteria: screening.criteria,
        jobRequirements: screening.job_requirements ?? [],
        scoringConfig: screening.scoring_config,
      }),
    onSuccess: (screening) => cacheScreening(queryClient, screening),
  });

  const updateMutation = useMutation({
    mutationFn: (input: {
      screeningId: string;
      changes: { name: string; job_description_text: string; criteria: EvaluationCriterion[] };
    }) => updateScreening(input.screeningId, input.changes),
    onSuccess: (screening) => cacheScreening(queryClient, screening),
  });

  const deleteMutation = useMutation({
    mutationFn: deleteScreening,
    onSuccess: (_result, screeningId) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.screenings.all() });
      void queryClient.removeQueries({ queryKey: queryKeys.screenings.detail(screeningId) });
    },
  });

  return { duplicateMutation, updateMutation, deleteMutation };
}

export function useScreeningActions() {
  const queryClient = useQueryClient();
  const invalidateScreening = (screeningId: string) => {
    return Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.screenings.detail(screeningId) }),
      queryClient.invalidateQueries({ queryKey: queryKeys.screenings.lists() }),
    ]);
  };

  const createMutation = useMutation({
    mutationFn: (input: ScreeningCreateInput) => createScreening(input),
    onSuccess: (screening) => cacheScreening(queryClient, screening),
  });
  const uploadMutation = useMutation({
    mutationFn: ({
      screeningId,
      files,
      authorizationConfirmed,
    }: {
      screeningId: string;
      files: File[];
      authorizationConfirmed: true;
    }) => uploadResumeBatch(screeningId, files, authorizationConfirmed),
    onSuccess: (screening) => cacheScreening(queryClient, screening),
  });
  const deleteResumesMutation = useMutation({
    mutationFn: ({ resumeIds }: { screeningId: string | null; resumeIds: string[] }) =>
      deleteResumes(resumeIds),
    onSuccess: ({ deleted_ids: deletedIds }, { screeningId }) => {
      if (screeningId) {
        queryClient.setQueryData<ScreeningApiRecord>(
          queryKeys.screenings.detail(screeningId),
          (screening) =>
            screening
              ? {
                  ...screening,
                  resumes: screening.resumes.filter((resume) => !deletedIds.includes(resume.id)),
                }
              : screening,
        );
      }
      void queryClient.invalidateQueries({ queryKey: queryKeys.screenings.all() });
    },
  });
  const deleteScreeningMutation = useMutation({
    mutationFn: deleteScreening,
    onSuccess: (_result, screeningId) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.screenings.all() });
      void queryClient.removeQueries({ queryKey: queryKeys.screenings.detail(screeningId) });
    },
  });
  const retryMutation = useMutation({
    mutationFn: ({ screeningId, mode }: { screeningId: string; mode: RetryMode }) =>
      retryScreening(screeningId, mode),
    onSuccess: (_result, input) => invalidateScreening(input.screeningId),
  });
  const retryResumeMutation = useMutation({
    mutationFn: ({ resumeId }: { screeningId: string; resumeId: string }) => retryResume(resumeId),
    onSuccess: (_result, input) => invalidateScreening(input.screeningId),
  });
  const stopMutation = useMutation({
    mutationFn: stopScreening,
    onSuccess: (_result, screeningId) => invalidateScreening(screeningId),
  });
  const reviewMutation = useMutation({
    mutationFn: ({
      resumeId,
      score,
      note,
    }: {
      resumeId: string;
      score: number;
      note: string;
      screeningId: string | null;
    }) => reviewResumeScore(resumeId, score, note),
    onSuccess: (_result, { screeningId }) => {
      if (screeningId) {
        return invalidateScreening(screeningId);
      }
      return queryClient.invalidateQueries({ queryKey: queryKeys.screenings.lists() });
    },
  });
  const relevanceMutation = useMutation({
    mutationFn: ({
      resumeId,
      relevance,
    }: {
      resumeId: string;
      relevance: number | null;
      screeningId: string | null;
    }) => reviewResumeRelevance(resumeId, relevance),
    onSuccess: (_result, { screeningId }) => {
      if (screeningId) {
        return invalidateScreening(screeningId);
      }
    },
  });
  const pipelineStageMutation = useMutation({
    mutationFn: ({
      resumeId,
      stage,
    }: {
      screeningId: string;
      resumeId: string;
      stage: CandidatePipelineStage;
    }) => updateCandidatePipelineStage(resumeId, stage),
    onSuccess: (_result, input) => invalidateScreening(input.screeningId),
  });
  const suggestCriteriaMutation = useMutation({
    mutationFn: ({ jobText, jobFile }: { jobText: string; jobFile: File | null }) =>
      suggestScreeningCriteria(jobText, jobFile),
  });

  return {
    create: createMutation.mutateAsync,
    upload: uploadMutation.mutateAsync,
    deleteResumes: deleteResumesMutation.mutateAsync,
    deleteScreening: deleteScreeningMutation.mutateAsync,
    retry: retryMutation.mutateAsync,
    retryResume: retryResumeMutation.mutateAsync,
    stop: stopMutation.mutateAsync,
    review: reviewMutation.mutateAsync,
    reviewRelevance: relevanceMutation.mutateAsync,
    updatePipelineStage: pipelineStageMutation.mutateAsync,
    suggestCriteria: suggestCriteriaMutation.mutateAsync,
  };
}
