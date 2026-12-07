import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../../environments/environment';

export interface CancelRequest {
  requestedAt: string;
  reason: string;
  requestedBy: string | null;
}
/** Informações gerais (abaixo do logo nos PDFs); vazio não é impresso */
export interface Letterhead {
  zipCode?: string | null;
  street?: string | null;
  number?: string | null;
  complement?: string | null;
  neighborhood?: string | null;
  city?: string | null;
  state?: string | null;
  pastorName?: string | null;
  phone?: string | null;
  email?: string | null;
}
/** Endereço devolvido pela consulta do CEP */
export interface ZipCodeAddress {
  street: string;
  neighborhood: string;
  city: string;
  state: string;
}
interface ViaCepAddress {
  erro?: boolean | string;
  logradouro?: string;
  bairro?: string;
  localidade?: string;
  uf?: string;
}
export interface ChurchSettings extends Letterhead {
  name: string;
  document: string | null;
  timezone: string;
  cancelRequest?: CancelRequest | null;
}
export type ChurchUpdate = Pick<ChurchSettings, 'name' | 'document'> & Letterhead;
export type LogoTheme = 'LIGHT' | 'DARK';
export interface Preferences {
  weekStartsOn: number;
  allowFutureDates: boolean;
  payableWindowDays: number;
  payableAlertDays: number;
  attachmentMaxMb: number;
  attachmentMaxFiles: number;
  cascadeReopen: boolean;
}
export type CatalogKind =
  | 'member-types'
  | 'contribution-types'
  | 'receipt-methods'
  | 'payment-methods'
  | 'expense-categories'
  | 'ministries';
export interface CatalogItem {
  id: string;
  description: string;
  active: boolean;
  usageCount: number;
  category?: string;
  kind?: string;
  requiresMember?: boolean;
  countsForFees?: boolean;
  countsAsContributor?: boolean;
}
export type CatalogPayload = Omit<CatalogItem, 'id' | 'usageCount'>;
export interface FeeRule {
  id?: string;
  name: string;
  percent: string;
  rounding: 'HALF_UP_2' | 'LEGACY_CENTS_09';
  active: boolean;
  sortOrder: number;
}

@Injectable({ providedIn: 'root' })
export class SettingsService {
  private readonly http = inject(HttpClient);
  private readonly base = environment.apiUrl;

