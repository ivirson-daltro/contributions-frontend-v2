import { FieldChange, SnapshotRow } from './audit';

const ACTIONS: Record<string, string> = {
  CONTRIBUTION_CREATED: 'Contribuição registrada',
  CONTRIBUTION_UPDATED: 'Contribuição alterada',
  CONTRIBUTION_VOIDED: 'Contribuição cancelada',
  EXPENSE_CREATED: 'Despesa registrada',
  EXPENSE_UPDATED: 'Despesa alterada',
  EXPENSE_VOIDED: 'Despesa cancelada',
  ATTACHMENT_REMOVED: 'Anexo removido',
  MEMBER_CREATED: 'Membro cadastrado',
  MEMBER_UPDATED: 'Membro alterado',
  MEMBER_DELETED: 'Membro excluído',
  PROFILE_UPDATED: 'Perfil próprio alterado',
  PROFILE_AVATAR_UPDATED: 'Foto de perfil alterada',
  PROFILE_AVATAR_REMOVED: 'Foto de perfil removida',
  DOCUMENT_UPLOADED: 'Documento enviado',
  DOCUMENT_REMOVED: 'Documento removido',
  MINUTE_CREATED: 'Ata cadastrada',
  MINUTE_UPDATED: 'Ata alterada',
  MINUTE_CONFIRMED: 'Ata conferida',
  MINUTE_REMOVED: 'Ata removida',
  EBD_PERIOD_CREATED: 'Período da EBD criado',
  EBD_PERIOD_UPDATED: 'Período da EBD alterado',
  EBD_PERIOD_CLOSED: 'Período da EBD encerrado',
  EBD_PERIOD_REOPENED: 'Período da EBD reaberto',
  EBD_CLASS_CREATED: 'Classe da EBD criada',
  EBD_CLASS_UPDATED: 'Classe da EBD alterada',
  EBD_TEACHER_ASSIGNED: 'Professor atribuído à classe',
  EBD_TEACHER_REMOVED: 'Professor retirado da classe',
  EBD_STUDENT_CREATED: 'Aluno da EBD cadastrado',
  EBD_STUDENT_UPDATED: 'Aluno da EBD alterado',
  EBD_ENROLLED: 'Aluno matriculado',
  EBD_TRANSFERRED: 'Aluno transferido de classe',
  EBD_WITHDRAWN: 'Saída de aluno registrada',
  EBD_LESSON_CREATED: 'Aula cadastrada',
  EBD_LESSON_UPDATED: 'Aula alterada',
  EBD_LESSON_HELD: 'Aula realizada',
  EBD_LESSON_CANCELLED: 'Aula cancelada',
  EBD_ATTENDANCE_RECORDED: 'Chamada lançada',
  EBD_ATTENDANCE_CORRECTED: 'Chamada corrigida',
  EBD_ATTENDANCE_CLOSED: 'Chamada finalizada',
  EBD_NOTE_CREATED: 'Anotação registrada',
  EBD_NOTE_UPDATED: 'Anotação alterada',
  EBD_NOTE_REMOVED: 'Anotação removida',
  EBD_NOTE_READ: 'Anotações de outra classe lidas',
  EBD_SETTINGS_UPDATED: 'Ajustes da EBD alterados',
  MEMBERS_IMPORTED: 'Membros importados',
  PAYABLE_CREATED: 'Conta a pagar criada',
  PAYABLE_UPDATED: 'Conta a pagar alterada',
  PAYABLE_DEACTIVATED: 'Conta a pagar desativada',
  PAYABLE_REACTIVATED: 'Conta a pagar reativada',
  PAYABLE_OCCURRENCE_CANCELED: 'Vencimento cancelado',
  PAYABLE_OCCURRENCES_GENERATED: 'Vencimentos gerados',
  PAYMENT_CREATED: 'Pagamento registrado',
  PAYMENT_REVERSED: 'Pagamento estornado',
  MONTH_CLOSED: 'Mês fechado',
  MONTH_REOPENED: 'Mês reaberto',
  OPENING_SET: 'Abertura definida',
  OPENING_ADJUSTED: 'Abertura ajustada',
  OPENING_CARRIED_OVER: 'Abertura encadeada',
  CASH_ON_HAND_SET: 'Saldo em mãos informado',
  CASH_ON_HAND_UPDATED: 'Saldo em mãos alterado',
  CASH_ON_HAND_REMOVED: 'Saldo em mãos removido',
  CASH_DEPOSIT_CREATED: 'Depósito registrado',
  CASH_WITHDRAWAL_CREATED: 'Saque registrado',
  CASH_TRANSFER_UPDATED: 'Depósito ou saque alterado',
  CASH_TRANSFER_REMOVED: 'Depósito ou saque removido',
  CATALOG_CREATED: 'Cadastro auxiliar criado',
  CATALOG_UPDATED: 'Cadastro auxiliar alterado',
  CATALOG_DELETED: 'Cadastro auxiliar excluído',
  FEE_RULES_UPDATED: 'Regras de repasse alteradas',
  SCHEDULE_SAVED: 'Escala do mês gravada',
  REGULAR_SERVICES_UPDATED: 'Cultos regulares alterados',
  TENANT_UPDATED: 'Dados da igreja alterados',
  TENANT_SETTINGS_UPDATED: 'Preferências alteradas',
  TENANT_LOGO_UPDATED: 'Logo alterada',
  TENANT_CANCEL_REQUESTED: 'Cancelamento da conta solicitado',
  TENANT_CANCEL_REQUEST_WITHDRAWN: 'Pedido de cancelamento retirado',
  TENANT_ROLE_ACCESS_UPDATED: 'Acesso dos perfis alterado',
  DASHBOARD_CARD_UPDATED: 'Painel personalizado',
  'invitation.created': 'Convite emitido',
  'invitation.resent': 'Convite reenviado',
  'invitation.revoked': 'Convite revogado',
  'invitation.accepted': 'Convite aceito',
  'membership.roles_changed': 'Perfis alterados',
  'membership.status_changed': 'Situação do acesso alterada',
  'membership.member_linked': 'Cadastro de membro vinculado',
  'membership.member_unlinked': 'Vínculo de membro removido',
};

