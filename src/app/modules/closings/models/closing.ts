export interface Period {
  year: number;
  month: number;
}

export type OpeningSource = 'MANUAL' | 'CARRIED_OVER' | 'ADJUSTED';
export type CloseBlocker = 'MONTH_ALREADY_CLOSED' | 'MONTH_IN_FUTURE' | 'OPENING_UNDEFINED' | 'PREVIOUS_MONTH_OPEN';

export interface ClosingHistoryEntry {
  at: string;
  action: 'OPENING_SET' | 'OPENING_ADJUSTED' | 'OPENING_CARRIED_OVER' | 'MONTH_CLOSED' | 'MONTH_REOPENED' | string;
  period: string;
  actor: string | null;
  source: 'APP' | 'V1' | 'SYSTEM';
  reason: string | null;
  after: Record<string, unknown> | null;
}

export interface CashOnHandWeek {
  /** Primeiro dia da semana dentro do mês (YYYY-MM-DD) */
  start: string;
  end: string;
  /** Dinheiro contado no fim da semana (null = não conferida) */
  amount: string | null;
  /** Saldo em mãos calculado no último dia da semana (null em semana futura ou mês antigo) */
  expected: string | null;
  /** Contado − calculado */
  difference: string | null;
  notes: string | null;
  updatedAt: string | null;
  updatedBy: string | null;
  isFuture: boolean;
}

export type CashTransferDirection = 'DEPOSIT' | 'WITHDRAWAL';

/** Depósito: dinheiro em mãos → banco. Saque: banco → dinheiro em mãos. Não é entrada nem saída. */
export interface CashTransfer {
  id: string;
  direction: CashTransferDirection;
  amount: string;
  occurredOn: string;
  notes: string | null;
  updatedAt: string;
  updatedBy: string | null;
}

export interface CashTransferFields {
  direction: CashTransferDirection;
  occurredOn: string;
  amount: string;
  notes: string | null;
}

export interface MonthlyClosing {
  period: Period;
  status: 'OPEN' | 'CLOSED';
  today: string;
  isCurrentMonth: boolean;
  isFutureMonth: boolean;
  opening: {
    amount: string | null;
    /** Parte da abertura que estava em mãos */
    cash: string;
    source: OpeningSource | null;
    adjustmentReason: string | null;
    inheritedFrom: Period | null;
  };
  totals: {
    income: string;
    incomeCount: number;
    expense: string;
    expenseCount: number;
    balance: string;
    /** Saldo em mãos calculado (parte do acumulado) */
    cashOnHand: string;
    /** Abertura + entradas − saídas */
    accumulated: string | null;
    /** Acumulado − em mãos */
    bank: string | null;
  };
  incomeByCategory: { category: string; amount: string }[];
  cashOnHand: {
    /** Mês fechado antes do cálculo automático: só o total informado */
    legacy: boolean;
    opening: string;
    cashIn: string;
    cashOut: string;
    deposits: string;
    withdrawals: string;
    total: string;
    informedWeeks: number;
    weeks: CashOnHandWeek[];
  };
  cashTransfers: {
    deposits: string;
    withdrawals: string;
    items: CashTransfer[];
  };
  closed: { at: string; by: string | null } | null;
  reopened: { at: string; reason: string | null } | null;
  checks: {
    firstPeriod: boolean;
    previousMonth: Period & { closed: boolean; required: boolean };
    openingDefined: boolean;
    overduePayables: number;
  };
  laterClosedMonths: Period[];
  cascadeReopenEnabled: boolean;
  canClose: boolean;
  closeBlockers: CloseBlocker[];
  history: ClosingHistoryEntry[];
}
