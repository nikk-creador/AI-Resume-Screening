import { useState } from 'react';
import { Alert, Button, Form, Input } from 'antd';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';

import { MailOutlined } from '@ant-design/icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import StatusPage from '../../../components/layout/StatusPage';
import { routes } from '../../../routes/paths';
import { setActiveCompanyId } from '../../../services/api/client';
import { queryKeys } from '../../../services/api/queryKeys';
import { acceptInvitation, loadInvitation } from '../../../services/invitationApi';
import type { AuthUser } from '../../../types/auth';
import { getErrorMessage } from '../../../utils/errors';
import AccountTermsField from '../../auth/components/AccountTermsField';

interface InvitationFormValues {
  full_name?: string;
  password?: string;
  confirm_password?: string;
  acceptedTerms?: boolean;
}

export default function AcceptInvitationPage({ user }: { user: AuthUser | null }) {
  const [searchParams] = useSearchParams();
  const [form] = Form.useForm<InvitationFormValues>();
  const [token] = useState(() => searchParams.get('token') ?? '');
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
      acceptInvitation(token, values.password, values.full_name?.trim(), values.acceptedTerms),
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
  });

  if (token && invitationQuery.isPending) {
    return <StatusPage icon={<MailOutlined />} title="Checking your invitation…" busy />;
  }
  if (!token || invitationQuery.error || !invitationQuery.data) {
    return (
      <StatusPage
        icon={<MailOutlined />}
        title={token ? 'Invitation unavailable' : 'No invitation to accept'}
        description={
          token
            ? getErrorMessage(invitationQuery.error, 'Ask your administrator for a new invitation.')
            : 'Open the link from your invitation email to join the workspace.'
        }
      >
        <div className="status-page-actions">
          <Link to={user ? routes.screenings : routes.signIn}>
            {user ? 'Back to screenings' : 'Go to sign in'}
          </Link>
        </div>
      </StatusPage>
    );
  }

  const invitation = invitationQuery.data;
  const signedInAsInvitee = user?.email.toLowerCase() === invitation.email.toLowerCase();
  const permissions = [
    invitation.permissions.view && 'View screenings',
    invitation.permissions.edit && 'Edit and review',
    invitation.permissions.download && 'Download files',
  ].filter(Boolean);

  return (
    <StatusPage
      icon={<MailOutlined />}
      title={`Join ${invitation.company_name}`}
      description={
        <>
          You were invited by {invitation.organization_name} as <strong>{invitation.email}</strong>.
        </>
      }
    >
      <ul className="status-page-permissions" aria-label="Screening access">
        {(permissions.length ? permissions : ['No screening access']).map((permission) => (
          <li key={String(permission)}>{permission}</li>
        ))}
      </ul>
      {signedInAsInvitee && (
        <Alert
          type="success"
          showIcon
          title="Signed in with the invited account"
          description="Accepting will add this company to your account without changing your current password."
        />
      )}
      {acceptMutation.isError && (
        <Alert
          type="error"
          showIcon
          title={getErrorMessage(acceptMutation.error, 'Could not accept this invitation.')}
        />
      )}
      <Form
        className="status-page-form auth-card"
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
            <AccountTermsField disabled={acceptMutation.isPending} />
          </>
        )}
        <Button type="primary" htmlType="submit" loading={acceptMutation.isPending} block>
          Accept invitation
        </Button>
      </Form>
    </StatusPage>
  );
}
