import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { ToastService } from '../../../../core/ui/toast.service';
import { PlatformAdmin } from '../../models/platform';
import { PlatformContextService } from '../../services/platform-context.service';
import { PlatformService } from '../../services/platform.service';
import { AdminsComponent } from './admins.component';

const admins: PlatformAdmin[] = [
  { userId: 'u1', name: 'Marina Costa', email: 'marina@exemplo.com', status: 'ACTIVE', mfaEnabled: true, createdAt: '', isSelf: true },
  { userId: 'u2', name: 'Paulo Mendes', email: 'paulo@exemplo.com', status: 'ACTIVE', mfaEnabled: false, createdAt: '', isSelf: false },
  { userId: 'u3', name: 'Luiza Rocha', email: 'luiza@exemplo.com', status: 'SUSPENDED', mfaEnabled: true, createdAt: '', isSelf: false },
];

describe('AdminsComponent', () => {
  const platform = { listAdmins: vi.fn(), inviteAdmin: vi.fn(), changeAdminAccess: vi.fn() };
  const toast = { error: vi.fn(), success: vi.fn(), warning: vi.fn() };
  let fixture: ComponentFixture<AdminsComponent>;

  async function render() {
    platform.listAdmins.mockResolvedValue({ items: admins });
    TestBed.configureTestingModule({ imports: [AdminsComponent], providers: [
      provideRouter([]), { provide: PlatformService, useValue: platform }, { provide: ToastService, useValue: toast },
    ] });
    TestBed.inject(PlatformContextService).token.set('token');
    fixture = TestBed.createComponent(AdminsComponent);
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

  it('lists admins with MFA state and protects the current user', async () => {
    const { host } = await render();
    const rows = Array.from(host.querySelectorAll('tbody tr')).map((row) => row.textContent!.replace(/\s+/g, ' '));
    expect(rows[0]).toContain('Marina Costa');
    expect(rows[0]).toContain('Você · protegido');
    expect(rows[1]).toContain('MFA pendente');
    expect(rows[1]).toContain('Suspender / remover');
    expect(rows[2]).toContain('Suspenso');
    expect(rows[2]).toContain('Reativar / remover');
  });

  it('invites a global admin and reports existing accounts', async () => {
    const { component } = await render();
    component['openInvite']();
    component['inviteForm'].setValue({ name: 'Felipe Almeida', email: 'Felipe@Exemplo.com' });
    platform.inviteAdmin.mockResolvedValueOnce({ userId: 'u4', email: 'felipe@exemplo.com', name: 'Felipe', accountCreated: true, emailSent: true });
    await component['invite']();
    expect(platform.inviteAdmin).toHaveBeenCalledWith('token', { name: 'Felipe Almeida', email: 'felipe@exemplo.com' });
    expect(toast.success).toHaveBeenCalledWith('Convite enviado para felipe@exemplo.com.');

    component['inviteForm'].setValue({ name: 'Paulo', email: 'paulo@exemplo.com' });
    platform.inviteAdmin.mockRejectedValueOnce(new HttpErrorResponse({ status: 409, error: { code: 'ALREADY_PLATFORM_ADMIN' } }));
    await component['invite']();
    expect(toast.error).toHaveBeenCalledWith('Esta pessoa já é administradora global.');
  });

  it('changes access with a reason and offers actions by status', async () => {
    const { component } = await render();
    component['openAccess'](admins[0]);
    expect(HTMLDialogElement.prototype.showModal).not.toHaveBeenCalled();

    component['openAccess'](admins[2]);
    expect(component['accessForm'].getRawValue().action).toBe('REACTIVATE');
    expect(component['actionsFor'](admins[2])).toEqual(['REACTIVATE', 'REMOVE']);

    component['openAccess'](admins[1]);
    expect(component['confirmLabel']()).toBe('Confirmar suspensão');
    component['accessForm'].patchValue({ reason: 'x' });
    expect(component['accessValid']()).toBe(false);
    component['accessForm'].patchValue({ action: 'REMOVE', reason: 'Saiu da equipe' });
    expect(component['confirmLabel']()).toBe('Confirmar remoção');
    platform.changeAdminAccess.mockResolvedValue({ items: admins.filter((admin) => admin.userId !== 'u2') });
    await component['changeAccess']();
    expect(platform.changeAdminAccess).toHaveBeenCalledWith('token', 'u2', 'REMOVE', 'Saiu da equipe');
    expect(toast.success).toHaveBeenCalledWith('Administrador removido.');
    expect(component['admins']()).toHaveLength(2);

    component['openAccess'](admins[2]);
    component['accessForm'].patchValue({ action: 'REMOVE', reason: 'Último ativo' });
    platform.changeAdminAccess.mockRejectedValue(new HttpErrorResponse({ status: 409, error: { code: 'LAST_PLATFORM_ADMIN' } }));
    await component['changeAccess']();
    expect(toast.error).toHaveBeenCalledWith('A plataforma precisa manter ao menos um administrador ativo.');
  });
});
