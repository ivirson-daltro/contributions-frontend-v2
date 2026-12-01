import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { ToastService } from '../../../../core/ui/toast.service';
import { FeeCalculation, FeesService } from '../../services/fees.service';
import { FeeCalculatorComponent } from './fee-calculator.component';

const calculation: FeeCalculation = {
  period: { year: 2026, month: 11 },
  closed: false,
  base: { total: '25400.00', count: 91, byType: [
    { typeId: 't1', description: 'Dízimos', category: 'TITHE', total: '20100.00', count: 66 },
    { typeId: 't2', description: 'Ofertas gerais', category: 'OFFERING', total: '5300.00', count: 25 },
  ] },
  excluded: [
    { typeId: 't3', description: 'Construção', category: 'CONSTRUCTION_OFFERING', total: '2150.00', count: 4 },
    { typeId: 't4', description: 'Missões', category: 'MISSIONS', total: '900.00', count: 2 },
  ],
  rules: [
    { ruleId: 'r1', name: 'ASBARE', percent: '2.00', rounding: 'LEGACY_CENTS_09', gross: '508.00', final: '508.09' },
    { ruleId: 'r2', name: 'Plano Cooperativo', percent: '5.00', rounding: 'HALF_UP_2', gross: '1270.00', final: '1270.00' },
  ],
  total: '1778.09',
};

const text = (element: Element | null) => (element?.textContent ?? '').replace(/\s+/g, ' ');

describe('FeeCalculatorComponent', () => {
  const service = { calculate: vi.fn() };
  const toast = { success: vi.fn(), error: vi.fn(), warning: vi.fn() };
  let fixture: ComponentFixture<FeeCalculatorComponent>;
  let showModal: typeof HTMLDialogElement.prototype.showModal;
  let close: typeof HTMLDialogElement.prototype.close;

  async function open(period = { year: 2026, month: 11 }) {
    TestBed.configureTestingModule({ imports: [FeeCalculatorComponent], providers: [
      { provide: FeesService, useValue: service }, { provide: ToastService, useValue: toast },
    ] });
    fixture = TestBed.createComponent(FeeCalculatorComponent);
    fixture.componentRef.setInput('token', 'token');
    fixture.componentRef.setInput('tenantId', 'tenant');
    fixture.detectChanges();
    fixture.componentInstance.open(period);
    await fixture.whenStable();
    fixture.detectChanges();
    return { host: fixture.nativeElement as HTMLElement, component: fixture.componentInstance as unknown as Record<string, any> };
  }

  beforeEach(() => {
    vi.clearAllMocks();
    service.calculate.mockResolvedValue(calculation);
    showModal = HTMLDialogElement.prototype.showModal;
    close = HTMLDialogElement.prototype.close;
    HTMLDialogElement.prototype.showModal = vi.fn(function (this: HTMLDialogElement) { this.setAttribute('open', ''); });
    HTMLDialogElement.prototype.close = vi.fn(function (this: HTMLDialogElement) { this.removeAttribute('open'); });
  });
  afterEach(() => {
    fixture?.destroy();
    HTMLDialogElement.prototype.showModal = showModal;
    HTMLDialogElement.prototype.close = close;
  });

  it('shows the base, one card per rule, the excluded types and the combined total', async () => {
    const { host } = await open();
    expect(service.calculate).toHaveBeenCalledWith('token', 'tenant', { year: 2026, month: 11 });
    expect(text(host.querySelector('.period'))).toContain('Novembro de 2026 · Consulta, sem gerar despesa.');
    expect(text(host.querySelector('.base'))).toContain('Dízimos · 66 lançamentos');
    expect(text(host.querySelector('.base .total'))).toMatch(/R\$\s25\.400,00/);
    const rules = Array.from(host.querySelectorAll('.rule')).map(text);
    expect(rules[0]).toContain('ASBARE · 2%');
    expect(rules[0]).toMatch(/R\$\s508,09/);
    expect(rules[0]).toContain('Arredondamento legado');
    expect(rules[1]).toContain('Plano Cooperativo · 5%');
    expect(rules[1]).not.toContain('calculado');
    expect(text(host.querySelector('.notice'))).toContain('ASBARE usa centavos fixos em ,09');
    expect(text(host.querySelector('.notice'))).toContain('Missões');
    expect(text(host.querySelector('.combined'))).toMatch(/R\$\s1\.778,09/);
  });

  it('copies values in a paste-friendly format', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    const { host } = await open();
    host.querySelector<HTMLButtonElement>('.combined .copy')!.click();
    await fixture.whenStable();
    expect(writeText).toHaveBeenCalledWith('1778,09');
    expect(toast.success).toHaveBeenCalled();
  });

  it('navigates across years and reports failures', async () => {
    const { component } = await open({ year: 2026, month: 1 });
    component['navigate'](-1);
    expect(service.calculate).toHaveBeenLastCalledWith('token', 'tenant', { year: 2025, month: 12 });
    await fixture.whenStable();
    service.calculate.mockRejectedValueOnce(new HttpErrorResponse({ status: 403 }));
    await component['load']({ year: 2025, month: 11 });
    expect(toast.error).toHaveBeenCalledWith(expect.stringContaining('permissão'));
    expect(component['data']()).toBeNull();
  });
});
