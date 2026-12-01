import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { ToastService } from '../../../../core/ui/toast.service';
import { MonthlyClosing } from '../../models/closing';
import { ClosingsService } from '../../services/closings.service';
import { MonthlyClosingComponent, shiftPeriod } from './monthly-closing.component';

function closing(overrides: Partial<MonthlyClosing> = {}): MonthlyClosing {
  return {
    period: { year: 2026, month: 11 }, status: 'OPEN', today: '2026-11-12', isCurrentMonth: true, isFutureMonth: false,
    opening: { amount: '42350.00', cash: '0.00', source: 'CARRIED_OVER', adjustmentReason: null, inheritedFrom: { year: 2026, month: 10 } },
    totals: { income: '28450.00', incomeCount: 120, expense: '18320.00', expenseCount: 30, balance: '10130.00', cashOnHand: '300.00', accumulated: '52480.00', bank: '52180.00' },
    incomeByCategory: [{ category: 'TITHE', amount: '21800.00' }, { category: 'OFFERING', amount: '8500.00' }],
    cashOnHand: { legacy: false, opening: '0.00', cashIn: '300.00', cashOut: '0.00', deposits: '0.00', withdrawals: '0.00', total: '300.00', informedWeeks: 0, weeks: [
      { start: '2026-11-01', end: '2026-11-01', amount: null, expected: '300.00', difference: null, notes: null, updatedAt: null, updatedBy: null, isFuture: false },
      { start: '2026-11-02', end: '2026-11-08', amount: null, expected: '300.00', difference: null, notes: null, updatedAt: null, updatedBy: null, isFuture: false },
      { start: '2026-11-16', end: '2026-11-22', amount: null, expected: null, difference: null, notes: null, updatedAt: null, updatedBy: null, isFuture: true },
    ] },
    cashTransfers: { deposits: '0.00', withdrawals: '0.00', items: [] },
    closed: null, reopened: null,
    checks: { firstPeriod: false, previousMonth: { year: 2026, month: 10, closed: true, required: true }, openingDefined: true, overduePayables: 2 },
    laterClosedMonths: [], cascadeReopenEnabled: false, canClose: true, closeBlockers: [],
    history: [{ at: '2026-10-31T21:42:00Z', action: 'OPENING_CARRIED_OVER', period: '2026-11', actor: 'Ana', source: 'SYSTEM', reason: null, after: { amount: '42350.00' } }],
    ...overrides,
  };
}

