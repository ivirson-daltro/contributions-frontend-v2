import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { CreateExpense, ExpenseCategory, ExpenseDetail, ExpensePaymentMethod, ExpenseList, ExpenseQuery, UpdateExpense, UploadReservation } from '../models/expense';

@Injectable({ providedIn: 'root' })
export class ExpensesService {
  private readonly http = inject(HttpClient);
  private readonly base = environment.apiUrl;

  list(token: string, tenantId: string, query: ExpenseQuery): Promise<ExpenseList> {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== '') params = params.set(key, value);
    }
    return firstValueFrom(this.http.get<ExpenseList>(`${this.base}/expenses`, {
      headers: this.headers(token, tenantId), params,
    }));
  }

  get(token: string, tenantId: string, id: string): Promise<ExpenseDetail> {
    return firstValueFrom(this.http.get<ExpenseDetail>(`${this.base}/expenses/${encodeURIComponent(id)}`, {
      headers: this.headers(token, tenantId),
    }));
  }

  categories(token: string, tenantId: string): Promise<ExpenseCategory[]> {
    return firstValueFrom(this.http.get<ExpenseCategory[]>(`${this.base}/settings/catalogs/expense-categories`, {
      headers: this.headers(token, tenantId),
    }));
  }

  /** Meios de pagamento ativos e inativos (os inativos aparecem só na edição de quem já os usa). */
  paymentMethods(token: string, tenantId: string): Promise<ExpensePaymentMethod[]> {
    return firstValueFrom(this.http.get<ExpensePaymentMethod[]>(`${this.base}/settings/catalogs/payment-methods`, {
      headers: this.headers(token, tenantId),
    }));
  }

  create(token: string, tenantId: string, payload: CreateExpense, key: string): Promise<ExpenseDetail> {
    return firstValueFrom(this.http.post<ExpenseDetail>(`${this.base}/expenses`, payload, {
      headers: this.headers(token, tenantId).set('Idempotency-Key', key),
    }));
  }

  update(token: string, tenantId: string, id: string, payload: UpdateExpense): Promise<ExpenseDetail> {
    return firstValueFrom(this.http.put<ExpenseDetail>(`${this.base}/expenses/${encodeURIComponent(id)}`, payload, {
      headers: this.headers(token, tenantId),
    }));
  }

  void(token: string, tenantId: string, id: string, reason: string, version: number): Promise<ExpenseDetail> {
    return firstValueFrom(this.http.post<ExpenseDetail>(`${this.base}/expenses/${encodeURIComponent(id)}/void`, {
      reason, version,
    }, { headers: this.headers(token, tenantId) }));
  }

  report(token: string, tenantId: string, year: number, month: number): Promise<Blob> {
    return firstValueFrom(this.http.get(`${this.base}/expenses/monthly-report`, {
      headers: this.headers(token, tenantId),
      params: new HttpParams().set('year', year).set('month', month),
      responseType: 'blob',
    }));
  }

  reserveUpload(token: string, tenantId: string, file: File, mimeType: string): Promise<UploadReservation> {
    return firstValueFrom(this.http.post<UploadReservation>(`${this.base}/attachments/uploads`, {
      purpose: 'EXPENSE', fileName: file.name, mimeType, sizeBytes: file.size,
    }, { headers: this.headers(token, tenantId) }));
  }

  upload(reservation: UploadReservation, file: File, mimeType: string): Promise<void> {
    const url = new URL(reservation.uploadUrl);
    if (url.origin !== new URL(environment.supabase.url).origin || url.protocol !== 'https:') {
      throw new Error('URL de upload inválida.');
    }
    return firstValueFrom(this.http.put<void>(url.href, file, {
      headers: new HttpHeaders({ 'Content-Type': mimeType }),
    }));
  }

  attachmentUrl(token: string, tenantId: string, id: string): Promise<{ url: string; expiresIn: number }> {
    return firstValueFrom(this.http.get<{ url: string; expiresIn: number }>(
      `${this.base}/attachments/${encodeURIComponent(id)}/url`, { headers: this.headers(token, tenantId) },
    ));
  }

  async attachmentDownloadUrl(token: string, tenantId: string, id: string): Promise<string> {
    const response = await this.attachmentUrl(token, tenantId, id);
    const url = new URL(response.url);
    if (url.protocol !== 'https:' || url.origin !== new URL(environment.supabase.url).origin) {
      throw new Error('URL de comprovante inválida.');
    }
    return url.href;
  }

  async attachmentBlob(token: string, tenantId: string, id: string, signal: AbortSignal): Promise<Blob> {
    const url = await this.attachmentDownloadUrl(token, tenantId, id);
    const response = await fetch(url, { signal, credentials: 'omit', redirect: 'error', cache: 'no-store' });
    if (!response.ok) throw new Error('Não foi possível carregar o comprovante.');
    return response.blob();
  }

  removeAttachment(token: string, tenantId: string, id: string): Promise<void> {
    return firstValueFrom(this.http.delete<void>(`${this.base}/attachments/${encodeURIComponent(id)}`, {
      headers: this.headers(token, tenantId),
    }));
  }

  private headers(token: string, tenantId: string): HttpHeaders {
    return new HttpHeaders({ Authorization: `Bearer ${token}`, 'X-Tenant-Id': tenantId });
  }
}
