import { HttpClient, HttpErrorResponse, HttpHeaders, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../../environments/environment';
import {
  DOCUMENT_MAX_BYTES, DOCUMENT_TYPES, DocumentFile, DocumentFileDetail, DocumentUploadReservation, MinuteDetail,
  MinutePayload, MinuteSearchPage, PdfPageText, MinuteSearchQuery, MinutesPage, MinutesQuery, Paged,
} from '../models/document';

@Injectable({ providedIn: 'root' })
export class DocumentsService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/documents`;

  listFiles(token: string, tenantId: string, page = 1): Promise<Paged<DocumentFile>> {
    return firstValueFrom(this.http.get<Paged<DocumentFile>>(this.base, {
      headers: this.headers(token, tenantId), params: new HttpParams().set('page', page).set('pageSize', 20),
    }));
  }

  getFile(token: string, tenantId: string, fileId: string): Promise<DocumentFileDetail> {
    return firstValueFrom(this.http.get<DocumentFileDetail>(`${this.base}/${encodeURIComponent(fileId)}`, {
      headers: this.headers(token, tenantId),
    }));
  }

  removeFile(token: string, tenantId: string, fileId: string): Promise<void> {
    return firstValueFrom(this.http.delete<void>(`${this.base}/${encodeURIComponent(fileId)}`, { headers: this.headers(token, tenantId) }));
  }

  /** URL temporária do original, conferida para apontar só para o Storage do projeto */
  async fileUrl(token: string, tenantId: string, fileId: string): Promise<string> {
    const response = await firstValueFrom(this.http.get<{ url: string; expiresIn: number }>(
      `${this.base}/${encodeURIComponent(fileId)}/url`, { headers: this.headers(token, tenantId) },
    ));
    const url = new URL(response.url);
    if (url.protocol !== 'https:' || url.origin !== new URL(environment.supabase.url).origin) {
      throw new Error('URL de documento inválida.');
    }
    return url.href;
  }

  /** Envio em duas fases: reserva → envio direto ao Storage → conferência pela API */
  async upload(token: string, tenantId: string, file: File): Promise<DocumentFile> {
    const mimeType = documentMimeType(file);
    if (!mimeType) throw new DocumentFileError('Envie PDF, PNG, JPG, HEIC ou WebP.');
    if (file.size > DOCUMENT_MAX_BYTES) throw new DocumentFileError('O arquivo passa de 50 MB.');
    const reservation = await firstValueFrom(this.http.post<DocumentUploadReservation>(`${this.base}/uploads`, {
      fileName: file.name, mimeType, sizeBytes: file.size,
    }, { headers: this.headers(token, tenantId) }));
    const url = new URL(reservation.uploadUrl);
    if (url.origin !== new URL(environment.supabase.url).origin || url.protocol !== 'https:') {
      throw new Error('URL de envio inválida.');
    }
    await firstValueFrom(this.http.put<void>(url.href, file, { headers: new HttpHeaders({ 'Content-Type': mimeType }) }));
    return firstValueFrom(this.http.post<DocumentFile>(`${this.base}/${encodeURIComponent(reservation.fileId)}/confirm`, {}, {
      headers: this.headers(token, tenantId),
    }));
  }

  /** Texto das páginas lido do próprio PDF (sem IA); página digitalizada vem vazia e imagem vem sem páginas */
  pdfText(token: string, tenantId: string, fileId: string, from: number, to: number): Promise<{ pages: PdfPageText[] }> {
    return firstValueFrom(this.http.get<{ pages: PdfPageText[] }>(`${this.base}/${encodeURIComponent(fileId)}/text`, {
      headers: this.headers(token, tenantId), params: new HttpParams().set('from', from).set('to', to),
    }));
  }

  listMinutes(token: string, tenantId: string, query: MinutesQuery): Promise<MinutesPage> {
    return firstValueFrom(this.http.get<MinutesPage>(`${this.base}/minutes`, {
      headers: this.headers(token, tenantId), params: this.params({ ...query, pageSize: 20 }),
    }));
  }

  search(token: string, tenantId: string, query: MinuteSearchQuery): Promise<MinuteSearchPage> {
    return firstValueFrom(this.http.get<MinuteSearchPage>(`${this.base}/minutes/search`, {
      headers: this.headers(token, tenantId), params: this.params({ ...query, pageSize: 20 }),
    }));
  }

  getMinute(token: string, tenantId: string, id: string): Promise<MinuteDetail> {
    return firstValueFrom(this.http.get<MinuteDetail>(`${this.base}/minutes/${encodeURIComponent(id)}`, {
      headers: this.headers(token, tenantId),
    }));
  }

  createMinute(token: string, tenantId: string, fileId: string, payload: MinutePayload): Promise<MinuteDetail> {
    return firstValueFrom(this.http.post<MinuteDetail>(`${this.base}/${encodeURIComponent(fileId)}/minutes`, payload, {
      headers: this.headers(token, tenantId),
    }));
  }

  updateMinute(token: string, tenantId: string, id: string, payload: MinutePayload & { version: number }): Promise<MinuteDetail> {
    return firstValueFrom(this.http.put<MinuteDetail>(`${this.base}/minutes/${encodeURIComponent(id)}`, payload, {
      headers: this.headers(token, tenantId),
    }));
  }

  confirmMinute(token: string, tenantId: string, id: string, version: number): Promise<MinuteDetail> {
    return firstValueFrom(this.http.post<MinuteDetail>(`${this.base}/minutes/${encodeURIComponent(id)}/confirm`, { version }, {
      headers: this.headers(token, tenantId),
    }));
  }

  removeMinute(token: string, tenantId: string, id: string, version: number): Promise<void> {
    return firstValueFrom(this.http.delete<void>(`${this.base}/minutes/${encodeURIComponent(id)}`, {
      headers: this.headers(token, tenantId), params: new HttpParams().set('version', version),
    }));
  }

  private params(query: object): HttpParams {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(query)) {
      if (value === undefined || value === null || value === '') continue;
      params = params.set(key, String(value).trim());
    }
    return params;
  }

  private headers(token: string, tenantId: string): HttpHeaders {
    return new HttpHeaders({ Authorization: `Bearer ${token}`, 'X-Tenant-Id': tenantId });
  }
}

/** Erro de validação local do arquivo (antes de qualquer chamada) */
export class DocumentFileError extends Error {}

export function documentMimeType(file: File): string | null {
  const extension = file.name.split('.').pop()?.toLowerCase() ?? '';
  return DOCUMENT_TYPES[extension] ?? null;
}

export function documentError(error: unknown, fallback = 'Não foi possível concluir a operação. Tente novamente.'): string {
  if (error instanceof DocumentFileError) return error.message;
  if (error instanceof HttpErrorResponse) {
    const code = error.error?.code;
    const detail = typeof error.error?.detail === 'string' ? error.error.detail : '';
    if (code === 'DOCUMENT_DUPLICATE') return detail || 'Este arquivo já foi enviado.';
    if (code === 'DOCUMENT_INVALID') return detail || 'O arquivo não é um PDF ou imagem válido.';
    if (code === 'DOCUMENT_TOO_LARGE') return detail || 'O arquivo passa do limite permitido.';
    if (code === 'DOCUMENT_PROCESSING') return 'O arquivo está sendo lido. Aguarde e tente de novo.';
    if (code === 'DOCUMENT_TEXT_UNAVAILABLE') return detail || 'Não foi possível ler o texto deste PDF. Digite o texto.';
    if (code === 'MINUTE_NOT_CONFIRMABLE') return detail || 'Confira o título e as páginas da ata.';
    if (code === 'MINUTE_ALREADY_CONFIRMED') return 'Esta ata já foi conferida.';
    if (code === 'STALE_VERSION') return 'A ata foi alterada por outra pessoa. Recarregue a página para ver a versão atual.';
    if (code === 'DOCUMENT_NOT_FOUND' || code === 'MINUTE_NOT_FOUND' || error.status === 404) return 'Documento não encontrado ou removido.';
    if (code === 'VALIDATION_ERROR' || error.status === 400) return 'Confira os dados informados.';
    if (error.status === 401) return 'Sua sessão expirou. Entre novamente.';
    if (error.status === 403) return 'Você não tem permissão para esta ação.';
    if (error.status === 413) return 'O arquivo passa do limite permitido.';
  }
  return fallback;
}

/** Quebra o trecho com marcações [[ ]] em partes, sem usar HTML vindo do servidor */
export function snippetParts(snippet: string): { text: string; mark: boolean }[] {
  const parts: { text: string; mark: boolean }[] = [];
  const pattern = /\[\[(.*?)\]\]/g;
  let last = 0;
  for (const match of snippet.matchAll(pattern)) {
    if (match.index > last) parts.push({ text: snippet.slice(last, match.index), mark: false });
    parts.push({ text: match[1], mark: true });
    last = match.index + match[0].length;
  }
  if (last < snippet.length) parts.push({ text: snippet.slice(last), mark: false });
  return parts;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} MB`;
}

export function formatDate(value: string | null): string {
  if (!value) return 'Sem data';
  const [year, month, day] = value.slice(0, 10).split('-');
  return `${day}/${month}/${year}`;
}

export function pageRange(from: number | null, to: number | null): string {
  if (!from && !to) return '';
  if (from && to && from !== to) return `págs. ${from}–${to}`;
  return `pág. ${from ?? to}`;
}
