import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { ToastService } from '../../../../core/ui/toast.service';
import { AuditDetail, AuditEntry } from '../../models/audit';
import { actionLabel, fieldChanges, formatValue, snapshotRows } from '../../models/audit-labels';
import { AuditService } from '../../services/audit.service';
import { AuditLogComponent, defaultPeriod } from './audit-log.component';

function entry(overrides: Partial<AuditEntry> = {}): AuditEntry {
  return {
    id: 'a1', at: '2026-11-12T13:21:00Z', action: 'CONTRIBUTION_UPDATED', entity: 'contribution', entityId: 'c1',
    record: 'Ana Paula Martins', actor: 'Ana Martins', actorUserId: 'u1', source: 'APP', reason: null, ...overrides,
  };
}

describe('AuditLogComponent', () => {
  const service = { list: vi.fn(), filters: vi.fn(), detail: vi.fn(), exportCsv: vi.fn() };
  const toast = { error: vi.fn(), warning: vi.fn(), success: vi.fn() };
  let fixture: ComponentFixture<AuditLogComponent>;
  let showModal: typeof HTMLDialogElement.prototype.showModal;
  let close: typeof HTMLDialogElement.prototype.close;

  async function render() {
    TestBed.configureTestingModule({ imports: [AuditLogComponent], providers: [
      { provide: AuditService, useValue: service }, { provide: ToastService, useValue: toast },
    ] });
    fixture = TestBed.createComponent(AuditLogComponent);
    fixture.componentRef.setInput('token', 'token');
    fixture.componentRef.setInput('tenantId', 'tenant');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return { host: fixture.nativeElement as HTMLElement, component: fixture.componentInstance as unknown as Record<string, any> };
  }

  beforeEach(() => {
    vi.clearAllMocks();
    service.filters.mockResolvedValue({
      actors: [{ id: 'u1', name: 'Ana Martins' }], entities: ['contribution', 'monthly_balance'],
      actions: ['CONTRIBUTION_UPDATED', 'MONTH_CLOSED'], hasSystem: true, hasV1: false,
    });
    service.list.mockResolvedValue({ items: [entry(), entry({ id: 'a2', action: 'MONTH_CLOSED', entity: 'monthly_balance', record: 'Outubro de 2026' })], nextCursor: 'c-2' });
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

  it('loads the default period and renders readable actions and records', async () => {
    const { host } = await render();
    expect(service.list).toHaveBeenCalledWith('token', 'tenant', defaultPeriod());
    const rows = host.querySelectorAll('tbody tr');
    expect(rows.length).toBe(2);
    expect(rows[0].textContent).toContain('Contribuição alterada');
    expect(rows[0].textContent).toContain('Ana Paula Martins');
    expect(rows[1].textContent).toContain('Mês fechado');
    expect(host.textContent).toContain('Carregar mais registros');
    expect(host.textContent).toContain('Sistema');
  });

  it('filters, narrows actions by entity and paginates with the cursor', async () => {
    const { component } = await render();
    component['setFilter']('entity', 'monthly_balance');
    expect(component['actionOptions']()).toEqual(['MONTH_CLOSED']);
    expect(service.list).toHaveBeenLastCalledWith('token', 'tenant', expect.objectContaining({ entity: 'monthly_balance' }));
    await fixture.whenStable();

    service.list.mockResolvedValueOnce({ items: [entry({ id: 'a3' })], nextCursor: null });
    await component['loadMore']();
    expect(service.list).toHaveBeenLastCalledWith('token', 'tenant', expect.objectContaining({ cursor: 'c-2', entity: 'monthly_balance' }));
    expect(component['items']().map((item: AuditEntry) => item.id)).toEqual(['a1', 'a2', 'a3']);
    expect(component['nextCursor']()).toBeNull();

    service.list.mockClear();
    component['setFilter']('from', '2026-12-01');
    component['setFilter']('to', '2026-11-01');
    expect(toast.warning).toHaveBeenCalled();
  });

  it('opens the before/after drawer with the recorded justification', async () => {
    const detail: AuditDetail = {
      ...entry({ reason: 'Valor corrigido conforme comprovante' }), requestId: 'req-7f3a',
      before: { id: 'c1', amount: '1500.00', observation: 'Valor a conferir', version: 1 },
      after: { id: 'c1', amount: '1650.00', observation: 'Referente a novembro', version: 2 },
      snapshot: {
        before: { id: 'c1', amount: '1500.00', observation: 'Valor a conferir', member: { name: 'Ana Paula Martins' }, version: 1 },
        after: { id: 'c1', amount: '1650.00', observation: 'Referente a novembro', member: { name: 'Ana Paula Martins' }, version: 2 },
        reconstructed: true,
      },
      history: [entry({ id: 'a9', action: 'CONTRIBUTION_VOIDED' }), entry(), entry({ id: 'a0', action: 'CONTRIBUTION_CREATED' })],
    };
    service.detail.mockResolvedValue(detail);
    const { host, component } = await render();
    await component['open'](entry());
    fixture.detectChanges();
    expect(HTMLDialogElement.prototype.showModal).toHaveBeenCalled();
    const drawer = host.querySelector('dialog')!;
    expect(drawer.textContent).toContain('Campos alterados');
    expect(drawer.textContent).toMatch(/R\$\s1\.500,00/);
    expect(drawer.textContent).toMatch(/R\$\s1\.650,00/);
    expect(drawer.textContent).toContain('Justificativa registrada');
    expect(drawer.textContent).toContain('req-7f3a');
    // Alteração: o retrato traz só o que não mudou, sem repetir "Campos alterados"
    expect(drawer.querySelector('.portrait h3')?.textContent).toContain('Demais dados do registro');
    expect(drawer.textContent).toContain('Montado com as operações anteriores');
    const portrait = Array.from(drawer.querySelectorAll('.portrait dl div'));
    expect(portrait.map((row) => [row.querySelector('dt')?.textContent, row.querySelector('dd')?.textContent]))
      .toEqual([['Membro', 'Ana Paula Martins']]);
    expect(drawer.querySelectorAll('.change-grid .row:not(.head)').length).toBe(2);
    expect(drawer.querySelectorAll('.history li').length).toBe(3);
    expect(drawer.querySelector('.history li.current')?.textContent).toContain('esta operação');

    service.detail.mockResolvedValueOnce({ ...detail, id: 'a9', action: 'CONTRIBUTION_VOIDED' });
    drawer.querySelector<HTMLButtonElement>('.history button.link')!.click();
    await fixture.whenStable();
    expect(service.detail).toHaveBeenLastCalledWith('token', 'tenant', 'a9');
    expect(HTMLDialogElement.prototype.showModal).toHaveBeenCalledTimes(1);

    // Criação: um único bloco com os dados registrados
    service.detail.mockResolvedValueOnce({
      ...detail, id: 'a0', action: 'CONTRIBUTION_CREATED', before: null, history: [],
      snapshot: { before: null, after: { amount: '170.00', status: 'ACTIVE', attachmentsCount: 0 }, reconstructed: false },
    });
    await component['open'](entry({ id: 'a0', action: 'CONTRIBUTION_CREATED' }));
    fixture.detectChanges();
    expect(drawer.querySelector('.changes')).toBeNull();
    expect(drawer.querySelector('.portrait h3')?.textContent).toContain('Dados registrados');
    expect(drawer.textContent).not.toContain('Não existia');
    expect(Array.from(drawer.querySelectorAll('.portrait dt')).map((item) => item.textContent)).toEqual(['Valor', 'Situação', 'Anexos']);

    service.detail.mockRejectedValueOnce(new HttpErrorResponse({ status: 404, error: { code: 'AUDIT_ENTRY_NOT_FOUND' } }));
    await component['open'](entry({ id: 'missing' }));
    expect(toast.error).toHaveBeenCalledWith('Registro de auditoria não encontrado.');
  });

  it('exports the filtered CSV without the cursor', async () => {
    service.exportCsv.mockResolvedValue(new Blob(['a;b'], { type: 'text/csv' }));
    const createObjectURL = vi.fn(() => 'blob:x');
    const revoke = vi.fn();
    Object.assign(URL, { createObjectURL, revokeObjectURL: revoke });
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    const { component } = await render();
    await component['exportCsv']();
    expect(service.exportCsv).toHaveBeenCalledWith('token', 'tenant', defaultPeriod());
    expect(click).toHaveBeenCalled();
    click.mockRestore();
  });

  it('builds readable diffs and labels', () => {
    expect(fieldChanges({ member: { name: 'Ana' }, amount: '10' }, { member: { name: 'Bia' }, amount: '10' }))
      .toEqual([{ key: 'member.name', label: 'Membro', before: 'Ana', after: 'Bia' }]);
    expect(fieldChanges(null, { roles: ['FISCAL', 'TREASURER'] })[0]).toMatchObject({ label: 'Perfis', before: '—', after: 'Fiscal, Tesoureiro' });
    expect(formatValue('occurredOn', '2026-11-05')).toBe('05/11/2026');
    expect(actionLabel('SOMETHING_NEW')).toBe('Something new');
    expect(formatValue('phone', '[restrito]')).toBe('Restrito ao seu perfil');
    const created = snapshotRows(null, { name: 'Carlos', status: 'ACTIVE', id: 'x' });
    expect(created.map((row) => [row.label, row.before, row.after, row.changed])).toEqual([
      ['Nome', '', 'Carlos', true], ['Situação', '', 'Ativo', true],
    ]);
    const opening = snapshotRows({ cash: '0.00', source: 'MANUAL' }, { cash: '350.00', source: 'MANUAL' });
    expect(opening.map((row) => [row.label, row.before.replace(/\s/g, ' '), row.after.replace(/\s/g, ' ')])).toEqual([
      ['Parte em mãos', 'R$ 0,00', 'R$ 350,00'], ['Origem', 'Definido manualmente', 'Definido manualmente'],
    ]);
    expect(defaultPeriod(new Date(2026, 0, 15))).toEqual({ from: '2025-12-01', to: '2026-01-15' });
  });
});
