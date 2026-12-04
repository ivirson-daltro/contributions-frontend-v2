import { HttpClient, HttpHeaders } from '@angular/common/http';
import { inject, Injectable, InjectionToken } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import {
  createClient,
  isAuthImplicitGrantRedirectError,
  type AuthError,
  type Session,
} from '@supabase/supabase-js';
import { environment } from '../../../../environments/environment';
import { CurrentUserResponse } from '../dtos/current-user-response.dto';
import { TotpFactorStatus } from '../models/totp-factor-status';

export const SUPABASE_CLIENT = new InjectionToken('Supabase client', {
  factory: () => createClient(environment.supabase.url, environment.supabase.anonKey),
});

export class RecoverySessionUnavailableError extends Error {
  constructor() {
    super('Sessão de recuperação indisponível.');
  }
}

export class InvalidCurrentPasswordError extends Error {
  constructor() {
    super('Senha atual incorreta.');
  }
}

/** A conta tem verificação em duas etapas e a sessão ainda não foi elevada (AAL2): é preciso o código do autenticador */
export class MfaCodeRequiredError extends Error {
  constructor() {
    super('Código da verificação em duas etapas obrigatório.');
  }
}

/** Cliente sem sessão persistida, só para conferir a senha atual sem tocar na sessão do usuário (nem no nível de MFA) */
export const SUPABASE_VERIFY_CLIENT = new InjectionToken('Supabase password verification client', {
  factory: () =>
    createClient(environment.supabase.url, environment.supabase.anonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
        storageKey: 'ibg-password-check',
      },
    }),
});

