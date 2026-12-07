/**
 * Acesso nas telas da igreja.
 *
 * A fonte é `permissions` de cada associação, devolvida pelo `/me`: já inclui os ajustes de acesso
 * por perfil que a igreja fez na tela "Acesso dos perfis". Sem esse campo (versões antigas da API
 * ou testes), vale a matriz padrão abaixo, espelho de `backend/src/common/authorization/permissions.ts`.
 */
export interface AccessSource {
  roles: readonly string[];
  permissions?: readonly string[];
}

type Access = AccessSource | null | undefined;

const DEFAULT_ROLE_PERMISSIONS: Record<string, readonly string[]> = {
  TENANT_ADMIN: [
    'dashboard:read', 'fees:calculate', 'members:read-list', 'members:read-detail', 'members:write', 'members:manage',
    'contributors-report:read', 'users:manage', 'catalogs:read', 'catalogs:write', 'contributions:read',
    'contributions:write', 'contributions-report:generate', 'expenses:read', 'expenses:write',
    'expenses-report:generate', 'month:read', 'month:set-opening-balance', 'month:set-cash-on-hand', 'month:close',
    'month:reopen', 'payables:read', 'payables:write', 'documents:read', 'documents:write', 'schedule:read', 'schedule:write', 'audit:read',
    'tenant-settings:write', 'data:export', 'ebd:read', 'ebd:manage', 'ebd:attendance', 'ebd:notes',
    'ebd:notes-read-all', 'ebd:report', 'ebd:lookup-members', 'ebd:settings', 'ebd:edit-member',
  ],
  TREASURER: [
    'dashboard:read', 'fees:calculate', 'members:read-list', 'members:read-detail', 'members:manage', 'catalogs:read',
    'catalogs:write', 'contributions:read', 'contributions:write', 'contributions-report:generate', 'expenses:read',
    'expenses:write', 'expenses-report:generate', 'month:read', 'month:set-opening-balance', 'month:set-cash-on-hand',
    'month:close', 'month:reopen', 'payables:read', 'payables:write', 'documents:read', 'schedule:read',
  ],
  SECRETARY: [
    'dashboard:read', 'members:read-list', 'members:read-detail', 'members:write', 'members:manage', 'catalogs:read',
    'documents:read', 'documents:write', 'schedule:read', 'ebd:read', 'ebd:report',
  ],
  FISCAL: [
    'dashboard:read', 'members:read-list', 'catalogs:read', 'contributions:read', 'expenses:read', 'month:read',
    'payables:read', 'documents:read', 'schedule:read', 'audit:read',
  ],
  PRESIDENT: [
    'dashboard:read', 'members:read-list', 'members:read-detail', 'contributors-report:read', 'catalogs:read',
    'contributions:read', 'expenses:read', 'month:read', 'month:reopen', 'payables:read', 'documents:read', 'schedule:read', 'schedule:write',
    'audit:read', 'ebd:read', 'ebd:notes-read-all', 'ebd:report',
  ],
  RELIGIOUS_EDUCATION: ['schedule:read', 'schedule:write'],
  EBD_SUPERINTENDENT: [
    'ebd:read', 'ebd:manage', 'ebd:attendance', 'ebd:notes', 'ebd:notes-read-all', 'ebd:report',
    'ebd:lookup-members', 'ebd:settings', 'ebd:edit-member',
  ],
  EBD_TEACHER: ['ebd:read', 'ebd:attendance', 'ebd:notes', 'ebd:report'],
};

/** Permissões efetivas da associação nesta igreja */
export function permissionsOf(access: Access): readonly string[] {
  if (!access) return [];
  if (access.permissions) return access.permissions;
  return [...new Set(access.roles.flatMap((role) => DEFAULT_ROLE_PERMISSIONS[role] ?? []))];
}

export function hasPermission(access: Access, permission: string): boolean {
  return permissionsOf(access).includes(permission);
}

export function isTenantAdmin(access: Access): boolean {
  return !!access?.roles.includes('TENANT_ADMIN');
}

// ---------------------------------------------------------------- painel, membros e contribuições
export function canReadDashboard(access: Access): boolean {
  return hasPermission(access, 'dashboard:read');
}

