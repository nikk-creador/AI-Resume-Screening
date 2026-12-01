import { useEffect, useState } from 'react';
import { Alert, Button, Form, Input, message, Result, Spin, Typography } from 'antd';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { routes } from '../../../routes/paths';
import { setActiveCompanyId } from '../../../services/api/client';
import { queryKeys } from '../../../services/api/queryKeys';
import { acceptInvitation, loadInvitation } from '../../../services/invitationApi';
import type { AuthUser } from '../../../types/auth';
import { getErrorMessage } from '../../../utils/errors';

const { Paragraph, Text, Title } = Typography;

interface InvitationFormValues {
  full_name?: string;
  password?: string;
  confirm_password?: string;
}

export default function AcceptInvitationPage({ user }: { user: AuthUser | null }) {
  const [searchParams] = useSearchParams();
  const [form] = Form.useForm<InvitationFormValues>();
  const [token] = useState(() => searchParams.get('token') ?? '');
  const [messageApi, contextHolder] = message.useMessage();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const invitationQuery = useQuery({
    queryKey: queryKeys.invitations.token(token),
    queryFn: () => loadInvitation(token),
    enabled: Boolean(token),
    retry: false,
  });
  const acceptMutation = useMutation({
    mutationFn: (values: InvitationFormValues) =>
      acceptInvitation(token, values.password, values.full_name?.trim()),
    onSuccess: ({ user }) => {
      const invitedCompanyId = invitationQuery.data?.company_id;
      if (!invitedCompanyId) return;
      setActiveCompanyId(invitedCompanyId);
      queryClient.setQueryData(queryKeys.auth.currentUser, user);
      window.dispatchEvent(
        new CustomEvent('recruitai:active-company-change', { detail: invitedCompanyId }),
      );
      navigate(routes.screenings, { replace: true });
    },
    onError: (error) =>
      messageApi.error(getErrorMessage(error, 'Could not accept this invitation.')),
  });
  useEffect(() => {
    if (!token) messageApi.error('Invitation link is missing.');
    if (invitationQuery.error) {
      messageApi.error(
        getErrorMessage(
          invitationQuery.error,
          'Ask the company administrator to send a new invitation.',
        ),
      );
    }
  }, [invitationQuery.error, messageApi, token]);

  if (!token) {
    return (
      <main className="invitation-page">
        {contextHolder}
        <Result
          status="warning"
          title="No invitation to accept"
          extra={<Link to={routes.signIn}>Go to sign in</Link>}
        />
      </main>
    );
  }
  if (invitationQuery.isPending) {
    return (
      <main className="auth-loading" aria-busy="true">
        <Spin size="large" />
      </main>
    );
  }
  if (invitationQuery.error || !invitationQuery.data) {
    return (
      <main className="invitation-page">
        {contextHolder}
        <Result
          status="warning"
          title="Invitation unavailable"
          extra={<Link to={routes.signIn}>Go to sign in</Link>}
        />
      </main>
    );
  }

  const invitation = invitationQuery.data;
  const signedInAsInvitee = user?.email.toLowerCase() === invitation.email.toLowerCase();
  return (
    <main className="invitation-page">
      {contextHolder}
      <section className="invitation-card auth-card" aria-labelledby="invitation-heading">
        <Text className="eyebrow">COMPANY INVITATION</Text>
        <Title id="invitation-heading" level={2}>
          Join {invitation.company_name}
        </Title>
        <Paragraph>
          You were invited to {invitation.company_name} in {invitation.organization_name} as{' '}
          {invitation.email}.
        </Paragraph>
        {signedInAsInvitee && (
          <Alert
            type="success"
            showIcon
            message="Signed in with the invited account"
            description="Accepting will add this company to your account without changing your current password."
            style={{ marginBottom: 16 }}
          />
        )}
        <Paragraph type="secondary">
          This invitation grants{' '}
          {[
            invitation.permissions.view && 'view',
            invitation.permissions.edit && 'edit and review',
            invitation.permissions.download && 'download',
          ]
            .filter(Boolean)
            .join(', ') || 'no screening'}{' '}
          access.
        </Paragraph>
        <Form
          form={form}
          layout="vertical"
          onFinish={(values) => {
            acceptMutation.mutate(values);
          }}
        >
          {!signedInAsInvitee && (
            <>
              <Form.Item
                name="full_name"
                label="Full name"
                rules={[{ required: true, min: 2, max: 120 }]}
              >
                <Input autoComplete="name" />
              </Form.Item>
              <Form.Item
                name="password"
                label="Set a password, or enter your existing account password"
                rules={[{ required: true, min: 12, max: 256 }]}
              >
                <Input.Password autoComplete="new-password" />
              </Form.Item>
              <Form.Item
                name="confirm_password"
                label="Confirm password"
                dependencies={['password']}
                rules={[
                  { required: true },
                  ({ getFieldValue }) => ({
                    validator(_, value: string) {
                      if (!value || getFieldValue('password') === value) return Promise.resolve();
                      return Promise.reject(new Error('Passwords do not match.'));
                    },
                  }),
                ]}
              >
                <Input.Password autoComplete="new-password" />
              </Form.Item>
            </>
          )}
          <Button type="primary" htmlType="submit" loading={acceptMutation.isPending} block>
            Accept invitation
          </Button>
        </Form>
      </section>
    </main>
  );
}