const ENTITIES: Record<string, string> = {
  contribution: 'Contribuições',
  expense: 'Despesas',
  attachment: 'Anexos',
  member: 'Membros',
  payable: 'Contas a pagar',
  payable_occurrence: 'Vencimentos',
  payment: 'Pagamentos',
  monthly_balance: 'Fechamento mensal',
  cash_transfer: 'Depósitos e saques',
  invitation: 'Convites',
  membership: 'Usuários',
  user_profile: 'Perfil de usuário',
  document_file: 'Documentos',
  minute: 'Atas',
  ebd_period: 'EBD · Períodos',
  ebd_class: 'EBD · Classes',
  ebd_student: 'EBD · Alunos',
  ebd_enrollment: 'EBD · Matrículas',
  ebd_lesson: 'EBD · Aulas e chamadas',
  ebd_student_note: 'EBD · Anotações',
  tenant: 'Dados da igreja',
  tenant_settings: 'Preferências',
  catalog: 'Cadastros auxiliares',
  member_types: 'Tipos de membro',
  contribution_types: 'Tipos de contribuição',
  payment_methods: 'Meios de pagamento e recebimento',
  expense_categories: 'Categorias de despesa',
  ministries: 'Ministérios',
  schedule_month: 'Escala do mês',
};

const SOURCES: Record<string, string> = { APP: 'APP', V1: 'Sistema v1', SYSTEM: 'Sistema' };

