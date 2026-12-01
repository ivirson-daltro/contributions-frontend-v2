import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { environment } from '../../../../../environments/environment';
import { ToastService } from '../../../../core/ui/toast.service';
import { SettingsService } from '../../../settings/services/settings.service';
import { ExpenseDetail, ExpenseList } from '../../models/expense';
import { ExpensesService } from '../../services/expenses.service';
import { ExpensesComponent } from './expenses.component';

describe('ExpensesComponent', () => {
  const manual: ExpenseDetail = {
    id: 'manual', description: 'Água', amount: '315.50', occurredOn: '2026-11-12',
    category: { id: 'category', description: 'Serviços' }, paymentMethod: { id: 'cash', description: 'Dinheiro', kind: 'CASH' },
    notes: null, status: 'ACTIVE', origin: 'MANUAL',
    voidReason: null, attachmentsCount: 0, isMonthClosed: false, version: 3, attachments: [], payment: null, createdBy: null,
  };
  const payable: ExpenseDetail = { ...manual, id: 'payable', description: 'Aluguel', origin: 'PAYABLE', attachmentsCount: 1,
    attachments: [{ id: 'receipt', name: 'recibo.pdf', mimeType: 'application/pdf', sizeBytes: 10 }],
    payment: { id: 'payment', occurrenceId: 'occurrence', payableId: 'payable-id', status: 'ACTIVE',
      paidAt: '2026-11-12', paidAmount: '315.50', dueDate: '2026-11-10', payableDescription: 'Aluguel' } };
  const list: ExpenseList = {
    data: [manual, payable], meta: { page: 1, pageSize: 20, total: 40, totals: { amount: '5000.00', count: 40 } },
  };
  const service = { list: vi.fn(), categories: vi.fn(), paymentMethods: vi.fn(), get: vi.fn(), void: vi.fn(), report: vi.fn(), attachmentBlob: vi.fn(), attachmentDownloadUrl: vi.fn() };
  const settings = { getPreferences: vi.fn() };
  const toast = { warning: vi.fn(), error: vi.fn(), success: vi.fn() };
  let fixture: ComponentFixture<ExpensesComponent>;
  let originalShowModal: typeof HTMLDialogElement.prototype.showModal;
  let originalClose: typeof HTMLDialogElement.prototype.close;

  beforeEach(async () => {
    vi.clearAllMocks();
    service.list.mockReset().mockResolvedValue(list);
    service.categories.mockReset().mockResolvedValue([{ id: 'category', description: 'Serviços', active: true }]);
    service.paymentMethods.mockReset().mockResolvedValue([{ id: 'cash', description: 'Dinheiro', kind: 'CASH', active: true }]);
    service.get.mockReset().mockImplementation((_token, _tenant, id) => Promise.resolve(id === 'payable' ? payable : manual));
    service.attachmentBlob.mockReset().mockRejectedValue(new Error('Prévia indisponível'));
    service.void.mockReset().mockResolvedValue({ ...manual, status: 'VOIDED' });
    settings.getPreferences.mockReset().mockResolvedValue({ attachmentMaxMb: 5, attachmentMaxFiles: 3 });
    originalShowModal = HTMLDialogElement.prototype.showModal;
    originalClose = HTMLDialogElement.prototype.close;
    HTMLDialogElement.prototype.showModal = vi.fn();
    HTMLDialogElement.prototype.close = vi.fn();
    TestBed.configureTestingModule({
      imports: [ExpensesComponent],
      providers: [
        { provide: ExpensesService, useValue: service }, { provide: SettingsService, useValue: settings },
        { provide: ToastService, useValue: toast },
      ],
    });
    fixture = TestBed.createComponent(ExpensesComponent);
    fixture.componentRef.setInput('accessToken', 'token');
    fixture.componentRef.setInput('tenantId', 'tenant');
    fixture.componentRef.setInput('roles', ['TENANT_ADMIN']);
    fixture.detectChanges();
    await fixture.whenStable();
    // Categorias e meios de pagamento carregam em paralelo antes de liberar a edição
    await vi.waitFor(() => expect(fixture.componentInstance['catalogLoading']()).toBe(false));
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture.destroy();
    HTMLDialogElement.prototype.showModal = originalShowModal;
    HTMLDialogElement.prototype.close = originalClose;
  });

  it('applies filters only on submit and keeps them when paging', async () => {
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('.totals')?.textContent).toContain('5.000,00');
    const search = element.querySelector<HTMLInputElement>('[formControlName=q]')!;
    search.value = 'Água';
    search.dispatchEvent(new Event('input'));
    expect(service.list).toHaveBeenCalledTimes(1);
    element.querySelector<HTMLFormElement>('.filters')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await vi.waitFor(() => expect(service.list).toHaveBeenLastCalledWith('token', 'tenant', expect.objectContaining({ q: 'Água', page: 1 })));
    await fixture.componentInstance['loadList'](2);
    expect(service.list).toHaveBeenLastCalledWith('token', 'tenant', expect.objectContaining({ q: 'Água', page: 2 }));
  });

  it('applies and clears the selected period only when requested', async () => {
    const element = fixture.nativeElement as HTMLElement;
    const details = element.querySelector<HTMLDetailsElement>('.date-range')!;
    const inputs = details.querySelectorAll<HTMLInputElement>('input[type="date"]');
    details.open = true;
    inputs[0].value = '2026-11-01';
    inputs[0].dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(details.querySelector('summary')?.textContent).toContain('A partir de 01/11/2026');
    inputs[1].value = '2026-11-30';
    inputs[1].dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(details.querySelector('summary')?.textContent).toContain('01/11/2026 – 30/11/2026');
    expect(service.list).toHaveBeenCalledTimes(1);
    element.querySelector<HTMLFormElement>('.filters')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    expect(service.list).toHaveBeenLastCalledWith('token', 'tenant', expect.objectContaining({
      from: '2026-11-01', to: '2026-11-30', page: 1,
    }));
    expect(details.open).toBe(false);
    element.querySelector<HTMLButtonElement>('.text-button')!.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(details.querySelector('summary')?.textContent).toContain('Todas as datas');
    expect(service.list).toHaveBeenLastCalledWith('token', 'tenant', expect.objectContaining({ from: '', to: '', page: 1 }));
    inputs[1].value = '2026-11-30';
    inputs[1].dispatchEvent(new Event('input'));
    element.querySelector<HTMLFormElement>('.filters')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    expect(service.list).toHaveBeenLastCalledWith('token', 'tenant', expect.objectContaining({ from: '', to: '2026-11-30', page: 1 }));
  });

  it('rejects an inverted period and keeps the picker open', () => {
    const element = fixture.nativeElement as HTMLElement;
    fixture.componentInstance['filters'].patchValue({ from: '2026-12-01', to: '2026-11-30' });
    element.querySelector<HTMLFormElement>('.filters')!.dispatchEvent(new Event('submit'));
    expect(element.querySelector<HTMLDetailsElement>('.date-range')!.open).toBe(true);
    expect(service.list).toHaveBeenCalledTimes(1);
    expect(toast.warning).toHaveBeenCalledWith('Confira a busca e o período informado.');
  });

  it('keeps the period picker inside the viewport when it opens near the left edge', () => {
    const element = fixture.nativeElement as HTMLElement;
    const details = element.querySelector<HTMLDetailsElement>('.date-range')!;
    const popover = element.querySelector<HTMLDivElement>('.date-range-popover')!;
    const viewport = vi.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(800);
    vi.spyOn(details, 'getBoundingClientRect').mockReturnValue(new DOMRect(100, 0, 200, 34));
    vi.spyOn(popover, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 560, 400));
    try {
      details.open = true;
      details.dispatchEvent(new Event('toggle'));
      expect(popover.style.left).toBe('-84px');
      expect(popover.style.right).toBe('auto');
    } finally {
      viewport.mockRestore();
    }
  });

  it('disables editing and cancellation for expenses linked to payments', async () => {
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector<HTMLButtonElement>('[aria-label="Editar Aluguel"]')!.disabled).toBe(true);
    expect(element.querySelector<HTMLButtonElement>('[aria-label="Cancelar Aluguel"]')!.disabled).toBe(true);
    expect(element.querySelector('[aria-label="Ver detalhes de Aluguel"]')).toBeNull();
    expect(element.querySelector('.badge[title]')?.getAttribute('title')).toContain('estorno da baixa');
  });

  it('allows editing but disables cancellation for a closed month while keeping receipts readable', async () => {
    service.list.mockResolvedValue({
      ...list,
      data: [{ ...manual, isMonthClosed: true, attachmentsCount: 1 }],
    });
    await fixture.componentInstance['loadList'](1);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const edit = element.querySelector<HTMLButtonElement>('[aria-label="Editar Água"]')!;
    const cancel = element.querySelector<HTMLButtonElement>('[aria-label="Cancelar Água"]')!;
    expect(edit.disabled).toBe(false);
    expect(cancel.disabled).toBe(true);
    expect(cancel.closest('app-grid-action')?.querySelector('[role="tooltip"]')?.textContent).toContain('Mês fechado');
    expect(element.querySelector<HTMLButtonElement>('[aria-label="Ver comprovantes de Água"]')!.disabled).toBe(false);
    expect(service.get).not.toHaveBeenCalled();
  });

  it('opens the editor with locked fields if the month closes after the list was loaded', async () => {
    service.get.mockResolvedValueOnce({ ...manual, isMonthClosed: true });
    (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('[aria-label="Editar Água"]')!.click();
    await fixture.whenStable();
    fixture.detectChanges();
    const form = (fixture.nativeElement as HTMLElement).querySelector('app-expense-form')!;
    expect(form.querySelector<HTMLInputElement>('[formControlName="occurredOn"]')!.disabled).toBe(true);
    expect(form.querySelector<HTMLInputElement>('app-currency-input input')!.disabled).toBe(true);
    expect(HTMLDialogElement.prototype.showModal).toHaveBeenCalled();
  });

  it('uses the grid action icons and opens the edit form for a manual expense', async () => {
    const element = fixture.nativeElement as HTMLElement;
    const edit = element.querySelector<HTMLButtonElement>('[aria-label="Editar Água"]')!;
    const cancel = element.querySelector<HTMLButtonElement>('[aria-label="Cancelar Água"]')!;
    expect(edit.querySelector('use')?.getAttribute('href')).toBe('icons/edit.svg#edit');
    expect(cancel.querySelector('use')?.getAttribute('href')).toBe('icons/ban.svg#ban');
    edit.click();
    await vi.waitFor(() => expect(service.get).toHaveBeenCalledWith('token', 'tenant', 'manual'));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(element.querySelector('app-expense-form h2')?.textContent).toContain('Editar despesa');
    expect(HTMLDialogElement.prototype.showModal).toHaveBeenCalled();
  });

  it('shows the payment method of each expense and "Não informado" for legacy ones', async () => {
    service.list.mockResolvedValue({ ...list, data: [manual, { ...payable, paymentMethod: null }] });
    fixture.componentInstance['applyFilters']();
    const rows = () => Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('tbody tr'));
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(rows()[1]?.querySelector('td.muted-cell')?.textContent?.trim()).toBe('Não informado');
    });
    expect(rows()[0].textContent).toContain('Dinheiro');
  });

  it('keeps observations and cancellation reasons available in the grid', async () => {
    service.list.mockResolvedValue({
      ...list,
      data: [{ ...manual, notes: 'Conta de novembro', status: 'VOIDED', voidReason: 'Lançamento duplicado' }],
    });
    await fixture.componentInstance['loadList'](1);
    fixture.detectChanges();
    const row = (fixture.nativeElement as HTMLElement).querySelector('tbody tr')!;
    expect(row.textContent).toContain('Conta de novembro');
    expect(row.textContent).toContain('Motivo do cancelamento: Lançamento duplicado');
  });

  it('lets read-only users download receipts without opening a detail page', async () => {
    fixture.componentRef.setInput('roles', ['FISCAL']);
    fixture.detectChanges();
    service.attachmentDownloadUrl.mockResolvedValue(`${environment.supabase.url}/receipt`);
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    try {
      const element = fixture.nativeElement as HTMLElement;
      element.querySelector<HTMLButtonElement>('[aria-label="Ver comprovantes de Aluguel"]')!.click();
      await vi.waitFor(() => expect(service.get).toHaveBeenCalledWith('token', 'tenant', 'payable'));
      await fixture.whenStable();
      fixture.detectChanges();
      expect(element.querySelector('.attachments-dialog')?.textContent).toContain('recibo.pdf');
      expect(element.querySelector('.list-panel')).not.toBeNull();
      element.querySelector<HTMLButtonElement>('.attachments-dialog .attachment button')!.click();
      await vi.waitFor(() => expect(service.attachmentDownloadUrl).toHaveBeenCalledWith('token', 'tenant', 'receipt'));
      await fixture.whenStable();
      expect(click).toHaveBeenCalled();
    } finally {
      click.mockRestore();
    }
  });

  it('cancels a manual expense with its version and a valid reason', async () => {
    const element = fixture.nativeElement as HTMLElement;
    element.querySelector<HTMLButtonElement>('[aria-label="Cancelar Água"]')!.click();
    fixture.detectChanges();
    const reason = element.querySelector<HTMLTextAreaElement>('.void-label textarea')!;
    reason.value = 'Duplicada';
    reason.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    element.querySelector<HTMLButtonElement>('app-custom-confirm .confirm')!.click();
    await vi.waitFor(() => expect(service.void).toHaveBeenCalledWith('token', 'tenant', 'manual', 'Duplicada', 3));
    expect(toast.success).toHaveBeenCalledWith('Despesa cancelada.');
  });

  it('prevents retrying a stale cancellation until the list is refreshed', async () => {
    service.void.mockRejectedValueOnce(new HttpErrorResponse({ status: 409, error: { code: 'VERSION_MISMATCH' } }));
    const component = fixture.componentInstance;
    component['openVoid'](manual);
    component['voidReason'].setValue('Duplicada');
    await component['confirmVoid']();
    expect(component['voidStale']()).toBe(true);
    expect(toast.error).toHaveBeenCalledWith(expect.stringContaining('outra pessoa'));
    await component['confirmVoid']();
    expect(service.void).toHaveBeenCalledTimes(1);
  });

  it('requires a list refresh when the month closes before cancellation', async () => {
    service.void.mockRejectedValueOnce(new HttpErrorResponse({ status: 409, error: { code: 'MONTH_CLOSED' } }));
    const component = fixture.componentInstance;
    component['openVoid'](manual);
    component['voidReason'].setValue('Duplicada');
    await component['confirmVoid']();
    expect(component['voidStale']()).toBe(true);
    await component['confirmVoid']();
    expect(service.void).toHaveBeenCalledTimes(1);
    component['onVoidClosed']();
    await fixture.whenStable();
    expect(service.list).toHaveBeenCalledTimes(2);
  });

  it('shows read-only actions for the fiscal role', async () => {
    fixture.componentRef.setInput('roles', ['FISCAL']);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('.actions-bar')).toBeNull();
    expect(element.querySelector('[aria-label="Editar Água"]')).toBeNull();
    expect(element.querySelector('[aria-label="Ver comprovantes de Aluguel"]')).not.toBeNull();
  });
});
