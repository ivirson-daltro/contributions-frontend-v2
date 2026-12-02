import { PlatformTenant } from '../dtos/platform-tenant.dto';

/** Igreja de exemplo para os testes do console */
export function tenant(overrides: Partial<PlatformTenant> = {}): PlatformTenant {
  return {
    id: 't1', slug: 'graca', name: 'Igreja Batista da Graça', document: null, status: 'ACTIVE', timezone: 'America/Sao_Paulo',
    trialEndsAt: null, createdAt: '2026-11-01T12:00:00Z', metrics: { activeUsers: 6, activeMembers: 248, storageBytes: 1_288_490_189 },
    hasActiveTenantAdmin: true, pendingAdminInvitationExpiresAt: null, pendingInvitation: null, ...overrides,
  };
}
