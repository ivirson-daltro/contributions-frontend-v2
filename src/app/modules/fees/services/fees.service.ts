import { HttpClient, HttpErrorResponse, HttpHeaders, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../../environments/environment';

export type FeeRounding = 'HALF_UP_2' | 'LEGACY_CENTS_09';

export interface FeeBaseLine {
  typeId: string;
  description: string;
  category: string;
  total: string;
  count: number;
}

export interface FeeCalculation {
  period: { year: number; month: number };
  closed: boolean;
  base: { total: string; count: number; byType: FeeBaseLine[] };
  excluded: FeeBaseLine[];
  rules: { ruleId: string; name: string; percent: string; rounding: FeeRounding; gross: string; final: string }[];
  total: string;
}

@Injectable({ providedIn: 'root' })
export class FeesService {
  private readonly http = inject(HttpClient);

  calculate(token: string, tenantId: string, period: { year: number; month: number }): Promise<FeeCalculation> {
    return firstValueFrom(this.http.get<FeeCalculation>(`${environment.apiUrl}/settings/fees/calculate`, {
      headers: new HttpHeaders({ Authorization: `Bearer ${token}`, 'X-Tenant-Id': tenantId }),
      params: new HttpParams().set('year', period.year).set('month', period.month),
    }));
  }
}

export function feesError(error: unknown): string {
  if (error instanceof HttpErrorResponse) {
    if (error.status === 401) return 'Sua sessão expirou. Entre novamente.';
    if (error.status === 403) return 'Você não tem permissão para calcular as taxas ou precisa confirmar a autenticação em duas etapas.';
  }
  return 'Não foi possível calcular as taxas. Tente novamente.';
}