const FIELDS: Record<string, string> = {
  amount: 'Valor', occurredOn: 'Data', observation: 'Observação', notes: 'Observação', note: 'Comentário', on: 'Data', description: 'Descrição',
  name: 'Nome', email: 'E-mail', status: 'Situação', roles: 'Perfis', reason: 'Motivo', voidReason: 'Motivo do cancelamento',
  'member.name': 'Membro', 'type.description': 'Tipo', 'method.description': 'Meio de pagamento',
  'category.description': 'Categoria', 'paymentMethod.description': 'Meio de pagamento', dueDate: 'Vencimento',
  paidOn: 'Data do pagamento', opening: 'Abertura', income: 'Entradas', expense: 'Saídas', balance: 'Saldo do mês',
  accumulated: 'Saldo acumulado', cashOnHand: 'Saldo em mãos', total: 'Total', week: 'Semana', direction: 'Tipo',
  phone: 'Telefone', memberId: 'Membro', memberName: 'Membro', months: 'Meses',
  'memberType.description': 'Tipo de membro', gender: 'Gênero', birthDate: 'Nascimento', entryDate: 'Entrada na igreja',
  baptismDate: 'Batismo', zipCode: 'CEP', street: 'Rua', number: 'Número', complement: 'Complemento',
  neighborhood: 'Bairro', city: 'Cidade', state: 'UF', consentAt: 'Consentimento', active: 'Ativo',
  requiresMember: 'Exige membro', countsForFees: 'Entra nas taxas', countsAsContributor: 'Conta como contribuinte',
  expectedAmount: 'Valor previsto', paidAmount: 'Valor pago', competence: 'Competência', expiresAt: 'Validade',
  source: 'Origem', adjustmentReason: 'Motivo do ajuste', cash: 'Parte em mãos', from: 'Origem do saldo',
  cascadeFrom: 'Reaberto a partir de', overduePayables: 'Contas em atraso', expected: 'Calculado', difference: 'Diferença',
  deposits: 'Depósitos', withdrawals: 'Saques', count: 'Quantidade', theme: 'Tema', attachmentsCount: 'Anexos',
  attachmentIds: 'Anexos', paymentId: 'Pagamento', occurrenceId: 'Vencimento',
  title: 'Título', meetingDate: 'Data da reunião', meetingType: 'Tipo de reunião', minuteNumber: 'Número da ata',
  pageFrom: 'Página inicial', pageTo: 'Página final', summary: 'Resumo', topics: 'Assuntos', fileName: 'Arquivo',
  textChars: 'Caracteres do texto', pageCount: 'Páginas', sizeBytes: 'Tamanho (bytes)', mimeType: 'Tipo do arquivo', minutes: 'Atas',
};

/** Códigos gravados pelo sistema, com o texto exibido ao usuário */
const VALUES: Record<string, string> = {
  MANUAL: 'Definido manualmente', CARRIED_OVER: 'Herdado do mês anterior', ADJUSTED: 'Ajustado manualmente',
  ACTIVE: 'Ativo', INACTIVE: 'Inativo', VOIDED: 'Cancelado', SUSPENDED: 'Suspenso', REMOVED: 'Removido',
  TRANSFERRED: 'Transferido', DECEASED: 'Falecido', OPEN: 'Em aberto', PAID: 'Pago', CANCELED: 'Cancelado',
  REVERSED: 'Estornado', DEPOSIT: 'Depósito', WITHDRAWAL: 'Saque', PENDING: 'Pendente', EXPIRED: 'Expirado',
  TENANT_ADMIN: 'Administrador', TREASURER: 'Tesoureiro', SECRETARY: 'Secretário', FISCAL: 'Fiscal', PRESIDENT: 'Presidente',
  RELIGIOUS_EDUCATION: 'Educação religiosa', EBD_SUPERINTENDENT: 'Superintendente da EBD', EBD_TEACHER: 'Professor da EBD',
  PRESENT: 'Presente', ABSENT: 'Falta', JUSTIFIED: 'Justificada', PLANNED: 'Planejado', HELD: 'Realizada', CLOSED: 'Encerrado',
  WITHDRAWN: 'Saiu', COMPLETED: 'Concluiu', CANCELLED: 'Cancelada',
  TITHE: 'Dízimo', OFFERING: 'Oferta', CONSTRUCTION_OFFERING: 'Oferta de construção', MISSIONS: 'Missões', INCOME: 'Rendimentos',
  DRAFT: 'Rascunho', CONFIRMED: 'Conferida', ORDINARY: 'Ordinária', EXTRAORDINARY: 'Extraordinária', OTHER: 'Outra',
  UPLOADED: 'Enviado', READY: 'Pronto',
  CASH: 'Dinheiro', PIX: 'Pix', CARD: 'Cartão', TRANSFER: 'Transferência', SYSTEM: 'Sistema', LIGHT: 'Claro', DARK: 'Escuro',
};

