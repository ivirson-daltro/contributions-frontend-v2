export interface TenantMembership {
  tenantId: string;
  slug: string;
  name: string;
  status: string;
  roles: string[];
  /** Se algum perfil desta associação exige MFA e se a sessão atual já satisfez */
  mfa?: { required: boolean; satisfied: boolean };
}
