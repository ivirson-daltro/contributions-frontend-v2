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

// ---------------------------------------------------------------- EBD (espelha permissions.ts do backend)
const EBD_READ = ['TENANT_ADMIN', 'SECRETARY', 'PRESIDENT', 'EBD_SUPERINTENDENT', 'EBD_TEACHER'];

/** `ebd:read` e `ebd:report`: professor vê só as próprias classes (o recorte é da API) */
export function canReadEbd(roles: readonly string[]): boolean {
  return roles.some((role) => EBD_READ.includes(role));
}

/** `ebd:manage`: classes, períodos, alunos, matrículas e professores */
export function canManageEbd(roles: readonly string[]): boolean {
  return roles.some((role) => ['TENANT_ADMIN', 'SECRETARY', 'EBD_SUPERINTENDENT'].includes(role));
}

/** `ebd:attendance`: aulas, conteúdo e chamada */
export function canTakeEbdAttendance(roles: readonly string[]): boolean {
  return roles.some((role) => ['TENANT_ADMIN', 'SECRETARY', 'EBD_SUPERINTENDENT', 'EBD_TEACHER'].includes(role));
}

/** `ebd:notes`: escrever anotações (e ler as da própria classe) */
export function canWriteEbdNotes(roles: readonly string[]): boolean {
  return roles.some((role) => ['TENANT_ADMIN', 'EBD_SUPERINTENDENT', 'EBD_TEACHER'].includes(role));
}

/** Ler anotações: quem escreve (`ebd:notes`) ou quem lê todas (`ebd:notes-read-all`) */
export function canReadEbdNotes(roles: readonly string[]): boolean {
  return canWriteEbdNotes(roles) || roles.includes('PRESIDENT');
}

/** `ebd:lookup-members`: buscar membros para vincular alunos */
export function canLookupEbdMembers(roles: readonly string[]): boolean {
  return canManageEbd(roles);
}

/** `ebd:edit-member`: nome, nascimento, sexo, telefone e e-mail do membro que é aluno da EBD */
export function canEditEbdStudentMember(roles: readonly string[]): boolean {
  return canManageEbd(roles);
}

/** `ebd:settings`: limiar de faltas seguidas do alerta da igreja */
export function canConfigureEbd(roles: readonly string[]): boolean {
  return roles.some((role) => ['TENANT_ADMIN', 'EBD_SUPERINTENDENT'].includes(role));
}

/** Classe especial (ex.: novos convertidos): só o superintendente coloca ou tira alunos */
export function canMoveSpecialClass(roles: readonly string[]): boolean {
  return roles.includes('EBD_SUPERINTENDENT');
}

/** Acesso só à EBD (superintendente/professor sem outro perfil): entra direto na EBD */
export function isEbdOnly(roles: readonly string[]): boolean {
  return roles.length > 0 && roles.every((role) => role === 'EBD_SUPERINTENDENT' || role === 'EBD_TEACHER');
}
