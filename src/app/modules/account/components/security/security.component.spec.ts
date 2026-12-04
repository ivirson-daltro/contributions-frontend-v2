import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthError } from '@supabase/supabase-js';
import { vi } from 'vitest';
import { AuthService, InvalidCurrentPasswordError } from '../../../../core/auth/services/auth.service';
import { ToastService } from '../../../../core/ui/toast.service';
import { SecurityComponent } from './security.component';

describe('SecurityComponent', () => {
  const auth = {
    getCurrentUserEmail: vi.fn(),
    getPendingEmail: vi.fn(),
    getTotpFactorStatus: vi.fn(),
    changePassword: vi.fn(),
    requestEmailChange: vi.fn(),
  };
  const toast = { error: vi.fn(), success: vi.fn(), warning: vi.fn() };
  let fixture: ComponentFixture<SecurityComponent>;

  async function render(options: { mfaActive?: boolean; pending?: string | null; required?: boolean; aal1?: boolean } = {}) {
    auth.getCurrentUserEmail.mockResolvedValue('ana@exemplo.com');
    auth.getPendingEmail.mockResolvedValue(options.pending ?? null);
    auth.getTotpFactorStatus.mockResolvedValue({
      factors: options.mfaActive === false ? [] : [{ id: 'f1', status: 'verified' }], currentLevel: options.aal1 ? 'aal1' : 'aal2', nextLevel: 'aal2',
    });
    TestBed.configureTestingModule({ imports: [SecurityComponent], providers: [
      provideRouter([]), { provide: AuthService, useValue: auth }, { provide: ToastService, useValue: toast },
    ] });
    fixture = TestBed.createComponent(SecurityComponent);
    fixture.componentRef.setInput('mfaRequired', options.required ?? false);
    fixture.detectChanges();
    const component = fixture.componentInstance as unknown as Record<string, any>;
    await vi.waitFor(() => expect(component['mfa']()).not.toBeNull());
    fixture.detectChanges();
    return { host: fixture.nativeElement as HTMLElement, component };
  }

  beforeEach(() => {
    vi.clearAllMocks();
    HTMLDialogElement.prototype.showModal = vi.fn();
    HTMLDialogElement.prototype.close = vi.fn();
  });
  afterEach(() => fixture?.destroy());

  it('shows the login e-mail and the active two-factor status', async () => {
    const { host } = await render({ required: true });
    const text = host.textContent!.replace(/\s+/g, ' ');
    expect(text).toContain('Seu autenticador está ativo. A proteção é obrigatória para o seu perfil.');
    expect(text).toContain('MFA ativo nesta conta');
    const login = Array.from(host.querySelectorAll<HTMLInputElement>('input[readonly]')).map((input) => input.value);
    expect(login).toContain('ana@exemplo.com');
  });

  it('offers to activate two-factor when there is no authenticator', async () => {
    const { host } = await render({ mfaActive: false });
    expect(host.textContent).toContain('Seu autenticador ainda não está ativo');
    expect(host.querySelector('a[href="/two-factor"]')).not.toBeNull();
  });

  it('changes the password after validating the form', async () => {
    const { host, component } = await render();
    const form = component['passwordForm'];
    form.patchValue({ current: 'antiga123', password: 'curta', confirmation: 'curta' });
    await component['changePassword']();
    expect(auth.changePassword).not.toHaveBeenCalled();
    form.patchValue({ current: 'antiga123', password: 'novaSenha1', confirmation: 'outraSenha1' });
    expect(form.hasError('mismatch')).toBe(true);

    auth.changePassword.mockResolvedValue(undefined);
    form.patchValue({ current: 'antiga123', password: 'novaSenha1', confirmation: 'novaSenha1' });
    host.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    await vi.waitFor(() => expect(toast.success).toHaveBeenCalledWith('Senha atualizada.'));
    expect(auth.changePassword).toHaveBeenCalledWith('antiga123', 'novaSenha1', undefined);
    expect(form.getRawValue()).toEqual({ current: '', password: '', confirmation: '', mfaCode: '' });
  });

  it('reports a wrong current password and other auth errors', async () => {
    const { component } = await render();
    const form = component['passwordForm'];
    auth.changePassword.mockRejectedValueOnce(new InvalidCurrentPasswordError());
    form.patchValue({ current: 'errada123', password: 'novaSenha1', confirmation: 'novaSenha1' });
    await component['changePassword']();
    expect(toast.error).toHaveBeenCalledWith('A senha atual está incorreta.');
    expect(form.controls.current.value).toBe('');

    auth.changePassword.mockRejectedValueOnce(new AuthError('same', 422, 'same_password'));
    form.patchValue({ current: 'antiga123', password: 'novaSenha1', confirmation: 'novaSenha1' });
    await component['changePassword']();
    expect(toast.error).toHaveBeenCalledWith('A nova senha deve ser diferente da senha atual.');
  });

  it('asks for the authenticator code when the session is not AAL2 yet', async () => {
    const { host, component } = await render({ aal1: true });
    fixture.detectChanges();
    expect(host.querySelector('input[formControlName="mfaCode"]')).not.toBeNull();
    const form = component['passwordForm'];
    form.patchValue({ current: 'antiga123', password: 'novaSenha1', confirmation: 'novaSenha1' });
    await component['changePassword']();
    expect(auth.changePassword).not.toHaveBeenCalled();

    auth.changePassword.mockRejectedValueOnce(new AuthError('bad code', 422, 'mfa_verification_failed'));
    form.patchValue({ mfaCode: '000000' });
    await component['changePassword']();
    expect(toast.error).toHaveBeenCalledWith('Código de verificação inválido ou expirado. Confira o aplicativo autenticador.');
    expect(form.controls.mfaCode.value).toBe('');

    auth.changePassword.mockResolvedValue(undefined);
    form.patchValue({ current: 'antiga123', password: 'novaSenha1', confirmation: 'novaSenha1', mfaCode: '123456' });
    await component['changePassword']();
    expect(auth.changePassword).toHaveBeenLastCalledWith('antiga123', 'novaSenha1', '123456');
    expect(component['mfaCodeRequired']()).toBe(false);
  });

  it('requests a login e-mail change that waits for confirmation', async () => {
    const { host, component } = await render();
    component['openEmailDialog']();
    expect(HTMLDialogElement.prototype.showModal).toHaveBeenCalled();
    component['newEmail'].setValue('ANA@exemplo.com');
    await component['requestEmailChange']();
    expect(auth.requestEmailChange).not.toHaveBeenCalled();

    auth.requestEmailChange.mockResolvedValue(undefined);
    component['newEmail'].setValue('Ana.Novo@Exemplo.com');
    host.querySelector('dialog form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    await vi.waitFor(() => expect(auth.requestEmailChange).toHaveBeenCalledWith('ana.novo@exemplo.com'));
    await vi.waitFor(() => expect(toast.success).toHaveBeenCalledWith('Enviamos um link de confirmação para o novo e-mail.'));
    fixture.detectChanges();
    expect(host.textContent).toContain('Aguardando confirmação de ana.novo@exemplo.com');
  });

  it('maps e-mail change errors', async () => {
    const { component } = await render({ pending: 'outro@exemplo.com' });
    auth.requestEmailChange.mockRejectedValue(new AuthError('exists', 422, 'email_exists'));
    component['newEmail'].setValue('usado@exemplo.com');
    await component['requestEmailChange']();
    expect(toast.error).toHaveBeenCalledWith('Este e-mail já é usado por outra conta.');
  });
});
