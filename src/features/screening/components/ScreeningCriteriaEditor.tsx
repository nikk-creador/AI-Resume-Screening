import { Button, Col, Input, Row, Select, Typography } from 'antd';

import { PlusOutlined, ThunderboltOutlined } from '@ant-design/icons';

import { MAX_EVALUATION_CRITERIA } from '../../../constants/screening';
import type { EvaluationCriterion } from '../../../types/screening';

const { Text, Title } = Typography;

interface ScreeningCriteriaEditorProps {
  criteria: EvaluationCriterion[];
  disabled: boolean;
  canSuggest: boolean;
  isSuggesting: boolean;
  onChange: (criteria: EvaluationCriterion[]) => void;
  onSuggest: () => void;
}

export default function ScreeningCriteriaEditor({
  criteria,
  disabled,
  canSuggest,
  isSuggesting,
  onChange,
  onSuggest,
}: ScreeningCriteriaEditorProps) {
  const updateCriterion = (id: string, changes: Partial<EvaluationCriterion>) => {
    onChange(
      criteria.map((criterion) => (criterion.id === id ? { ...criterion, ...changes } : criterion)),
    );
  };

  return (
    <section className="section-card criteria-card">
      <div className="criteria-heading">
        <div>
          <Title level={2}>
            Preferred qualifications <span className="criteria-optional">Optional</span>
          </Title>
          <Text type="secondary">
            Preferred qualifications contribute a smaller share of the score than the job
            requirements.
          </Text>
        </div>
        {!disabled && (
          <div className="criteria-actions">
            <Button
              icon={<ThunderboltOutlined />}
              disabled={!canSuggest}
              loading={isSuggesting}
              onClick={onSuggest}
            >
              Suggest preferences
            </Button>
            <Button
              icon={<PlusOutlined />}
              disabled={criteria.length >= MAX_EVALUATION_CRITERIA}
              onClick={() =>
                onChange([
                  ...criteria,
                  { id: crypto.randomUUID(), name: '', required: false, weight: 3 },
                ])
              }
            >
              Add preference
            </Button>
          </div>
        )}
      </div>

      {criteria.length === 0 ? (
        <Text className="criteria-empty" type="secondary">
          No preferred qualifications added.
        </Text>
      ) : (
        <Row gutter={[12, 12]} className="criteria-list">
          {criteria.map((criterion, index) => (
            <Col span={24} key={criterion.id}>
              <Row gutter={[8, 8]} align="middle">
                <Col xs={24} md={15}>
                  <Input
                    aria-label={`Preferred qualification ${index + 1}`}
                    maxLength={200}
                    placeholder="e.g. Experience with cloud deployment"
                    value={criterion.name}
                    disabled={disabled}
                    onChange={(event) =>
                      updateCriterion(criterion.id, { name: event.target.value })
                    }
                  />
                </Col>
                <Col xs={16} md={5}>
                  <Select
                    aria-label={`Criterion weight ${index + 1}`}
                    value={criterion.weight}
                    disabled={disabled}
                    options={[1, 2, 3, 4, 5].map((weight) => ({
                      value: weight,
                      label: `Weight ${weight}`,
                    }))}
                    onChange={(weight: number) => updateCriterion(criterion.id, { weight })}
                    style={{ width: '100%' }}
                  />
                </Col>
                <Col xs={8} md={4}>
                  <Button
                    aria-label={`Remove preferred qualification ${index + 1}`}
                    danger
                    disabled={disabled}
                    onClick={() => onChange(criteria.filter((item) => item.id !== criterion.id))}
                  >
                    Remove
                  </Button>
                </Col>
              </Row>
            </Col>
          ))}
        </Row>
      )}
    </section>
  );
}
