import type { UploadProps } from 'antd';
import { Card, Tag, Typography, Upload } from 'antd';
import { Link } from 'react-router-dom';

import { InboxOutlined, UploadOutlined } from '@ant-design/icons';

import { MAX_FILE_SIZE_BYTES, RESUME_EXTENSIONS } from '../../../constants/screening';
import { routes } from '../../../routes/paths';
import { formatFileSize } from '../../../utils/screeningValidation';

const { Dragger } = Upload;
const { Paragraph, Text, Title } = Typography;

interface ResumeUploaderProps {
  disabled: boolean;
  onBeforeUpload: NonNullable<UploadProps['beforeUpload']>;
  resumes: { key: string; name: string; size: number }[];
}

export default function ResumeUploader({ disabled, onBeforeUpload, resumes }: ResumeUploaderProps) {
  const visibleResumes = resumes.slice(0, 5);
  const remainingResumeCount = resumes.length - visibleResumes.length;

  return (
    <Card className="section-card intake-card" variant="borderless">
      <div className="section-heading">
        <span className="intake-icon" aria-hidden="true">
          <UploadOutlined />
        </span>
        <div className="upload-heading-copy">
          <Title level={4}>Upload resumes</Title>
          <Text type="secondary">
            Select supported files or a ZIP archive with up to 100 resumes. ZIP files expand when
            saved.
          </Text>
        </div>
        <Tag className="upload-count-tag">{resumes.length} added</Tag>
      </div>
      <Dragger
        className="upload-zone resume-dropzone"
        accept={RESUME_EXTENSIONS.map((extension) => `.${extension}`).join(',')}
        multiple
        showUploadList={false}
        disabled={disabled}
        beforeUpload={onBeforeUpload}
      >
        <div className="upload-symbol" aria-hidden="true">
          <InboxOutlined />
        </div>
        <Paragraph className="drop-title">
          <strong>Choose resume files</strong> or drag them here
        </Paragraph>
        <Text type="secondary">
          PDF, DOCX, PNG, JPG/JPEG, TIFF, or ZIP · Up to {formatFileSize(MAX_FILE_SIZE_BYTES)} per
          file
        </Text>
      </Dragger>

      {visibleResumes.length > 0 && (
        <ul className="resume-uploaded-list" aria-label="Added resume files">
          {visibleResumes.map((resume) => (
            <li className="resume-uploaded-list-item" key={resume.key}>
              <Text ellipsis={{ tooltip: resume.name }}>{resume.name}</Text>
              <Text type="secondary">{formatFileSize(resume.size)}</Text>
            </li>
          ))}
          {remainingResumeCount > 0 && (
            <li>
              <Text type="secondary">{remainingResumeCount} more files</Text>
            </li>
          )}
        </ul>
      )}

      <div className="privacy-note">
        <span className="privacy-dot" aria-hidden="true" />
        <span>
          Files are sent to the workspace when you save this screening. Only submit files your
          organization is authorized to use for this role.{' '}
          <Link to={routes.privacy} target="_blank" rel="noopener noreferrer">
            Privacy notice
          </Link>
        </span>
      </div>
    </Card>
  );
}
