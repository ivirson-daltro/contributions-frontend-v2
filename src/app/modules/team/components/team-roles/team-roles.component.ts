import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, input, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ToastService } from '../../../../core/ui/toast.service';
import { STATUS_LABELS } from '../team/team.component';
import { TEAM_ROLES, TeamRole, TeamUser, permissionPreview } from '../../models/team';
import { teamError } from '../../services/team-errors';
import { TeamService } from '../../services/team.service';

/** Ordem da tela de edição: administrador primeiro */
const EDIT_ORDER: TeamRole[] = ['TENANT_ADMIN', 'TREASURER', 'SECRETARY', 'FISCAL', 'PRESIDENT'];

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
    this.selected.update((roles) => checked ? [...roles, role] : roles.filter((item) => item !== role));
  }

  protected valid(): boolean {
    return !this.user()?.isSelf && this.selected().length > 0 && this.changed() && this.reason.value.trim().length >= 5;
  }

  protected async save(): Promise<void> {
    const user = this.user();
    if (!user || this.busy() || !this.valid()) return;
    this.busy.set(true);
    try {
      await this.service.updateRoles(this.token(), this.tenantId(), user.membershipId, this.selected(), this.reason.value.trim());
      if (this.destroyRef.destroyed) return;
      this.toast.success(`Perfis de ${user.name || user.email} atualizados.`);
      await this.back();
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
