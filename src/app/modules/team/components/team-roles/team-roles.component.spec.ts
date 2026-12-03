import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { TenantContextService } from '../../../../core/tenant/services/tenant-context.service';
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

  it('lets the only active admin add roles but not drop the admin role', async () => {
    const onlyAdmin: TeamUser = { ...ricardo, isSelf: true, roles: ['TENANT_ADMIN'] };
    const suspendedAdmin: TeamUser = { ...ricardo, membershipId: 'm3', userId: 'u3', status: 'SUSPENDED', roles: ['TENANT_ADMIN'] };
    service.updateRoles.mockResolvedValue({ ...onlyAdmin, roles: ['PRESIDENT', 'TENANT_ADMIN'] });
    const { host, component } = await render([onlyAdmin, suspendedAdmin]);
    vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    expect(host.querySelector('h1')?.textContent).toContain('Editar meus perfis');
    expect(host.textContent).toContain('Você é o único administrador ativo');
    const adminBox = [...host.querySelectorAll<HTMLInputElement>('.role-option input')]
      .find((input) => input.closest('label')!.textContent!.includes('Administrador da igreja'))!;
    expect(adminBox.disabled).toBe(true);

    component['toggle']('TENANT_ADMIN', false);
    expect(component['selected']()).toContain('TENANT_ADMIN');
    component['toggle']('PRESIDENT', true);
    component['reason'].setValue('Também presido a igreja.');
    expect(component['valid']()).toBe(true);
    await component['save']();
    expect(toast.success).toHaveBeenCalledWith('Seus perfis foram atualizados.');
  });

  it('lets an admin step down when another admin is active and updates the session', async () => {
    const self: TeamUser = { ...ricardo, isSelf: true, roles: ['TENANT_ADMIN', 'TREASURER'] };
    const otherAdmin: TeamUser = { ...ricardo, membershipId: 'm3', userId: 'u3', roles: ['TENANT_ADMIN'] };
    service.updateRoles.mockResolvedValue({ ...self, roles: ['TREASURER'] });
    const { host, component } = await render([self, otherAdmin]);
    const context = TestBed.inject(TenantContextService);
    context.current.set({ accessToken: 'token', userId: 'u2', canSwitchChurch: false,
      membership: { tenantId: 'tenant', slug: 'graca', name: 'Graça', status: 'ACTIVE', roles: ['TENANT_ADMIN', 'TREASURER'] } });
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    component['toggle']('TENANT_ADMIN', false);
    fixture.detectChanges();
    expect(host.textContent).toContain('Ao salvar, você deixa de administrar esta igreja');
    component['reason'].setValue('Passo a administração para a nova diretoria.');
    expect(component['valid']()).toBe(true);
    await component['save']();
    expect(service.updateRoles).toHaveBeenCalledWith('token', 'tenant', 'm2', ['TREASURER'], 'Passo a administração para a nova diretoria.');
    expect(context.current()?.membership.roles).toEqual(['TREASURER']);
    expect(toast.success).toHaveBeenCalledWith('Seus perfis foram atualizados. Você não administra mais esta igreja.');
    expect(navigate).toHaveBeenCalledWith(['/tenant', 'graca']);
  });

  it('handles missing users', async () => {
    const missing = await render([]);
    expect(missing.host.textContent).toContain('Este usuário não tem mais acesso à igreja.');
  });
});
