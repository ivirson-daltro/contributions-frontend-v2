import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { TenantContextService } from '../../../../core/tenant/services/tenant-context.service';
import { AuditLogComponent } from '../audit-log/audit-log.component';

@Component({
  selector: 'app-audit-page',
  imports: [AuditLogComponent],
  template: `
    @for (tenant of tenants(); track tenant) {
      <app-audit-log [token]="tenant.accessToken" [tenantId]="tenant.membership.tenantId" />
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AuditPageComponent {
  private readonly context = inject(TenantContextService);
  protected readonly tenants = computed(() => {
    const tenant = this.context.current();
    return tenant ? [tenant] : [];
  });
}
