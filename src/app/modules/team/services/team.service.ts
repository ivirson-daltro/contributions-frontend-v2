import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { InvitationFields, IssuedInvitation, TeamOverview, TeamRole, TeamUser } from '../models/team';

@Injectable({ providedIn: 'root' })
export class TeamService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/team`;

  overview(token: string, tenantId: string): Promise<TeamOverview> {
    return firstValueFrom(this.http.get<TeamOverview>(this.base, { headers: this.headers(token, tenantId) }));
  }

  invite(token: string, tenantId: string, body: InvitationFields): Promise<IssuedInvitation> {
    return firstValueFrom(this.http.post<IssuedInvitation>(`${this.base}/invitations`, body, { headers: this.headers(token, tenantId) }));
  }

  resend(token: string, tenantId: string, id: string): Promise<IssuedInvitation> {
    return firstValueFrom(this.http.post<IssuedInvitation>(`${this.base}/invitations/${encodeURIComponent(id)}/resend`, {}, {
      headers: this.headers(token, tenantId),
    }));
  }

  revoke(token: string, tenantId: string, id: string): Promise<{ id: string }> {
    return firstValueFrom(this.http.post<{ id: string }>(`${this.base}/invitations/${encodeURIComponent(id)}/revoke`, {}, {
      headers: this.headers(token, tenantId),
    }));
  }

  updateRoles(token: string, tenantId: string, membershipId: string, roles: TeamRole[], reason: string): Promise<TeamUser> {
    return firstValueFrom(this.http.put<TeamUser>(`${this.base}/users/${encodeURIComponent(membershipId)}/roles`, { roles, reason }, {
      headers: this.headers(token, tenantId),
    }));
  }

  updateStatus(token: string, tenantId: string, membershipId: string, status: 'ACTIVE' | 'SUSPENDED' | 'REMOVED', reason: string): Promise<TeamUser> {
    return firstValueFrom(this.http.put<TeamUser>(`${this.base}/users/${encodeURIComponent(membershipId)}/status`, { status, reason }, {
      headers: this.headers(token, tenantId),
    }));
  }

  linkMember(token: string, tenantId: string, membershipId: string, memberId: string | null): Promise<TeamUser> {
    return firstValueFrom(this.http.put<TeamUser>(`${this.base}/users/${encodeURIComponent(membershipId)}/member`, { memberId }, {
      headers: this.headers(token, tenantId),
    }));
  }

  /** Link enviado ao convidado; o token nunca volta a ser consultável */
  inviteUrl(token: string): string {
    return `${window.location.origin}/accept-invite?token=${encodeURIComponent(token)}`;
  }

  private headers(token: string, tenantId: string): HttpHeaders {
    return new HttpHeaders({ Authorization: `Bearer ${token}`, 'X-Tenant-Id': tenantId });
  }
}
