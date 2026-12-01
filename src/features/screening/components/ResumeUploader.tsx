import type { UploadProps } from 'antd';
import { Button, Card, Typography, Upload } from 'antd';
import { Link } from 'react-router-dom';

import { CloseOutlined, FileTextOutlined, LockOutlined, UploadOutlined } from '@ant-design/icons';

import { MAX_FILE_SIZE_BYTES, RESUME_EXTENSIONS } from '../../../constants/screening';
import { routes } from '../../../routes/paths';
import type { ResumeRow } from '../../../types/screening';
import { formatFileSize } from '../../../utils/screeningValidation';

const { Dragger } = Upload;
const { Paragraph, Text, Title } = Typography;

interface ResumeUploaderProps {
  disabled: boolean;
  onBeforeUpload: NonNullable<UploadProps['beforeUpload']>;
  resumes: Pick<ResumeRow, 'key' | 'name' | 'size' | 'stored'>[];
  onRemove?: (key: string) => void;
}

export default function ResumeUploader({
  disabled,
  onBeforeUpload,
  resumes,
  onRemove,
}: ResumeUploaderProps) {
  const visibleResumes = resumes.slice(0, 5);
  const remainingResumeCount = resumes.length - visibleResumes.length;

  return (
    <Card className="section-card intake-card" variant="borderless">
      <div className="section-heading">
        <span className="intake-icon" aria-hidden="true">
          <UploadOutlined />
        </span>
        <div className="upload-heading-copy">
          <Title level={2}>{disabled ? 'Resume files' : 'Upload resumes'}</Title>
          <Text type="secondary">
            {disabled
              ? 'Files attached to this screening.'
              : 'Add individual files or a ZIP archive with up to 100 resumes.'}
          </Text>
        </div>
      </div>
      {!disabled && (
        <Dragger
          className="upload-zone resume-dropzone"
          accept={RESUME_EXTENSIONS.map((extension) => `.${extension}`).join(',')}
          multiple
          showUploadList={false}
          beforeUpload={onBeforeUpload}
        >
          <div className="upload-symbol" aria-hidden="true">
            <UploadOutlined />
          </div>
          <Paragraph className="drop-title">
            <strong>Choose resume files</strong> or drag them here
          </Paragraph>
          <Text type="secondary">
            PDF, DOCX, PNG, JPG/JPEG, TIFF, or ZIP · Up to {formatFileSize(MAX_FILE_SIZE_BYTES)} per
            file
          </Text>
        </Dragger>
      )}

      {visibleResumes.length > 0 ? (
        <ul className="resume-uploaded-list" aria-label="Added resume files">
          {visibleResumes.map((resume) => (
            <li className="resume-uploaded-list-item" key={resume.key}>
              <FileTextOutlined className="resume-file-icon" aria-hidden="true" />
              <Text className="resume-file-name" ellipsis={{ tooltip: resume.name }}>
                {resume.name}
              </Text>
              <Text className="resume-file-size" type="secondary">
                {formatFileSize(resume.size)}
              </Text>
              {onRemove && !resume.stored && (
                <Button
                  type="text"
                  size="small"
                  icon={<CloseOutlined />}
                  aria-label={`Remove ${resume.name}`}
                  onClick={() => onRemove(resume.key)}
                />
              )}
            </li>
          ))}
          {remainingResumeCount > 0 && (
            <li>
              <Text type="secondary">{remainingResumeCount} more files</Text>
            </li>
          )}
        </ul>
      ) : (
        disabled && <Text type="secondary">No resume files attached.</Text>
      )}

      {!disabled && (
        <div className="privacy-note">
          <LockOutlined aria-hidden="true" />
          <span>
            Files are sent to the workspace when you save this screening. Only submit files your
            organization is authorized to use for this role.{' '}
            <Link to={routes.privacy} target="_blank" rel="noopener noreferrer">
              Privacy notice
            </Link>
          </span>
        </div>
      )}
    </Card>
  );
}
