export type TenantStatus = 'TRIAL' | 'ACTIVE' | 'PAST_DUE' | 'SUSPENDED' | 'CANCELLED';

export interface PlatformTenant {
  id: string;
  slug: string;
  name: string;
  document?: string | null;
  status: string;
  timezone: string;
  trialEndsAt: string | null;
  createdAt: string;
  metrics: {
    activeUsers: number;
    activeMembers: number;
    storageBytes: number;
  };
  hasActiveTenantAdmin: boolean;
  pendingAdminInvitationExpiresAt: string | null;
  /** Convite de administrador emitido pela plataforma e ainda pendente */
  pendingInvitation?: { id: string; email: string | null; name: string | null; expiresAt: string } | null;
  /** Pedido de cancelamento registrado pela própria igreja (a rotina de cancelamento é posterior) */
  cancelRequest?: { requestedAt: string; reason: string; requestedBy: string | null } | null;
}

export interface PlatformTenantDetail extends PlatformTenant {
  history: { at: string; action: string; actor: string | null; detail: Record<string, unknown> | null }[];
}
