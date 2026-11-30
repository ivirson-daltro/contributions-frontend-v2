import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../../environments/environment';
import {
  DuePreview, Occurrence, OccurrenceDetail, OccurrenceTotals, Page, Payable, PayableConfig,
  PayableFields, Payment, PaymentFields, PaymentTotals, UploadReservation,
} from '../models/payable';

type Query = Record<string, string | number | undefined>;

@Injectable({ providedIn: 'root' })
export class PayablesService {
  private readonly http = inject(HttpClient);
  private readonly base = environment.apiUrl;

  list(token: string, tenantId: string, query: Query): Promise<Page<Payable>> {
    return this.get('payables', token, tenantId, query);
  }
  detail(token: string, tenantId: string, id: string): Promise<Payable> {
    return this.get(`payables/${encodeURIComponent(id)}`, token, tenantId);
  }
  config(token: string, tenantId: string): Promise<PayableConfig> {
    return this.get('payables/config', token, tenantId);
  }
  preview(token: string, tenantId: string, body: { dueDay: number; startDate: string; endDate: string | null }): Promise<DuePreview[]> {
    return this.post('payables/preview', token, tenantId, body);
  }
  create(token: string, tenantId: string, body: PayableFields, key: string): Promise<Payable> {
    return this.post('payables', token, tenantId, body, key);
  }
  update(token: string, tenantId: string, id: string, body: PayableFields & { version: number }): Promise<Payable> {
    return firstValueFrom(this.http.put<Payable>(`${this.base}/payables/${encodeURIComponent(id)}`, body, {
      headers: this.headers(token, tenantId),
    }));
  }
  setActive(token: string, tenantId: string, item: Payable): Promise<Payable> {
    return this.post(`payables/${encodeURIComponent(item.id)}/${item.active ? 'deactivate' : 'reactivate'}`, token, tenantId, { version: item.version });
  }
  occurrences(token: string, tenantId: string, query: Query): Promise<Page<Occurrence, OccurrenceTotals>> {
    return this.get('payable-occurrences', token, tenantId, query);
  }
  occurrence(token: string, tenantId: string, id: string): Promise<OccurrenceDetail> {
    return this.get(`payable-occurrences/${encodeURIComponent(id)}`, token, tenantId);
  }
  cancelOccurrence(token: string, tenantId: string, id: string, reason: string): Promise<OccurrenceDetail> {
    return this.post(`payable-occurrences/${encodeURIComponent(id)}/cancel`, token, tenantId, { reason });
  }
  pay(token: string, tenantId: string, id: string, body: PaymentFields, key: string): Promise<Payment> {
    return this.post(`payable-occurrences/${encodeURIComponent(id)}/payments`, token, tenantId, body, key);
  }
  payments(token: string, tenantId: string, query: Query): Promise<Page<Payment, PaymentTotals>> {
    return this.get('payments', token, tenantId, query);
  }
  payment(token: string, tenantId: string, id: string): Promise<Payment> {
    return this.get(`payments/${encodeURIComponent(id)}`, token, tenantId);
  }
  reverse(token: string, tenantId: string, id: string, reason: string): Promise<Payment> {
    return this.post(`payments/${encodeURIComponent(id)}/reverse`, token, tenantId, { reason });
  }
  reserveUpload(token: string, tenantId: string, file: File, mimeType: string, purpose: 'PAYABLE' | 'PAYMENT'): Promise<UploadReservation> {
    return this.post('payable-attachments/uploads', token, tenantId, {
      purpose, fileName: file.name, mimeType, sizeBytes: file.size,
    });
  }
  upload(reservation: UploadReservation, file: File, mimeType: string): Promise<void> {
    const url = new URL(reservation.uploadUrl);
    if (url.protocol !== 'https:' || url.origin !== new URL(environment.supabase.url).origin) {
      throw new Error('URL de upload inválida.');
    }
    return firstValueFrom(this.http.put<void>(url.href, file, {
      headers: new HttpHeaders({ 'Content-Type': mimeType }),
    }));
  }
  async attachmentDownloadUrl(token: string, tenantId: string, id: string): Promise<string> {
    const result = await this.get<{ url: string; expiresIn: number }>(`payable-attachments/${encodeURIComponent(id)}/url`, token, tenantId);
    const url = new URL(result.url);
    if (url.protocol !== 'https:' || url.origin !== new URL(environment.supabase.url).origin) {
      throw new Error('URL de anexo inválida.');
    }
    return url.href;
  }
  async attachmentBlob(token: string, tenantId: string, id: string, signal: AbortSignal): Promise<Blob> {
    const url = await this.attachmentDownloadUrl(token, tenantId, id);
    const response = await fetch(url, { signal, credentials: 'omit', redirect: 'error', cache: 'no-store' });
    if (!response.ok) throw new Error('Não foi possível carregar o anexo.');
    return response.blob();
  }
  removeAttachment(token: string, tenantId: string, id: string): Promise<void> {
    return firstValueFrom(this.http.delete<void>(`${this.base}/payable-attachments/${encodeURIComponent(id)}`, {
      headers: this.headers(token, tenantId),
    }));
  }
  private get<T>(path: string, token: string, tenantId: string, query: Query = {}): Promise<T> {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== '') params = params.set(key, value);
    }
    return firstValueFrom(this.http.get<T>(`${this.base}/${path}`, { headers: this.headers(token, tenantId), params }));
  }
  private post<T>(path: string, token: string, tenantId: string, body: object, key?: string): Promise<T> {
    let headers = this.headers(token, tenantId);
    if (key) headers = headers.set('Idempotency-Key', key);
    return firstValueFrom(this.http.post<T>(`${this.base}/${path}`, body, { headers }));
  }
  private headers(token: string, tenantId: string): HttpHeaders {
    return new HttpHeaders({ Authorization: `Bearer ${token}`, 'X-Tenant-Id': tenantId });
  }
}
