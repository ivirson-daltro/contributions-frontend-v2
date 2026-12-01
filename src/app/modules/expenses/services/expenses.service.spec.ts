import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { environment } from '../../../../environments/environment';
import { ExpensesService } from './expenses.service';

describe('ExpensesService', () => {
  let service: ExpensesService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(ExpensesService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('sends filters and tenant authentication when listing expenses', async () => {
    const result = service.list('token', 'tenant', {
      q: 'Água', origin: 'PAYABLE', status: 'ALL', from: '2026-01-01', to: '2026-12-31',
      page: 2, pageSize: 20, sort: 'amount', order: 'asc',
    });
    const request = http.expectOne((req) => req.url === `${environment.apiUrl}/expenses`);
    expect(request.request.headers.get('Authorization')).toBe('Bearer token');
    expect(request.request.headers.get('X-Tenant-Id')).toBe('tenant');
    expect(request.request.params.get('origin')).toBe('PAYABLE');
    expect(request.request.params.get('status')).toBe('ALL');
    expect(request.request.params.get('page')).toBe('2');
    expect(request.request.params.get('sort')).toBe('amount');
    request.flush({ data: [], meta: { page: 2, pageSize: 20, total: 0, totals: { amount: '0.00', count: 0 } } });
    await result;
  });

  it('uses the idempotency key and the versioned update and cancellation contracts', async () => {
    const payload = { description: 'Água', amount: '315.50', occurredOn: '2026-11-12', categoryId: 'category', paymentMethodId: 'cash', notes: null, attachmentIds: ['upload'] };
    const created = service.create('token', 'tenant', payload, 'same-key');
    const create = http.expectOne(`${environment.apiUrl}/expenses`);
    expect(create.request.method).toBe('POST');
    expect(create.request.headers.get('Idempotency-Key')).toBe('same-key');
    expect(create.request.body).toEqual(payload);
    create.flush({});
    await created;

    const updated = service.update('token', 'tenant', 'expense', { version: 3, notes: 'Nova' });
    const update = http.expectOne(`${environment.apiUrl}/expenses/expense`);
    expect(update.request.method).toBe('PUT');
    expect(update.request.body).toEqual({ version: 3, notes: 'Nova' });
    update.flush({});
    await updated;

    const voided = service.void('token', 'tenant', 'expense', 'Duplicada', 4);
    const cancel = http.expectOne(`${environment.apiUrl}/expenses/expense/void`);
    expect(cancel.request.method).toBe('POST');
    expect(cancel.request.body).toEqual({ reason: 'Duplicada', version: 4 });
    cancel.flush({});
    await voided;
  });

  it('uploads to the signed storage URL without tenant or bearer credentials', async () => {
    const file = new File(['pdf'], 'comprovante.pdf', { type: 'application/pdf' });
    const reserved = service.reserveUpload('token', 'tenant', file, file.type);
    const request = http.expectOne(`${environment.apiUrl}/attachments/uploads`);
    expect(request.request.body).toEqual({ purpose: 'EXPENSE', fileName: file.name, mimeType: file.type, sizeBytes: file.size });
    const reservation = { attachmentId: 'id', uploadUrl: `${environment.supabase.url}/storage/v1/object/upload/sign/path?token=signed`, uploadToken: 'signed', path: 'path', expiresIn: 7200 };
    request.flush(reservation);
    await reserved;
    const upload = service.upload(reservation, file, file.type);
    const put = http.expectOne(reservation.uploadUrl);
    expect(put.request.method).toBe('PUT');
    expect(put.request.headers.get('Content-Type')).toBe('application/pdf');
    expect(put.request.headers.has('Authorization')).toBe(false);
    expect(put.request.headers.has('X-Tenant-Id')).toBe(false);
    put.flush({});
    await upload;
    expect(() => service.upload({ ...reservation, uploadUrl: 'https://example.com/upload' }, file, file.type)).toThrow();
  });

  it('downloads the monthly PDF as a blob and removes attachments via the API', async () => {
    const report = service.report('token', 'tenant', 2026, 11);
    const request = http.expectOne((req) => req.url === `${environment.apiUrl}/expenses/monthly-report`);
    expect(request.request.params.get('month')).toBe('11');
    expect(request.request.responseType).toBe('blob');
    request.flush(new Blob(['pdf'], { type: 'application/pdf' }));
    expect((await report).type).toBe('application/pdf');
    const remove = service.removeAttachment('token', 'tenant', 'attachment');
    const deletion = http.expectOne(`${environment.apiUrl}/attachments/attachment`);
    expect(deletion.request.method).toBe('DELETE');
    deletion.flush(null, { status: 204, statusText: 'No Content' });
    await remove;
  });

  it('requests a temporary download URL with the current tenant', async () => {
    const result = service.attachmentUrl('token', 'tenant', 'attachment');
    const request = http.expectOne(`${environment.apiUrl}/attachments/attachment/url`);
    expect(request.request.headers.get('Authorization')).toBe('Bearer token');
    expect(request.request.headers.get('X-Tenant-Id')).toBe('tenant');
    request.flush({ url: `${environment.supabase.url}/file`, expiresIn: 900 });
    await expect(result).resolves.toEqual({ url: `${environment.supabase.url}/file`, expiresIn: 900 });
  });

  it('fetches a preview only from validated storage without tenant credentials', async () => {
    const blob = new Blob(['image'], { type: 'image/jpeg' });
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, blob: () => Promise.resolve(blob) });
    vi.stubGlobal('fetch', fetchMock);
    try {
      const controller = new AbortController();
      const result = service.attachmentBlob('token', 'tenant', 'attachment', controller.signal);
      http.expectOne(`${environment.apiUrl}/attachments/attachment/url`).flush({
        url: `${environment.supabase.url}/file`, expiresIn: 900,
      });
      await expect(result).resolves.toBe(blob);
      expect(fetchMock).toHaveBeenCalledWith(`${environment.supabase.url}/file`, {
        signal: controller.signal, credentials: 'omit', redirect: 'error', cache: 'no-store',
      });

      const invalid = service.attachmentBlob('token', 'tenant', 'attachment', controller.signal);
      http.expectOne(`${environment.apiUrl}/attachments/attachment/url`).flush({ url: 'https://example.com/file', expiresIn: 900 });
      await expect(invalid).rejects.toThrow('URL de comprovante inválida');
      expect(fetchMock).toHaveBeenCalledTimes(1);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