/** Valor ocultado pelo servidor para perfis sem acesso ao cadastro detalhado */
export const RESTRICTED = '[restrito]';

/** Campos técnicos que não ajudam a entender a alteração */
const HIDDEN = /(^|\.)(id|tenantId|version|createdAt|updatedAt|createdBy|updatedBy|category|kind|origin)$/;
const MONEY = /(amount|opening|income|expense|balance|accumulated|cash|cashOnHand|total|value|expected|difference|deposits|withdrawals)$/i;

const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const dateTime = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

function fieldLabel(key: string): string {
  return FIELDS[key] ?? FIELDS[key.split('.').pop() ?? key] ?? key;
}

/**
 * Retrato completo do registro: todos os campos (exceto os técnicos), com os alterados primeiro.
 * `before` null = registro ainda não existia; `after` null = registro excluído.
 */
export function snapshotRows(before: Record<string, unknown> | null, after: Record<string, unknown> | null): SnapshotRow[] {
  const left = flatten(before ?? {});
  const right = flatten(after ?? {});
  const keys = [...new Set([...Object.keys(left), ...Object.keys(right)])].filter((key) => !HIDDEN.test(key));
  const rows = keys.map((key) => ({
    key,
    label: fieldLabel(key),
    before: before ? formatValue(key, left[key]) : '',
    after: after ? formatValue(key, right[key]) : '',
    changed: JSON.stringify(left[key] ?? null) !== JSON.stringify(right[key] ?? null),
  }));
  return [...rows.filter((row) => row.changed), ...rows.filter((row) => !row.changed)];
}

export function actionLabel(action: string): string {
  return ACTIONS[action] ?? action.replace(/[._]/g, ' ').toLowerCase().replace(/^\w/, (char) => char.toUpperCase());
}

export function entityLabel(entity: string): string {
  return ENTITIES[entity] ?? entity;
}

export function sourceLabel(source: string): string {
  return SOURCES[source] ?? source;
}

function flatten(value: unknown, prefix = '', out: Record<string, unknown> = {}): Record<string, unknown> {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) flatten(item, prefix ? `${prefix}.${key}` : key, out);
  } else if (prefix) {
    out[prefix] = value;
  }
  return out;
}

export function formatValue(key: string, value: unknown): string {
  if (value === null || value === undefined || value === '') return '—';
  if (value === RESTRICTED) return 'Restrito ao seu perfil';
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(value)) return dateTime.format(new Date(value)).replace(',', '');
  if (typeof value === 'boolean') return value ? 'Sim' : 'Não';
  if (Array.isArray(value)) return value.length ? value.map((item) => formatValue(key, item)).join(', ') : '—';
  if (MONEY.test(key) && /^-?\d+(\.\d+)?$/.test(String(value))) return money.format(Number(value));
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [year, month, day] = value.split('-');
    return `${day}/${month}/${year}`;
  }
  if (typeof value === 'string' && VALUES[value]) return VALUES[value];
  return typeof value === 'object' ? JSON.stringify(value) : String(value);
}

/** Campos que mudaram entre "antes" e "depois" (ou todos os gravados, quando só existe um lado) */
export function fieldChanges(before: Record<string, unknown> | null, after: Record<string, unknown> | null): FieldChange[] {
  const left = flatten(before ?? {});
  const right = flatten(after ?? {});
  const keys = [...new Set([...Object.keys(left), ...Object.keys(right)])].filter((key) => !HIDDEN.test(key));
  return keys
    .filter((key) => JSON.stringify(left[key] ?? null) !== JSON.stringify(right[key] ?? null))
    .map((key) => ({
      key,
      label: fieldLabel(key),
      before: key in left ? formatValue(key, left[key]) : '—',
      after: key in right ? formatValue(key, right[key]) : '—',
    }));
}
