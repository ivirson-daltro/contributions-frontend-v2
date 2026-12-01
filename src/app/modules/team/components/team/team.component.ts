import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, OnInit, computed, inject, input, signal, viewChild,
} from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { ToastService } from '../../../../core/ui/toast.service';
import { CustomConfirmComponent } from '../../../../shared/components/custom-confirm/custom-confirm.component';
import { GridActionComponent } from '../../../../shared/components/grid-action/grid-action.component';
import { MembersService } from '../../../members/services/members.service';
import { IssuedInvitation, TEAM_ROLES, TeamInvitation, TeamOverview, TeamRole, TeamUser, roleLabel } from '../../models/team';
import { teamError } from '../../services/team-errors';
import { TeamService } from '../../services/team.service';

type Tab = 'users' | 'invites';
type StatusChoice = 'ACTIVE' | 'SUSPENDED' | 'REMOVED';
interface MemberOption { id: string; name: string; status: string }

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const dateFormat = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });

export const STATUS_LABELS: Record<string, string> = { ACTIVE: 'Ativo', SUSPENDED: 'Suspenso', REMOVED: 'Removido', INVITED: 'Convidado' };

@Component({
  selector: 'app-team',
  imports: [ReactiveFormsModule, GridActionComponent, CustomConfirmComponent],
  templateUrl: './team.component.html',
  styleUrl: './team.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TeamComponent implements OnInit {
  readonly token = input.required<string>();
  readonly tenantId = input.required<string>();
  readonly tenantSlug = input.required<string>();
  readonly tenantName = input('');
  private readonly service = inject(TeamService);
  private readonly members = inject(MembersService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly linkDialog = viewChild.required<ElementRef<HTMLDialogElement>>('linkDialog');
  private readonly memberDialog = viewChild.required<ElementRef<HTMLDialogElement>>('memberDialog');
  private readonly statusDialog = viewChild.required<ElementRef<HTMLDialogElement>>('statusDialog');
  private readonly revokeConfirm = viewChild.required(CustomConfirmComponent);
  private readonly emailInput = viewChild<ElementRef<HTMLInputElement>>('emailInput');
  private memberSearchRequest = 0;

  protected readonly roles = TEAM_ROLES;
  protected readonly roleLabel = roleLabel;
  protected readonly statusLabels = STATUS_LABELS;
  protected readonly data = signal<TeamOverview | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal(false);
  protected readonly busy = signal(false);
  protected readonly tab = signal<Tab>('users');

  protected readonly userQuery = signal('');
  protected readonly roleFilter = signal<string>('');
  protected readonly inviteQuery = signal('');
  protected readonly inviteStatus = signal<'' | 'PENDING' | 'EXPIRED'>('');

  protected readonly inviteEmail = new FormControl('', { nonNullable: true });
  protected readonly inviteRoles = signal<TeamRole[]>([]);
  protected readonly issued = signal<{ url: string; invitation: TeamInvitation } | null>(null);
  protected readonly copied = signal(false);
  protected readonly revoking = signal<TeamInvitation | null>(null);

  protected readonly target = signal<TeamUser | null>(null);
  protected readonly memberQuery = new FormControl('', { nonNullable: true });
  protected readonly memberOptions = signal<MemberOption[]>([]);
  protected readonly memberSearching = signal(false);
  protected readonly selectedMember = signal<MemberOption | null>(null);
  protected readonly unlink = signal(false);
  protected readonly statusChoice = new FormControl<StatusChoice>('SUSPENDED', { nonNullable: true });
  protected readonly statusReason = new FormControl('', { nonNullable: true });

  protected readonly activeCount = computed(() => this.data()?.users.filter((user) => user.status === 'ACTIVE').length ?? 0);
  protected readonly pendingCount = computed(() => this.data()?.invitations.filter((item) => item.status === 'PENDING').length ?? 0);
  protected readonly filteredUsers = computed(() => {
    const query = normalize(this.userQuery());
    const role = this.roleFilter();
    return (this.data()?.users ?? []).filter((user) =>
      (!query || normalize(`${user.name ?? ''} ${user.email ?? ''}`).includes(query)) && (!role || user.roles.includes(role as TeamRole)));
  });
  protected readonly filteredInvitations = computed(() => {
    const query = normalize(this.inviteQuery());
    const status = this.inviteStatus();
    return (this.data()?.invitations ?? []).filter((item) =>
      (!query || normalize(`${item.name ?? ''} ${item.email}`).includes(query)) && (!status || item.status === status));
  });
  /** Perfis selecionados no convite que exigem verificação em duas etapas */
  protected readonly mfaRoles = computed(() => {
    const required = this.data()?.requireMfaRoles ?? [];
    return this.inviteRoles().filter((role) => required.includes(role)).map(roleLabel);
  });
  protected readonly statusOptions = computed<StatusChoice[]>(() => {
    const current = this.target()?.status;
    return (['ACTIVE', 'SUSPENDED', 'REMOVED'] as const).filter((status) => status !== current);
  });

  ngOnInit(): void {
    if (this.route.snapshot.queryParamMap.get('tab') === 'invites') this.tab.set('invites');
    void this.load();
  }

  protected async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(false);
    try {
      const data = await this.service.overview(this.token(), this.tenantId());
      if (this.destroyRef.destroyed) return;
      this.data.set(data);
    } catch (error) {
      if (this.destroyRef.destroyed) return;
      this.error.set(true);
      this.toast.error(teamError(error));
    } finally {
      if (!this.destroyRef.destroyed) this.loading.set(false);
    }
  }

  protected selectTab(tab: Tab): void {
    this.tab.set(tab);
    void this.router.navigate([], { relativeTo: this.route, queryParams: { tab: tab === 'invites' ? 'invites' : null }, replaceUrl: true });
  }

  protected startInvite(): void {
    this.selectTab('users');
    window.setTimeout(() => this.emailInput()?.nativeElement.focus());
  }

  protected toggleInviteRole(role: TeamRole, checked: boolean): void {
    this.inviteRoles.update((roles) => checked ? [...roles, role] : roles.filter((item) => item !== role));
  }

  protected inviteValid(): boolean {
    return EMAIL.test(this.inviteEmail.value.trim()) && this.inviteRoles().length > 0;
  }

  protected async invite(): Promise<void> {
    if (this.busy() || !this.inviteValid()) return;
    const email = this.inviteEmail.value.trim().toLowerCase();
    const issued = await this.mutate(() => this.service.invite(this.token(), this.tenantId(), { email, roles: this.inviteRoles() }));
    if (!issued) return;
    this.inviteEmail.setValue('');
    this.inviteRoles.set([]);
    this.showLink(issued);
    await this.load();
  }

  protected async resend(invitation: TeamInvitation): Promise<void> {
    if (this.busy() || invitation.createdByPlatform) return;
    const issued = await this.mutate(() => this.service.resend(this.token(), this.tenantId(), invitation.id));
    if (!issued) return;
    this.showLink(issued);
    await this.load();
  }

  protected askRevoke(invitation: TeamInvitation): void {
    if (invitation.createdByPlatform) return;
    this.revoking.set(invitation);
    this.revokeConfirm().open();
  }

  protected async confirmRevoke(): Promise<void> {
    const invitation = this.revoking();
    if (!invitation || this.busy()) return;
    const done = await this.mutate(() => this.service.revoke(this.token(), this.tenantId(), invitation.id));
    if (!done) return;
    this.revokeConfirm().close();
    this.toast.success(`Convite para ${invitation.email} revogado.`);
    await this.load();
  }

  protected async copyLink(): Promise<void> {
    const issued = this.issued();
    if (!issued) return;
    try {
      await navigator.clipboard.writeText(issued.url);
      this.copied.set(true);
      this.toast.success('Link copiado.');
    } catch {
      this.toast.warning('Não foi possível copiar automaticamente. Selecione o link e copie manualmente.');
    }
  }

  protected closeLink(): void {
    this.linkDialog().nativeElement.close();
    this.issued.set(null);
  }

  protected editRoles(user: TeamUser): void {
    if (user.isSelf) return;
    void this.router.navigate(['/tenant', this.tenantSlug(), 'users', user.membershipId, 'roles']);
  }

  protected openMember(user: TeamUser): void {
    this.target.set(user);
    this.selectedMember.set(null);
    this.unlink.set(false);
    this.memberQuery.setValue('');
    this.memberOptions.set([]);
    this.memberDialog().nativeElement.showModal();
  }

  protected async searchMembers(): Promise<void> {
    const query = this.memberQuery.value.trim();
    const request = ++this.memberSearchRequest;
    if (query.length < 2) {
      this.memberOptions.set([]);
      return;
    }
    this.memberSearching.set(true);
    try {
      const result = await this.members.list(this.token(), this.tenantId(), {
        q: query, status: 'ACTIVE', page: 1, pageSize: 8, sort: 'name', order: 'asc',
      });
      if (request !== this.memberSearchRequest || this.destroyRef.destroyed) return;
      this.memberOptions.set(result.data.map((member) => ({ id: member.id, name: member.name, status: member.status })));
    } catch (error) {
      if (request === this.memberSearchRequest) this.toast.error(teamError(error));
    } finally {
      if (request === this.memberSearchRequest) this.memberSearching.set(false);
    }
  }

  protected chooseMember(member: MemberOption): void {
    this.selectedMember.set(member);
    this.unlink.set(false);
    this.memberQuery.setValue(member.name);
    this.memberOptions.set([]);
  }

  protected memberChanged(): boolean {
    const current = this.target()?.member?.id ?? null;
    if (this.unlink()) return current !== null;
    const selected = this.selectedMember();
    return !!selected && selected.id !== current;
  }

  protected async saveMember(): Promise<void> {
    const user = this.target();
    if (!user || this.busy() || !this.memberChanged()) return;
    const memberId = this.unlink() ? null : this.selectedMember()!.id;
    const saved = await this.mutate(() => this.service.linkMember(this.token(), this.tenantId(), user.membershipId, memberId));
    if (!saved) return;
    this.replaceUser(saved);
    this.memberDialog().nativeElement.close();
    this.toast.success(memberId ? 'Cadastro de membro vinculado.' : 'Vínculo com o cadastro de membro removido.');
  }

  protected openStatus(user: TeamUser): void {
    if (user.isSelf) return;
    this.target.set(user);
    this.statusChoice.setValue(user.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE');
    this.statusReason.setValue('');
    this.statusDialog().nativeElement.showModal();
  }

  protected statusValid(): boolean {
    return this.statusReason.value.trim().length >= 5 && this.statusChoice.value !== this.target()?.status;
  }

  protected async saveStatus(): Promise<void> {
    const user = this.target();
    if (!user || this.busy() || !this.statusValid()) return;
    const status = this.statusChoice.value;
    const saved = await this.mutate(() =>
      this.service.updateStatus(this.token(), this.tenantId(), user.membershipId, status, this.statusReason.value.trim()));
    if (!saved) return;
    if (status === 'REMOVED') {
      this.data.update((data) => data && { ...data, users: data.users.filter((item) => item.membershipId !== user.membershipId) });
    } else {
      this.replaceUser(saved);
    }
    this.statusDialog().nativeElement.close();
    const name = user.name || user.email || 'Usuário';
    this.toast.success(status === 'REMOVED' ? `Acesso de ${name} removido.` : status === 'SUSPENDED' ? `Acesso de ${name} suspenso.` : `Acesso de ${name} reativado.`);
  }

  protected dismiss(dialog: HTMLDialogElement): void {
    if (!this.busy()) dialog.close();
  }

  protected preventWhileBusy(event: Event): void {
    if (this.busy()) event.preventDefault();
  }

  protected accessLabel(user: TeamUser): string {
    if (user.isSelf) return 'Você';
    if (user.status !== 'ACTIVE') return STATUS_LABELS[user.status] ?? user.status;
    return user.mfaEnabled ? 'MFA ativo' : 'Ativo';
  }

  protected rolesText(roles: readonly string[]): string {
    return roles.map(roleLabel).join(', ');
  }

  protected formatDate(value: string): string {
    return dateFormat.format(new Date(value));
  }

  protected inputValue(event: Event): string {
    return (event.target as HTMLInputElement | HTMLSelectElement).value;
  }

  private showLink(issued: IssuedInvitation): void {
    this.copied.set(false);
    this.issued.set({ url: this.service.inviteUrl(issued.token), invitation: issued.invitation });
    this.linkDialog().nativeElement.showModal();
  }

  private replaceUser(user: TeamUser): void {
    this.data.update((data) => data && {
      ...data, users: data.users.map((item) => item.membershipId === user.membershipId ? user : item),
    });
  }

  private async mutate<T>(action: () => Promise<T>): Promise<T | null> {
    this.busy.set(true);
    try {
      const result = await action();
      return this.destroyRef.destroyed ? null : result;
    } catch (error) {
      if (!this.destroyRef.destroyed) this.toast.error(teamError(error));
      return null;
    } finally {
      if (!this.destroyRef.destroyed) this.busy.set(false);
    }
  }
}

function normalize(value: string): string {
  return value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}
