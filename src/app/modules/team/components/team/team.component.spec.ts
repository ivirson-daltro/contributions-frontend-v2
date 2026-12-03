import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { ToastService } from '../../../../core/ui/toast.service';
import { MembersService } from '../../../members/services/members.service';
import { TeamInvitation, TeamOverview, TeamUser, permissionPreview } from '../../models/team';
import { TeamService } from '../../services/team.service';
import { TeamComponent } from './team.component';

function user(overrides: Partial<TeamUser>): TeamUser {
  return {
    membershipId: 'm1', userId: 'u1', name: 'Ana Martins', email: 'ana@exemplo.com', status: 'ACTIVE', statusReason: null,
    roles: ['TENANT_ADMIN'], mfaEnabled: false, member: null, isSelf: false, joinedAt: '2026-01-01T00:00:00Z', ...overrides,
  };
}

function invitation(overrides: Partial<TeamInvitation>): TeamInvitation {
  return {
    id: 'i1', email: 'julia@exemplo.com', name: 'Júlia Ribeiro', roles: ['SECRETARY'], status: 'PENDING',
    expiresAt: '2026-11-19T12:00:00Z', createdAt: '2026-11-12T12:00:00Z', createdBy: 'Ana', createdByPlatform: false, member: null,
    ...overrides,
  };
}

function overview(): TeamOverview {
  return {
    users: [
      user({ isSelf: true }),
      user({ membershipId: 'm2', userId: 'u2', name: 'Ricardo Almeida', email: 'ricardo@exemplo.com', roles: ['FISCAL', 'TREASURER'], mfaEnabled: true }),
      user({ membershipId: 'm3', userId: 'u3', name: 'Beatriz Santos', email: 'beatriz@exemplo.com', roles: ['SECRETARY'] }),
    ],
    invitations: [
      invitation({}),
      invitation({ id: 'i2', email: 'marcos@exemplo.com', name: null, roles: ['TREASURER'], status: 'EXPIRED' }),
      invitation({ id: 'i3', email: 'admin@exemplo.com', name: null, roles: ['TENANT_ADMIN'], createdByPlatform: true }),
    ],
    requireMfaRoles: ['TENANT_ADMIN', 'TREASURER'],
    invitationTtlDays: 7,
  };
}

