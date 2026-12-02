import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { vi } from 'vitest';
import { ToastService } from '../../../../core/ui/toast.service';
import { PlatformTenantDetail } from '../../dtos/platform-tenant.dto';
import { PlatformContextService } from '../../services/platform-context.service';
import { PlatformService } from '../../services/platform.service';
import { tenant } from '../../testing/platform-fixtures';
import { TenantDetailComponent } from './tenant-detail.component';

function detail(overrides: Partial<PlatformTenantDetail> = {}): PlatformTenantDetail {
  return {
    ...tenant({ id: 't1', name: 'Igreja Renovar', slug: 'renovar', status: 'TRIAL', document: '12345678000190',
      trialEndsAt: '2026-12-12T00:00:00Z', hasActiveTenantAdmin: false, metrics: { activeUsers: 0, activeMembers: 0, storageBytes: 0 },
      pendingInvitation: { id: 'i1', email: 'paula@exemplo.com', name: 'Paula Andrade', expiresAt: '2026-12-09T00:00:00Z' } }),
    history: [
      { at: '2026-11-30T10:00:00Z', action: 'platform.tenant.status_changed', actor: 'Marina Costa',
        detail: { from: 'TRIAL', to: 'SUSPENDED', reason: 'Inadimplência' } },
      { at: '2026-11-12T10:00:00Z', action: 'platform.tenant.created', actor: 'Marina Costa', detail: {} },
    ],
    ...overrides,
  };
}

describe('TenantDetailComponent', () => {
  const platform = { getTenant: vi.fn(), setTenantStatus: vi.fn(), issueAdminInvitation: vi.fn(), revokeAdminInvitation: vi.fn() };
  const toast = { error: vi.fn(), success: vi.fn(), warning: vi.fn() };
  let fixture: ComponentFixture<TenantDetailComponent>;

  async function render(value: PlatformTenantDetail) {
    platform.getTenant.mockResolvedValue(value);
    TestBed.configureTestingModule({ imports: [TenantDetailComponent], providers: [
      provideRouter([]), { provide: PlatformService, useValue: platform }, { provide: ToastService, useValue: toast },
      { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({ id: 't1' })) } },
    ] });
    TestBed.inject(PlatformContextService).token.set('token');
    fixture = TestBed.createComponent(TenantDetailComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return { host: fixture.nativeElement as HTMLElement, component: fixture.componentInstance as unknown as Record<string, any> };
  }

  beforeEach(() => {
    vi.clearAllMocks();
    HTMLDialogElement.prototype.showModal = vi.fn();
    HTMLDialogElement.prototype.close = vi.fn();
  });
  afterEach(() => fixture?.destroy());

  it('shows metadata, history and the pending invitation', async () => {
    const { host } = await render(detail());
    expect(platform.getTenant).toHaveBeenCalledWith('token', 't1');
    const text = host.textContent!.replace(/\s+/g, ' ');
    expect(text).toContain('Igreja Renovar');
    expect(text).toContain('Em teste');
    expect(text).toContain('Sem administrador ativo');
    expect(text).toContain('12.345.678/0001-90');
    expect(text).toContain('Em teste → Suspensa · Inadimplência');
    expect(text).toContain('Igreja criada em teste');
    expect(text).toContain('Convite pendente');
    expect(text).toContain('paula@exemplo.com');
    expect(text).toContain('Sem acesso a dados internos');
  });

  it('requires a reason and explicit confirmation to cancel', async () => {
    const { component } = await render(detail());
    component['openStatus']();
    expect(component['statusOptions']()).not.toContain('TRIAL');
    const form = component['statusForm'];
    form.patchValue({ status: 'CANCELLED', reason: 'Encerramento solicitado' });
    fixture.detectChanges();
    expect(component['statusValid']()).toBe(false);
    form.patchValue({ confirm: true });
    expect(component['statusValid']()).toBe(true);
    platform.setTenantStatus.mockResolvedValue(detail({ status: 'CANCELLED' }));
    await component['saveStatus']();
    expect(platform.setTenantStatus).toHaveBeenCalledWith('token', 't1', 'CANCELLED', 'Encerramento solicitado');
    expect(toast.success).toHaveBeenCalledWith('Status alterado para Cancelada.');
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).querySelector('.pc-heading button')).toBeNull();
  });

  it('reissues the admin invitation and shows the new link once', async () => {
    const { host, component } = await render(detail());
    component['openInvite']();
    expect(component['inviteForm'].getRawValue()).toEqual({ name: 'Paula Andrade', email: 'paula@exemplo.com' });
    platform.issueAdminInvitation.mockResolvedValue({
      tenantId: 't1', invitation: { id: 'i2', token: 'invite_new', expiresAt: '2026-12-10T00:00:00Z', email: 'paula@exemplo.com', roles: [] },
    });
    await component['issueInvite']();
    expect(platform.issueAdminInvitation).toHaveBeenCalledWith('token', 't1', { name: 'Paula Andrade', email: 'paula@exemplo.com' });
    fixture.detectChanges();
    expect(host.querySelector<HTMLInputElement>('dialog .pc-link')!.value).toContain('accept-invite?token=invite_new');
  });

  it('revokes the pending invitation and reports a tenant that already has an admin', async () => {
    const { component } = await render(detail());
    platform.revokeAdminInvitation.mockResolvedValue(detail({ pendingInvitation: null }));
    await component['revokeInvite']();
    expect(platform.revokeAdminInvitation).toHaveBeenCalledWith('token', 't1', 'i1');
    expect(toast.success).toHaveBeenCalledWith('Convite revogado.');

    component['openInvite']();
    component['inviteForm'].setValue({ name: 'Paula', email: 'paula@exemplo.com' });
    platform.issueAdminInvitation.mockRejectedValue(new HttpErrorResponse({ status: 409, error: { code: 'TENANT_HAS_ADMIN' } }));
    await component['issueInvite']();
    expect(toast.error).toHaveBeenCalledWith('A igreja já tem administrador ativo. Ele convida os demais usuários.');
    expect(platform.getTenant).toHaveBeenCalledTimes(2);
  });
});
