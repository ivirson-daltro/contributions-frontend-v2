import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { ToastService } from '../../../../core/ui/toast.service';
import { ExpensesService } from '../../../expenses/services/expenses.service';
import { Occurrence, Payment } from '../../models/payable';
import { PayablesService } from '../../services/payables.service';
import { PayablesComponent } from './payables.component';

describe('PayablesComponent', () => {
  const payment: Payment = { id: 'payment', occurrenceId: 'occurrence', payableId: 'account', expenseId: 'expense',
    paidAt: '2026-11-01', amount: '10.00', categoryId: 'category', paymentMethod: null, notes: null, status: 'ACTIVE',
    reversedAt: null, reverseReason: null, isMonthClosed: false, attachments: [] };
  const service = { config: vi.fn(), occurrences: vi.fn(), payments: vi.fn(), reverse: vi.fn(), list: vi.fn(),
    attachmentBlob: vi.fn(), attachmentDownloadUrl: vi.fn() };
  const expenses = { categories: vi.fn(), paymentMethods: vi.fn() };
  const toast = { warning: vi.fn(), error: vi.fn(), success: vi.fn() };
  let fixture: ComponentFixture<PayablesComponent>;
  let showModal: typeof HTMLDialogElement.prototype.showModal;
  let close: typeof HTMLDialogElement.prototype.close;
  beforeEach(async () => {
    vi.clearAllMocks();
    service.config.mockResolvedValue({ requirePaymentReceipt: true, attachmentMaxMb: 5, attachmentMaxFiles: 3 });
    service.occurrences.mockResolvedValue({ data: [], meta: { page: 1, pageSize: 20, total: 0, totals: { openCount: 0, openAmount: '0', overdueCount: 0 } } });
    service.payments.mockReset().mockResolvedValue({ data: [payment, { ...payment, id: 'closed', isMonthClosed: true },
      { ...payment, id: 'reversed', status: 'REVERSED' }], meta: { page: 1, pageSize: 20, total: 3, totals: { activeAmount: '10.00' } } });
    service.reverse.mockReset();
    service.attachmentBlob.mockReset().mockRejectedValue(new Error('Prévia indisponível'));
    expenses.categories.mockResolvedValue([{ id: 'category', description: 'Serviços', active: true }]);
    expenses.paymentMethods.mockResolvedValue([{ id: 'cash', description: 'Dinheiro', kind: 'CASH', active: true }]);
    showModal = HTMLDialogElement.prototype.showModal;
    close = HTMLDialogElement.prototype.close;
    HTMLDialogElement.prototype.showModal = vi.fn();
    HTMLDialogElement.prototype.close = vi.fn();
    TestBed.configureTestingModule({ imports: [PayablesComponent], providers: [
      { provide: PayablesService, useValue: service }, { provide: ExpensesService, useValue: expenses }, { provide: ToastService, useValue: toast },
    ] });
    fixture = TestBed.createComponent(PayablesComponent);
    fixture.componentRef.setInput('token', 'token');
    fixture.componentRef.setInput('tenantId', 'tenant');
    fixture.componentRef.setInput('roles', ['TENANT_ADMIN']);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.componentInstance['setTab']('payments');
    await fixture.whenStable();
    fixture.detectChanges();
  });
  afterEach(() => {
    fixture.destroy();
    HTMLDialogElement.prototype.showModal = showModal;
    HTMLDialogElement.prototype.close = close;
  });

  it('blocks reversal for closed months and reversed payments', () => {
    const buttons = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('tbody tr app-grid-action button'))
      .filter((button) => button.getAttribute('aria-label') === 'Estornar');
    expect(buttons.map((button) => button.disabled)).toEqual([false, true, true]);
    fixture.componentInstance['askReverse']({ ...payment, isMonthClosed: true });
    expect(HTMLDialogElement.prototype.showModal).not.toHaveBeenCalled();
  });
  it('shows overdue, due today and upcoming badges based on the due date', async () => {
    const toDateString = (date: Date): string => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(today.getDate() - 1);
    const tomorrow = new Date(today);
    tomorrow.setDate(today.getDate() + 1);
    const createOccurrence = (id: string, dueDate: string, status: Occurrence['status'] = 'OPEN'): Occurrence => ({
      id, payableId: 'account', description: 'Conta', categoryId: 'category', category: null, notes: null,
      year: today.getFullYear(), month: today.getMonth() + 1, dueDate, amount: '10.00', status, cancelReason: null, paymentId: null,
    });
    service.occurrences.mockResolvedValueOnce({
      data: [createOccurrence('late', toDateString(yesterday)), createOccurrence('today', toDateString(today)),
        createOccurrence('future', toDateString(tomorrow)), createOccurrence('paid', toDateString(yesterday), 'PAID')],
      meta: { page: 1, pageSize: 20, total: 4, totals: { openCount: 3, openAmount: '30.00', overdueCount: 1 } },
    });
    fixture.componentInstance['setTab']('occurrences');
    await fixture.whenStable();
    fixture.detectChanges();
    const badges = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('.occurrence-status'));
    expect(badges.map((badge) => badge.textContent?.trim())).toEqual(['Vencida', 'Vence hoje', 'Em aberto', 'Paga']);
    expect(badges.map((badge) => badge.classList.contains('overdue') || badge.classList.contains('due-today') || badge.classList.contains('upcoming')))
      .toEqual([true, true, true, false]);
  });
  it('prevents retry and refreshes after a closed-month conflict', async () => {
    service.reverse.mockRejectedValueOnce(new HttpErrorResponse({ status: 409, error: { code: 'MONTH_CLOSED' } }));
    fixture.componentInstance['askReverse'](payment);
    fixture.componentInstance['reason'].setValue('Pagamento duplicado');
    await fixture.componentInstance['confirmAction']();
    await fixture.componentInstance['confirmAction']();
    expect(service.reverse).toHaveBeenCalledTimes(1);
    expect(toast.error).toHaveBeenCalledWith(expect.stringContaining('mês está fechado'));
    fixture.componentInstance['onConfirmClosed']();
    await fixture.whenStable();
    expect(service.payments).toHaveBeenCalledTimes(2);
  });
  it('opens the receipt preview using the payable attachment endpoint', async () => {
    const receipt = { id: 'receipt', name: 'recibo.pdf', mimeType: 'application/pdf', sizeBytes: 10 };
    service.payments.mockResolvedValueOnce({ data: [{ ...payment, attachments: [receipt] }],
      meta: { page: 1, pageSize: 20, total: 1, totals: { activeAmount: '10.00' } } });
    await fixture.componentInstance['load'](1);
    fixture.detectChanges();
    (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('tbody .text-button')!.click();
    await fixture.whenStable();
    expect(service.attachmentBlob).toHaveBeenCalledWith('token', 'tenant', 'receipt', expect.any(AbortSignal));
    expect(HTMLDialogElement.prototype.showModal).toHaveBeenCalled();
  });
  it('hides write actions for read-only roles', () => {
    fixture.componentRef.setInput('roles', ['FISCAL']);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    expect(Array.from(element.querySelectorAll('tbody button')).some((button) => button.getAttribute('aria-label') === 'Estornar')).toBe(false);
    expect(element.querySelector('.heading button')).toBeNull();
  });
});
