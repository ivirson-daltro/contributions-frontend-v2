import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { TenantContextService } from '../../../../core/tenant/services/tenant-context.service';
import { ExpensesComponent } from '../expenses/expenses.component';

@Component({
  selector: 'app-expenses-page',
  imports: [ExpensesComponent],
  template: `
    @for (tenant of tenants(); track tenant) {
      <app-expenses [accessToken]="tenant.accessToken" [tenantId]="tenant.membership.tenantId" [roles]="tenant.membership.roles" [permissions]="tenant.membership.permissions" />
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ExpensesPageComponent {
  private readonly context = inject(TenantContextService);
  protected readonly tenants = computed(() => {
    const tenant = this.context.current();
    return tenant ? [tenant] : [];
  });
}
