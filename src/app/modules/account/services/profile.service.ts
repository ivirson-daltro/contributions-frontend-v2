import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { Profile, ProfileFields } from '../models/profile';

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

  private headers(token: string, tenantId: string): HttpHeaders {
    return new HttpHeaders({ Authorization: `Bearer ${token}`, 'X-Tenant-Id': tenantId });
  }
}
