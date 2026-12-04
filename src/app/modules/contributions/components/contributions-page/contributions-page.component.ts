import { Component, computed, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { TenantContextService } from '../../../../core/tenant/services/tenant-context.service';
import { ContributionsComponent } from '../contributions/contributions.component';
import { canGenerateContributionsReport, canWriteContributions } from '../../../../core/tenant/tenant-access';

@Component({
  selector: 'app-contributions-page',
  imports: [ContributionsComponent],
  template: `
    @for (tenant of tenants(); track tenant) {
      <app-contributions
        [accessToken]="tenant.accessToken"
        [tenantId]="tenant.membership.tenantId"
        [openOnLoad]="openOnLoad"
        [canWrite]="canWrite(tenant.membership)"
        [canReport]="canReport(tenant.membership)"
      />
    }
  `,
})
export class ContributionsPageComponent {
  private readonly context = inject(TenantContextService);
  // A new validated context must recreate the list and form when the route is reused.
  protected readonly tenants = computed(() => {
    const tenant = this.context.current();
    return tenant ? [tenant] : [];
  });
  protected readonly canWrite = canWriteContributions;
  protected readonly canReport = canGenerateContributionsReport;
  protected readonly openOnLoad = inject(ActivatedRoute).snapshot.queryParamMap.get('new') === '1';
}
