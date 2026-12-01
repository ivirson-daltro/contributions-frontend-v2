import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { ToastService } from '../../../../core/ui/toast.service';
import { Occurrence } from '../../models/payable';
import { PayablesService } from '../../services/payables.service';
import { PaymentFormComponent } from './payment-form.component';

describe('PaymentFormComponent', () => {
  const service = { pay: vi.fn(), removeAttachment: vi.fn() };
  const toast = { warning: vi.fn(), error: vi.fn(), success: vi.fn() };
  const occurrence: Occurrence = { id: 'occurrence', payableId: 'account', description: 'Água', categoryId: 'category',
    category: { id: 'category', description: 'Serviços' }, notes: null, year: 2026, month: 11,
    dueDate: '2026-11-30', amount: '10.00', status: 'OPEN', cancelReason: null, paymentId: null };
  let fixture: ComponentFixture<PaymentFormComponent>;
  let showModal: typeof HTMLDialogElement.prototype.showModal;
  let close: typeof HTMLDialogElement.prototype.close;

  beforeEach(() => {
    vi.clearAllMocks();
    service.pay.mockReset().mockResolvedValue({});
    showModal = HTMLDialogElement.prototype.showModal;
    close = HTMLDialogElement.prototype.close;
    HTMLDialogElement.prototype.showModal = vi.fn();
    HTMLDialogElement.prototype.close = vi.fn();
    TestBed.configureTestingModule({ imports: [PaymentFormComponent], providers: [
      { provide: PayablesService, useValue: service }, { provide: ToastService, useValue: toast },
    ] });
    fixture = TestBed.createComponent(PaymentFormComponent);
    fixture.componentRef.setInput('token', 'token');
    fixture.componentRef.setInput('tenantId', 'tenant');
    fixture.componentRef.setInput('categories', [{ id: 'category', description: 'Serviços', active: true }]);
    fixture.componentRef.setInput('paymentMethods', [{ id: 'cash', description: 'Dinheiro', kind: 'CASH', active: true }]);
    fixture.componentRef.setInput('config', { requirePaymentReceipt: false, attachmentMaxMb: 5, attachmentMaxFiles: 3 });
    fixture.detectChanges();
  });
  afterEach(() => {
    fixture.destroy();
    HTMLDialogElement.prototype.showModal = showModal;
    HTMLDialogElement.prototype.close = close;
  });

  it('blocks payment without a receipt when required by the church', async () => {
    fixture.componentRef.setInput('config', { requirePaymentReceipt: true, attachmentMaxMb: 5, attachmentMaxFiles: 3 });
    fixture.detectChanges();
    fixture.componentInstance.open(occurrence);
    fixture.componentInstance['form'].controls.paidAt.setValue('2026-11-20');
    fixture.componentInstance['form'].controls.paymentMethodId.setValue('cash');
    await fixture.componentInstance['save']();
    expect(service.pay).not.toHaveBeenCalled();
    expect(toast.warning).toHaveBeenCalledWith(expect.stringContaining('comprovante'));
  });
  it('requires a payment method and sends it with the payment', async () => {
    fixture.componentInstance.open(occurrence);
    fixture.componentInstance['form'].controls.paidAt.setValue('2026-11-20');
    await fixture.componentInstance['save']();
    expect(service.pay).not.toHaveBeenCalled();
    expect(toast.warning).toHaveBeenCalledWith(expect.stringContaining('meio de pagamento'));
    fixture.componentInstance['form'].controls.paymentMethodId.setValue('cash');
    await fixture.componentInstance['save']();
    expect(service.pay.mock.calls[0][3]).toEqual(expect.objectContaining({ paymentMethodId: 'cash', categoryId: 'category' }));
  });
  it('reuses the same payment key and body after an uncertain failure', async () => {
    service.pay.mockRejectedValueOnce(new HttpErrorResponse({ status: 0 }));
    fixture.componentInstance.open(occurrence);
    fixture.componentInstance['form'].controls.paidAt.setValue('2026-11-20');
    fixture.componentInstance['form'].controls.paymentMethodId.setValue('cash');
    await fixture.componentInstance['save']();
    expect(fixture.componentInstance['uncertain']()).toBe(true);
    await fixture.componentInstance['save']();
    expect(service.pay).toHaveBeenCalledTimes(2);
    expect(service.pay.mock.calls[0][3]).toEqual(service.pay.mock.calls[1][3]);
    expect(service.pay.mock.calls[0][4]).toBe(service.pay.mock.calls[1][4]);
  });
  it('blocks retry after the occurrence has already been paid', async () => {
    service.pay.mockRejectedValueOnce(new HttpErrorResponse({ status: 409, error: { code: 'ALREADY_PAID' } }));
    fixture.componentInstance.open(occurrence);
    fixture.componentInstance['form'].controls.paidAt.setValue('2026-11-20');
    fixture.componentInstance['form'].controls.paymentMethodId.setValue('cash');
    await fixture.componentInstance['save']();
    await fixture.componentInstance['save']();
    expect(service.pay).toHaveBeenCalledTimes(1);
    expect(fixture.componentInstance['stale']()).toBe(true);
  });
});
