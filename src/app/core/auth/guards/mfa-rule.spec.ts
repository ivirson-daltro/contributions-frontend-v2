import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, convertToParamMap, provideRouter, Router, RouterStateSnapshot, UrlTree } from '@angular/router';
import { vi } from 'vitest';
import { AuthService } from '../services/auth.service';
import { TenantContextService } from '../../tenant/services/tenant-context.service';
import { tenantAdminGuard } from '../../tenant/guards/tenant-admin.guard';
import { enrolledMfaGuard, mfaGuard } from './auth.guard';

/** MFA para os perfis que fazem escrita (RN-2.3) */
describe('regra de MFA nas guardas', () => {
  const authService = {
    getAccessToken: vi.fn(),
    getTotpFactorStatus: vi.fn(),
    getCurrentUser: vi.fn(),
  };
  const state = { url: '/tenant/igreja/members' } as RouterStateSnapshot;

  beforeEach(() => {
    vi.clearAllMocks();
    authService.getAccessToken.mockResolvedValue('token');
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: AuthService, useValue: authService }],
    });
  });

  const run = (guard: typeof mfaGuard, route = {} as ActivatedRouteSnapshot) =>
    TestBed.runInInjectionContext(() => guard(route, state)) as Promise<boolean | UrlTree>;

  it('sem autenticador, a seleção de igreja e as telas da igreja abrem com aal1', async () => {
    authService.getTotpFactorStatus.mockResolvedValue({ factors: [], currentLevel: 'aal1', nextLevel: 'aal1' });
    expect(await run(enrolledMfaGuard)).toBe(true);
  });

  it('quem já ativou o autenticador confirma o código ao entrar', async () => {
    authService.getTotpFactorStatus.mockResolvedValue({
      factors: [{ id: 'f', status: 'verified' }], currentLevel: 'aal1', nextLevel: 'aal2',
    });
    const result = await run(enrolledMfaGuard);
    expect(String(result)).toBe('/two-factor?returnUrl=%2Ftenant%2Figreja%2Fmembers');
  });

  it('o console da plataforma sempre exige MFA', async () => {
    authService.getTotpFactorStatus.mockResolvedValue({ factors: [], currentLevel: 'aal1', nextLevel: 'aal1' });
    expect(String(await run(mfaGuard))).toContain('/two-factor');
  });

  describe('na igreja', () => {
    const route = {
      paramMap: convertToParamMap({ slug: 'igreja' }),
      data: { memberAccess: true },
      firstChild: null,
    } as unknown as ActivatedRouteSnapshot;
    const profile = (required: boolean, satisfied: boolean, roles: string[], permissions: string[]) => ({
      user: { id: 'u', email: 'a@b.c', displayName: 'Ana' },
      memberships: [{
        tenantId: 't', slug: 'igreja', name: 'Igreja', status: 'ACTIVE', roles, permissions,
        mfa: { required, satisfied },
      }],
    });

    it('perfil que altera dados sem aal2 vai para a verificação, voltando para a mesma tela', async () => {
      authService.getCurrentUser.mockResolvedValue(
        profile(true, false, ['SECRETARY'], ['members:read-list', 'members:write']),
      );
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
      const context = TestBed.inject(TenantContextService);
      expect(await run(tenantAdminGuard, route)).toBe(true);
      await vi.waitFor(() =>
        expect(navigate).toHaveBeenCalledWith(['/two-factor'], { queryParams: { returnUrl: '/tenant/igreja/members' } }),
      );
      expect(context.current()).toBeNull();
    });

    it('perfil só de consulta entra sem MFA', async () => {
      authService.getCurrentUser.mockResolvedValue(profile(false, false, ['FISCAL'], ['members:read-list']));
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
      const context = TestBed.inject(TenantContextService);
      await run(tenantAdminGuard, route);
      await vi.waitFor(() => expect(context.status()).toBe('ready'));
      expect(navigate).not.toHaveBeenCalled();
    });
  });
});
