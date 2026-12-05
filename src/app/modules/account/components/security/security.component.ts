import { OtpCodeInputDirective } from '../../../../shared/directives/otp-code-input.directive';
import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, OnInit, inject, input, signal, viewChild } from '@angular/core';
import { AbstractControl, FormControl, FormGroup, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { isAuthError, isAuthRetryableFetchError } from '@supabase/supabase-js';
import { AuthService, InvalidCurrentPasswordError, MfaCodeRequiredError } from '../../../../core/auth/services/auth.service';
import { ToastService } from '../../../../core/ui/toast.service';

const PASSWORD_RULE = /^(?=.*[A-Za-z])(?=.*\d).+$/;

function passwordsMatch(group: AbstractControl): ValidationErrors | null {
  const value = group.value as { password: string; confirmation: string };
  return value.confirmation && value.password !== value.confirmation ? { mismatch: true } : null;
}

type MfaState = { active: boolean } | null;

@Component({
  selector: 'app-security',
  imports: [ReactiveFormsModule, RouterLink, OtpCodeInputDirective],
  templateUrl: './security.component.html',
  styleUrl: '../account.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SecurityComponent implements OnInit {
  /** A igreja exige MFA para algum perfil deste usuário */
  readonly mfaRequired = input(false);

  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly emailDialog = viewChild.required<ElementRef<HTMLDialogElement>>('emailDialog');

  protected readonly loginEmail = signal<string | null>(null);
  protected readonly pendingEmail = signal<string | null>(null);
  protected readonly mfa = signal<MfaState>(null);
  protected readonly savingPassword = signal(false);
  protected readonly savingEmail = signal(false);

  protected readonly passwordForm = new FormGroup({
    current: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    password: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.minLength(8), Validators.pattern(PASSWORD_RULE)],
    }),
    confirmation: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    mfaCode: new FormControl('', { nonNullable: true }),
  }, { validators: passwordsMatch });
  /** Conta com MFA e sessão ainda AAL1: o Supabase exige o código para gravar a senha */
  protected readonly mfaCodeRequired = signal(false);

  protected readonly newEmail = new FormControl('', {
    nonNullable: true,
    validators: [Validators.required, Validators.email, Validators.maxLength(254)],
  });

  ngOnInit(): void {
    void this.load();
  }

  protected invalid(control: 'current' | 'password' | 'confirmation' | 'mfaCode'): boolean {
    const field = this.passwordForm.controls[control];
    if (control === 'confirmation' && this.passwordForm.hasError('mismatch')) return field.touched || field.dirty;
    return field.invalid && (field.touched || field.dirty);
  }

  protected cancelPassword(): void {
    this.passwordForm.reset();
  }

  protected async changePassword(): Promise<void> {
    if (this.savingPassword()) return;
    this.passwordForm.markAllAsTouched();
    if (this.passwordForm.invalid) return;
    const { current, password, mfaCode } = this.passwordForm.getRawValue();
    this.savingPassword.set(true);
    try {
      await this.auth.changePassword(current, password, this.mfaCodeRequired() ? mfaCode : undefined);
      if (this.destroyRef.destroyed) return;
      this.passwordForm.reset();
      // A sessão agora é AAL2: as próximas trocas não pedem o código de novo
      this.setMfaCodeRequired(false);
      this.toast.success('Senha atualizada.');
    } catch (error) {
      if (this.destroyRef.destroyed) return;
      this.toast.error(this.passwordError(error));
      if (error instanceof MfaCodeRequiredError) this.setMfaCodeRequired(true);
      if (isAuthError(error) && (error.code === 'mfa_verification_failed' || error.code === 'mfa_challenge_expired')) {
        this.passwordForm.controls.mfaCode.setValue('');
      }
      if (error instanceof InvalidCurrentPasswordError) this.passwordForm.controls.current.setValue('');
    } finally {
      if (!this.destroyRef.destroyed) this.savingPassword.set(false);
    }
  }

  protected openEmailDialog(): void {
    this.newEmail.reset();
    this.emailDialog().nativeElement.showModal();
  }

  protected closeEmailDialog(): void {
    if (this.savingEmail()) return;
    this.emailDialog().nativeElement.close();
  }

  protected preventWhileBusy(event: Event): void {
    if (this.savingEmail()) event.preventDefault();
  }

  protected sameEmail(): boolean {
    return this.newEmail.value.trim().toLowerCase() === (this.loginEmail() ?? '').toLowerCase();
  }

  protected async requestEmailChange(): Promise<void> {
    if (this.savingEmail()) return;
    this.newEmail.markAsTouched();
    if (this.newEmail.invalid || this.sameEmail()) return;
    const email = this.newEmail.value.trim().toLowerCase();
    this.savingEmail.set(true);
    try {
      await this.auth.requestEmailChange(email);
      if (this.destroyRef.destroyed) return;
      this.pendingEmail.set(email);
      this.savingEmail.set(false);
      this.emailDialog().nativeElement.close();
      this.toast.success('Enviamos um link de confirmação para o novo e-mail.');
    } catch (error) {
      if (this.destroyRef.destroyed) return;
      this.toast.error(this.emailError(error));
    } finally {
      if (!this.destroyRef.destroyed) this.savingEmail.set(false);
    }
  }

  private async load(): Promise<void> {
    try {
      const [email, pending, status] = await Promise.all([
        this.auth.getCurrentUserEmail(),
        this.auth.getPendingEmail(),
        this.auth.getTotpFactorStatus(),
      ]);
      if (this.destroyRef.destroyed) return;
      this.loginEmail.set(email);
      this.pendingEmail.set(pending);
      this.mfa.set({ active: status.factors.some((factor) => factor.status === 'verified') });
      this.setMfaCodeRequired(status.currentLevel !== 'aal2' && status.nextLevel === 'aal2');
    } catch {
      if (!this.destroyRef.destroyed) this.toast.error('Não foi possível carregar os dados de segurança da conta.');
    }
  }

  private setMfaCodeRequired(required: boolean): void {
    this.mfaCodeRequired.set(required);
    const control = this.passwordForm.controls.mfaCode;
    control.setValidators(required ? [Validators.required, Validators.pattern(/^\d{6}$/)] : []);
    control.updateValueAndValidity();
  }

  private passwordError(error: unknown): string {
    if (error instanceof InvalidCurrentPasswordError) return 'A senha atual está incorreta.';
    if (error instanceof MfaCodeRequiredError) return 'Informe o código do aplicativo autenticador para trocar a senha.';
    if (isAuthError(error)) {
      if (error.code === 'mfa_verification_failed' || error.code === 'mfa_challenge_expired') {
        return 'Código de verificação inválido ou expirado. Confira o aplicativo autenticador.';
      }
      if (error.code === 'same_password') return 'A nova senha deve ser diferente da senha atual.';
      if (error.code === 'weak_password') return 'A senha não atende aos requisitos de segurança. Escolha uma senha mais forte.';
      if (error.code === 'insufficient_aal') return 'Confirme a verificação em duas etapas antes de trocar a senha.';
      if (error.code === 'reauthentication_needed') return 'Por segurança, saia e entre novamente antes de trocar a senha.';
      if (error.code === 'over_request_rate_limit') return 'Muitas tentativas. Aguarde alguns minutos e tente novamente.';
    }
    if (isAuthRetryableFetchError(error)) return 'Não foi possível conectar ao serviço de autenticação. Verifique sua conexão.';
    return 'Não foi possível atualizar a senha. Tente novamente.';
  }

  private emailError(error: unknown): string {
    if (isAuthError(error)) {
      if (error.code === 'email_exists') return 'Este e-mail já é usado por outra conta.';
      if (error.code === 'email_address_invalid') return 'Informe um e-mail válido.';
      if (error.code === 'over_email_send_rate_limit') return 'Muitos e-mails enviados. Aguarde alguns minutos e tente novamente.';
      if (error.code === 'insufficient_aal') return 'Confirme a verificação em duas etapas antes de trocar o e-mail.';
    }
    if (isAuthRetryableFetchError(error)) return 'Não foi possível conectar ao serviço de autenticação. Verifique sua conexão.';
    return 'Não foi possível solicitar a troca de e-mail. Tente novamente.';
  }
}
