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

export function canReadClosings(roles: readonly string[]): boolean {
  return roles.some((role) => ['TENANT_ADMIN', 'TREASURER', 'FISCAL', 'PRESIDENT'].includes(role));
}

/** Espelha `fees:calculate` do backend */
export function canCalculateFees(roles: readonly string[]): boolean {
  return roles.some((role) => ['TENANT_ADMIN', 'TREASURER'].includes(role));
}

/** Espelha `audit:read` do backend */
export function canReadAudit(roles: readonly string[]): boolean {
  return roles.some((role) => ['TENANT_ADMIN', 'FISCAL', 'PRESIDENT'].includes(role));
}

/** Definir/ajustar saldo de abertura e fechar o mês */
export function canCloseMonth(roles: readonly string[]): boolean {
  return roles.some((role) => ['TENANT_ADMIN', 'TREASURER'].includes(role));
}

export function canSetCashOnHand(roles: readonly string[]): boolean {
  return roles.some((role) => ['TENANT_ADMIN', 'TREASURER'].includes(role));
}

export function canReopenMonth(roles: readonly string[]): boolean {
  return roles.some((role) => ['TENANT_ADMIN', 'TREASURER', 'PRESIDENT'].includes(role));
}

export function canGenerateMonthlyReport(roles: readonly string[]): boolean {
  return roles.some((role) => ['TENANT_ADMIN', 'TREASURER'].includes(role));
}

/** Espelha `documents:read`: os cinco perfis da igreja leem as atas */
export function canReadDocuments(roles: readonly string[]): boolean {
  return roles.some((role) => ['TENANT_ADMIN', 'TREASURER', 'SECRETARY', 'FISCAL', 'PRESIDENT'].includes(role));
}

/** Espelha `documents:write`: enviar arquivos e cadastrar, conferir, editar e remover atas */
export function canWriteDocuments(roles: readonly string[]): boolean {
  return roles.some((role) => ['TENANT_ADMIN', 'SECRETARY'].includes(role));
}
