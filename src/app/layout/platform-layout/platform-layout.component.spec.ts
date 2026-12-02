import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { AuthService } from '../../core/auth/services/auth.service';
import { ToastService } from '../../core/ui/toast.service';
import { PlatformContextService } from '../../modules/platform/services/platform-context.service';
import { PlatformService } from '../../modules/platform/services/platform.service';
import { PlatformLayoutComponent } from './platform-layout.component';

describe('PlatformLayoutComponent', () => {
  const auth = { getAccessToken: vi.fn(), signOut: vi.fn() };
  const platform = { listAdmins: vi.fn() };
  const toast = { error: vi.fn(), success: vi.fn(), warning: vi.fn() };
  let fixture: ComponentFixture<PlatformLayoutComponent>;

  async function render() {
    TestBed.configureTestingModule({ imports: [PlatformLayoutComponent], providers: [
      provideRouter([]), { provide: AuthService, useValue: auth }, { provide: PlatformService, useValue: platform },
      { provide: ToastService, useValue: toast },
    ] });
    fixture = TestBed.createComponent(PlatformLayoutComponent);
    fixture.detectChanges();
    const component = fixture.componentInstance as unknown as Record<string, any>;
    await vi.waitFor(() => expect(component['view']()).not.toBe('loading'));
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  beforeEach(() => {
    vi.clearAllMocks();
    auth.getAccessToken.mockResolvedValue('token');
    auth.signOut.mockResolvedValue(undefined);
  });
  afterEach(() => fixture?.destroy());

  it('validates the global admin and shows the console navigation', async () => {
    platform.listAdmins.mockResolvedValue({ items: [
      { userId: 'u1', name: 'Marina Costa', email: 'm@x.com', status: 'ACTIVE', mfaEnabled: true, createdAt: '', isSelf: true },
    ] });
    const host = await render();
    expect(platform.listAdmins).toHaveBeenCalledWith('token');
    expect(TestBed.inject(PlatformContextService).token()).toBe('token');
    const text = host.textContent!.replace(/\s+/g, ' ');
    expect(text).toContain('Marina Costa');
    expect(text).toContain('Admin global · MFA ativo');
    expect(Array.from(host.querySelectorAll('.navigation-item')).map((link) => link.getAttribute('href')))
      .toEqual(['/platform/tenants', '/platform/admins', '/platform/audit']);
    expect(host.querySelector('router-outlet')).not.toBeNull();
  });

  it('shows the Eklesis logo for the selected theme', async () => {
    window.localStorage.removeItem('ibg.dashboard.theme');
    platform.listAdmins.mockResolvedValue({ items: [] });
    const host = await render();
    const logo = host.querySelector('.tenant-brand img');
    expect(logo?.getAttribute('src')).toBe('/eklesis-horizontal.svg');
    host.querySelector<HTMLButtonElement>('.theme-toggle')!.click();
    fixture.detectChanges();
    expect(logo?.getAttribute('src')).toBe('/eklesis-negativo.svg');
    window.localStorage.removeItem('ibg.dashboard.theme');
  });

  it('denies accounts that are not global admins', async () => {
    platform.listAdmins.mockRejectedValue(new HttpErrorResponse({ status: 403, error: { code: 'FORBIDDEN' } }));
    const host = await render();
    expect(host.textContent).toContain('exclusiva para administradores globais');
    expect(host.querySelector('router-outlet')).toBeNull();
  });

  it('sends sessions without MFA to the verification step', async () => {
    platform.listAdmins.mockRejectedValue(new HttpErrorResponse({ status: 403, error: { code: 'MFA_REQUIRED' } }));
    TestBed.configureTestingModule({ imports: [PlatformLayoutComponent], providers: [
      provideRouter([]), { provide: AuthService, useValue: auth }, { provide: PlatformService, useValue: platform },
      { provide: ToastService, useValue: toast },
    ] });
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture = TestBed.createComponent(PlatformLayoutComponent);
    fixture.detectChanges();
    await vi.waitFor(() => expect(navigate).toHaveBeenCalledWith(['/two-factor'], { queryParams: { returnUrl: '/' } }));
  });
});
