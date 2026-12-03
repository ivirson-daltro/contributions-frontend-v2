import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../../environments/environment';
import { parseTopics } from '../components/minute-editor/minute-editor.component';
import {
  DocumentFileError, DocumentsService, documentError, documentMimeType, formatBytes, pageRange, snippetParts,
} from './documents.service';

describe('DocumentsService', () => {
  let service: DocumentsService;
  let http: HttpTestingController;
  const storage = new URL(environment.supabase.url).origin;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(DocumentsService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('uploads in two phases: reservation, direct upload to storage and confirmation', async () => {
    const file = new File(['%PDF-1.4'], 'Livro de Atas.PDF', { type: 'application/pdf' });
    const done = service.upload('token', 'tenant', file);

    const reserve = await vi.waitFor(() => http.expectOne(`${environment.apiUrl}/documents/uploads`));
    expect(reserve.request.body).toEqual({ fileName: 'Livro de Atas.PDF', mimeType: 'application/pdf', sizeBytes: 8 });
    expect(reserve.request.headers.get('X-Tenant-Id')).toBe('tenant');
    reserve.flush({ fileId: 'f1', uploadUrl: `${storage}/storage/v1/object/upload/sign/documents/x?token=t`, uploadToken: 't', expiresIn: 7200 });

    const put = await vi.waitFor(() => http.expectOne((request) => request.method === 'PUT'));
    expect(put.request.headers.get('Content-Type')).toBe('application/pdf');
    expect(put.request.headers.has('Authorization')).toBe(false);
    put.flush(null);

    const confirm = await vi.waitFor(() => http.expectOne(`${environment.apiUrl}/documents/f1/confirm`));
    confirm.flush({ id: 'f1', name: 'Livro de Atas.PDF', status: 'UPLOADED' });
    await expect(done).resolves.toMatchObject({ id: 'f1', status: 'UPLOADED' });
  });

  it('refuses unsupported files before calling the API and upload URLs outside the storage', async () => {
    await expect(service.upload('token', 'tenant', new File(['x'], 'ata.docx'))).rejects.toBeInstanceOf(DocumentFileError);
    const done = service.upload('token', 'tenant', new File(['x'], 'ata.png'));
    const reserve = await vi.waitFor(() => http.expectOne(`${environment.apiUrl}/documents/uploads`));
    reserve.flush({ fileId: 'f1', uploadUrl: 'https://evil.test/upload', uploadToken: 't', expiresIn: 7200 });
    await expect(done).rejects.toThrow('URL de envio inválida.');
  });

  it('only accepts signed file URLs from the project storage', async () => {
    const ok = service.fileUrl('token', 'tenant', 'f1');
    http.expectOne(`${environment.apiUrl}/documents/f1/url`).flush({ url: `${storage}/storage/v1/object/sign/documents/a.pdf?token=t`, expiresIn: 900 });
    await expect(ok).resolves.toContain('/storage/v1/object/sign/documents/a.pdf');

    const bad = service.fileUrl('token', 'tenant', 'f2');
    http.expectOne(`${environment.apiUrl}/documents/f2/url`).flush({ url: 'https://evil.test/a.pdf', expiresIn: 900 });
    await expect(bad).rejects.toThrow('URL de documento inválida.');
  });

  it('sends the minute version when removing and search filters as query params', async () => {
    void service.removeMinute('token', 'tenant', 'm1', 4);
    expect(http.expectOne(`${environment.apiUrl}/documents/minutes/m1?version=4`).request.method).toBe('DELETE');
    void service.search('token', 'tenant', { q: ' ventilador ', from: '2025-01-01', to: undefined, page: 2 });
    const search = http.expectOne((request) => request.url === `${environment.apiUrl}/documents/minutes/search`);
    expect(search.request.params.keys()).toEqual(['q', 'from', 'page', 'pageSize']);
    expect(search.request.params.get('q')).toBe('ventilador');
    void service.pdfText('token', 'tenant', 'f1', 2, 4);
    const text = http.expectOne(`${environment.apiUrl}/documents/f1/text?from=2&to=4`);
    expect(text.request.method).toBe('GET');
    expect(text.request.headers.get('X-Tenant-Id')).toBe('tenant');
  });
});

describe('documents helpers', () => {
  it('splits highlighted snippets into plain and marked parts', () => {
    expect(snippetParts('a [[compra]] de um [[ventilador]].')).toEqual([
      { text: 'a ', mark: false }, { text: 'compra', mark: true }, { text: ' de um ', mark: false },
      { text: 'ventilador', mark: true }, { text: '.', mark: false },
    ]);
    expect(snippetParts('sem destaque')).toEqual([{ text: 'sem destaque', mark: false }]);
  });

  it('translates API errors into messages', () => {
    const error = (status: number, body: object) => new HttpErrorResponse({ status, error: body });
    expect(documentError(error(409, { code: 'DOCUMENT_DUPLICATE', detail: 'Já enviado como "A.pdf".' }))).toBe('Já enviado como "A.pdf".');
    expect(documentError(error(409, { code: 'STALE_VERSION' }))).toContain('alterada por outra pessoa');
    expect(documentError(error(422, { code: 'MINUTE_NOT_CONFIRMABLE' }))).toBe('Confira o título e as páginas da ata.');
    expect(documentError(error(403, {}))).toBe('Você não tem permissão para esta ação.');
    expect(documentError(new Error('x'), 'Padrão')).toBe('Padrão');
  });

  it('formats types, sizes, page ranges and topics', () => {
    expect(documentMimeType(new File([''], 'foto.JPEG'))).toBe('image/jpeg');
    expect(documentMimeType(new File([''], 'ata.doc'))).toBeNull();
    expect(formatBytes(2_621_440)).toBe('2,5 MB');
    expect(formatBytes(300)).toBe('1 KB');
    expect(pageRange(1, 3)).toBe('págs. 1–3');
    expect(pageRange(4, 4)).toBe('pág. 4');
    expect(pageRange(null, null)).toBe('');
    expect(parseTopics('reforma; eleição,\n reforma , ')).toEqual(['reforma', 'eleição']);
  });
});
