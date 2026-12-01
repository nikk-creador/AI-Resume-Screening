import { CheckOutlined, FileTextOutlined, InboxOutlined } from '@ant-design/icons';

interface ScreeningSummaryProps {
  resumeCount: number;
  hasJobDescription: boolean;
}

export default function ScreeningSummary({
  resumeCount,
  hasJobDescription,
}: ScreeningSummaryProps) {
  return (
    <ul className="screening-readiness" aria-label="Screening inputs">
      <li data-ready={resumeCount > 0}>
        <span className="screening-readiness-icon" aria-hidden="true">
          {resumeCount > 0 ? <CheckOutlined /> : <InboxOutlined />}
        </span>
        <span>
          <strong>Resumes</strong>
          <span>{resumeCount > 0 ? `${resumeCount} added` : 'None added'}</span>
        </span>
      </li>
      <li data-ready={hasJobDescription}>
        <span className="screening-readiness-icon" aria-hidden="true">
          {hasJobDescription ? <CheckOutlined /> : <FileTextOutlined />}
        </span>
        <span>
          <strong>Job description</strong>
          <span>{hasJobDescription ? 'Added' : 'Required'}</span>
        </span>
      </li>
    </ul>
  );
}
