export const SCREENING_STORAGE_KEY = 'resume-screening:last-id';
export const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024;
export const MAX_JOB_DESCRIPTION_CHARS = 10_000;
export const MIN_JOB_DESCRIPTION_WORDS = 20;
export const RESUME_EXTENSIONS = ['pdf', 'docx', 'png', 'jpg', 'jpeg', 'tif', 'tiff', 'zip'];
export const JOB_DESCRIPTION_EXTENSIONS = ['pdf', 'docx', 'txt'];
export const RESUME_UPLOAD_BATCH_SIZE = 10;
export const MAX_EVALUATION_CRITERIA = 20;

export const SCREENING_TAB_LABELS = {
  setup: 'Role setup',
  candidates: 'Candidates',
} as const;
