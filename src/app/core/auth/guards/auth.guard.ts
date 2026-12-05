import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';

export const authenticatedGuard: CanActivateFn = async (_route, state) => {
  const authService = inject(AuthService);
  const router = inject(Router);

  const accessToken = await authService.getAccessToken();
  return accessToken
    ? true
    : router.createUrlTree(['/login']);
};

/** MFA sempre obrigatório (console da plataforma) */
export const mfaGuard: CanActivateFn = async (_route, state) => {
  const authService = inject(AuthService);
  const router = inject(Router);

  const accessToken = await authService.getAccessToken();
  if (!accessToken) {
    return router.createUrlTree(['/login']);
  }

  try {
    const status = await authService.getTotpFactorStatus();
    return status.currentLevel === 'aal2'
      ? true
      : router.createUrlTree(['/two-factor'], { queryParams: { returnUrl: state.url } });
  } catch {
    return router.createUrlTree(['/login']);
  }
};

/**
 * Quem já ativou o autenticador confirma o código ao entrar, mesmo que o perfil não exija MFA.
 * A exigência por igreja (perfis que alteram dados) fica no tenantAdminGuard, que conhece a associação.
 */
export const enrolledMfaGuard: CanActivateFn = async (_route, state) => {
  const authService = inject(AuthService);
  const router = inject(Router);

  const accessToken = await authService.getAccessToken();
  if (!accessToken) {
    return router.createUrlTree(['/login']);
  }

  try {
    const status = await authService.getTotpFactorStatus();
    return status.nextLevel === 'aal2' && status.currentLevel !== 'aal2'
      ? router.createUrlTree(['/two-factor'], { queryParams: { returnUrl: state.url } })
      : true;
  } catch {
    return router.createUrlTree(['/login']);
  }
};
