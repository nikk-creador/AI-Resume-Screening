import { useState } from 'react';
import { Alert, Button, Form, Input, Modal, Select, Space, Spin, Typography } from 'antd';

import { SettingOutlined } from '@ant-design/icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';

import { apiRequest } from '../../../services/api/client';
import { API_TIMEOUT_MS } from '../../../services/api/config';
import { getErrorMessage } from '../../../utils/errors';

const endpoint = '/api/auth/ai-settings';
const settingsKey = (userId: string) => ['ai-settings', userId] as const;

interface AISettings {
  provider: string | null;
  model: string | null;
  has_key: boolean;
  default_provider: string | null;
  default_model: string;
  providers: { label: string; value: string }[];
}

interface SettingsValues {
  provider: string;
  model: string;
  api_key?: string;
}

function SettingsForm({
  settings,
  queryKey,
}: {
  settings: AISettings;
  queryKey: ReturnType<typeof settingsKey>;
}) {
  const [form] = Form.useForm<SettingsValues>();
  const provider = Form.useWatch('provider', form);
  const queryClient = useQueryClient();
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string }>();
  const [pending, setPending] = useState<'save' | 'remove' | null>(null);
  const [modal, modalHolder] = Modal.useModal();
  const defaultProvider = settings.providers.find(
    ({ value }) => value === settings.default_provider,
  );
  const defaultFields = {
    provider: settings.default_provider ?? undefined,
    model: defaultProvider ? settings.default_model : '',
  };
  const keyRequired = !settings.has_key || (provider ?? settings.provider) !== settings.provider;

  const changeProvider = (value: string) => {
    let model = '';
    if (value === settings.provider) {
      model = settings.model ?? '';
    } else if (value === settings.default_provider) {
      model = settings.default_model;
    }
    form.setFields([
      { name: 'model', value: model, errors: [] },
      { name: 'api_key', value: '', errors: [] },
    ]);
  };

  const save = async (values: SettingsValues) => {
    setPending('save');
    setFeedback(undefined);
    try {
      const saved = await apiRequest<AISettings>(
        endpoint,
        {
          method: 'PUT',
          body: JSON.stringify({
            provider: values.provider,
            model: values.model.trim(),
            api_key: values.api_key?.trim() || undefined,
          }),
        },
        { timeoutMs: API_TIMEOUT_MS },
      );
      queryClient.setQueryData(queryKey, saved);
      setFeedback({ type: 'success', text: 'Your AI settings have been saved.' });
    } catch (error) {
      setFeedback({ type: 'error', text: getErrorMessage(error, 'Could not save AI settings.') });
    } finally {
      form.resetFields(['api_key']);
      setPending(null);
    }
  };

  const remove = async () => {
    const confirmed = await modal.confirm({
      title: 'Remove your saved API key?',
      content: 'Criteria suggestions will use the deployment’s default provider, if configured.',
      okText: 'Remove key',
      okButtonProps: { danger: true },
    });
    if (!confirmed) return;
    setPending('remove');
    setFeedback(undefined);
    try {
      await apiRequest(endpoint, { method: 'DELETE' }, { timeoutMs: API_TIMEOUT_MS });
      queryClient.setQueryData<AISettings>(queryKey, {
        ...settings,
        provider: null,
        model: null,
        has_key: false,
      });
      form.resetFields();
      form.setFieldsValue({ ...defaultFields, api_key: '' });
      setFeedback({ type: 'success', text: 'Saved key removed.' });
    } catch (error) {
      setFeedback({ type: 'error', text: getErrorMessage(error, 'Could not remove your key.') });
    } finally {
      setPending(null);
    }
  };

  return (
    <>
      {modalHolder}
      <Typography.Paragraph>
        Your selected provider receives the job description when you request suggested
        qualifications. Résumé matching continues to run on the RecruitAI backend.
      </Typography.Paragraph>
      {!settings.has_key && (
        <Typography.Paragraph type="secondary">
          RecruitAI default · {defaultProvider ? `${defaultProvider.label} · ` : ''}
          <Typography.Text code>{settings.default_model}</Typography.Text>
        </Typography.Paragraph>
      )}
      {feedback && <Alert showIcon type={feedback.type} title={feedback.text} />}
      <Form
        form={form}
        layout="vertical"
        onFinish={save}
        disabled={pending !== null}
        initialValues={
          settings.has_key ? { provider: settings.provider, model: settings.model } : defaultFields
        }
      >
        <Form.Item name="provider" label="Provider" rules={[{ required: true }]}>
          <Select
            options={settings.providers}
            placeholder="Choose a provider"
            onChange={changeProvider}
          />
        </Form.Item>
        <Form.Item
          name="model"
          label="Model ID"
          extra="Use a model from your provider that supports structured output."
          rules={[{ required: true, whitespace: true }, { max: 160 }]}
        >
          <Input autoComplete="off" placeholder="Enter model ID" />
        </Form.Item>
        <Form.Item
          name="api_key"
          label="API key"
          extra={
            keyRequired
              ? 'Your key is encrypted before it is stored.'
              : 'A key is saved. Leave this blank to keep it.'
          }
          rules={[
            { required: keyRequired, whitespace: true, message: 'Enter an API key.' },
            { max: 1024 },
          ]}
        >
          <Input.Password
            autoComplete="new-password"
            placeholder={keyRequired ? 'Enter API key' : 'Enter a replacement key'}
          />
        </Form.Item>
        <Space wrap>
          <Button type="primary" htmlType="submit" loading={pending === 'save'}>
            Save AI settings
          </Button>
          {settings.has_key && (
            <Button danger loading={pending === 'remove'} onClick={() => void remove()}>
              Remove saved key
            </Button>
          )}
        </Space>
      </Form>
    </>
  );
}

export default function AISettingsButton({ userId }: { userId: string }) {
  const queryKey = settingsKey(userId);
  const [open, setOpen] = useState(false);
  const settings = useQuery({
    queryKey,
    queryFn: ({ signal }) =>
      apiRequest<AISettings>(endpoint, { signal }, { timeoutMs: API_TIMEOUT_MS }),
    enabled: open,
  });

  return (
    <>
      <Button
        type="text"
        className="ai-settings-button"
        aria-label="AI settings"
        icon={<SettingOutlined />}
        onClick={() => setOpen(true)}
      >
        <span className="ai-settings-label">AI settings</span>
      </Button>
      <Modal
        title="AI settings"
        open={open}
        onCancel={() => setOpen(false)}
        footer={null}
        destroyOnHidden
      >
        {settings.data ? (
          <SettingsForm settings={settings.data} queryKey={queryKey} />
        ) : settings.error ? (
          <Alert
            showIcon
            type="error"
            title={getErrorMessage(settings.error, 'Could not load AI settings.')}
            action={<Button onClick={() => void settings.refetch()}>Retry</Button>}
          />
        ) : (
          <Spin aria-label="Loading AI settings" />
        )}
      </Modal>
    </>
  );
}
