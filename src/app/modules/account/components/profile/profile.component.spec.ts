import { HttpErrorResponse } from '@angular/common/http';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { TenantContextService } from '../../../../core/tenant/services/tenant-context.service';
import { ToastService } from '../../../../core/ui/toast.service';
import { Profile } from '../../models/profile';
import { ProfileService } from '../../services/profile.service';
import { ProfileComponent } from './profile.component';

const linked: Profile = {
  displayName: 'Ana',
  loginEmail: 'ana@login.com',
  avatarUpdatedAt: null,
  member: {
    id: 'mem1', name: 'Ana Martins', email: 'ana@casa.com', phone: '11998723104', gender: 'Feminino', birthDate: '1990-05-01', zipCode: '01310100',
    memberType: 'Membro', status: 'ACTIVE', entryDate: '2002-04-28', baptismDate: null,
    street: 'Avenida Paulista', number: '1000', complement: null, neighborhood: 'Bela Vista', city: 'São Paulo', state: 'SP',
  },
};

describe('ProfileComponent', () => {
  const service = { get: vi.fn(), update: vi.fn(), getAvatar: vi.fn(), uploadAvatar: vi.fn(), removeAvatar: vi.fn() };
  const toast = { error: vi.fn(), success: vi.fn(), warning: vi.fn() };
  let fixture: ComponentFixture<ProfileComponent>;

  async function render(profile: Profile) {
    service.get.mockResolvedValue(profile);
    TestBed.configureTestingModule({ imports: [ProfileComponent], providers: [
      provideRouter([]), provideHttpClient(), provideHttpClientTesting(),
      { provide: ProfileService, useValue: service }, { provide: ToastService, useValue: toast },
    ] });
    fixture = TestBed.createComponent(ProfileComponent);
    fixture.componentRef.setInput('token', 'token');
    fixture.componentRef.setInput('tenantId', 'tenant');
    fixture.componentRef.setInput('tenantSlug', 'graca');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return { host: fixture.nativeElement as HTMLElement, component: fixture.componentInstance as unknown as Record<string, any> };
  }

  beforeEach(() => vi.clearAllMocks());
  afterEach(() => fixture?.destroy());

  it('edits the display name and the linked member contact', async () => {
    const { host, component } = await render(linked);
    const form = component['form'];
    expect(host.querySelector('h1')?.textContent).toContain('Meu perfil');
    expect(form.getRawValue()).toMatchObject({ displayName: 'Ana', email: 'ana@casa.com', phone: '(11) 9 9872-3104', gender: 'Feminino', birthDate: '1990-05-01', zipCode: '01310-100', state: 'SP' });
    const record = host.querySelector('.church-record')!.textContent!.replace(/\s+/g, ' ');
    expect(record).toContain('Nome no cadastroAna Martins');
    expect(record).toContain('TipoMembro');
    expect(record).toContain('SituaçãoAtivo');
    expect(record).toContain('Data de entrada28/04/2002');
    expect(record).toContain('Data de batismoNão informado');
    expect(host.querySelector('a[href="/tenant/graca/account/security"]')?.textContent).toContain('Segurança');

    service.update.mockResolvedValue({ ...linked, displayName: 'Ana Martins', member: { ...linked.member!, complement: 'Apto 42' } });
    form.patchValue({ displayName: '  Ana Martins ', complement: 'Apto 42', email: '' });
    host.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    await vi.waitFor(() => expect(service.update).toHaveBeenCalled());
    expect(service.update).toHaveBeenCalledWith('token', 'tenant', {
      displayName: 'Ana Martins',
      contact: {
        email: null, phone: '(11) 9 9872-3104', gender: 'Feminino', birthDate: '1990-05-01', zipCode: '01310-100', street: 'Avenida Paulista', number: '1000',
        complement: 'Apto 42', neighborhood: 'Bela Vista', city: 'São Paulo', state: 'SP',
      },
    });
    await vi.waitFor(() => expect(toast.success).toHaveBeenCalledWith('Perfil atualizado.'));
    expect(TestBed.inject(TenantContextService).displayName()).toBe('Ana Martins');
  });

  it('blocks invalid data and discards changes on cancel', async () => {
    const { component } = await render(linked);
    component['form'].patchValue({ displayName: 'A', email: 'invalido' });
    await component['save']();
    expect(service.update).not.toHaveBeenCalled();
    expect(component['invalid']('displayName')).toBe(true);
    expect(component['invalid']('email')).toBe(true);
    component['cancel']();
    expect(component['form'].getRawValue().displayName).toBe('Ana');
  });

  it('fills the address from the CEP lookup', async () => {
    const { host, component } = await render({ ...linked, member: { ...linked.member!, zipCode: null, street: null, city: null, state: null } });
    const input = host.querySelector<HTMLInputElement>('input[formcontrolname="zipCode"]')!;
    input.value = '40010000';
    input.dispatchEvent(new Event('input'));
    TestBed.inject(HttpTestingController).expectOne('https://viacep.com.br/ws/40010000/json/')
      .flush({ logradouro: 'Rua Chile', bairro: 'Centro', localidade: 'Salvador', uf: 'BA' });
    await vi.waitFor(() => expect(component['form'].getRawValue()).toMatchObject({ zipCode: '40010-000', street: 'Rua Chile', city: 'Salvador', state: 'BA' }));
  });

  it('only edits the display name when no member is linked', async () => {
    const { host, component } = await render({ displayName: null, loginEmail: 'bia@login.com', avatarUpdatedAt: null, member: null });
    expect(host.textContent).toContain('Sem cadastro de membro vinculado');
    expect(host.querySelector('input[formcontrolname="phone"]')).toBeNull();
    service.update.mockRejectedValue(new HttpErrorResponse({ status: 422, error: { code: 'MEMBER_NOT_LINKED' } }));
    component['form'].patchValue({ displayName: 'Beatriz' });
    await component['save']();
    expect(service.update).toHaveBeenCalledWith('token', 'tenant', { displayName: 'Beatriz' });
    expect(toast.error).toHaveBeenCalledWith('Seu acesso não está vinculado a um cadastro de membro.');
  });

  describe('profile photo', () => {
    const originalCreate = URL.createObjectURL;
    const originalRevoke = URL.revokeObjectURL;
    beforeEach(() => {
      URL.createObjectURL = vi.fn(() => 'blob:avatar');
      URL.revokeObjectURL = vi.fn();
    });
    afterEach(() => {
      URL.createObjectURL = originalCreate;
      URL.revokeObjectURL = originalRevoke;
    });

    function choose(host: HTMLElement, file: File) {
      const input = host.querySelector<HTMLInputElement>('.avatar-upload input[type="file"]')!;
      Object.defineProperty(input, 'files', { value: [file], configurable: true });
      input.dispatchEvent(new Event('change'));
    }

    it('shows the initials, uploads a photo and shows the processed version', async () => {
      const { host } = await render({ ...linked, displayName: 'Ana Martins' });
      expect(host.querySelector('.avatar-preview')?.textContent?.trim()).toBe('AM');
      expect(host.querySelector('.avatar-actions button')).toBeNull();
      expect(host.querySelector('.avatar-upload')?.textContent).toContain('Enviar foto');

      const processed = new Blob(['webp'], { type: 'image/webp' });
      service.uploadAvatar.mockResolvedValue({ avatarUpdatedAt: '2026-12-02 10:00:00+00' });
      service.getAvatar.mockResolvedValue(processed);
      const file = new File(['png'], 'eu.png', { type: 'image/png' });
      choose(host, file);
      await vi.waitFor(() => expect(toast.success).toHaveBeenCalledWith('Foto de perfil atualizada.'));
      expect(service.uploadAvatar).toHaveBeenCalledWith('token', 'tenant', file);
      expect(URL.createObjectURL).toHaveBeenCalledWith(processed);
      expect(TestBed.inject(TenantContextService).avatarUrl()).toBe('blob:avatar');
      fixture.detectChanges();
      expect(host.querySelector<HTMLImageElement>('.avatar-preview img')?.getAttribute('src')).toBe('blob:avatar');
      expect(host.querySelector('.avatar-upload')?.textContent).toContain('Trocar foto');
      expect(host.querySelector('.avatar-actions button')?.textContent).toContain('Remover');
    });

    it('validates type and size before sending', async () => {
      const { host } = await render(linked);
      choose(host, new File(['gif'], 'eu.gif', { type: 'image/gif' }));
      fixture.detectChanges();
      expect(host.querySelector('.avatar-copy .error')?.textContent).toContain('PNG, JPEG ou WebP');

      const big = new File(['x'], 'grande.jpg', { type: 'image/jpeg' });
      Object.defineProperty(big, 'size', { value: 6 * 1024 * 1024 });
      choose(host, big);
      fixture.detectChanges();
      expect(host.querySelector('.avatar-copy .error')?.textContent).toContain('até 5 MB');
      expect(service.uploadAvatar).not.toHaveBeenCalled();

      service.uploadAvatar.mockRejectedValue(new HttpErrorResponse({ status: 400, error: { detail: 'Não foi possível ler a imagem enviada.' } }));
      choose(host, new File(['x'], 'quebrada.jpg', { type: 'image/jpeg' }));
      await vi.waitFor(() => {
        fixture.detectChanges();
        expect(host.querySelector('.avatar-copy .error')?.textContent).toContain('Não foi possível ler a imagem');
      });
    });

    it('removes the photo and falls back to the initials', async () => {
      const { host } = await render({ ...linked, avatarUpdatedAt: '2026-12-01 10:00:00+00' });
      const context = TestBed.inject(TenantContextService);
      context.setAvatar('', new Blob(['webp']));
      fixture.detectChanges();
      expect(host.querySelector('.avatar-preview img')).not.toBeNull();

      service.removeAvatar.mockResolvedValue({ removed: true });
      host.querySelector<HTMLButtonElement>('.avatar-actions button')!.click();
      await vi.waitFor(() => expect(toast.success).toHaveBeenCalledWith('Foto de perfil removida.'));
      fixture.detectChanges();
      expect(context.avatarUrl()).toBeNull();
      expect(host.querySelector('.avatar-preview')?.textContent?.trim()).toBe('A');
      expect(host.querySelector('.avatar-actions button')).toBeNull();
    });
  });
});
