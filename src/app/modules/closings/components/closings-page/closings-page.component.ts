import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { TenantContextService } from '../../../../core/tenant/services/tenant-context.service';
import { MonthlyClosingComponent } from '../monthly-closing/monthly-closing.component';

@Component({
  selector: 'app-closings-page',
  imports: [MonthlyClosingComponent],
  template: `
    @for (tenant of tenants(); track tenant) {
      <app-monthly-closing [token]="tenant.accessToken" [tenantId]="tenant.membership.tenantId" [roles]="tenant.membership.roles" [permissions]="tenant.membership.permissions" />
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ClosingsPageComponent {
  private readonly context = inject(TenantContextService);
  protected readonly tenants = computed(() => {
    const tenant = this.context.current();
    return tenant ? [tenant] : [];
  });
}
