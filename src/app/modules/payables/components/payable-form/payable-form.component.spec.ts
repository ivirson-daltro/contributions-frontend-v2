import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { ToastService } from '../../../../core/ui/toast.service';
import { Payable } from '../../models/payable';
import { PayablesService } from '../../services/payables.service';
import { PayableFormComponent } from './payable-form.component';

describe('PayableFormComponent', () => {
  const service = { create: vi.fn(), update: vi.fn(), removeAttachment: vi.fn() };
  const toast = { warning: vi.fn(), error: vi.fn(), success: vi.fn() };
  const payable: Payable = { id: 'id', description: 'Água', type: 'ONCE', categoryId: 'category',
    category: { id: 'category', description: 'Serviços' }, amount: '10.00', dueDay: null,
    dueDate: '2026-12-10', startDate: '2026-11-01', endDate: null, notes: 'Nota',
    active: true, version: 3, attachments: [{ id: 'existing', name: 'contrato.pdf', mimeType: 'application/pdf', sizeBytes: 10 }] };
  let fixture: ComponentFixture<PayableFormComponent>;
  let showModal: typeof HTMLDialogElement.prototype.showModal;
  let close: typeof HTMLDialogElement.prototype.close;
  beforeEach(() => {
    vi.clearAllMocks();
    service.create.mockReset().mockResolvedValue({});
    service.update.mockReset().mockResolvedValue({});
    showModal = HTMLDialogElement.prototype.showModal;
    close = HTMLDialogElement.prototype.close;
    HTMLDialogElement.prototype.showModal = vi.fn();
    HTMLDialogElement.prototype.close = vi.fn();
    TestBed.configureTestingModule({ imports: [PayableFormComponent], providers: [
      { provide: PayablesService, useValue: service }, { provide: ToastService, useValue: toast },
    ] });
    fixture = TestBed.createComponent(PayableFormComponent);
    fixture.componentRef.setInput('token', 'token');
    fixture.componentRef.setInput('tenantId', 'tenant');
    fixture.componentRef.setInput('categories', [{ id: 'category', description: 'Serviços', active: true }]);
    fixture.componentRef.setInput('config', { requirePaymentReceipt: true, attachmentMaxMb: 5, attachmentMaxFiles: 3 });
    fixture.detectChanges();
  });
  afterEach(() => {
    fixture.destroy();
    HTMLDialogElement.prototype.showModal = showModal;
    HTMLDialogElement.prototype.close = close;
  });

  it('updates the full account, clears optional values and excludes existing attachments', async () => {
    fixture.componentInstance.open(payable);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[formControlName=type]').disabled).toBe(true);
    fixture.componentInstance['form'].patchValue({ amount: '', notes: '' });
    await fixture.componentInstance['save']();
    expect(service.update).toHaveBeenCalledWith('token', 'tenant', 'id', {
      version: 3, description: 'Água', categoryId: 'category', type: 'ONCE',
      amount: null, startDate: '2026-11-01', dueDate: '2026-12-10', notes: null, attachmentIds: [],
    });
  });

  it('reuses the create key and body after an uncertain failure', async () => {
    service.create.mockRejectedValueOnce(new HttpErrorResponse({ status: 0 }));
    fixture.componentInstance.open();
    fixture.componentInstance['form'].patchValue({ description: 'Aluguel', categoryId: 'category',
      startDate: '2026-11-01', dueDay: 31 });
    await fixture.componentInstance['save']();
    await fixture.componentInstance['save']();
    expect(service.create).toHaveBeenCalledTimes(2);
    expect(service.create.mock.calls[0][2]).toEqual(service.create.mock.calls[1][2]);
    expect(service.create.mock.calls[0][3]).toBe(service.create.mock.calls[1][3]);
  });
});
