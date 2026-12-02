import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { CreateTenantRequest } from '../dtos/create-tenant-request.dto';
import { CreateTenantResponse } from '../dtos/create-tenant-response.dto';
import { IssueAdminInvitationResponse } from '../dtos/issue-admin-invitation-response.dto';
import { PlatformTenant, PlatformTenantDetail, TenantStatus } from '../dtos/platform-tenant.dto';
import {
  AdminAccessAction, InviteAdminResult, PlatformAdmin, PlatformAuditEntry, PlatformAuditQuery,
} from '../models/platform';

@Injectable({ providedIn: 'root' })
export class PlatformService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/platform`;
  private readonly tenantsUrl = `${this.base}/tenants`;

  listTenants(accessToken: string): Promise<{ items: PlatformTenant[]; meta: { count: number } }> {
    return firstValueFrom(
      this.http.get<{ items: PlatformTenant[]; meta: { count: number } }>(this.tenantsUrl, {
        headers: this.authorization(accessToken),
      }),
    );
  }

  getTenant(accessToken: string, id: string): Promise<PlatformTenantDetail> {
    return firstValueFrom(this.http.get<PlatformTenantDetail>(`${this.tenantsUrl}/${encodeURIComponent(id)}`, {
      headers: this.authorization(accessToken),
    }));
  }

  createTenant(accessToken: string, payload: CreateTenantRequest): Promise<CreateTenantResponse> {
    return firstValueFrom(
      this.http.post<CreateTenantResponse>(this.tenantsUrl, payload, {
        headers: this.authorization(accessToken),
      }),
    );
  }

  setTenantStatus(accessToken: string, id: string, status: TenantStatus, reason: string): Promise<PlatformTenantDetail> {
    return firstValueFrom(this.http.put<PlatformTenantDetail>(`${this.tenantsUrl}/${encodeURIComponent(id)}/status`,
      { status, reason }, { headers: this.authorization(accessToken) }));
  }

  issueAdminInvitation(
    accessToken: string,
    tenantId: string,
    payload: { email: string; name: string },
  ): Promise<IssueAdminInvitationResponse> {
    return firstValueFrom(
      this.http.post<IssueAdminInvitationResponse>(
        `${this.tenantsUrl}/${encodeURIComponent(tenantId)}/admin-invitations`,
        payload,
        { headers: this.authorization(accessToken) },
      ),
    );
  }

  revokeAdminInvitation(accessToken: string, tenantId: string, invitationId: string): Promise<PlatformTenantDetail> {
    return firstValueFrom(this.http.post<PlatformTenantDetail>(
      `${this.tenantsUrl}/${encodeURIComponent(tenantId)}/admin-invitations/${encodeURIComponent(invitationId)}/revoke`,
      {}, { headers: this.authorization(accessToken) }));
  }

  listAdmins(accessToken: string): Promise<{ items: PlatformAdmin[] }> {
    return firstValueFrom(this.http.get<{ items: PlatformAdmin[] }>(`${this.base}/admins`, {
      headers: this.authorization(accessToken),
    }));
  }

  inviteAdmin(accessToken: string, payload: { name: string; email: string }): Promise<InviteAdminResult> {
    return firstValueFrom(this.http.post<InviteAdminResult>(`${this.base}/admins`, payload, {
      headers: this.authorization(accessToken),
    }));
  }

  changeAdminAccess(
    accessToken: string, userId: string, action: AdminAccessAction, reason: string,
  ): Promise<{ items: PlatformAdmin[] }> {
    return firstValueFrom(this.http.put<{ items: PlatformAdmin[] }>(`${this.base}/admins/${encodeURIComponent(userId)}/access`,
      { action, reason }, { headers: this.authorization(accessToken) }));
  }

  audit(accessToken: string, query: PlatformAuditQuery): Promise<{ items: PlatformAuditEntry[]; meta: { next: string | null } }> {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== null && value !== '') params = params.set(key, String(value));
    }
    return firstValueFrom(this.http.get<{ items: PlatformAuditEntry[]; meta: { next: string | null } }>(`${this.base}/audit`, {
      headers: this.authorization(accessToken), params,
    }));
  }

  private authorization(accessToken: string): HttpHeaders {
    return new HttpHeaders({ Authorization: `Bearer ${accessToken}` });
  }
}
