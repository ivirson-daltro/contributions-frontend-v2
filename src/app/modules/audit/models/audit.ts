export type AuditSource = 'APP' | 'V1' | 'SYSTEM';

export interface AuditEntry {
  id: string;
  at: string;
  action: string;
  entity: string;
  entityId: string | null;
  record: string;
  actor: string;
  actorUserId: string | null;
  source: AuditSource;
  reason: string | null;
}

export interface AuditSnapshot {
  /** Registro imediatamente antes da operação (null: ainda não existia) */
  before: Record<string, unknown> | null;
  /** Registro logo após a operação (null: excluído) */
  after: Record<string, unknown> | null;
  /** Completado com operações anteriores do mesmo registro */
  reconstructed: boolean;
}

export interface AuditDetail extends AuditEntry {
  requestId: string | null;
  /** Dados exatamente como gravados nesta operação */
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  snapshot: AuditSnapshot;
  /** Operações sobre o mesmo registro, mais recente primeiro */
  history: AuditEntry[];
}

export interface SnapshotRow {
  key: string;
  label: string;
  before: string;
  after: string;
  changed: boolean;
}

export interface AuditPage {
  items: AuditEntry[];
  nextCursor: string | null;
}

export interface AuditFilterOptions {
  actors: { id: string; name: string }[];
  entities: string[];
  actions: string[];
  hasSystem: boolean;
  hasV1: boolean;
}

export interface AuditQuery {
  from?: string;
  to?: string;
  actor?: string;
  entity?: string;
  action?: string;
  q?: string;
  cursor?: string;
}

export interface FieldChange {
  key: string;
  label: string;
  before: string;
  after: string;
}
