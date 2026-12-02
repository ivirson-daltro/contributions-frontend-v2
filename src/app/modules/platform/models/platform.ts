export interface PlatformAdmin {
  userId: string;
  name: string | null;
  email: string | null;
  status: 'ACTIVE' | 'SUSPENDED';
  mfaEnabled: boolean;
  createdAt: string;
  isSelf: boolean;
}

export interface InviteAdminResult {
  userId: string;
  email: string;
  name: string;
  accountCreated: boolean;
  emailSent: boolean;
}

export type AdminAccessAction = 'SUSPEND' | 'REACTIVATE' | 'REMOVE';

export interface PlatformAuditEntry {
  id: string;
  at: string;
  actorUserId: string | null;
  actor: string | null;
  tenantId: string | null;
  tenant: string | null;
  action: string;
  detail: Record<string, unknown> | null;
}

export interface PlatformAuditQuery {
  from?: string;
  to?: string;
  actor?: string;
  tenantId?: string;
  action?: string;
  cursor?: string;
  limit?: number;
}

export const TENANT_STATUS_LABELS: Record<string, string> = {
  TRIAL: 'Em teste',
  ACTIVE: 'Ativa',
  PAST_DUE: 'Pagamento pendente',
  SUSPENDED: 'Suspensa',
  CANCELLED: 'Cancelada',
};

export const PLATFORM_ACTION_LABELS: Record<string, string> = {
  'platform.tenant.created': 'Igreja criada',
  'platform.tenant.status_changed': 'Status alterado',
  'platform.admin_invitation.issued': 'Convite emitido',
  'platform.admin_invitation.revoked': 'Convite revogado',
  'platform.admin.added': 'Administrador adicionado',
  'platform.admin.status_changed': 'Acesso alterado',
  'platform.admin.removed': 'Administrador removido',
};

export const TIMEZONES = [
  { value: 'America/Sao_Paulo', label: 'Brasília (America/Sao_Paulo)' },
  { value: 'America/Bahia', label: 'Bahia (America/Bahia)' },
  { value: 'America/Fortaleza', label: 'Fortaleza (America/Fortaleza)' },
  { value: 'America/Recife', label: 'Recife (America/Recife)' },
  { value: 'America/Belem', label: 'Belém (America/Belem)' },
  { value: 'America/Manaus', label: 'Manaus (America/Manaus)' },
  { value: 'America/Cuiaba', label: 'Cuiabá (America/Cuiaba)' },
  { value: 'America/Porto_Velho', label: 'Porto Velho (America/Porto_Velho)' },
  { value: 'America/Rio_Branco', label: 'Rio Branco (America/Rio_Branco)' },
  { value: 'America/Noronha', label: 'Fernando de Noronha (America/Noronha)' },
] as const;

export function formatStorage(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let value = bytes;
  let unitIndex = -1;
  do {
    value /= 1024;
    unitIndex += 1;
  } while (value >= 1024 && unitIndex < units.length - 1);
  return `${new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 }).format(value)} ${units[unitIndex]}`;
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return '—';
  return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short' }).format(new Date(value));
}

export function formatDateTime(value: string): string {
  return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(value));
}

export function errorCode(error: unknown): string | null {
  if (typeof error !== 'object' || error === null || !('error' in error)) return null;
  const body = (error as { error: unknown }).error;
  if (typeof body !== 'object' || body === null || !('code' in body)) return null;
  return typeof body.code === 'string' ? body.code : null;
}

export function inviteUrl(token: string): string {
  return `${window.location.origin}/accept-invite?token=${encodeURIComponent(token)}`;
}
