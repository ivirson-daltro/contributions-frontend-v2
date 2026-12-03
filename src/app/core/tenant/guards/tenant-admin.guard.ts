import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../../auth/services/auth.service';
import { TenantContextService } from '../services/tenant-context.service';
import { canManageMembers, canReadAudit, canReadClosings, canReadDocuments, canReadEbd, canReadExpenses, canReadPayables } from '../tenant-access';

export const tenantAdminGuard: CanActivateFn = (route, state) => {
  const authService = inject(AuthService);
  const context = inject(TenantContextService);
  const router = inject(Router);
  const slug = route.paramMap.get('slug');
  const validationRequest = context.beginValidation();

  if (!slug) {
    context.status.set('denied');
    return true;
  }

  void (async () => {
    try {
      const accessToken = await authService.getAccessToken();
      if (!context.isCurrentValidation(validationRequest)) return;
      if (!accessToken) {
        await router.navigate(['/login']);
        return;
      }

      const profile = await authService.getCurrentUser(accessToken);
      if (!context.isCurrentValidation(validationRequest)) return;

      const membership = profile.memberships.find(
        (item) => item.slug === slug && item.status === 'ACTIVE',
      );

      const allowed = membership && (route.data['accountAccess'] ? true : route.data['memberAccess']
        ? canManageMembers(membership.roles)
        : route.data['expenseAccess']
          ? canReadExpenses(membership.roles)
          : route.data['payableAccess']
            ? canReadPayables(membership.roles)
          : route.data['auditAccess']
            ? canReadAudit(membership.roles)
          : route.data['closingAccess']
            ? canReadClosings(membership.roles)
          : route.data['documentAccess']
            ? canReadDocuments(membership.roles)
          : route.data['ebdAccess']
            ? canReadEbd(membership.roles)
          : membership.roles.includes('TENANT_ADMIN'));
      if (!membership || !allowed) {
        context.current.set(null);
        context.displayName.set('');
        context.status.set('denied');
        return;
      }

      context.current.set({
        accessToken,
        userId: profile.user.id,
        membership,
        canSwitchChurch: profile.memberships.some(
          (item) => item.status === 'ACTIVE' && item.tenantId !== membership.tenantId,
        ),
      });
      context.displayName.set(profile.user.displayName || profile.user.email || 'Administrador');
      context.status.set('ready');
    } catch {
      if (!context.isCurrentValidation(validationRequest)) return;
      context.current.set(null);
      context.displayName.set('');
      context.status.set('error');
    }
  })();

  return true;
};
