import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { ToastService } from '../../../../core/ui/toast.service';
import { ExpenseDetail } from '../../models/expense';
import { ExpensesService } from '../../services/expenses.service';
import { ExpenseFormComponent } from './expense-form.component';

describe('ExpenseFormComponent', () => {
  const service = { create: vi.fn(), update: vi.fn(), reserveUpload: vi.fn(), upload: vi.fn(), removeAttachment: vi.fn() };
  const toast = { warning: vi.fn(), error: vi.fn(), success: vi.fn() };
  let fixture: ComponentFixture<ExpenseFormComponent>;
  let component: ExpenseFormComponent;
  const detail: ExpenseDetail = {
    id: 'expense', description: 'Água', amount: '315.50', occurredOn: '2026-11-12',
    category: { id: 'category', description: 'Serviços' }, paymentMethod: { id: 'cash', description: 'Dinheiro', kind: 'CASH' },
    notes: null, status: 'ACTIVE', origin: 'MANUAL',
    voidReason: null, attachmentsCount: 1, isMonthClosed: false, version: 3,
    attachments: [{ id: 'existing', name: 'antigo.pdf', mimeType: 'application/pdf', sizeBytes: 10 }],
    payment: null, createdBy: null,
  };
  let showModal: typeof HTMLDialogElement.prototype.showModal;
  let close: typeof HTMLDialogElement.prototype.close;

  function fileEvent(input: HTMLInputElement): Event {
    const event = new Event('change');
    Object.defineProperty(event, 'target', { value: input });
    return event;
  }

  beforeEach(() => {
    vi.clearAllMocks();
    showModal = HTMLDialogElement.prototype.showModal;
    close = HTMLDialogElement.prototype.close;
    HTMLDialogElement.prototype.showModal = vi.fn();
    HTMLDialogElement.prototype.close = vi.fn();
    service.create.mockReset().mockResolvedValue(detail);
    service.update.mockReset().mockResolvedValue(detail);
    service.reserveUpload.mockReset().mockResolvedValue({ attachmentId: 'pending', uploadUrl: 'signed', uploadToken: 'token', path: 'path', expiresIn: 10 });
    service.upload.mockReset().mockResolvedValue(undefined);
    service.removeAttachment.mockReset().mockResolvedValue(undefined);
    TestBed.configureTestingModule({
      imports: [ExpenseFormComponent],
      providers: [{ provide: ExpensesService, useValue: service }, { provide: ToastService, useValue: toast }],
    });
    fixture = TestBed.createComponent(ExpenseFormComponent);
    fixture.componentRef.setInput('accessToken', 'token');
    fixture.componentRef.setInput('tenantId', 'tenant');
    fixture.componentRef.setInput('categories', [{ id: 'category', description: 'Serviços', active: true }]);
    fixture.componentRef.setInput('paymentMethods', [
      { id: 'cash', description: 'Dinheiro', kind: 'CASH', active: true },
      { id: 'old-check', description: 'Cheque', kind: 'CHECK', active: false },
    ]);
    fixture.componentRef.setInput('limits', { maxMb: 1, maxFiles: 2 });
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture.destroy();
    HTMLDialogElement.prototype.showModal = showModal;
    HTMLDialogElement.prototype.close = close;
  });

  it('requires an active payment method and sends it when creating an expense', async () => {
    component.open();
    const form = component['form'];
    form.setValue({ description: 'Água', amount: '315.50', occurredOn: '2026-11-12', categoryId: 'category', paymentMethodId: '', notes: '' });
    await component['save']();
    expect(service.create).not.toHaveBeenCalled();
    form.controls.paymentMethodId.setValue('old-check');
    await component['save']();
    expect(service.create).not.toHaveBeenCalled();
    expect(toast.warning).toHaveBeenLastCalledWith('Selecione um meio de pagamento ativo.');
    form.controls.paymentMethodId.setValue('cash');
    await component['save']();
    expect(service.create).toHaveBeenCalledWith('token', 'tenant', expect.objectContaining({ paymentMethodId: 'cash' }), expect.any(String));
    fixture.detectChanges();
    const options = Array.from(fixture.nativeElement.querySelectorAll('[formControlName="paymentMethodId"] option'))
      .map((option) => (option as HTMLOptionElement).textContent?.trim());
    expect(options).toEqual(['Selecione', 'Dinheiro']);
  });

  it('asks legacy open-month expenses for a payment method and locks it in closed months', async () => {
    component.open({ ...detail, paymentMethod: null });
    await component['save']();
    expect(service.update).not.toHaveBeenCalled();
    component['form'].controls.paymentMethodId.setValue('cash');
    await component['save']();
    expect(service.update).toHaveBeenCalledWith('token', 'tenant', 'expense', { version: 3, paymentMethodId: 'cash' });

    component.open({ ...detail, paymentMethod: null, isMonthClosed: true });
    fixture.detectChanges();
    const select = fixture.nativeElement.querySelector('[formControlName="paymentMethodId"]') as HTMLSelectElement;
    expect(select.disabled).toBe(true);
    expect(select.options[select.selectedIndex].textContent?.trim()).toBe('Não informado');
  });

  it('reuses the same key and payload after an ambiguous create failure', async () => {
    service.create.mockRejectedValueOnce(new HttpErrorResponse({ status: 0 }));
    component.open();
    component['form'].setValue({ description: 'Água', amount: '315.50', occurredOn: '2026-11-12', categoryId: 'category', paymentMethodId: 'cash', notes: '' });
    await component['save']();
    expect(component['uncertain']()).toBe(true);
    await component['save']();
    expect(service.create).toHaveBeenCalledTimes(2);
    expect(service.create.mock.calls[0][3]).toBe(service.create.mock.calls[1][3]);
    expect(service.create.mock.calls[0][2]).toEqual(service.create.mock.calls[1][2]);
  });

  it('sends only changed fields, the version and new upload IDs on edit', async () => {
    component.open(detail);
    const input = fixture.nativeElement.querySelector('input[type=file]') as HTMLInputElement;
    const file = new File(['pdf'], 'novo.pdf', { type: 'application/pdf' });
    Object.defineProperty(input, 'files', { configurable: true, value: [file] });
    await component['addFiles'](fileEvent(input));
    component['form'].controls.notes.setValue('Atualizada');
    await component['save']();
    expect(service.reserveUpload).toHaveBeenCalledWith('token', 'tenant', file, 'application/pdf');
    expect(service.upload).toHaveBeenCalled();
    expect(service.update).toHaveBeenCalledWith('token', 'tenant', 'expense', {
      version: 3, notes: 'Atualizada', attachmentIds: ['pending'],
    });
    expect(service.removeAttachment).not.toHaveBeenCalled();
  });

  it('locks date, amount and category for a closed month and sends only editable changes', async () => {
    component.open({ ...detail, isMonthClosed: true });
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector<HTMLInputElement>('[formControlName="occurredOn"]')!.disabled).toBe(true);
    expect(element.querySelector<HTMLInputElement>('app-currency-input input')!.disabled).toBe(true);
    expect(element.querySelector<HTMLSelectElement>('[formControlName="categoryId"]')!.disabled).toBe(true);
    expect(element.querySelector<HTMLInputElement>('[formControlName="description"]')!.disabled).toBe(false);
    component['form'].controls.categoryId.setValue('another-category');
    component['form'].controls.notes.setValue('Atualizada');
    await component['save']();
    expect(service.update).toHaveBeenCalledWith('token', 'tenant', 'expense', { version: 3, notes: 'Atualizada' });
  });

  it('allows editing other fields when the locked category is inactive', async () => {
    component.open({ ...detail, isMonthClosed: true, category: { id: 'inactive', description: 'Inativa' } });
    component['form'].controls.notes.setValue('Atualizada');
    await component['save']();
    expect(service.update).toHaveBeenCalledWith('token', 'tenant', 'expense', { version: 3, notes: 'Atualizada' });
  });

  it('unlocks date, amount and category when reopening for an open month or a new expense', () => {
    component.open({ ...detail, isMonthClosed: true });
    component.open(detail);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector<HTMLInputElement>('[formControlName="occurredOn"]')!.disabled).toBe(false);
    expect(element.querySelector<HTMLInputElement>('app-currency-input input')!.disabled).toBe(false);
    expect(element.querySelector<HTMLSelectElement>('[formControlName="categoryId"]')!.disabled).toBe(false);
    component.open({ ...detail, isMonthClosed: true });
    component.open();
    fixture.detectChanges();
    expect(element.querySelector<HTMLInputElement>('[formControlName="occurredOn"]')!.disabled).toBe(false);
    expect(element.querySelector<HTMLInputElement>('app-currency-input input')!.disabled).toBe(false);
    expect(element.querySelector<HTMLSelectElement>('[formControlName="categoryId"]')!.disabled).toBe(false);
  });

  it('refreshes the list on a closed-month conflict without blocking correction of the date', async () => {
    service.update.mockRejectedValueOnce(new HttpErrorResponse({ status: 409, error: { code: 'MONTH_CLOSED' } }));
    const refresh = vi.fn();
    component.refreshRequested.subscribe(refresh);
    component.open(detail);
    component['form'].controls.occurredOn.setValue('2026-10-12');
    await component['save']();
    expect(refresh).toHaveBeenCalledOnce();
    expect(component['stale']()).toBe(false);
    expect(toast.error).toHaveBeenCalledWith('O mês está fechado e não permite alterações.');
  });

  it('does not remove possibly confirmed attachments after an ambiguous update failure', async () => {
    service.update.mockRejectedValueOnce(new HttpErrorResponse({ status: 0 }));
    component.open(detail);
    const input = fixture.nativeElement.querySelector('input[type=file]') as HTMLInputElement;
    Object.defineProperty(input, 'files', { configurable: true, value: [new File(['pdf'], 'novo.pdf', { type: 'application/pdf' })] });
    await component['addFiles'](fileEvent(input));
    await component['save']();
    fixture.destroy();
    expect(service.removeAttachment).not.toHaveBeenCalled();
  });

  it('cancels uploaded files when an unsubmitted form is closed', async () => {
    component.open();
    const input = fixture.nativeElement.querySelector('input[type=file]') as HTMLInputElement;
    Object.defineProperty(input, 'files', { configurable: true, value: [new File(['pdf'], 'novo.pdf', { type: 'application/pdf' })] });
    await component['addFiles'](fileEvent(input));
    await component['close']();
    expect(service.removeAttachment).toHaveBeenCalledWith('token', 'tenant', 'pending');
    expect(component['pendingFiles']()).toEqual([]);
  });

  it('does not clean up an upload after an ambiguous update followed by a version mismatch', async () => {
    service.update.mockRejectedValueOnce(new HttpErrorResponse({ status: 0 }))
      .mockRejectedValueOnce(new HttpErrorResponse({ status: 409, error: { code: 'VERSION_MISMATCH' } }));
    component.open(detail);
    const input = fixture.nativeElement.querySelector('input[type=file]') as HTMLInputElement;
    Object.defineProperty(input, 'files', { configurable: true, value: [new File(['pdf'], 'novo.pdf', { type: 'application/pdf' })] });
    await component['addFiles'](fileEvent(input));
    await component['save']();
    await component['save']();
    fixture.destroy();
    expect(service.removeAttachment).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith(expect.stringContaining('outra pessoa'));
  });

  it('rejects files that exceed configured limits before reserving an upload', async () => {
    component.open();
    const input = fixture.nativeElement.querySelector('input[type=file]') as HTMLInputElement;
    Object.defineProperty(input, 'files', { configurable: true, value: [
      new File(['1'], 'a.pdf', { type: 'application/pdf' }),
      new File(['2'], 'b.pdf', { type: 'application/pdf' }),
      new File(['3'], 'c.pdf', { type: 'application/pdf' }),
    ] });
    await component['addFiles'](fileEvent(input));
    expect(service.reserveUpload).not.toHaveBeenCalled();
    expect(toast.warning).toHaveBeenCalled();
  });
});
