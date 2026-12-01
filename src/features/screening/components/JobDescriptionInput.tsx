import type { UploadProps } from 'antd';
import { Button, Card, Input, message, Typography, Upload } from 'antd';

import { FileTextOutlined, UploadOutlined } from '@ant-design/icons';

import {
  JOB_DESCRIPTION_EXTENSIONS,
  MAX_JOB_DESCRIPTION_CHARS,
  MIN_JOB_DESCRIPTION_WORDS,
} from '../../../constants/screening';
import { downloadApiFile } from '../../../services/api/client';
import type { JobDescriptionFile } from '../../../types/screening';
import { getErrorMessage } from '../../../utils/errors';
import { getWordCount } from '../../../utils/screeningValidation';

const { Text, Title } = Typography;

interface JobDescriptionInputProps {
  disabled: boolean;
  jobFile: JobDescriptionFile | null;
  jobText: string;
  onFile: NonNullable<UploadProps['beforeUpload']>;
  onRemoveFile: () => void;
  onTextChange: (value: string) => void;
  screeningId: string | null;
  canDownload: boolean;
}

export default function JobDescriptionInput({
  disabled,
  jobFile,
  jobText,
  onFile,
  onRemoveFile,
  onTextChange,
  screeningId,
  canDownload,
}: JobDescriptionInputProps) {
  const [messageApi, contextHolder] = message.useMessage();
  const downloadJobDescription = async () => {
    if (!screeningId || !jobFile) return;
    try {
      await downloadApiFile(
        `/api/screenings/${encodeURIComponent(screeningId)}/job-description`,
        jobFile.name,
      );
    } catch (downloadError: unknown) {
      messageApi.error(getErrorMessage(downloadError, 'Could not download the job description.'));
    }
  };
  const wordCount = getWordCount(jobText);
  const textIsShort = jobText.trim().length > 0 && wordCount < MIN_JOB_DESCRIPTION_WORDS;
  return (
    <Card className="section-card job-card" variant="borderless">
      {contextHolder}
      <div className="section-heading">
        <span className="intake-icon" aria-hidden="true">
          <FileTextOutlined />
        </span>
        <div>
          <Title level={2}>Job description</Title>
          <Text type="secondary">
            {disabled
              ? 'Role requirements for this screening.'
              : 'Upload a file or paste the role requirements.'}
          </Text>
        </div>
      </div>
      {!disabled && (
        <Upload
          accept={JOB_DESCRIPTION_EXTENSIONS.map((extension) => `.${extension}`).join(',')}
          maxCount={1}
          showUploadList={false}
          beforeUpload={onFile}
        >
          <Button className="job-upload-button" icon={<UploadOutlined />}>
            {jobFile ? 'Replace job description' : 'Upload a file'}
          </Button>
        </Upload>
      )}
      {jobFile && (
        <div className="job-file-row">
          <span className="file-type">{jobFile.name.split('.').pop()?.toUpperCase()}</span>
          <span className="job-file-name" title={jobFile.name}>
            {jobFile.name}
          </span>
          {!(jobFile instanceof File) && screeningId && canDownload && (
            <Button type="link" onClick={() => void downloadJobDescription()}>
              Download
            </Button>
          )}
          {!disabled && (
            <Button type="text" size="small" onClick={onRemoveFile}>
              Remove
            </Button>
          )}
        </div>
      )}
      {!disabled && (
        <div className="or-divider">
          <span>Or paste the description</span>
        </div>
      )}
      {(!disabled || jobText) && (
        <Input.TextArea
          value={jobText}
          onChange={(event) => {
            onTextChange(event.target.value);
          }}
          placeholder="Include the role summary, key responsibilities, and required skills…"
          readOnly={disabled}
          autoSize={{ minRows: 5, maxRows: 9 }}
          maxLength={MAX_JOB_DESCRIPTION_CHARS}
          showCount={!disabled}
          aria-label="Job description text"
          aria-describedby={disabled ? undefined : 'job-description-instructions'}
        />
      )}
      {!disabled && (
        <div className="job-description-meta" id="job-description-instructions">
          <Text type="secondary">
            {textIsShort
              ? `Add ${MIN_JOB_DESCRIPTION_WORDS - wordCount} more words to reach the ${MIN_JOB_DESCRIPTION_WORDS}-word minimum.`
              : `Minimum ${MIN_JOB_DESCRIPTION_WORDS} words${jobText.trim() ? ` · ${wordCount} entered` : ''}.`}
          </Text>
          <Text type="secondary">Avoid unnecessary personal information.</Text>
        </div>
      )}
    </Card>
  );
}
