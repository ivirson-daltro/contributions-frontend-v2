export interface TenantMembership {
  tenantId: string;
  slug: string;
  name: string;
  status: string;
  roles: string[];
  /** Permissões nesta igreja (padrão dos perfis com os ajustes de acesso da igreja) */
  permissions?: string[];
  /** Se algum perfil desta associação exige MFA e se a sessão atual já satisfez */
  mfa?: { required: boolean; satisfied: boolean };
}
