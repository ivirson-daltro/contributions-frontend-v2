import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { ToastService } from '../../../../core/ui/toast.service';
import { PlatformTenant } from '../../dtos/platform-tenant.dto';
import { PlatformContextService } from '../../services/platform-context.service';
import { PlatformService } from '../../services/platform.service';
import { tenant } from '../../testing/platform-fixtures';
import { TenantsComponent } from './tenants.component';


describe('TenantsComponent', () => {
  const platform = { listTenants: vi.fn() };
  const toast = { error: vi.fn(), success: vi.fn(), warning: vi.fn() };
  let fixture: ComponentFixture<TenantsComponent>;

  async function render(items: PlatformTenant[]) {
    platform.listTenants.mockResolvedValue({ items, meta: { count: items.length } });
    TestBed.configureTestingModule({ imports: [TenantsComponent], providers: [
      provideRouter([]), { provide: PlatformService, useValue: platform }, { provide: ToastService, useValue: toast },
    ] });
    TestBed.inject(PlatformContextService).token.set('token');
    fixture = TestBed.createComponent(TenantsComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return { host: fixture.nativeElement as HTMLElement, component: fixture.componentInstance as unknown as Record<string, any> };
  }

  beforeEach(() => vi.clearAllMocks());
  afterEach(() => fixture?.destroy());

  it('shows usage KPIs and the tenant table without internal data', async () => {
    const { host } = await render([
      tenant(),
      tenant({ id: 't2', slug: 'vida', name: 'Igreja Vida Plena', status: 'TRIAL', hasActiveTenantAdmin: false,
        pendingInvitation: { id: 'i1', email: 'paula@exemplo.com', name: 'Paula', expiresAt: '2026-12-09T00:00:00Z' } }),
      tenant({ id: 't3', slug: 'renovar', name: 'Igreja Renovar', status: 'SUSPENDED', hasActiveTenantAdmin: false }),
    ]);
    expect(platform.listTenants).toHaveBeenCalledWith('token');
    const kpis = host.querySelector('.pc-kpis')!.textContent!.replace(/\s+/g, ' ');
    expect(kpis).toContain('Igrejas cadastradas3');
    expect(kpis).toContain('Ativas1');
    expect(kpis).toContain('Em período de teste1');
    expect(kpis).toContain('Suspensas ou em atraso1');
    const rows = Array.from(host.querySelectorAll('tbody tr')).map((row) => row.textContent!.replace(/\s+/g, ' '));
    expect(rows[0]).toContain('Igreja Batista da Graça');
    expect(rows[0]).toContain('1,2 GB');
    expect(rows[1]).toContain('Convite pendente');
    expect(rows[2]).toContain('Sem admin');
    expect(host.querySelector('a[href="/platform/tenants/new"]')).not.toBeNull();
  });

  it('filters by text and status, paginates and opens the detail', async () => {
    const many = Array.from({ length: 12 }, (_, index) => tenant({ id: `t${index}`, slug: `igreja-${index}`, name: `Igreja ${index}` }));
    const { host, component } = await render([...many, tenant({ id: 'x', slug: 'renovar', name: 'Renovar', status: 'SUSPENDED' })]);
    expect(host.querySelectorAll('tbody tr')).toHaveLength(10);
    expect(host.textContent).toContain('1-10 de 13 igrejas');
    component['page'].set(2);
    fixture.detectChanges();
    expect(host.querySelectorAll('tbody tr')).toHaveLength(3);

    component['status'].setValue('SUSPENDED');
    fixture.detectChanges();
    expect(component['page']()).toBe(1);
    expect(host.querySelectorAll('tbody tr')).toHaveLength(1);
    component['status'].setValue('ALL');
    component['search'].setValue('igreja-1');
    fixture.detectChanges();
    expect(host.querySelectorAll('tbody tr')).toHaveLength(3);

    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    (host.querySelector('tbody tr') as HTMLElement).click();
    expect(navigate).toHaveBeenCalledWith(['/platform/tenants', 't1']);
  });

  it('shows the cancellation request registered by the church and filters by it', async () => {
    const { host, component } = await render([
      tenant(),
      tenant({ id: 't2', slug: 'vida', name: 'Igreja Vida',
        cancelRequest: { requestedAt: '2026-12-03T15:00:00Z', reason: 'Fusão com outra igreja', requestedBy: 'Ana' } }),
    ]);
    const rows = Array.from(host.querySelectorAll('tbody tr'));
    expect(rows[0].querySelector('.pc-cancel-request')).toBeNull();
    const badge = rows[1].querySelector('.pc-cancel-request')!;
    expect(badge.textContent).toContain('Cancelamento solicitado');
    expect(badge.getAttribute('title')).toContain('Fusão com outra igreja');
    expect(rows[1].textContent).toContain('03/12/2026');

    component['status'].setValue('CANCEL_REQUESTED');
    fixture.detectChanges();
    expect(host.querySelectorAll('tbody tr')).toHaveLength(1);
    expect(host.querySelector('tbody tr')!.textContent).toContain('Igreja Vida');
  });

  it('exports the filtered list as CSV', async () => {
    const { component } = await render([tenant()]);
    const createUrl = vi.fn().mockReturnValue('blob:x');
    const revoke = vi.fn();
    Object.assign(URL, { createObjectURL: createUrl, revokeObjectURL: revoke });
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    component['exportCsv']();
    const blob = createUrl.mock.calls[0][0] as Blob;
    const text = await blob.text();
    expect(text).toContain('"Igreja";"Identificador";"Status"');
    expect(text).toContain('"Igreja Batista da Graça";"graca";"Ativa";"6";"248"');
    expect(click).toHaveBeenCalled();
    expect(revoke).toHaveBeenCalledWith('blob:x');
  });
});
