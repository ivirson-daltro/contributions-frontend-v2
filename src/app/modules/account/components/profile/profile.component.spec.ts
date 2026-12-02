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
  member: {
    id: 'mem1', name: 'Ana Martins', email: 'ana@casa.com', phone: '11998723104', gender: 'Feminino', birthDate: '1990-05-01', zipCode: '01310100',
    memberType: 'Membro', status: 'ACTIVE', entryDate: '2002-04-28', baptismDate: null,
    street: 'Avenida Paulista', number: '1000', complement: null, neighborhood: 'Bela Vista', city: 'São Paulo', state: 'SP',
  },
};

describe('ProfileComponent', () => {
  const service = { get: vi.fn(), update: vi.fn() };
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
    const { host, component } = await render({ displayName: null, loginEmail: 'bia@login.com', member: null });
    expect(host.textContent).toContain('Sem cadastro de membro vinculado');
    expect(host.querySelector('input[formcontrolname="phone"]')).toBeNull();
    service.update.mockRejectedValue(new HttpErrorResponse({ status: 422, error: { code: 'MEMBER_NOT_LINKED' } }));
    component['form'].patchValue({ displayName: 'Beatriz' });
    await component['save']();
    expect(service.update).toHaveBeenCalledWith('token', 'tenant', { displayName: 'Beatriz' });
    expect(toast.error).toHaveBeenCalledWith('Seu acesso não está vinculado a um cadastro de membro.');
  });
});
