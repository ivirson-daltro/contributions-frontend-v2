import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { Profile, ProfileFields } from '../models/profile';

/** Formatos aceitos pela API para a foto de perfil (ela converte para WebP 256x256) */
export const AVATAR_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
export const AVATAR_MAX_BYTES = 5 * 1024 * 1024;

@Injectable({ providedIn: 'root' })
export class ProfileService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/profile`;

  get(token: string, tenantId: string): Promise<Profile> {
    return firstValueFrom(this.http.get<Profile>(this.url, { headers: this.headers(token, tenantId) }));
  }

  update(token: string, tenantId: string, body: ProfileFields): Promise<Profile> {
    return firstValueFrom(this.http.put<Profile>(this.url, body, { headers: this.headers(token, tenantId) }));
  }

  /** Foto do usuário logado; rejeita com 404 quando não há foto */
  getAvatar(token: string, tenantId: string): Promise<Blob> {
    return firstValueFrom(this.http.get(`${this.url}/avatar`, { headers: this.headers(token, tenantId), responseType: 'blob' }));
  }

  uploadAvatar(token: string, tenantId: string, file: File): Promise<{ avatarUpdatedAt: string }> {
    const body = new FormData();
    body.append('file', file);
    return firstValueFrom(this.http.put<{ avatarUpdatedAt: string }>(`${this.url}/avatar`, body, { headers: this.headers(token, tenantId) }));
  }

  removeAvatar(token: string, tenantId: string): Promise<{ removed: boolean }> {
    return firstValueFrom(this.http.delete<{ removed: boolean }>(`${this.url}/avatar`, { headers: this.headers(token, tenantId) }));
  }

  private headers(token: string, tenantId: string): HttpHeaders {
    return new HttpHeaders({ Authorization: `Bearer ${token}`, 'X-Tenant-Id': tenantId });
  }
}
