import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../../environments/environment';

export type AccessLevel = 'NONE' | 'READ' | 'WRITE';
export type AccessMatrix = Record<string, Record<string, AccessLevel>>;

export interface RoleAccessView {
  roles: string[];
  modules: { key: string; hasWrite: boolean }[];
  /** Nível em vigor nesta igreja */
  access: AccessMatrix;
  /** Padrão do sistema */
  defaults: AccessMatrix;
}

@Injectable({ providedIn: 'root' })
export class RoleAccessService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/tenant/role-access`;

  get(token: string, tenantId: string): Promise<RoleAccessView> {
    return firstValueFrom(this.http.get<RoleAccessView>(this.base, { headers: this.headers(token, tenantId) }));
  }

  save(token: string, tenantId: string, access: AccessMatrix): Promise<RoleAccessView> {
    return firstValueFrom(this.http.put<RoleAccessView>(this.base, { access }, { headers: this.headers(token, tenantId) }));
  }

  private headers(token: string, tenantId: string): HttpHeaders {
    return new HttpHeaders({ Authorization: `Bearer ${token}`, 'X-Tenant-Id': tenantId });
  }
}
