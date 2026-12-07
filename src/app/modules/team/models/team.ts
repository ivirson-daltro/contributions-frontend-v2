export type TeamRole = 'TENANT_ADMIN' | 'TREASURER' | 'SECRETARY' | 'FISCAL' | 'PRESIDENT' | 'RELIGIOUS_EDUCATION' | 'EBD_SUPERINTENDENT' | 'EBD_TEACHER';
export type TeamUserStatus = 'ACTIVE' | 'SUSPENDED' | 'INVITED' | 'REMOVED';

export interface TeamUser {
  membershipId: string;
  userId: string;
  name: string | null;
  email: string | null;
  status: TeamUserStatus;
  statusReason: string | null;
  roles: TeamRole[];
  mfaEnabled: boolean;
  member: { id: string; name: string; status: string } | null;
  isSelf: boolean;
  joinedAt: string;
}

export interface TeamInvitation {
  id: string;
  email: string;
  name: string | null;
  roles: TeamRole[];
  status: 'PENDING' | 'EXPIRED';
  expiresAt: string;
  createdAt: string;
  createdBy: string | null;
  createdByPlatform: boolean;
  member: { id: string; name: string } | null;
}

export interface TeamOverview {
  users: TeamUser[];
  invitations: TeamInvitation[];
  requireMfaRoles: string[];
  invitationTtlDays: number;
}

export interface IssuedInvitation {
  invitation: TeamInvitation;
  token: string;
}

export interface InvitationFields {
  email: string;
  name?: string | null;
  roles: TeamRole[];
  memberId?: string | null;
}

export const TEAM_ROLES: readonly { role: TeamRole; label: string; description: string; permissions: readonly string[] }[] = [
  {
    role: 'TREASURER', label: 'Tesoureiro', description: 'Contribuições, despesas, contas e fechamento',
    permissions: ['Registrar contribuições e despesas', 'Baixar e estornar pagamentos', 'Fechar e reabrir meses', 'Consultar membros'],
  },
  {
    role: 'SECRETARY', label: 'Secretário', description: 'Membros, atas e documentos; consulta do painel, da EBD e da escala',
    permissions: ['Cadastrar e editar membros', 'Cadastrar atas e documentos', 'Consultar o painel, a EBD e a escala do mês'],
  },
  {
    role: 'FISCAL', label: 'Fiscal', description: 'Consulta de listas, finanças e auditoria',
    permissions: ['Consultar finanças e fechamentos', 'Consultar membros e auditoria'],
  },
  {
    role: 'PRESIDENT', label: 'Presidente', description: 'Acompanhamento, contribuintes e reabertura',
    permissions: ['Consultar finanças e fechamentos', 'Consultar membros e auditoria', 'Relatório de contribuintes', 'Fechar e reabrir meses',
      'Montar a escala do mês'],
  },
  {
    role: 'RELIGIOUS_EDUCATION', label: 'Educação religiosa', description: 'Escala do mês: cultos, atividades e lembretes',
    permissions: ['Montar a escala do mês', 'Baixar o calendário de atividades'],
  },
  {
    role: 'EBD_SUPERINTENDENT', label: 'Superintendente da EBD', description: 'Toda a Escola Bíblica: classes, alunos, chamadas e anotações',
    permissions: ['Gerenciar classes, períodos e alunos da EBD', 'Lançar chamadas e conteúdo das aulas', 'Ler e escrever anotações de todas as classes',
      'Atualizar nome, nascimento, sexo, telefone e e-mail dos membros que são alunos'],
  },
  {
    role: 'EBD_TEACHER', label: 'Professor da EBD', description: 'Só as classes em que dá aula: chamada, conteúdo e anotações',
    permissions: ['Lançar chamadas e conteúdo das aulas', 'Escrever anotações dos próprios alunos'],
  },
  {
    role: 'TENANT_ADMIN', label: 'Administrador da igreja', description: 'Configurações, equipe e acesso completo à própria igreja',
    permissions: ['Gerenciar usuários e convites', 'Configurar a própria igreja', 'Registrar contribuições e despesas',
      'Baixar e estornar pagamentos', 'Fechar e reabrir meses', 'Consultar membros e auditoria'],
  },
];

export function roleLabel(role: string): string {
  if (role === 'TENANT_ADMIN') return 'Administrador';
  return TEAM_ROLES.find((item) => item.role === role)?.label ?? role;
}

/** Permissões efetivas: união das permissões dos perfis, sem repetição */
export function permissionPreview(roles: readonly string[]): string[] {
  const seen = new Set<string>();
  for (const item of TEAM_ROLES) {
    if (!roles.includes(item.role)) continue;
    for (const permission of item.permissions) seen.add(permission);
  }
  return [...seen];
}
