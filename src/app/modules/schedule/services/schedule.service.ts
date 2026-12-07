import { HttpClient, HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { MONTH_LABELS, RegularService, RegularServicePayload, ScheduleMonth, ScheduleMonthPayload } from '../models/schedule';

@Injectable({ providedIn: 'root' })
export class ScheduleService {
  private readonly http = inject(HttpClient);
  private readonly base = environment.apiUrl;

  getMonth(token: string, tenantId: string, year: number, month: number): Promise<ScheduleMonth> {
    return firstValueFrom(this.http.get<ScheduleMonth>(this.url(year, month), { headers: this.headers(token, tenantId) }));
  }

  saveMonth(token: string, tenantId: string, year: number, month: number, payload: ScheduleMonthPayload): Promise<ScheduleMonth> {
    return firstValueFrom(this.http.put<ScheduleMonth>(this.url(year, month), payload, { headers: this.headers(token, tenantId) }));
  }

  report(token: string, tenantId: string, year: number, month: number): Promise<Blob> {
    return firstValueFrom(this.http.get(`${this.url(year, month)}/report`, { headers: this.headers(token, tenantId), responseType: 'blob' }));
  }

  listRegularServices(token: string, tenantId: string): Promise<RegularService[]> {
    return firstValueFrom(this.http.get<RegularService[]>(`${this.base}/settings/regular-services`, { headers: this.headers(token, tenantId) }));
  }

  replaceRegularServices(token: string, tenantId: string, services: RegularServicePayload[]): Promise<RegularService[]> {
    return firstValueFrom(this.http.put<RegularService[]>(`${this.base}/settings/regular-services`, { services }, {
      headers: this.headers(token, tenantId),
    }));
  }

  private url(year: number, month: number): string {
    return `${this.base}/schedule/${year}/${month}`;
  }

  private headers(token: string, tenantId: string): HttpHeaders {
    return new HttpHeaders({ Authorization: `Bearer ${token}`, 'X-Tenant-Id': tenantId });
  }
}

const DETAIL_CODES = new Set(['DUPLICATE_SLOT', 'OUT_OF_MONTH', 'DUPLICATE_SERVICE', 'STALE_VERSION', 'INVALID_REFERENCE', 'SERVICE_WITHOUT_MESSAGE', 'SERVICE_NOT_IN_SCHEDULE']);

export function scheduleError(error: unknown, fallback = 'Não foi possível concluir a operação. Tente novamente.'): string {
  if (!(error instanceof HttpErrorResponse)) return fallback;
  const code: string = error.error?.code ?? '';
  const detail = typeof error.error?.detail === 'string' ? error.error.detail : '';
  if (DETAIL_CODES.has(code)) return detail || fallback;
  if (code === 'VALIDATION_ERROR' || error.status === 400) return 'Confira os dados informados.';
  if (error.status === 401) return 'Sua sessão expirou. Entre novamente.';
  if (error.status === 403) return 'Você não tem permissão para esta ação.';
  return fallback;
}

/** "2026-12-06" → "06/12 · Domingo" fica a cargo da tela; aqui só dd/mm */
export function dayMonth(date: string): string {
  return `${date.slice(8, 10)}/${date.slice(5, 7)}`;
}

export function weekdayOf(date: string): number {
  return new Date(`${date}T12:00:00Z`).getUTCDay();
}

/** Sigla da igreja pelas iniciais do nome (ex.: "Igreja Batista Getsêmani" → "IBG"), sem preposições — igual à API */
export function churchInitials(name: string): string {
  const skip = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'em', 'na', 'no']);
  return name.split(/[\s-]+/).filter((word) => word && !skip.has(word.toLowerCase()))
    .map((word) => word[0].toLocaleUpperCase('pt-BR')).join('');
}

/** "Calendário de Atividades IBG – DEZEMBRO-2026.pdf" (a barra do mês/ano não pode em nome de arquivo) */
export function calendarFileName(churchName: string, year: number, month: number): string {
  const initials = churchInitials(churchName);
  return `Calendário de Atividades${initials ? ` ${initials}` : ''} – ${MONTH_LABELS[month - 1].toUpperCase()}-${year}.pdf`;
}