describe('MonthlyClosingComponent', () => {
  const service = {
    current: vi.fn(), get: vi.fn(), setOpening: vi.fn(), close: vi.fn(), reopen: vi.fn(), report: vi.fn(),
    setCashOnHand: vi.fn(), removeCashOnHand: vi.fn(), createTransfer: vi.fn(), updateTransfer: vi.fn(), removeTransfer: vi.fn(),
  };
  const toast = { warning: vi.fn(), error: vi.fn(), success: vi.fn() };
  let fixture: ComponentFixture<MonthlyClosingComponent>;
  let showModal: typeof HTMLDialogElement.prototype.showModal;
  let close: typeof HTMLDialogElement.prototype.close;

  async function render(data: MonthlyClosing, roles: string[] = ['TENANT_ADMIN']): Promise<HTMLElement> {
    service.current.mockResolvedValue(data);
    TestBed.configureTestingModule({ imports: [MonthlyClosingComponent], providers: [
      provideRouter([]), { provide: ClosingsService, useValue: service }, { provide: ToastService, useValue: toast },
    ] });
    fixture = TestBed.createComponent(MonthlyClosingComponent);
    fixture.componentRef.setInput('token', 'token');
    fixture.componentRef.setInput('tenantId', 'tenant');
    fixture.componentRef.setInput('roles', roles);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  beforeEach(() => {
    vi.clearAllMocks();
    showModal = HTMLDialogElement.prototype.showModal;
    close = HTMLDialogElement.prototype.close;
    HTMLDialogElement.prototype.showModal = vi.fn();
    HTMLDialogElement.prototype.close = vi.fn();
  });
  afterEach(() => {
    fixture?.destroy();
    HTMLDialogElement.prototype.showModal = showModal;
    HTMLDialogElement.prototype.close = close;
  });

  it('shifts periods across years', () => {
    expect(shiftPeriod({ year: 2026, month: 1 }, -1)).toEqual({ year: 2025, month: 12 });
    expect(shiftPeriod({ year: 2026, month: 12 }, 1)).toEqual({ year: 2027, month: 1 });
  });

  it('shows the first-use empty state without presuming zero', async () => {
    const host = await render(closing({
      opening: { amount: null, cash: '0.00', source: null, adjustmentReason: null, inheritedFrom: null },
      totals: { income: '0.00', incomeCount: 0, expense: '0.00', expenseCount: 0, balance: '0.00', cashOnHand: '0.00', accumulated: null, bank: null },
      checks: { firstPeriod: true, previousMonth: { year: 2026, month: 10, closed: false, required: false }, openingDefined: false, overduePayables: 0 },
      canClose: false, closeBlockers: ['OPENING_UNDEFINED'], history: [],
    }));
    expect(host.querySelector('h1')?.textContent).toContain('Defina o saldo de abertura');
    expect(host.querySelectorAll('.kpi strong.undefined').length).toBe(2);
    expect(host.textContent).toContain('Um ponto de partida para o financeiro');
    const close = Array.from(host.querySelectorAll('button')).find((button) => button.textContent?.trim() === 'Fechar mês');
    expect(close?.disabled).toBe(true);
  });

  it('shows open-month checks, overdue warning and inherited opening', async () => {
    const host = await render(closing());
    expect(host.querySelector('h1')?.textContent).toContain('Fechamento de novembro');
    expect(host.textContent).toContain('2 contas em atraso');
    expect(host.textContent).toContain('Herdado de outubro');
    expect(host.textContent).toContain('Saldo de abertura herdado automaticamente');
    expect(host.textContent).toContain('Mês ainda em andamento');
  });

  it('requires a reason to adjust an existing opening balance', async () => {
    service.setOpening.mockResolvedValue(closing({ opening: { amount: '42000.00', cash: '0.00', source: 'ADJUSTED', adjustmentReason: 'Conferência', inheritedFrom: { year: 2026, month: 10 } } }));
    await render(closing());
    const component = fixture.componentInstance as unknown as Record<string, any>;
    component['openOpening']();
    expect(HTMLDialogElement.prototype.showModal).toHaveBeenCalled();
    component['openingAmount'].setValue('42000.00');
    expect(component['openingValid']()).toBe(false);
    component['openingReason'].setValue('Conferência com a tesouraria');
    expect(component['openingValid']()).toBe(true);
    await component['saveOpening']();
    expect(service.setOpening).toHaveBeenCalledWith('token', 'tenant', { year: 2026, month: 11 }, '42000.00', 'Conferência com a tesouraria', '0.00');
    expect(toast.success).toHaveBeenCalledWith('Saldo de abertura ajustado.');
  });

  it('splits the opening between cash on hand and bank', async () => {
    service.setOpening.mockResolvedValue(closing());
    await render(closing({ opening: { amount: '42350.00', cash: '120.00', source: 'CARRIED_OVER', adjustmentReason: null, inheritedFrom: { year: 2026, month: 10 } } }));
    const component = fixture.componentInstance as unknown as Record<string, any>;
    component['openOpening']();
    expect(component['openingCash'].value).toBe('120.00');
    component['openingCash'].setValue('350.50');
    component['openingReason'].setValue('Dinheiro do cofre contado');
    component['openingCash'].setValue('1.001');
    expect(component['openingValid']()).toBe(false);
    component['openingCash'].setValue('350.50');
    await component['saveOpening']();
    expect(service.setOpening).toHaveBeenCalledWith('token', 'tenant', { year: 2026, month: 11 }, '42350.00', 'Dinheiro do cofre contado', '350.50');
  });

  it('saves the dialogs when their forms are submitted', async () => {
    service.setOpening.mockResolvedValue(closing());
    const host = await render(closing());
    const component = fixture.componentInstance as unknown as Record<string, any>;
    component['openOpening']();
    component['openingCash'].setValue('350.00');
    component['openingReason'].setValue('Dinheiro do cofre contado');
    const submit = new Event('submit', { cancelable: true });
    host.querySelector<HTMLFormElement>('dialog[aria-labelledby="opening-title"] form')!.dispatchEvent(submit);
    expect(submit.defaultPrevented).toBe(true);
    await vi.waitFor(() => expect(service.setOpening).toHaveBeenCalledWith('token', 'tenant', { year: 2026, month: 11 }, '42350.00', 'Dinheiro do cofre contado', '350.00'));
    for (const form of host.querySelectorAll('dialog form')) {
      const event = new Event('submit', { cancelable: true });
      form.dispatchEvent(event);
      expect(event.defaultPrevented).toBe(true);
    }
  });

  it('shows the calculated cash on hand as part of the accumulated balance', async () => {
    const host = await render(closing());
    const text = host.textContent!.replace(/\s+/g, ' ');
    expect(text).toContain('Calculado · parte do acumulado');
    expect(text).toContain('Abertura + saldo do mês No banco R$ 52.180,00 · em mãos R$ 300,00');
    expect(text).not.toContain('Abertura + saldo do mês + saldo em mãos');
    const composition = host.querySelector('.cash-panel .summary')!.textContent!.replace(/\s+/g, ' ');
    expect(composition).toContain('+ Contribuições em dinheiroR$ 300,00');
    expect(composition).toContain('= Saldo em mãosR$ 300,00');
    expect(host.querySelector('.cash-panel .notice.warning')).toBeNull();

    fixture.destroy();
    TestBed.resetTestingModule();
    const negative = await render(closing({ totals: { ...closing().totals, cashOnHand: '-40.00', bank: '52520.00' } }));
    expect(negative.querySelector('.cash-panel .notice.warning')?.textContent).toContain('negativo');
  });

  it('keeps legacy closings readable without the calculated composition', async () => {
    const host = await render(closing({
      status: 'CLOSED', closed: { at: '2026-11-30T21:42:00Z', by: 'Ana' },
      totals: { ...closing().totals, cashOnHand: '50.00', accumulated: '52530.00', bank: null },
      cashOnHand: { ...closing().cashOnHand, legacy: true, total: '50.00' },
    }));
    const text = host.textContent!.replace(/\s+/g, ' ');
    expect(text).toContain('Informado no fechamento');
    expect(text).toContain('Abertura + saldo do mês + saldo em mãos');
    expect(text).not.toContain('No banco');
    expect(host.querySelector('.cash-panel .summary')).toBeNull();
  });

  it('records the weekly cash count and compares it with the calculated amount', async () => {
    const base = closing();
    const informed = { ...base.cashOnHand.weeks[1], amount: '295.00', difference: '-5.00', notes: 'Culto de domingo', updatedBy: 'Ana', updatedAt: '2026-11-08T20:00:00Z' };
    service.setCashOnHand.mockResolvedValue(closing({
      cashOnHand: { ...base.cashOnHand, informedWeeks: 1, weeks: [base.cashOnHand.weeks[0], informed, base.cashOnHand.weeks[2]] },
    }));
    service.removeCashOnHand.mockResolvedValue(base);
    const host = await render(base);
    expect(host.textContent).toContain('Conferência semanal');
    expect(host.textContent).toContain('02/11 a 08/11');
    expect(host.textContent).toContain('Semana futura');
    const actions = Array.from(host.querySelectorAll('.cash-panel .row-action button'));
    expect(actions.length).toBe(2);

    const component = fixture.componentInstance as unknown as Record<string, any>;
    component['openCash'](base.cashOnHand.weeks[2]);
    expect(HTMLDialogElement.prototype.showModal).not.toHaveBeenCalled();
    component['openCash'](base.cashOnHand.weeks[1]);
    component['cashAmount'].setValue('295.00');
    component['cashNotes'].setValue(' Culto de domingo ');
    expect(component['cashPreview']()).toBe('-5.00');
    component['cashAmount'].setValue('300.00');
    expect(component['cashPreview']()).toBe('0.00');
    component['cashAmount'].setValue('295.00');
    await component['saveCash']();
    fixture.detectChanges();
    expect(service.setCashOnHand).toHaveBeenCalledWith('token', 'tenant', { year: 2026, month: 11 }, '2026-11-02', '295.00', 'Culto de domingo');
    expect(toast.success).toHaveBeenCalledWith('Conferência da semana 02/11 a 08/11 registrada.');
    const row = host.querySelectorAll('.cash-panel tbody tr')[1];
    expect(row.querySelector('.status.warning')?.textContent?.replace(/\s/g, ' ').trim()).toBe('−R$ 5,00');
    expect(component['cashMismatchWeeks']()).toBe(1);

    component['openCash'](informed);
    await component['removeCash']();
    expect(service.removeCashOnHand).toHaveBeenCalledWith('token', 'tenant', { year: 2026, month: 11 }, '2026-11-02');
  });

  it('hides cash editing for read-only roles', async () => {
    const host = await render(closing(), ['FISCAL']);
    expect(host.textContent).toContain('Conferência semanal');
    expect(host.querySelectorAll('.cash-panel .row-action button').length).toBe(0);
    expect(host.querySelector('.transfers-panel')?.textContent).toContain('Nenhum depósito ou saque registrado');
    expect(host.querySelector('.transfers-panel button.primary')).toBeNull();
    expect(host.querySelector('.transfers-panel app-grid-action')).toBeNull();
  });

  it('registers, edits and removes deposits and withdrawals without touching the month totals', async () => {
    const deposit = { id: 'dep', direction: 'DEPOSIT' as const, amount: '200.00', occurredOn: '2026-11-09', notes: 'Agência centro',
      updatedAt: '2026-11-09T15:00:00Z', updatedBy: 'Ana' };
    const withDeposit = closing({ cashTransfers: { deposits: '200.00', withdrawals: '0.00', items: [deposit] } });
    service.createTransfer.mockResolvedValue(withDeposit);
    service.updateTransfer.mockResolvedValue(withDeposit);
    service.removeTransfer.mockResolvedValue(closing());
    const host = await render(closing());
    const component = fixture.componentInstance as unknown as Record<string, any>;

    host.querySelector<HTMLButtonElement>('.transfers-panel button.primary')!.click();
    expect(component['transferEditing']()).toBe('new');
    expect(component['transferDate'].value).toBe('2026-11-12');
    expect(component['transferValid']()).toBe(false);
    component['transferAmount'].setValue('0.00');
    expect(component['transferValid']()).toBe(false);
    component['transferAmount'].setValue('200.00');
    component['transferDate'].setValue('2026-11-13');
    expect(component['transferValid']()).toBe(false);
    component['transferDate'].setValue('2026-11-09');
    component['transferNotes'].setValue(' Agência centro ');
    await component['saveTransfer']();
    fixture.detectChanges();
    expect(service.createTransfer).toHaveBeenCalledWith('token', 'tenant', { year: 2026, month: 11 },
      { direction: 'DEPOSIT', occurredOn: '2026-11-09', amount: '200.00', notes: 'Agência centro' });
    expect(toast.success).toHaveBeenCalledWith('Depósito registrado.');
    const panel = host.querySelector('.transfers-panel')!;
    expect(panel.textContent?.replace(/\s+/g, ' ')).toContain('Depositado R$ 200,00');
    expect(panel.querySelector('tbody')?.textContent).toContain('09/11/2026');
    expect(panel.querySelector('.status.success')?.textContent?.trim()).toBe('Depósito');

    panel.querySelector<HTMLButtonElement>('app-grid-action button')!.click();
    expect(component['transferEditing']()).toEqual(deposit);
    component['transferDirection'].setValue('WITHDRAWAL');
    await component['saveTransfer']();
    expect(service.updateTransfer).toHaveBeenCalledWith('token', 'tenant', { year: 2026, month: 11 }, 'dep',
      { direction: 'WITHDRAWAL', occurredOn: '2026-11-09', amount: '200.00', notes: 'Agência centro' });

    component['openTransfer'](deposit);
    await component['removeTransfer']();
    expect(service.removeTransfer).toHaveBeenCalledWith('token', 'tenant', { year: 2026, month: 11 }, 'dep');
  });

  it('labels deposit and withdrawal entries in the history', async () => {
    await render(closing());
    const component = fixture.componentInstance as unknown as Record<string, any>;
    const entry = { at: '2026-11-09T15:00:00Z', action: 'CASH_DEPOSIT_CREATED', period: '2026-11', actor: 'Ana', source: 'APP',
      reason: null, after: { direction: 'DEPOSIT', occurredOn: '2026-11-09', amount: '200.00', notes: 'Agência centro' } };
    expect(component['actionLabel'](entry)).toBe('Depósito registrado');
    expect(component['detailLabel'](entry).replace(/\s/g, ' ')).toBe('Depósito · 09/11/2026 · R$ 200,00 · Agência centro');
    expect(component['actionLabel']({ ...entry, action: 'CASH_TRANSFER_REMOVED' })).toBe('Depósito ou saque removido');
  });

  it('closes the month and shows the protected state', async () => {
    service.close.mockResolvedValue(closing({ status: 'CLOSED', closed: { at: '2026-11-30T21:42:00Z', by: 'Ana Martins' }, canClose: false, closeBlockers: ['MONTH_ALREADY_CLOSED'] }));
    const host = await render(closing());
    const component = fixture.componentInstance as unknown as Record<string, any>;
    component['openClose']();
    await component['confirmClose']();
    fixture.detectChanges();
    expect(service.close).toHaveBeenCalledWith('token', 'tenant', { year: 2026, month: 11 });
    expect(host.textContent).toContain('Os números deste mês estão protegidos.');
    expect(host.textContent).toContain('por Ana Martins');
    expect(host.textContent).toContain('Dízimos');
  });

  it('allows cascade reopening only for tenant admins with the preference enabled', async () => {
    const closedData = closing({ status: 'CLOSED', closed: { at: '2026-10-31T21:42:00Z', by: 'Ana' }, period: { year: 2026, month: 9 },
      laterClosedMonths: [{ year: 2026, month: 10 }], cascadeReopenEnabled: true });
    service.reopen.mockResolvedValue(closing({ period: { year: 2026, month: 9 } }));
    await render(closedData);
    const component = fixture.componentInstance as unknown as Record<string, any>;
    component['openReopen']();
    fixture.detectChanges();
    component['reopenReason'].setValue('Revisar um lançamento');
    expect(component['reopenValid']()).toBe(false);
    component['cascade'].setValue(true);
    expect(component['reopenValid']()).toBe(true);
    await component['confirmReopen']();
    expect(service.reopen).toHaveBeenCalledWith('token', 'tenant', { year: 2026, month: 9 }, 'Revisar um lançamento', true);
    expect(toast.success).toHaveBeenCalledWith('2 meses reabertos.');
  });

  it('blocks cascade for treasurers and surfaces API errors', async () => {
    await render(closing({ status: 'CLOSED', closed: { at: '2026-10-31T21:42:00Z', by: null }, laterClosedMonths: [{ year: 2026, month: 12 }], cascadeReopenEnabled: true }), ['TREASURER']);
    const component = fixture.componentInstance as unknown as Record<string, any>;
    component['reopenReason'].setValue('Revisar um lançamento');
    component['cascade'].setValue(true);
    expect(component['reopenValid']()).toBe(false);

    service.get.mockRejectedValueOnce(new HttpErrorResponse({ status: 403, error: { code: 'FORBIDDEN' } }));
    await component['load']({ year: 2026, month: 12 });
    expect(toast.error).toHaveBeenCalled();
  });
});