export function canReadMembers(access: Access): boolean {
  return hasPermission(access, 'members:read-list');
}

/** `members:manage`: cadastrar e editar membros (o tesoureiro só nome e tipo) */
export function canManageMembers(access: Access): boolean {
  return hasPermission(access, 'members:manage');
}

/** `members:write`: todos os campos do membro */
export function canManageAllMemberFields(access: Access): boolean {
  return hasPermission(access, 'members:write');
}

export function canReadContributions(access: Access): boolean {
  return hasPermission(access, 'contributions:read');
}

export function canWriteContributions(access: Access): boolean {
  return hasPermission(access, 'contributions:write');
}

export function canGenerateContributionsReport(access: Access): boolean {
  return hasPermission(access, 'contributions-report:generate');
}

// ---------------------------------------------------------------- financeiro
export function canReadExpenses(access: Access): boolean {
  return hasPermission(access, 'expenses:read');
}

export function canWriteExpenses(access: Access): boolean {
  return hasPermission(access, 'expenses:write');
}

export function canReadPayables(access: Access): boolean {
  return hasPermission(access, 'payables:read');
}

export function canWritePayables(access: Access): boolean {
  return hasPermission(access, 'payables:write');
}

export function canReadClosings(access: Access): boolean {
  return hasPermission(access, 'month:read');
}

/** `fees:calculate` */
export function canCalculateFees(access: Access): boolean {
  return hasPermission(access, 'fees:calculate');
}

/** `audit:read` */
export function canReadAudit(access: Access): boolean {
  return hasPermission(access, 'audit:read');
}

/** `month:close`: fechar o mês */
export function canCloseMonth(access: Access): boolean {
  return hasPermission(access, 'month:close');
}

/** `month:set-opening-balance`: definir e ajustar a abertura */
export function canSetOpeningBalance(access: Access): boolean {
  return hasPermission(access, 'month:set-opening-balance');
}

export function canSetCashOnHand(access: Access): boolean {
  return hasPermission(access, 'month:set-cash-on-hand');
}

export function canReopenMonth(access: Access): boolean {
  return hasPermission(access, 'month:reopen');
}

/** `expenses-report:generate`: relatório mensal */
export function canGenerateMonthlyReport(access: Access): boolean {
  return hasPermission(access, 'expenses-report:generate');
}

// ---------------------------------------------------------------- atas e documentos
export function canReadDocuments(access: Access): boolean {
  return hasPermission(access, 'documents:read');
}

/** Enviar arquivos e cadastrar, conferir, editar e remover atas */
export function canWriteDocuments(access: Access): boolean {
  return hasPermission(access, 'documents:write');
}

// ---------------------------------------------------------------- escala do mês
export function canReadSchedule(access: Access): boolean {
  return hasPermission(access, 'schedule:read');
}

/** Montar e gravar a escala do mês (cultos regulares e programações) */
export function canWriteSchedule(access: Access): boolean {
  return hasPermission(access, 'schedule:write');
}

// ---------------------------------------------------------------- EBD
/** `ebd:read`: professor vê só as próprias classes (o recorte é da API) */
export function canReadEbd(access: Access): boolean {
  return hasPermission(access, 'ebd:read');
}

/** `ebd:manage`: classes, períodos, alunos, matrículas e professores */
export function canManageEbd(access: Access): boolean {
  return hasPermission(access, 'ebd:manage');
}

/** `ebd:attendance`: aulas, conteúdo e chamada */
export function canTakeEbdAttendance(access: Access): boolean {
  return hasPermission(access, 'ebd:attendance');
}

/** `ebd:notes`: escrever anotações (e ler as da própria classe) */
export function canWriteEbdNotes(access: Access): boolean {
  return hasPermission(access, 'ebd:notes');
}

/** Ler anotações: quem escreve (`ebd:notes`) ou quem lê todas (`ebd:notes-read-all`) */
export function canReadEbdNotes(access: Access): boolean {
  return canWriteEbdNotes(access) || hasPermission(access, 'ebd:notes-read-all');
}

