import { ExpenseAttachment, ExpenseCategory, ExpensePaymentMethod, UploadReservation } from '../../expenses/models/expense';

export type { ExpenseAttachment, ExpenseCategory, ExpensePaymentMethod, UploadReservation };
export type PayableType = 'MONTHLY' | 'ONCE';
export type OccurrenceStatus = 'OPEN' | 'PAID' | 'CANCELED';
export type PaymentStatus = 'ACTIVE' | 'REVERSED';

export interface Payable {
  id: string;
  description: string;
  type: PayableType;
  categoryId: string | null;
  category: { id: string; description: string } | null;
  amount: string | null;
  dueDay: number | null;
  dueDate: string | null;
  startDate: string;
  endDate: string | null;
  notes: string | null;
  active: boolean;
  version: number;
  attachments: ExpenseAttachment[];
}

export interface PayableFields {
  description: string;
  categoryId: string;
  amount: string | null;
  type: PayableType;
  startDate: string;
  dueDay?: number;
  dueDate?: string;
  endDate?: string | null;
  notes: string | null;
  attachmentIds: string[];
}

export interface Occurrence {
  id: string;
  payableId: string;
  description: string | null;
  categoryId: string | null;
  category: { id: string; description: string } | null;
  notes: string | null;
  year: number;
  month: number;
  dueDate: string;
  amount: string | null;
  status: OccurrenceStatus;
  cancelReason: string | null;
  paymentId: string | null;
}

export interface Payment {
  id: string;
  occurrenceId: string;
  payableId: string;
  expenseId: string;
  paidAt: string;
  amount: string;
  categoryId: string | null;
  /** Null em pagamentos antigos ("não informado"). */
  paymentMethod: { id: string; description: string; kind: string } | null;
  notes: string | null;
  status: PaymentStatus;
  reversedAt: string | null;
  reverseReason: string | null;
  isMonthClosed: boolean;
  attachments: ExpenseAttachment[];
}

export interface OccurrenceDetail extends Occurrence { payments: Payment[] }
export interface PaymentFields {
  paidAt: string;
  amount: string;
  categoryId: string;
  paymentMethodId: string;
  notes: string | null;
  attachmentIds: string[];
}
export interface PayableConfig {
  requirePaymentReceipt: boolean;
  attachmentMaxMb: number;
  attachmentMaxFiles: number;
}
export interface Page<T, Totals = undefined> {
  data: T[];
  meta: { page: number; pageSize: number; total: number; totals: Totals };
}
export interface OccurrenceTotals { openCount: number; openAmount: string; overdueCount: number }
export interface PaymentTotals { activeAmount: string }
export interface DuePreview { year: number; month: number; dueDate: string }
