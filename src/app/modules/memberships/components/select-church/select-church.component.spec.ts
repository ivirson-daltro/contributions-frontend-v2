import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { vi } from 'vitest';
import { AuthService } from '../../../../core/auth/services/auth.service';
import { SelectChurchComponent } from './select-church.component';
import { ToastService } from '../../../../core/ui/toast.service';

describe('SelectChurchComponent', () => {
  const authService = {
    getAccessToken: vi.fn(),
    getCurrentUser: vi.fn(),
  };

  beforeEach(async () => {
    authService.getAccessToken.mockReset().mockResolvedValue('access-token');
    authService.getCurrentUser.mockReset().mockResolvedValue({
      user: { id: 'user-id', email: 'admin@example.com', displayName: 'Admin' },
      memberships: [
        {
          tenantId: 'tenant-id',
          slug: 'igreja-central',
          name: 'Igreja Central',
          status: 'ACTIVE',
          roles: ['TENANT_ADMIN'],
        },
      ],
    });

    await TestBed.configureTestingModule({
      imports: [SelectChurchComponent],
      providers: [provideRouter([]), { provide: AuthService, useValue: authService }],
    }).compileComponents();
  });

  it('should list active churches and navigate to the selected tenant dashboard', async () => {
    authService.getCurrentUser.mockResolvedValue({
      user: { id: 'user-id', email: 'admin@example.com', displayName: 'Admin' },
      memberships: [
        {
          tenantId: 'tenant-id',
          slug: 'igreja-central',
          name: 'Igreja Central',
          status: 'ACTIVE',
          roles: ['TENANT_ADMIN'],
        },
        {
          tenantId: 'another-tenant-id',
          slug: 'outra-igreja',
          name: 'Outra Igreja',
          status: 'ACTIVE',
          roles: ['TENANT_ADMIN'],
        },
      ],
    });
    const fixture = TestBed.createComponent(SelectChurchComponent);
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    fixture.detectChanges();
    await fixture.whenStable();
    await vi.waitFor(() => expect(authService.getCurrentUser).toHaveBeenCalledWith('access-token'));
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    expect(element.textContent).toContain('Igreja Central');
    expect(element.textContent).toContain('Outra Igreja');

    element.querySelector<HTMLInputElement>('input[type="radio"]')!.click();
    fixture.detectChanges();
    element.querySelector<HTMLButtonElement>('button')!.click();

    expect(navigate).toHaveBeenCalledWith(['/tenant', 'igreja-central']);
  });

  it('should navigate directly when there is only one active tenant-admin church', async () => {
    const fixture = TestBed.createComponent(SelectChurchComponent);
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    fixture.detectChanges();
    await fixture.whenStable();
    await vi.waitFor(() => expect(authService.getCurrentUser).toHaveBeenCalledWith('access-token'));

    expect(navigate).toHaveBeenCalledWith(['/tenant', 'igreja-central']);
  });

  it('routes to the first area the membership can open (dashboard, members or EBD)', async () => {
    authService.getCurrentUser.mockResolvedValue({
      user: { id: 'user-id', email: 'member@example.com', displayName: 'Member' },
      memberships: [
        {
          tenantId: 'tenant-id',
          slug: 'igreja-central',
          name: 'Igreja Central',
          status: 'ACTIVE',
          roles: ['TREASURER'],
        },
      ],
    });
    const fixture = TestBed.createComponent(SelectChurchComponent);
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    fixture.detectChanges();
    await fixture.whenStable();
    await vi.waitFor(() => expect(authService.getCurrentUser).toHaveBeenCalledWith('access-token'));
    fixture.detectChanges();

    // tesoureiro tem o painel (dashboard:read)
    expect(navigate).toHaveBeenCalledWith(['/tenant', 'igreja-central']);
  });

  it('follows the access adjusted by the church instead of the role defaults', async () => {
    authService.getCurrentUser.mockResolvedValue({
      user: { id: 'user-id', email: 'member@example.com', displayName: 'Member' },
      memberships: [{ tenantId: 'tenant-id', slug: 'igreja-central', name: 'Igreja Central', status: 'ACTIVE',
        roles: ['TREASURER'], permissions: ['members:read-list', 'members:manage'] }],
    });
    const fixture = TestBed.createComponent(SelectChurchComponent);
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture.detectChanges();
    await fixture.whenStable();
    await vi.waitFor(() => expect(navigate).toHaveBeenCalledWith(['/tenant', 'igreja-central', 'members']));
  });

  it('does not open management for a membership without any allowed area', async () => {
    authService.getCurrentUser.mockResolvedValue({
      user: { id: 'user-id', email: 'member@example.com', displayName: 'Member' },
      memberships: [{ tenantId: 'tenant-id', slug: 'igreja-central', name: 'Igreja Central', status: 'ACTIVE', roles: ['FISCAL'], permissions: [] }],
    });
    const fixture = TestBed.createComponent(SelectChurchComponent);
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture.detectChanges();
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(element.querySelector('input[type="radio"]')).not.toBeNull();
    });
    element.querySelector<HTMLInputElement>('input[type="radio"]')!.click();
    fixture.detectChanges();
    element.querySelector<HTMLButtonElement>('button')!.click();
    expect(navigate).not.toHaveBeenCalled();
    expect(TestBed.inject(ToastService).toasts().some((toast) => toast.message.includes('não está disponível'))).toBe(true);
  });

  it('should return to login when there are no active church memberships', async () => {
    authService.getCurrentUser.mockResolvedValue({
      user: { id: 'user-id', email: 'user@example.com', displayName: 'User' },
      memberships: [],
    });
    const fixture = TestBed.createComponent(SelectChurchComponent);
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    fixture.detectChanges();
    await fixture.whenStable();
    await vi.waitFor(() => expect(authService.getCurrentUser).toHaveBeenCalledWith('access-token'));

    expect(navigate).toHaveBeenCalledWith(['/login']);
  });
});