/** Remover anotações de outras pessoas: quem escreve e lê todas */
export function canRemoveAnyEbdNote(access: Access): boolean {
  return canWriteEbdNotes(access) && hasPermission(access, 'ebd:notes-read-all');
}

/** `ebd:lookup-members`: buscar membros para vincular alunos */
export function canLookupEbdMembers(access: Access): boolean {
  return hasPermission(access, 'ebd:lookup-members');
}

/** `ebd:edit-member`: nome, nascimento, sexo, telefone e e-mail do membro que é aluno da EBD */
export function canEditEbdStudentMember(access: Access): boolean {
  return hasPermission(access, 'ebd:edit-member');
}

/** `ebd:settings`: limiar de faltas seguidas do alerta da igreja */
export function canConfigureEbd(access: Access): boolean {
  return hasPermission(access, 'ebd:settings');
}

/** Classe especial (ex.: novos convertidos): só o superintendente coloca ou tira alunos */
export function canMoveSpecialClass(access: Access): boolean {
  return !!access?.roles.includes('EBD_SUPERINTENDENT');
}

// ---------------------------------------------------------------- navegação
const NON_EBD_AREAS = [
  'dashboard:read', 'members:read-list', 'contributions:read', 'expenses:read', 'payables:read', 'month:read',
  'documents:read', 'schedule:read', 'audit:read',
];

/** Só a EBD liberada (ex.: superintendente e professor): entra direto na EBD e o menu esconde o resto */
export function isEbdOnly(access: Access): boolean {
  if (!access || isTenantAdmin(access)) return false;
  const permissions = permissionsOf(access);
  return permissions.includes('ebd:read') && !NON_EBD_AREAS.some((permission) => permissions.includes(permission));
}

/** Primeira tela disponível ao entrar na igreja; `null` quando o perfil não tem nenhuma área liberada */
export function homeRoute(access: Access): string | null {
  if (!access) return null;
  if (isTenantAdmin(access) || canReadDashboard(access)) return '';
  if (isEbdOnly(access)) return 'ebd';
  if (canReadMembers(access)) return 'members';
  if (canReadContributions(access)) return 'contributions';
  if (canReadExpenses(access)) return 'expenses';
  if (canReadPayables(access)) return 'payables';
  if (canReadClosings(access)) return 'closing';
  if (canReadDocuments(access)) return 'documents';
  if (canReadSchedule(access)) return 'schedule';
  if (canReadEbd(access)) return 'ebd';
  if (canReadAudit(access)) return 'audit';
  return null;
}

/** Indicadores de rota (`data`) e a permissão que cada um exige */
const ROUTE_ACCESS: Record<string, (access: Access) => boolean> = {
  accountAccess: () => true,
  dashboardAccess: canReadDashboard,
  memberAccess: canReadMembers,
  contributionAccess: canReadContributions,
  expenseAccess: canReadExpenses,
  payableAccess: canReadPayables,
  auditAccess: canReadAudit,
  closingAccess: canReadClosings,
  documentAccess: canReadDocuments,
  scheduleAccess: canReadSchedule,
  ebdAccess: canReadEbd,
};

interface RouteSnapshotLike {
  data: Record<string, unknown>;
  firstChild: RouteSnapshotLike | null;
}

/**
 * A rota (incluindo as filhas, ex.: `/tenant/:slug/contributions`) está liberada para a associação?
 * Vale o indicador mais específico do caminho; sem indicador, só o administrador.
 */
export function canOpenRoute(route: RouteSnapshotLike, access: Access): boolean {
  if (!access) return false;
  const flag = routeAccessFlag(route);
  return flag ? ROUTE_ACCESS[flag](access) : isTenantAdmin(access);
}

/** A rota é exclusiva do administrador (sem indicador de acesso)? */
export function isAdminOnlyRoute(route: RouteSnapshotLike): boolean {
  return routeAccessFlag(route) === null;
}

function routeAccessFlag(route: RouteSnapshotLike): string | null {
  let flag: string | null = null;
  for (let node: RouteSnapshotLike | null = route; node; node = node.firstChild) {
    const found = Object.keys(ROUTE_ACCESS).find((key) => node!.data?.[key]);
    if (found) flag = found;
  }
  return flag;
}
