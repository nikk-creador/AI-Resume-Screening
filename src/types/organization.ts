export interface CompanyPermissions {
  view: boolean;
  edit: boolean;
  download: boolean;
  manage_members: boolean;
}

export interface CompanyAccess {
  id: string;
  name: string;
  organization_id: string;
  organization_name: string;
  organization_role: 'admin' | 'member' | null;
  parent_company_id: string | null;
  role: 'company_admin' | 'recruiter' | 'viewer';
  permissions: CompanyPermissions;
}
