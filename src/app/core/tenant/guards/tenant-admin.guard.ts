import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../../auth/services/auth.service';
import { TenantContextService } from '../services/tenant-context.service';
import { canOpenRoute } from '../tenant-access';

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

      // avalia a rota inteira (ex.: /tenant/:slug/contributions), não só o primeiro segmento
      const allowed = membership && canOpenRoute(route, membership);
      if (!membership || !allowed) {
        context.current.set(null);
        context.displayName.set('');
        context.status.set('denied');
        return;
      }

      // MFA para quem pode alterar algo nesta igreja (a API calcula pelo acesso dos perfis)
      if (membership.mfa?.required && !membership.mfa.satisfied) {
        await router.navigate(['/two-factor'], { queryParams: { returnUrl: state.url } });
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
