import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { TenantContextService } from '../../../../core/tenant/services/tenant-context.service';
import { ProfileComponent } from '../profile/profile.component';
import { SecurityComponent } from '../security/security.component';

@Component({
  selector: 'app-profile-page',
  imports: [ProfileComponent],
  template: `
    @for (tenant of tenants(); track tenant) {
      <app-profile [token]="tenant.accessToken" [tenantId]="tenant.membership.tenantId" [tenantSlug]="tenant.membership.slug" />
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProfilePageComponent {
  private readonly context = inject(TenantContextService);
  protected readonly tenants = computed(() => {
    const tenant = this.context.current();
    return tenant ? [tenant] : [];
  });
}

@Component({
  selector: 'app-security-page',
  imports: [SecurityComponent],
  template: `
    @for (tenant of tenants(); track tenant) {
      <app-security [mfaRequired]="tenant.membership.mfa?.required ?? false" />
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SecurityPageComponent {
  private readonly context = inject(TenantContextService);
  protected readonly tenants = computed(() => {
    const tenant = this.context.current();
    return tenant ? [tenant] : [];
  });
}
