import { apiRequest } from './api/client';
import type { AuthUser } from '../types/auth';
import type { CompanyPermissions } from '../types/organization';

export async function loadInvitation(token: string): Promise<{
  company_id: string;
  email: string;
  company_name: string;
  organization_name: string;
  permissions: Pick<CompanyPermissions, 'view' | 'edit' | 'download'>;
  expires_at: string;
}> {
  return apiRequest(`/api/invitations/${encodeURIComponent(token)}`);
}

export async function acceptInvitation(
  token: string,
  password?: string,
  fullName?: string,
  acceptedTerms?: boolean,
): Promise<{ user: AuthUser }> {
  return apiRequest('/api/invitations/accept', {
    method: 'POST',
    body: JSON.stringify({
      token,
      ...(password ? { password } : {}),
      ...(fullName ? { full_name: fullName } : {}),
      accepted_terms: acceptedTerms === true,
    }),
  });
}