function sessionId(session: Session): string | null {
  try {
    const payload = session.access_token.split('.')[1];
    if (!payload) return null;
    const claims: unknown = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/')));
    if (typeof claims !== 'object' || claims === null || !('session_id' in claims)) return null;
    return typeof claims.session_id === 'string' ? claims.session_id : null;
  } catch {
    return null;
  }
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly recoveryCallback =
    new URLSearchParams(window.location.hash.slice(1)).get('type') === 'recovery';
  private readonly supabase = inject(SUPABASE_CLIENT);
  private readonly verifyClient = inject(SUPABASE_VERIFY_CLIENT);
  private readonly meUrl = `${environment.apiUrl}/me`;
  private recoveryReady = false;
  private recoverySession: Session | null = null;
  private resolveRecovery: (() => void) | null = null;
  private readonly recoveryEvent = new Promise<void>((resolve) => {
    this.resolveRecovery = resolve;
  });

  constructor() {
    this.supabase.auth.onAuthStateChange((event, session) => {
      if (
        event === 'PASSWORD_RECOVERY' &&
        session &&
        this.recoveryCallback &&
        this.resolveRecovery
      ) {
        this.recoveryReady = true;
        this.recoverySession = session;
        this.resolveRecovery?.();
        this.resolveRecovery = null;
      } else if (event === 'SIGNED_OUT') {
        this.recoveryReady = false;
        this.recoverySession = null;
      } else if ((event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') && this.recoveryReady) {
        if (session && this.isRecoverySession(session)) {
          this.recoverySession = session;
        } else {
          this.recoveryReady = false;
          this.recoverySession = null;
        }
      }
    });
  }

  private isRecoverySession(session: Session): boolean {
    if (!this.recoverySession || session.user.id !== this.recoverySession.user.id) return false;
    if (session.access_token === this.recoverySession.access_token) return true;
    const originalId = sessionId(this.recoverySession);
    return originalId !== null && originalId === sessionId(session);
  }

  async signIn(email: string, password: string): Promise<AuthError | null> {
    const { error } = await this.supabase.auth.signInWithPassword({
      email,
      password,
    });

    return error;
  }

  async requestPasswordReset(email: string): Promise<void> {
    const redirectTo = new URL('/reset-password', window.location.origin).toString();
    const { error } = await this.supabase.auth.resetPasswordForEmail(email, { redirectTo });
    if (error) throw error;
  }

  async initializePasswordRecovery(): Promise<boolean> {
    if (!this.recoveryCallback) return false;
    const { error } = await this.supabase.auth.initialize();
    if (error) {
      if (
        isAuthImplicitGrantRedirectError(error) ||
        error.status === 400 ||
        error.status === 401 ||
        error.status === 403
      ) {
        return false;
      }
      throw error;
    }
    if (this.recoveryReady) return true;

    return new Promise<boolean>((resolve) => {
      const timeout = window.setTimeout(() => resolve(false), 5000);
      void this.recoveryEvent.then(() => {
        window.clearTimeout(timeout);
        resolve(this.recoveryReady);
      });
    });
  }

  async updateRecoveredPassword(password: string, mfaCode?: string): Promise<void> {
    if (!this.recoveryReady) throw new RecoverySessionUnavailableError();
    await this.ensureAal2(mfaCode);
    const { error } = await this.supabase.auth.updateUser({ password });
    if (error) throw error;
    this.recoveryReady = false;
    this.recoverySession = null;
  }

  async signOutRecovery(): Promise<void> {
    const { error } = await this.supabase.auth.signOut({ scope: 'local' });
    if (error) throw error;
  }

  async getAccessToken(): Promise<string | null> {
    const { data, error } = await this.supabase.auth.getSession();
    if (error) throw error;
    return data.session?.access_token ?? null;
  }

  private refreshing: Promise<string | null> | null = null;

  /**
   * Força a renovação do token (a API recusou o atual). Requisições simultâneas compartilham a mesma renovação.
   * null: não há como renovar (sessão encerrada ou refresh token revogado).
   */
  refreshAccessToken(): Promise<string | null> {
    this.refreshing ??= this.supabase.auth.refreshSession()
      .then(({ data, error }) => (error ? null : data.session?.access_token ?? null))
      .catch(() => null)
      .finally(() => { this.refreshing = null; });
    return this.refreshing;
  }

  /** Encerra só a sessão deste navegador, sem chamar o servidor (usado quando ela já não vale) */
  async clearLocalSession(): Promise<void> {
    await this.supabase.auth.signOut({ scope: 'local' }).catch(() => undefined);
  }

  async getCurrentUser(accessToken: string): Promise<CurrentUserResponse> {
    return firstValueFrom(
      this.http.get<CurrentUserResponse>(this.meUrl, {
        headers: new HttpHeaders({ Authorization: 'Bearer ' + accessToken }),
      }),
    );
  }

  async getCurrentUserEmail(): Promise<string | null> {
    const { data, error } = await this.supabase.auth.getUser();
    if (error) throw error;
    return data.user.email ?? null;
  }

  async signOut(): Promise<void> {
    const { error } = await this.supabase.auth.signOut();
    if (error) throw error;
  }

  /**
   * Troca a senha do usuário logado. A senha atual é conferida numa sessão à parte (encerrada em seguida),
   * para que um terceiro com a sessão aberta não consiga trocá-la.
   */
  async changePassword(currentPassword: string, newPassword: string, mfaCode?: string): Promise<void> {
    const email = await this.getCurrentUserEmail();
    if (!email) throw new InvalidCurrentPasswordError();
    const mfaFactorId = await this.pendingMfaFactorId();
    if (mfaFactorId && !mfaCode) throw new MfaCodeRequiredError();
    const { error: checkError } = await this.verifyClient.auth.signInWithPassword({
      email,
      password: currentPassword,
    });
    if (checkError) {
      if (checkError.code === 'invalid_credentials' || checkError.status === 400)
        throw new InvalidCurrentPasswordError();
      throw checkError;
    }
    await this.verifyClient.auth.signOut({ scope: 'local' }).catch(() => undefined);
    if (mfaFactorId) await this.verifyTotp(mfaFactorId, mfaCode!);

    const { error } = await this.supabase.auth.updateUser({
      password: newPassword,
      current_password: currentPassword,
    });
    if (error) throw error;
  }

  /** Pede a troca do e-mail de login; só vale depois da confirmação pelo link enviado por e-mail */
  async requestEmailChange(email: string): Promise<void> {
    const emailRedirectTo = new URL('/login', window.location.origin).toString();
    const { error } = await this.supabase.auth.updateUser({ email }, { emailRedirectTo });
    if (error) throw error;
  }

  /** E-mail novo aguardando confirmação, se houver */
  async getPendingEmail(): Promise<string | null> {
    const { data, error } = await this.supabase.auth.getUser();
    if (error) throw error;
    return data.user.new_email ?? null;
  }

  /**
   * Fator TOTP a confirmar antes de trocar senha ou e-mail: o Supabase exige sessão AAL2 quando a conta
   * tem MFA ativo (erro insufficient_aal). null quando a sessão já é AAL2 ou a conta não tem MFA.
   */
  async pendingMfaFactorId(): Promise<string | null> {
    const { data, error } = await this.supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (error) throw error;
    if (data.currentLevel === 'aal2' || data.nextLevel !== 'aal2') return null;
    const [factor] = await this.getVerifiedTotpFactors();
    return factor?.id ?? null;
  }

  private async ensureAal2(mfaCode?: string): Promise<void> {
    const factorId = await this.pendingMfaFactorId();
    if (!factorId) return;
    if (!mfaCode) throw new MfaCodeRequiredError();
    await this.verifyTotp(factorId, mfaCode);
  }

  async getVerifiedTotpFactors() {
    const { data, error } = await this.supabase.auth.mfa.listFactors();
    if (error) throw error;
    return data.totp.filter((factor) => factor.status === 'verified');
  }

  async getTotpFactorStatus(): Promise<TotpFactorStatus> {
    const [{ data: factors, error: factorsError }, { data: assurance, error: assuranceError }] =
      await Promise.all([
        this.supabase.auth.mfa.listFactors(),
        this.supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
      ]);

    if (factorsError) throw factorsError;
    if (assuranceError) throw assuranceError;

    return {
      factors: factors.totp,
      currentLevel: assurance.currentLevel,
      nextLevel: assurance.nextLevel,
    };
  }

  async enrollTotp(): Promise<{
    id: string;
    qrCode: string;
    secret: string;
  }> {
    const { data, error } = await this.supabase.auth.mfa.enroll({
      factorType: 'totp',
      friendlyName: 'Eklesis Gestão de Igrejas',
    });
    if (error) throw error;

    return {
      id: data.id,
      qrCode: data.totp.qr_code,
      secret: data.totp.secret,
    };
  }

  async verifyTotp(factorId: string, code: string): Promise<void> {
    const { data: challenge, error: challengeError } = await this.supabase.auth.mfa.challenge({
      factorId,
    });
    if (challengeError) throw challengeError;

    const { error } = await this.supabase.auth.mfa.verify({
      factorId,
      challengeId: challenge.id,
      code,
    });
    if (error) throw error;
  }
}
