import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { ToastService } from '../../../../core/ui/toast.service';
import { PlatformAuditEntry } from '../../models/platform';
import { PlatformContextService } from '../../services/platform-context.service';
import { PlatformService } from '../../services/platform.service';
import { tenant } from '../../testing/platform-fixtures';
import { PlatformAuditComponent } from './platform-audit.component';

const entry = (overrides: Partial<PlatformAuditEntry>): PlatformAuditEntry => ({
  id: 'e1', at: '2026-11-30T13:00:00Z', actorUserId: 'u1', actor: 'Marina Costa', tenantId: 't1', tenant: 'Igreja da Graça',
  action: 'platform.tenant.created', detail: {}, ...overrides,
});

describe('PlatformAuditComponent', () => {
  const platform = { audit: vi.fn(), listAdmins: vi.fn(), listTenants: vi.fn() };
  const toast = { error: vi.fn(), success: vi.fn(), warning: vi.fn() };
  let fixture: ComponentFixture<PlatformAuditComponent>;

  async function render() {
    platform.listAdmins.mockResolvedValue({ items: [
      { userId: 'u1', name: 'Marina Costa', email: 'm@x.com', status: 'ACTIVE', mfaEnabled: true, createdAt: '', isSelf: true },
      { userId: 'u2', name: 'Paulo Mendes', email: 'p@x.com', status: 'ACTIVE', mfaEnabled: true, createdAt: '', isSelf: false },
    ] });
    platform.listTenants.mockResolvedValue({ items: [tenant({ id: 't1', name: 'Igreja da Graça' })], meta: { count: 1 } });
    TestBed.configureTestingModule({ imports: [PlatformAuditComponent], providers: [
      provideRouter([]), { provide: PlatformService, useValue: platform }, { provide: ToastService, useValue: toast },
    ] });
    TestBed.inject(PlatformContextService).token.set('token');
    fixture = TestBed.createComponent(PlatformAuditComponent);
    fixture.detectChanges();
    const component = fixture.componentInstance as unknown as Record<string, any>;
    await vi.waitFor(() => expect(component['admins']()).toHaveLength(2));
    await fixture.whenStable();
    fixture.detectChanges();
    return { host: fixture.nativeElement as HTMLElement, component };
  }

  beforeEach(() => vi.clearAllMocks());
  afterEach(() => fixture?.destroy());

  it('summarizes each event and loads more with the cursor', async () => {
    platform.audit.mockResolvedValueOnce({
      items: [
        entry({ id: 'e1', action: 'platform.tenant.status_changed', detail: { from: 'ACTIVE', to: 'SUSPENDED' } }),
        entry({ id: 'e2', action: 'platform.admin.status_changed', tenantId: null, tenant: null, detail: { user_id: 'u2', status: 'SUSPENDED' } }),
        entry({ id: 'e3', action: 'platform.admin_invitation.issued', detail: { email: 'paula@exemplo.com' } }),
      ],
      meta: { next: '2026-11-30T13:00:00.000Z|e3' },
    });
    const { host, component } = await render();
    expect(platform.audit).toHaveBeenCalledWith('token', expect.objectContaining({ limit: 50, actor: '', action: '' }));
    const rows = Array.from(host.querySelectorAll('tbody tr')).map((row) => row.textContent!.replace(/\s+/g, ' '));
    expect(rows[0]).toContain('Status alterado');
    expect(rows[0]).toContain('Ativa → Suspensa');
    expect(rows[1]).toContain('Paulo Mendes · Suspenso');
    expect(rows[1]).toContain('—');
    expect(rows[2]).toContain('Convite para paula@exemplo.com');
    expect(host.querySelector('a[href="/platform/tenants/t1"]')).not.toBeNull();

    platform.audit.mockResolvedValueOnce({ items: [entry({ id: 'e4' })], meta: { next: null } });
    await component['loadMore']();
    expect(platform.audit).toHaveBeenLastCalledWith('token', expect.objectContaining({ cursor: '2026-11-30T13:00:00.000Z|e3' }));
    fixture.detectChanges();
    expect(host.querySelectorAll('tbody tr')).toHaveLength(4);
    expect(host.textContent).not.toContain('Carregar mais registros');
  });

  it('reloads when a filter changes', async () => {
    platform.audit.mockResolvedValue({ items: [], meta: { next: null } });
    const { host, component } = await render();
    expect(host.textContent).toContain('Nenhum registro no período');
    component['filters'].controls.tenantId.setValue('t1');
    await vi.waitFor(() => expect(platform.audit).toHaveBeenLastCalledWith('token', expect.objectContaining({ tenantId: 't1' })));
    const options = Array.from(host.querySelectorAll('select[formcontrolname="actor"] option')).map((option) => option.textContent);
    expect(options).toEqual(['Todos', 'Marina Costa', 'Paulo Mendes']);
  });
});
