import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { CashTransferFields, MonthlyClosing, Period } from '../models/closing';

@Injectable({ providedIn: 'root' })
export class ClosingsService {
  private readonly http = inject(HttpClient);
  private readonly base = environment.apiUrl;

  current(token: string, tenantId: string): Promise<MonthlyClosing> {
    return firstValueFrom(this.http.get<MonthlyClosing>(`${this.base}/monthly-closings/current`, {
      headers: this.headers(token, tenantId),
    }));
  }

  get(token: string, tenantId: string, period: Period): Promise<MonthlyClosing> {
    return firstValueFrom(this.http.get<MonthlyClosing>(this.url(period), { headers: this.headers(token, tenantId) }));
  }

  /** `cash`: parte da abertura em mãos; omitida, o servidor mantém a atual */
  setOpening(token: string, tenantId: string, period: Period, amount: string, reason: string | null, cash?: string): Promise<MonthlyClosing> {
    return firstValueFrom(this.http.put<MonthlyClosing>(`${this.url(period)}/opening-balance`, { amount, reason, ...(cash === undefined ? {} : { cash }) }, {
      headers: this.headers(token, tenantId),
    }));
  }

  setCashOnHand(token: string, tenantId: string, period: Period, weekStart: string, amount: string, notes: string | null): Promise<MonthlyClosing> {
    return firstValueFrom(this.http.put<MonthlyClosing>(`${this.url(period)}/cash-on-hand/${weekStart}`, { amount, notes }, {
      headers: this.headers(token, tenantId),
    }));
  }

  removeCashOnHand(token: string, tenantId: string, period: Period, weekStart: string): Promise<MonthlyClosing> {
    return firstValueFrom(this.http.delete<MonthlyClosing>(`${this.url(period)}/cash-on-hand/${weekStart}`, {
      headers: this.headers(token, tenantId),
    }));
  }

  createTransfer(token: string, tenantId: string, period: Period, body: CashTransferFields): Promise<MonthlyClosing> {
    return firstValueFrom(this.http.post<MonthlyClosing>(`${this.url(period)}/cash-transfers`, body, {
      headers: this.headers(token, tenantId),
    }));
  }

  updateTransfer(token: string, tenantId: string, period: Period, id: string, body: CashTransferFields): Promise<MonthlyClosing> {
    return firstValueFrom(this.http.put<MonthlyClosing>(`${this.url(period)}/cash-transfers/${id}`, body, {
      headers: this.headers(token, tenantId),
    }));
  }

  removeTransfer(token: string, tenantId: string, period: Period, id: string): Promise<MonthlyClosing> {
    return firstValueFrom(this.http.delete<MonthlyClosing>(`${this.url(period)}/cash-transfers/${id}`, {
      headers: this.headers(token, tenantId),
    }));
  }

  close(token: string, tenantId: string, period: Period): Promise<MonthlyClosing> {
    return firstValueFrom(this.http.post<MonthlyClosing>(`${this.url(period)}/close`, {}, {
      headers: this.headers(token, tenantId),
    }));
  }

  reopen(token: string, tenantId: string, period: Period, reason: string, cascade: boolean): Promise<MonthlyClosing> {
    return firstValueFrom(this.http.post<MonthlyClosing>(`${this.url(period)}/reopen`, { reason, cascade }, {
      headers: this.headers(token, tenantId),
    }));
  }

  report(token: string, tenantId: string, period: Period): Promise<Blob> {
    return firstValueFrom(this.http.get(`${this.base}/expenses/monthly-report`, {
      headers: this.headers(token, tenantId),
      params: new HttpParams().set('year', period.year).set('month', period.month),
      responseType: 'blob',
    }));
  }

  private url({ year, month }: Period): string {
    return `${this.base}/monthly-closings/${year}/${month}`;
  }

  private headers(token: string, tenantId: string): HttpHeaders {
    return new HttpHeaders({ Authorization: `Bearer ${token}`, 'X-Tenant-Id': tenantId });
  }
}
