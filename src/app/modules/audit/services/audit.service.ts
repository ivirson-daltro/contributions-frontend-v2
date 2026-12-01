import { HttpClient, HttpErrorResponse, HttpHeaders, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { AuditDetail, AuditFilterOptions, AuditPage, AuditQuery } from '../models/audit';

@Injectable({ providedIn: 'root' })
export class AuditService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/audit`;

  list(token: string, tenantId: string, query: AuditQuery): Promise<AuditPage> {
    return firstValueFrom(this.http.get<AuditPage>(this.base, { headers: this.headers(token, tenantId), params: this.params(query) }));
  }

  filters(token: string, tenantId: string): Promise<AuditFilterOptions> {
    return firstValueFrom(this.http.get<AuditFilterOptions>(`${this.base}/filters`, { headers: this.headers(token, tenantId) }));
  }

  detail(token: string, tenantId: string, id: string): Promise<AuditDetail> {
    return firstValueFrom(this.http.get<AuditDetail>(`${this.base}/${encodeURIComponent(id)}`, { headers: this.headers(token, tenantId) }));
  }

  exportCsv(token: string, tenantId: string, query: AuditQuery): Promise<Blob> {
    const { cursor: _cursor, ...filters } = query;
    return firstValueFrom(this.http.get(`${this.base}/export`, {
      headers: this.headers(token, tenantId), params: this.params(filters), responseType: 'blob',
    }));
  }

  private params(query: AuditQuery): HttpParams {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(query)) {
      if (typeof value === 'string' && value.trim()) params = params.set(key, value.trim());
    }
    return params;
  }

  private headers(token: string, tenantId: string): HttpHeaders {
    return new HttpHeaders({ Authorization: `Bearer ${token}`, 'X-Tenant-Id': tenantId });
  }
}

export function auditError(error: unknown): string {
  if (error instanceof HttpErrorResponse) {
    if (error.error?.code === 'AUDIT_ENTRY_NOT_FOUND') return 'Registro de auditoria não encontrado.';
    if (error.error?.code === 'VALIDATION_ERROR' || error.status === 400) return 'Confira os filtros informados.';
    if (error.status === 401) return 'Sua sessão expirou. Entre novamente.';
    if (error.status === 403) return 'Você não tem permissão para consultar a auditoria ou precisa confirmar a autenticação em duas etapas.';
  }
  return 'Não foi possível carregar a auditoria. Tente novamente.';
}
