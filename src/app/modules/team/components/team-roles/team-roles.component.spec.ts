import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { ToastService } from '../../../../core/ui/toast.service';
import { TeamUser } from '../../models/team';
import { TeamService } from '../../services/team.service';
import { TeamRolesComponent } from './team-roles.component';

const ricardo: TeamUser = {
  membershipId: 'm2', userId: 'u2', name: 'Ricardo Almeida', email: 'ricardo@exemplo.com', status: 'ACTIVE', statusReason: null,
  roles: ['FISCAL', 'TREASURER'], mfaEnabled: true, member: null, isSelf: false, joinedAt: '2026-01-01T00:00:00Z',
};

describe('TeamRolesComponent', () => {
  const service = { overview: vi.fn(), updateRoles: vi.fn() };
  const toast = { error: vi.fn(), success: vi.fn(), warning: vi.fn() };
  let fixture: ComponentFixture<TeamRolesComponent>;

  async function render(users: TeamUser[]) {
    service.overview.mockResolvedValue({ users, invitations: [], requireMfaRoles: [], invitationTtlDays: 7 });
    TestBed.configureTestingModule({ imports: [TeamRolesComponent], providers: [
      provideRouter([]), { provide: TeamService, useValue: service }, { provide: ToastService, useValue: toast },
    ] });
    fixture = TestBed.createComponent(TeamRolesComponent);
    fixture.componentRef.setInput('token', 'token');
    fixture.componentRef.setInput('tenantId', 'tenant');
    fixture.componentRef.setInput('tenantSlug', 'graca');
    fixture.componentRef.setInput('membershipId', 'm2');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return { host: fixture.nativeElement as HTMLElement, component: fixture.componentInstance as unknown as Record<string, any> };
  }

  beforeEach(() => vi.clearAllMocks());
  afterEach(() => fixture?.destroy());

  it('edits roles with a reason and shows the permission preview', async () => {
    service.updateRoles.mockResolvedValue({ ...ricardo, roles: ['FISCAL', 'TENANT_ADMIN', 'TREASURER'] });
    const { host, component } = await render([ricardo]);
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    expect(host.querySelector('h1')?.textContent).toContain('Editar perfis de Ricardo');
    expect(host.textContent).toContain('Fechar e reabrir meses');
    expect(host.textContent).not.toContain('Gerenciar usuários e convites');

    component['toggle']('TENANT_ADMIN', true);
    fixture.detectChanges();
    expect(host.textContent).toContain('Gerenciar usuários e convites');
    expect(component['valid']()).toBe(false);
    component['reason'].setValue('Ricardo passa a apoiar a administração da igreja.');
    expect(component['valid']()).toBe(true);
    await component['save']();
    expect(service.updateRoles).toHaveBeenCalledWith('token', 'tenant', 'm2', ['FISCAL', 'TREASURER', 'TENANT_ADMIN'],
      'Ricardo passa a apoiar a administração da igreja.');
    expect(toast.success).toHaveBeenCalledWith('Perfis de Ricardo Almeida atualizados.');
    expect(navigate).toHaveBeenCalledWith(['/tenant', 'graca', 'users']);
  });

  it('requires at least one role and reports API errors', async () => {
    service.updateRoles.mockRejectedValue(new HttpErrorResponse({ status: 409, error: { code: 'LAST_TENANT_ADMIN' } }));
    const { host, component } = await render([ricardo]);
    component['reason'].setValue('Motivo suficiente');
    component['toggle']('FISCAL', false);
    component['toggle']('TREASURER', false);
    fixture.detectChanges();
    expect(component['valid']()).toBe(false);
    expect(host.textContent).toContain('Selecione ao menos um perfil');
    component['toggle']('PRESIDENT', true);
    await component['save']();
    expect(toast.error).toHaveBeenCalledWith('A igreja precisa manter ao menos um administrador ativo.');
  });

  it('blocks self edits and handles missing users', async () => {
    const self = await render([{ ...ricardo, isSelf: true }]);
    self.component['toggle']('PRESIDENT', true);
    self.component['reason'].setValue('Tentativa própria');
    expect(self.component['valid']()).toBe(false);
    fixture.destroy();
    TestBed.resetTestingModule();
    const missing = await render([]);
    expect(missing.host.textContent).toContain('Este usuário não tem mais acesso à igreja.');
  });
});
