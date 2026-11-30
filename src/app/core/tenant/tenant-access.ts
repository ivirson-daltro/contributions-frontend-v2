export function canManageMembers(roles: readonly string[]): boolean {
  return roles.some((role) => ['TENANT_ADMIN', 'SECRETARY', 'TREASURER'].includes(role));
}

export function canManageAllMemberFields(roles: readonly string[]): boolean {
  return roles.includes('TENANT_ADMIN') || roles.includes('SECRETARY');
}

export function canReadExpenses(roles: readonly string[]): boolean {
  return roles.some((role) => ['TENANT_ADMIN', 'TREASURER', 'FISCAL', 'PRESIDENT'].includes(role));
}

export function canWriteExpenses(roles: readonly string[]): boolean {
  return roles.some((role) => ['TENANT_ADMIN', 'TREASURER'].includes(role));
}

export function canReadPayables(roles: readonly string[]): boolean {
  return roles.some((role) => ['TENANT_ADMIN', 'TREASURER', 'FISCAL', 'PRESIDENT'].includes(role));
}

export function canWritePayables(roles: readonly string[]): boolean {
  return roles.some((role) => ['TENANT_ADMIN', 'TREASURER'].includes(role));
}