  getChurch(token: string, tenantId: string): Promise<ChurchSettings> {
    return firstValueFrom(
      this.http.get<ChurchSettings>(`${this.base}/tenant`, {
        headers: this.headers(token, tenantId),
      }),
    );
  }
  /** Consulta pública do CEP (ViaCEP); null quando o CEP não existe */
  async lookupZipCode(digits: string): Promise<ZipCodeAddress | null> {
    const address = await firstValueFrom(
      this.http.get<ViaCepAddress>(`https://viacep.com.br/ws/${digits}/json/`),
    );
    if (address.erro) return null;
    return {
      street: address.logradouro ?? '',
      neighborhood: address.bairro ?? '',
      city: address.localidade ?? '',
      state: address.uf ?? '',
    };
  }
  saveChurch(token: string, tenantId: string, value: ChurchUpdate): Promise<ChurchSettings> {
    return firstValueFrom(
      this.http.put<ChurchSettings>(`${this.base}/tenant`, value, {
        headers: this.headers(token, tenantId),
      }),
    );
  }
  requestCancellation(token: string, tenantId: string, reason: string): Promise<ChurchSettings> {
    return firstValueFrom(
      this.http.post<ChurchSettings>(
        `${this.base}/tenant/cancel-request`,
        { reason },
        { headers: this.headers(token, tenantId) },
      ),
    );
  }
  withdrawCancellation(token: string, tenantId: string): Promise<ChurchSettings> {
    return firstValueFrom(
      this.http.delete<ChurchSettings>(`${this.base}/tenant/cancel-request`, {
        headers: this.headers(token, tenantId),
      }),
    );
  }
  getPreferences(token: string, tenantId: string): Promise<Preferences> {
    return firstValueFrom(
      this.http.get<Preferences>(`${this.base}/tenant/settings`, {
        headers: this.headers(token, tenantId),
      }),
    );
  }
  savePreferences(token: string, tenantId: string, value: Preferences): Promise<Preferences> {
    return firstValueFrom(
      this.http.put<Preferences>(`${this.base}/tenant/settings`, value, {
        headers: this.headers(token, tenantId),
      }),
    );
  }
  getLogo(
    token: string,
    tenantId: string,
    theme: LogoTheme = 'LIGHT',
    fallback = true,
  ): Promise<Blob> {
    return firstValueFrom(
      this.http.get(`${this.base}/tenant/logo`, {
        headers: this.headers(token, tenantId),
        params: new HttpParams().set('theme', theme).set('fallback', fallback),
        responseType: 'blob',
      }),
    );
  }
  uploadLogo(
    token: string,
    tenantId: string,
    file: File,
    theme: LogoTheme = 'LIGHT',
  ): Promise<void> {
    const body = new FormData();
    body.append('file', file);
    return firstValueFrom(
      this.http.put<void>(`${this.base}/tenant/logo`, body, {
        headers: this.headers(token, tenantId),
        params: new HttpParams().set('theme', theme),
      }),
    );
  }
  listCatalog(token: string, tenantId: string, kind: CatalogKind): Promise<CatalogItem[]> {
    return firstValueFrom(
      this.http.get<CatalogItem[]>(`${this.base}/settings/catalogs/${kind}`, {
        headers: this.headers(token, tenantId),
      }),
    );
  }
  createCatalog(
    token: string,
    tenantId: string,
    kind: CatalogKind,
    value: CatalogPayload,
  ): Promise<CatalogItem> {
    return firstValueFrom(
      this.http.post<CatalogItem>(`${this.base}/settings/catalogs/${kind}`, value, {
        headers: this.headers(token, tenantId),
      }),
    );
  }
  updateCatalog(
    token: string,
    tenantId: string,
    kind: CatalogKind,
    id: string,
    value: Partial<CatalogPayload>,
    confirm = false,
  ): Promise<CatalogItem> {
    return firstValueFrom(
      this.http.put<CatalogItem>(
        `${this.base}/settings/catalogs/${kind}/${encodeURIComponent(id)}`,
        value,
        {
          headers: this.headers(token, tenantId),
          params: confirm ? { confirm: 'true' } : {},
        },
      ),
    );
  }
  deleteCatalog(token: string, tenantId: string, kind: CatalogKind, id: string): Promise<void> {
    return firstValueFrom(
      this.http.delete<void>(`${this.base}/settings/catalogs/${kind}/${encodeURIComponent(id)}`, {
        headers: this.headers(token, tenantId),
      }),
    );
  }
  getFees(token: string, tenantId: string): Promise<FeeRule[]> {
    return firstValueFrom(
      this.http.get<FeeRule[]>(`${this.base}/settings/fees`, {
        headers: this.headers(token, tenantId),
      }),
    );
  }
  saveFees(token: string, tenantId: string, rules: FeeRule[]): Promise<FeeRule[]> {
    return firstValueFrom(
      this.http.put<FeeRule[]>(
        `${this.base}/settings/fees`,
        { rules },
        { headers: this.headers(token, tenantId) },
      ),
    );
  }
  exportData(token: string, tenantId: string, includeMembers: boolean): Promise<Blob> {
    return firstValueFrom(
      this.http.get(`${this.base}/tenant/export`, {
        headers: this.headers(token, tenantId),
        params: new HttpParams().set('includeMembers', includeMembers),
        responseType: 'blob',
      }),
    );
  }
  private headers(token: string, tenantId: string): HttpHeaders {
    return new HttpHeaders({ Authorization: `Bearer ${token}`, 'X-Tenant-Id': tenantId });
  }
}
