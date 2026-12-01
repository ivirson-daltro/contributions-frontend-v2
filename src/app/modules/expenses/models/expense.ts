export type ExpenseStatus = 'ACTIVE' | 'VOIDED';
export type ExpenseOrigin = 'MANUAL' | 'PAYABLE';
export type ExpenseSort = 'date' | 'amount' | 'description' | 'category';

export interface Expense {
  id: string;
  description: string | null;
  amount: string;
  occurredOn: string;
  category: { id: string; description: string } | null;
  /** Null em despesas antigas, lançadas antes do campo existir ("não informado"). */
  paymentMethod: { id: string; description: string; kind: string } | null;
  notes: string | null;
  status: ExpenseStatus;
  origin: ExpenseOrigin;
  voidReason: string | null;
  attachmentsCount: number;
  isMonthClosed: boolean;
  version: number;
}

export interface ExpenseAttachment {
  id: string;
  name: string;
  mimeType: string | null;
  sizeBytes: number | null;
}

export interface ExpenseDetail extends Expense {
  attachments: ExpenseAttachment[];
  payment: {
    id: string;
    occurrenceId: string;
    payableId: string;
    status: string;
    paidAt: string;
    paidAmount: string;
    dueDate: string | null;
    payableDescription: string | null;
  } | null;
  createdBy: { id: string; name: string | null } | null;
}

export interface ExpenseQuery {
  q?: string;
  categoryId?: string;
  origin?: ExpenseOrigin | '';
  from?: string;
  to?: string;
  status?: ExpenseStatus | 'ALL';
  page: number;
  pageSize: number;
  sort?: ExpenseSort;
  order?: 'asc' | 'desc';
}

export interface ExpenseList {
  data: Expense[];
  meta: { page: number; pageSize: number; total: number; totals: { amount: string; count: number } };
}

export interface ExpensePaymentMethod {
  id: string;
  description: string;
  kind: string;
  active: boolean;
}

export interface ExpenseCategory {
  id: string;
  description: string;
  active: boolean;
}

export interface ExpenseFields {
  description: string;
  amount: string;
  occurredOn: string;
  categoryId: string;
  paymentMethodId: string;
  notes: string | null;
}

export interface CreateExpense extends ExpenseFields {
  attachmentIds: string[];
}

export type UpdateExpense = Partial<CreateExpense> & { version: number };

export interface UploadReservation {
  attachmentId: string;
  uploadUrl: string;
  uploadToken: string;
  path: string;
  expiresIn: number;
}
