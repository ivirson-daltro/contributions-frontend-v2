import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { ToastService } from '../../../../core/ui/toast.service';
import { PlatformContextService } from '../../services/platform-context.service';
import { PlatformService } from '../../services/platform.service';
import { TenantCreateComponent, slugify } from './tenant-create.component';

describe('TenantCreateComponent', () => {
  const platform = { createTenant: vi.fn() };
  const toast = { error: vi.fn(), success: vi.fn(), warning: vi.fn() };
  let fixture: ComponentFixture<TenantCreateComponent>;

  function render() {
    TestBed.configureTestingModule({ imports: [TenantCreateComponent], providers: [
      provideRouter([]), { provide: PlatformService, useValue: platform }, { provide: ToastService, useValue: toast },
    ] });
    TestBed.inject(PlatformContextService).token.set('token');
    fixture = TestBed.createComponent(TenantCreateComponent);
    fixture.detectChanges();
    return { host: fixture.nativeElement as HTMLElement, component: fixture.componentInstance as unknown as Record<string, any> };
  }

  function type(host: HTMLElement, name: string, value: string) {
    const input = host.querySelector<HTMLInputElement>(`[formcontrolname="${name}"]`)!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
  }

  beforeEach(() => vi.clearAllMocks());
  afterEach(() => fixture?.destroy());

  it('suggests a valid slug from the name', () => {
    expect(slugify('Comunidade Luz e Vida!')).toBe('comunidade-luz-e-vida');
    expect(slugify('  Igreja São João  ')).toBe('igreja-sao-joao');
  });

  it('walks the three steps and shows the invitation link once', async () => {
    platform.createTenant.mockResolvedValue({
      tenant: { id: 't1', slug: 'luz-e-vida', name: 'Comunidade Luz e Vida', status: 'TRIAL', timezone: 'America/Bahia' },
      invite: { token: 'invite_abc', expiresAt: '2026-12-09T12:00:00Z', email: 'lucas@exemplo.com', roles: ['TENANT_ADMIN'] },
    });
    const { host, component } = render();
    type(host, 'name', 'Luz e Vida');
    expect(component['tenantForm'].controls.slug.value).toBe('luz-e-vida');
    type(host, 'slug', 'Luz_E-Vida');
    expect(component['tenantForm'].controls.slug.value).toBe('luze-vida');
    type(host, 'name', 'Comunidade Luz e Vida');
    expect(component['tenantForm'].controls.slug.value).toBe('luze-vida');
    type(host, 'slug', 'luz-e-vida');
    type(host, 'document', '12345678000190');
    component['tenantForm'].controls.timezone.setValue('America/Bahia');
    host.querySelector('form')!.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
    expect(component['step']()).toBe(2);
    expect(host.textContent).toContain('Bahia (America/Bahia)');

    component['adminForm'].setValue({ name: 'Lucas Ferreira', email: 'Lucas@Exemplo.com' });
    host.querySelector('form')!.dispatchEvent(new Event('submit'));
    await vi.waitFor(() => expect(platform.createTenant).toHaveBeenCalledWith('token', {
      name: 'Comunidade Luz e Vida', slug: 'luz-e-vida', document: '12345678000190', timezone: 'America/Bahia',
      adminName: 'Lucas Ferreira', adminEmail: 'lucas@exemplo.com',
    }));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(host.textContent).toContain('Comunidade Luz e Vida está pronta');
    expect(host.querySelector<HTMLInputElement>('.pc-link')!.value).toBe(`${window.location.origin}/accept-invite?token=invite_abc`);

    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    component['finish']();
    expect(navigate).toHaveBeenCalledWith(['/platform/tenants']);
  });

  it('blocks reserved slugs and returns to the first step when the slug is taken', async () => {
    const { component } = render();
    component['tenantForm'].patchValue({ name: 'Igreja', slug: 'admin' });
    component['next']();
    expect(component['step']()).toBe(1);
    expect(component['tenantForm'].controls.slug.hasError('reserved')).toBe(true);

    component['tenantForm'].patchValue({ slug: 'igreja' });
    component['next']();
    component['adminForm'].setValue({ name: 'Ana', email: 'ana@exemplo.com' });
    platform.createTenant.mockRejectedValue(new HttpErrorResponse({ status: 409, error: { code: 'SLUG_TAKEN' } }));
    await component['create']();
    expect(toast.warning).toHaveBeenCalledWith('Este identificador já está em uso. Escolha outro.');
    expect(component['step']()).toBe(1);
  });
});
