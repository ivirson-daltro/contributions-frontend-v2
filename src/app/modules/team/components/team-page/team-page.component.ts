import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { map } from 'rxjs';
import { TenantContextService } from '../../../../core/tenant/services/tenant-context.service';
import { TeamRolesComponent } from '../team-roles/team-roles.component';
import { TeamComponent } from '../team/team.component';

@Component({
  selector: 'app-team-page',
  imports: [TeamComponent],
  template: `
    @for (tenant of tenants(); track tenant.membership.tenantId) {
      <app-team [token]="tenant.accessToken" [tenantId]="tenant.membership.tenantId"
        [tenantSlug]="tenant.membership.slug" [tenantName]="tenant.membership.name" />
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TeamPageComponent {
  private readonly context = inject(TenantContextService);
  protected readonly tenants = computed(() => {
    const tenant = this.context.current();
    return tenant ? [tenant] : [];
  });
}

@Component({
  selector: 'app-team-roles-page',
  imports: [TeamRolesComponent],
  template: `
    @for (tenant of tenants(); track tenant.membership.tenantId) {
      @if (membershipId(); as id) {
        <app-team-roles [token]="tenant.accessToken" [tenantId]="tenant.membership.tenantId"
          [tenantSlug]="tenant.membership.slug" [membershipId]="id" />
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TeamRolesPageComponent {
  private readonly context = inject(TenantContextService);
  protected readonly membershipId = toSignal(inject(ActivatedRoute).paramMap.pipe(map((params) => params.get('membershipId'))));
  protected readonly tenants = computed(() => {
    const tenant = this.context.current();
    return tenant ? [tenant] : [];
  });
}
