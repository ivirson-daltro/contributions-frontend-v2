import { Injectable, signal } from '@angular/core';
import { TenantContext } from '../dtos/tenant-context.dto';

@Injectable({ providedIn: 'root' })
export class TenantContextService {
  readonly current = signal<TenantContext | null>(null);
  readonly displayName = signal('');
  readonly logoVersion = signal(0);
  readonly status = signal<'loading' | 'ready' | 'denied' | 'error'>('loading');
  /** Object URL da foto de perfil do usuário logado (null = sem foto, mostra a inicial) */
  readonly avatarUrl = signal<string | null>(null);
  private avatarOwner: string | null = null;
  private validationRequest = 0;
  private readonly logoCache = new Map<string, Blob>();

  /** Reserva o carregamento da foto do usuário; false quando ela já foi carregada (ou está carregando) */
  beginAvatarLoad(userId: string): boolean {
    if (this.avatarOwner === userId) return false;
    this.setAvatar(userId, null);
    return true;
  }

  setAvatar(userId: string, avatar: Blob | null): void {
    const current = this.avatarUrl();
    if (current) URL.revokeObjectURL(current);
    this.avatarOwner = userId;
    this.avatarUrl.set(avatar ? URL.createObjectURL(avatar) : null);
  }

  isAvatarOwner(userId: string): boolean {
    return this.avatarOwner === userId;
  }

  beginValidation(): number {
    this.validationRequest++;
    this.status.set('loading');
    return this.validationRequest;
  }

  isCurrentValidation(request: number): boolean {
    return request === this.validationRequest;
  }

  getCachedLogo(tenantId: string, theme: 'LIGHT' | 'DARK'): Blob | null {
    return this.logoCache.get(this.logoKey(tenantId, theme)) ?? null;
  }

  cacheLogo(tenantId: string, theme: 'LIGHT' | 'DARK', logo: Blob): void {
    this.logoCache.set(this.logoKey(tenantId, theme), logo);
  }

  invalidateLogo(tenantId: string, theme: 'LIGHT' | 'DARK'): void {
    this.logoCache.delete(this.logoKey(tenantId, theme));
    if (theme === 'LIGHT') this.logoCache.delete(this.logoKey(tenantId, 'DARK'));
  }

  private logoKey(tenantId: string, theme: 'LIGHT' | 'DARK'): string {
    return `${tenantId}:${theme}`;
  }
}
