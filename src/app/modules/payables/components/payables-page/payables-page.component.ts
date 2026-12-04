import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { TenantContextService } from '../../../../core/tenant/services/tenant-context.service';
import { PayablesComponent } from '../payables/payables.component';

@Component({
  selector: 'app-payables-page',
  imports: [PayablesComponent],
  template: `
    @for (tenant of tenants(); track tenant) {
      <app-payables [token]="tenant.accessToken" [tenantId]="tenant.membership.tenantId" [roles]="tenant.membership.roles" [permissions]="tenant.membership.permissions" />
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PayablesPageComponent {
  private readonly context = inject(TenantContextService);
  protected readonly tenants = computed(() => {
    const tenant = this.context.current();
    return tenant ? [tenant] : [];
  });
}