describe('TeamComponent', () => {
  const service = {
    overview: vi.fn(), invite: vi.fn(), resend: vi.fn(), revoke: vi.fn(), updateRoles: vi.fn(), updateStatus: vi.fn(),
    linkMember: vi.fn(), inviteUrl: (token: string) => `https://app.test/accept-invite?token=${token}`,
  };
  const members = { list: vi.fn() };
  const toast = { warning: vi.fn(), error: vi.fn(), success: vi.fn() };
  let fixture: ComponentFixture<TeamComponent>;
  let showModal: typeof HTMLDialogElement.prototype.showModal;
  let close: typeof HTMLDialogElement.prototype.close;

  async function render(): Promise<{ host: HTMLElement; component: Record<string, any> }> {
    service.overview.mockResolvedValue(overview());
    TestBed.configureTestingModule({ imports: [TeamComponent], providers: [
      provideRouter([]), { provide: TeamService, useValue: service }, { provide: MembersService, useValue: members },
      { provide: ToastService, useValue: toast },
    ] });
    fixture = TestBed.createComponent(TeamComponent);
    fixture.componentRef.setInput('token', 'token');
    fixture.componentRef.setInput('tenantId', 'tenant');
    fixture.componentRef.setInput('tenantSlug', 'graca');
    fixture.componentRef.setInput('tenantName', 'Igreja da Graça');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return { host: fixture.nativeElement as HTMLElement, component: fixture.componentInstance as unknown as Record<string, any> };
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

  it('lists users with access labels and protects the current user row', async () => {
    const { host, component } = await render();
    expect(host.querySelector('h1')?.textContent).toContain('Usuários e convites');
    expect(host.textContent).toContain('3 usuários ativos');
    expect(host.textContent).toContain('2 convites pendentes');
    const rows = Array.from(host.querySelectorAll('tbody tr'));
    expect(rows[0].textContent).toContain('Você');
    expect(rows[0].querySelector('button[aria-label="Editar meus perfis"]')).not.toBeNull();
    expect(rows[0].querySelector('button[aria-label^="Alterar situação"]')).toBeNull();
    expect(rows[1].textContent).toContain('MFA ativo');
    expect(rows[1].textContent).toContain('Tesoureiro');

    component['userQuery'].set('beatr');
    component['roleFilter'].set('');
    fixture.detectChanges();
    expect(host.querySelectorAll('tbody tr').length).toBe(1);
    component['userQuery'].set('');
    component['roleFilter'].set('FISCAL');
    expect(component['filteredUsers']().map((item: TeamUser) => item.name)).toEqual(['Ricardo Almeida']);
  });

  it('issues an invitation and shows the one-time link', async () => {
    service.invite.mockResolvedValue({ invitation: invitation({ email: 'nova@exemplo.com', roles: ['TREASURER', 'FISCAL'] }), token: 'invite_abc' });
    const { host, component } = await render();
    component['inviteEmail'].setValue(' Nova@Exemplo.com ');
    expect(component['inviteValid']()).toBe(false);
    component['toggleInviteRole']('TREASURER', true);
    component['toggleInviteRole']('FISCAL', true);
    fixture.detectChanges();
    expect(host.textContent).toContain('Tesoureiro deve verificar o acesso em duas etapas');
    await component['invite']();
    fixture.detectChanges();
    expect(service.invite).toHaveBeenCalledWith('token', 'tenant', { email: 'nova@exemplo.com', roles: ['TREASURER', 'FISCAL'] });
    expect(HTMLDialogElement.prototype.showModal).toHaveBeenCalled();
    expect(host.querySelector<HTMLTextAreaElement>('.invite-url')?.value).toBe('https://app.test/accept-invite?token=invite_abc');
    expect(host.textContent).toContain('Copie agora: este link não será mostrado novamente');
    expect(component['inviteRoles']()).toEqual([]);
    expect(service.overview).toHaveBeenCalledTimes(2);
  });

  it('manages invitations: platform ones are read-only, resend shows a new link, revoke asks first', async () => {
    service.resend.mockResolvedValue({ invitation: invitation({}), token: 'invite_new' });
    service.revoke.mockResolvedValue({ id: 'i1' });
    const { host, component } = await render();
    component['selectTab']('invites');
    fixture.detectChanges();
    expect(host.querySelector('h1')?.textContent).toContain('Convites da equipe');
    expect(host.textContent).toContain('Expirado');
    expect(host.textContent).toContain('Emitido pela plataforma');
    expect(host.querySelectorAll('button.link').length).toBe(4);

    await component['resend'](overview().invitations[2]);
    expect(service.resend).not.toHaveBeenCalled();
    await component['resend'](overview().invitations[1]);
    expect(service.resend).toHaveBeenCalledWith('token', 'tenant', 'i2');

    component['askRevoke'](overview().invitations[0]);
    await component['confirmRevoke']();
    expect(service.revoke).toHaveBeenCalledWith('token', 'tenant', 'i1');
    expect(toast.success).toHaveBeenCalledWith('Convite para julia@exemplo.com revogado.');

    component['inviteStatus'].set('EXPIRED');
    expect(component['filteredInvitations']().map((item: TeamInvitation) => item.id)).toEqual(['i2']);
  });

  it('changes access status with a reason and surfaces the last-admin error', async () => {
    const { component } = await render();
    const beatriz = overview().users[2];
    component['openStatus'](overview().users[0]);
    expect(HTMLDialogElement.prototype.showModal).not.toHaveBeenCalled();
    component['openStatus'](beatriz);
    expect(component['statusOptions']()).toEqual(['SUSPENDED', 'REMOVED']);
    component['statusReason'].setValue('ok');
    expect(component['statusValid']()).toBe(false);
    component['statusReason'].setValue('Afastamento temporário');
    service.updateStatus.mockResolvedValueOnce({ ...beatriz, status: 'SUSPENDED' });
    await component['saveStatus']();
    expect(service.updateStatus).toHaveBeenCalledWith('token', 'tenant', 'm3', 'SUSPENDED', 'Afastamento temporário');
    expect(component['data']().users[2].status).toBe('SUSPENDED');

    component['openStatus'](overview().users[1]);
    component['statusChoice'].setValue('REMOVED');
    component['statusReason'].setValue('Saiu da tesouraria');
    service.updateStatus.mockRejectedValueOnce(new HttpErrorResponse({ status: 409, error: { code: 'LAST_TENANT_ADMIN' } }));
    await component['saveStatus']();
    expect(toast.error).toHaveBeenCalledWith('A igreja precisa manter ao menos um administrador ativo.');
    expect(component['data']().users).toHaveLength(3);
  });

  it('links and unlinks the member record', async () => {
    members.list.mockResolvedValue({ data: [{ id: 'mem1', name: 'Beatriz Santos', status: 'ACTIVE' }], meta: {} });
    const { component } = await render();
    const beatriz = overview().users[2];
    component['openMember'](beatriz);
    component['memberQuery'].setValue('Be');
    await component['searchMembers']();
    expect(members.list).toHaveBeenCalledWith('token', 'tenant', expect.objectContaining({ q: 'Be', status: 'ACTIVE' }));
    component['chooseMember'](component['memberOptions']()[0]);
    service.linkMember.mockResolvedValueOnce({ ...beatriz, member: { id: 'mem1', name: 'Beatriz Santos', status: 'ACTIVE' } });
    await component['saveMember']();
    expect(service.linkMember).toHaveBeenCalledWith('token', 'tenant', 'm3', 'mem1');
    expect(component['data']().users[2].member.name).toBe('Beatriz Santos');

    component['openMember'](component['data']().users[2]);
    expect(component['memberChanged']()).toBe(false);
    component['unlink'].set(true);
    service.linkMember.mockResolvedValueOnce({ ...beatriz, member: null });
    await component['saveMember']();
    expect(service.linkMember).toHaveBeenLastCalledWith('token', 'tenant', 'm3', null);
  });

  it('navigates to the role editor, including for the current user', async () => {
    const { component } = await render();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    component['editRoles'](overview().users[0]);
    expect(navigate).toHaveBeenCalledWith(['/tenant', 'graca', 'users', overview().users[0].membershipId, 'roles']);
    component['editRoles'](overview().users[1]);
    expect(navigate).toHaveBeenCalledWith(['/tenant', 'graca', 'users', 'm2', 'roles']);
  });

  it('previews effective permissions as the union of roles', () => {
    const preview = permissionPreview(['TREASURER', 'FISCAL']);
    expect(preview).toContain('Fechar e reabrir meses');
    expect(preview).toContain('Consultar membros e auditoria');
    expect(new Set(preview).size).toBe(preview.length);
  });
});
