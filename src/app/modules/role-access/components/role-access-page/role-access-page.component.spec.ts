import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { vi } from 'vitest';
import { TenantContextService } from '../../../../core/tenant/services/tenant-context.service';
import { ToastService } from '../../../../core/ui/toast.service';
import { RoleAccessService, RoleAccessView } from '../../services/role-access.service';
import { RoleAccessPageComponent } from './role-access-page.component';

function view(overrides: Partial<RoleAccessView['access']> = {}): RoleAccessView {
  const defaults = {
    SECRETARY: { dashboard: 'READ', members: 'WRITE', contributions: 'NONE', ebd: 'READ' },
    FISCAL: { dashboard: 'READ', members: 'READ', contributions: 'READ', ebd: 'NONE' },
  } as RoleAccessView['defaults'];
  return {
    roles: ['SECRETARY', 'FISCAL'],
    modules: [
      { key: 'dashboard', hasWrite: false }, { key: 'members', hasWrite: true },
      { key: 'contributions', hasWrite: true }, { key: 'ebd', hasWrite: true },
    ],
    defaults,
    access: { ...structuredClone(defaults), ...overrides } as RoleAccessView['access'],
  };
}

describe('RoleAccessPageComponent', () => {
  const service = { get: vi.fn(), save: vi.fn() };
  const toast = { success: vi.fn(), error: vi.fn(), warning: vi.fn() };
  let fixture: ComponentFixture<RoleAccessPageComponent>;
  let element: HTMLElement;

  const select = (label: string) => element.querySelector<HTMLSelectElement>(`select[aria-label="${label}"]`)!;
  const button = (text: string) => [...element.querySelectorAll('button')].find((item) => item.textContent?.trim() === text)!;

  async function render(initial: RoleAccessView) {
    service.get.mockReset().mockResolvedValue(initial);
    service.save.mockReset();
    vi.clearAllMocks();
    TestBed.configureTestingModule({
      imports: [RoleAccessPageComponent],
      providers: [{ provide: RoleAccessService, useValue: service }, { provide: ToastService, useValue: toast }],
    });
    TestBed.inject(TenantContextService).current.set({
      accessToken: 'token', userId: 'user', canSwitchChurch: false,
      membership: { tenantId: 'tenant', slug: 'igreja', name: 'Igreja', status: 'ACTIVE', roles: ['TENANT_ADMIN'] },
    });
    fixture = TestBed.createComponent(RoleAccessPageComponent);
    element = fixture.nativeElement;
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(element.querySelector('table')).not.toBeNull();
    });
  }

  it('shows the matrix by module and role, with read-only modules limited to two levels', async () => {
    await render(view());
    expect(service.get).toHaveBeenCalledWith('token', 'tenant');
    expect(element.textContent).toContain('O administrador da igreja tem sempre acesso total');
    expect(element.querySelector('thead')!.textContent).toContain('Secretário');
    expect(select('Contribuições · Secretário').value).toBe('NONE');
    expect([...select('Visão geral · Fiscal').options].map((option) => option.value)).toEqual(['NONE', 'READ']);
    expect([...select('Membros · Fiscal').options].map((option) => option.textContent?.trim()))
      .toEqual(['Sem acesso', 'Só ver', 'Ver e alterar']);
    expect(button('Salvar alterações').disabled).toBe(true);
    expect(button('Restaurar padrão').disabled).toBe(true);
  });

  it('saves the adjusted matrix and marks what differs from the default', async () => {
    await render(view());
    const cell = select('Contribuições · Secretário');
    cell.value = 'READ';
    cell.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(cell.closest('td')!.classList).toContain('changed');
    expect(cell.closest('td')!.textContent).toContain('Padrão: Sem acesso');

    const saved = view({ SECRETARY: { dashboard: 'READ', members: 'WRITE', contributions: 'READ', ebd: 'READ' } });
    service.save.mockResolvedValue(saved);
    button('Salvar alterações').click();
    await vi.waitFor(() => expect(toast.success).toHaveBeenCalled());
    expect(service.save).toHaveBeenCalledWith('token', 'tenant', expect.objectContaining({
      SECRETARY: expect.objectContaining({ contributions: 'READ' }),
    }));
    fixture.detectChanges();
    expect(button('Salvar alterações').disabled).toBe(true);
    expect(button('Restaurar padrão').disabled).toBe(false);
  });

  it('restores the defaults locally before saving', async () => {
    await render(view({ FISCAL: { dashboard: 'NONE', members: 'NONE', contributions: 'NONE', ebd: 'NONE' } }));
    expect(select('Membros · Fiscal').value).toBe('NONE');
    button('Restaurar padrão').click();
    fixture.detectChanges();
    expect(select('Membros · Fiscal').value).toBe('READ');
    expect(button('Salvar alterações').disabled).toBe(false);
    expect(service.save).not.toHaveBeenCalled();
  });

  it('keeps the draft and explains when saving fails', async () => {
    await render(view());
    const cell = select('Escola Bíblica · Secretário');
    cell.value = 'WRITE';
    cell.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    service.save.mockRejectedValue(new HttpErrorResponse({ status: 403 }));
    button('Salvar alterações').click();
    await vi.waitFor(() => expect(toast.error).toHaveBeenCalledWith('Só o administrador da igreja pode alterar o acesso dos perfis.'));
    fixture.detectChanges();
    expect(select('Escola Bíblica · Secretário').value).toBe('WRITE');
  });

  it('offers a retry when loading fails', async () => {
    service.get.mockReset().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(view());
    TestBed.configureTestingModule({
      imports: [RoleAccessPageComponent],
      providers: [{ provide: RoleAccessService, useValue: service }, { provide: ToastService, useValue: toast }],
    });
    TestBed.inject(TenantContextService).current.set({
      accessToken: 'token', userId: 'user', canSwitchChurch: false,
      membership: { tenantId: 'tenant', slug: 'igreja', name: 'Igreja', status: 'ACTIVE', roles: ['TENANT_ADMIN'] },
    });
    fixture = TestBed.createComponent(RoleAccessPageComponent);
    element = fixture.nativeElement;
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(element.textContent).toContain('Não foi possível carregar o acesso dos perfis.');
    });
    button('Tentar novamente').click();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(element.querySelector('table')).not.toBeNull();
    });
  });
});
