import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, input, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { TenantContextService } from '../../../../core/tenant/services/tenant-context.service';
import { ToastService } from '../../../../core/ui/toast.service';
import { STATUS_LABELS } from '../team/team.component';
import { TEAM_ROLES, TeamRole, TeamUser, permissionPreview } from '../../models/team';
import { teamError } from '../../services/team-errors';
import { TeamService } from '../../services/team.service';

/** Ordem da tela de edição: administrador primeiro */
const EDIT_ORDER: TeamRole[] = ['TENANT_ADMIN', 'TREASURER', 'SECRETARY', 'FISCAL', 'PRESIDENT', 'RELIGIOUS_EDUCATION', 'EBD_SUPERINTENDENT', 'EBD_TEACHER'];

@Component({
  selector: 'app-team-roles',
  imports: [ReactiveFormsModule],
  templateUrl: './team-roles.component.html',
  styleUrl: './team-roles.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TeamRolesComponent implements OnInit {
  readonly token = input.required<string>();
  readonly tenantId = input.required<string>();
  readonly tenantSlug = input.required<string>();
  readonly membershipId = input.required<string>();
  private readonly service = inject(TeamService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly context = inject(TenantContextService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly roles = EDIT_ORDER.map((role) => TEAM_ROLES.find((item) => item.role === role)!);
  protected readonly statusLabels = STATUS_LABELS;
  protected readonly user = signal<TeamUser | null>(null);
  protected readonly loading = signal(true);
  protected readonly notFound = signal(false);
  protected readonly busy = signal(false);
  protected readonly selected = signal<TeamRole[]>([]);
  protected readonly reason = new FormControl('', { nonNullable: true });
  protected readonly preview = computed(() => permissionPreview(this.selected()));
  protected readonly changed = computed(() => {
    const current = [...(this.user()?.roles ?? [])].sort().join();
    return [...this.selected()].sort().join() !== current;
  });
  /** Há outro administrador ativo além do usuário editado (regra do último administrador) */
  private readonly otherActiveAdmin = signal(false);
  /** Único administrador ativo editando a si mesmo: o perfil de administrador não pode ser desmarcado */
  protected readonly adminLocked = computed(() => {
    const user = this.user();
    return !!user?.isSelf && user.status === 'ACTIVE' && user.roles.includes('TENANT_ADMIN') && !this.otherActiveAdmin();
  });
  /** O próprio usuário está deixando de ser administrador: perde acesso a esta área ao salvar */
  protected readonly leavingAdmin = computed(() => {
    const user = this.user();
    return !!user?.isSelf && user.roles.includes('TENANT_ADMIN') && !this.selected().includes('TENANT_ADMIN');
  });
  protected readonly firstName = computed(() => {
    const user = this.user();
    return (user?.name || user?.email || '').split(/[\s@]/)[0];
  });

  async ngOnInit(): Promise<void> {
    try {
      const data = await this.service.overview(this.token(), this.tenantId());
      if (this.destroyRef.destroyed) return;
      const user = data.users.find((item) => item.membershipId === this.membershipId()) ?? null;
      this.user.set(user);
      this.otherActiveAdmin.set(data.users.some((item) =>
        item.membershipId !== this.membershipId() && item.status === 'ACTIVE' && item.roles.includes('TENANT_ADMIN')));
      this.selected.set(user ? [...user.roles] : []);
      this.notFound.set(!user);
    } catch (error) {
      if (!this.destroyRef.destroyed) {
        this.notFound.set(true);
        this.toast.error(teamError(error));
      }
    } finally {
      if (!this.destroyRef.destroyed) this.loading.set(false);
    }
  }

  protected toggle(role: TeamRole, checked: boolean): void {
    if (role === 'TENANT_ADMIN' && !checked && this.adminLocked()) return;
    this.selected.update((roles) => checked ? [...roles, role] : roles.filter((item) => item !== role));
  }

  protected valid(): boolean {
    if (this.adminLocked() && !this.selected().includes('TENANT_ADMIN')) return false;
    return this.selected().length > 0 && this.changed() && this.reason.value.trim().length >= 5;
  }

  protected async save(): Promise<void> {
    const user = this.user();
    if (!user || this.busy() || !this.valid()) return;
    this.busy.set(true);
    try {
      const roles = [...this.selected()];
      await this.service.updateRoles(this.token(), this.tenantId(), user.membershipId, roles, this.reason.value.trim());
      if (this.destroyRef.destroyed) return;
      if (!user.isSelf) {
        this.toast.success(`Perfis de ${user.name || user.email} atualizados.`);
        await this.back();
        return;
      }
      // A sessão passa a refletir os novos perfis: menu, guardas e telas acompanham sem novo login
      this.context.current.update((current) => current && { ...current, membership: { ...current.membership, roles } });
      if (roles.includes('TENANT_ADMIN')) {
        this.toast.success('Seus perfis foram atualizados.');
        await this.back();
      } else {
        this.toast.success('Seus perfis foram atualizados. Você não administra mais esta igreja.');
        await this.router.navigate(['/tenant', this.tenantSlug()]);
      }
    } catch (error) {
      if (!this.destroyRef.destroyed) this.toast.error(teamError(error));
    } finally {
      if (!this.destroyRef.destroyed) this.busy.set(false);
    }
  }

  protected back(): Promise<boolean> {
    return this.router.navigate(['/tenant', this.tenantSlug(), 'users']);
  }
}
