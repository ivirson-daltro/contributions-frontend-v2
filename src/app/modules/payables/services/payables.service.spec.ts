import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { environment } from '../../../../environments/environment';
import { PayablesService } from './payables.service';

describe('PayablesService', () => {
  let service: PayablesService;
  let http: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(PayablesService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('sends authenticated filters to the occurrences endpoint', async () => {
    const result = service.occurrences('token', 'tenant', { from: '2026-11-01', to: '', status: 'OPEN', page: 2, pageSize: 20 });
    const request = http.expectOne((req) => req.url === `${environment.apiUrl}/payable-occurrences`);
    expect(request.request.headers.get('Authorization')).toBe('Bearer token');
    expect(request.request.headers.get('X-Tenant-Id')).toBe('tenant');
    expect(request.request.params.get('from')).toBe('2026-11-01');
    expect(request.request.params.has('to')).toBe(false);
    expect(request.request.params.get('page')).toBe('2');
    request.flush({ data: [], meta: { page: 2, pageSize: 20, total: 0, totals: { openCount: 0, openAmount: '0', overdueCount: 0 } } });
    await result;
  });

  it('sends idempotency keys and full versioned account updates', async () => {
    const body = { description: 'Água', categoryId: 'category', amount: null, type: 'ONCE' as const,
      startDate: '2026-11-01', dueDate: '2026-12-10', notes: null, attachmentIds: [] };
    const create = service.create('token', 'tenant', body, 'key');
    const request = http.expectOne(`${environment.apiUrl}/payables`);
    expect(request.request.headers.get('Idempotency-Key')).toBe('key');
    expect(request.request.body).toEqual(body);
    request.flush({});
    await create;
    const update = service.update('token', 'tenant', 'id', { ...body, version: 3 });
    const put = http.expectOne(`${environment.apiUrl}/payables/id`);
    expect(put.request.method).toBe('PUT');
    expect(put.request.body).toEqual({ ...body, version: 3 });
    put.flush({});
    await update;
    const payment = service.pay('token', 'tenant', 'occurrence', { paidAt: '2026-11-01', amount: '2.50',
      categoryId: 'category', paymentMethodId: 'cash', notes: null, attachmentIds: ['receipt'] }, 'payment-key');
    const post = http.expectOne(`${environment.apiUrl}/payable-occurrences/occurrence/payments`);
    expect(post.request.headers.get('Idempotency-Key')).toBe('payment-key');
    expect(post.request.body.attachmentIds).toEqual(['receipt']);
    post.flush({});
    await payment;
  });

  it('sends recurrence preview, cancellation and reversal bodies to the correct endpoints', async () => {
    const preview = service.preview('token', 'tenant', { dueDay: 31, startDate: '2026-11-01', endDate: null });
    const previewRequest = http.expectOne(`${environment.apiUrl}/payables/preview`);
    expect(previewRequest.request.body).toEqual({ dueDay: 31, startDate: '2026-11-01', endDate: null });
    previewRequest.flush([{ year: 2026, month: 11, dueDate: '2026-11-30' }]);
    await expect(preview).resolves.toEqual([{ year: 2026, month: 11, dueDate: '2026-11-30' }]);
    const cancel = service.cancelOccurrence('token', 'tenant', 'occurrence', 'Cobrança indevida');
    const cancelRequest = http.expectOne(`${environment.apiUrl}/payable-occurrences/occurrence/cancel`);
    expect(cancelRequest.request.body).toEqual({ reason: 'Cobrança indevida' });
    cancelRequest.flush({});
    await cancel;
    const reverse = service.reverse('token', 'tenant', 'payment', 'Pagamento duplicado');
    const reverseRequest = http.expectOne(`${environment.apiUrl}/payments/payment/reverse`);
    expect(reverseRequest.request.body).toEqual({ reason: 'Pagamento duplicado' });
    reverseRequest.flush({});
    await reverse;
  });

  it('reserves the proper attachment purpose and never sends tenant credentials to storage', async () => {
    const file = new File(['pdf'], 'recibo.pdf', { type: 'application/pdf' });
    const reserved = service.reserveUpload('token', 'tenant', file, file.type, 'PAYMENT');
    const request = http.expectOne(`${environment.apiUrl}/payable-attachments/uploads`);
    expect(request.request.body).toEqual({ purpose: 'PAYMENT', fileName: file.name, mimeType: file.type, sizeBytes: file.size });
    const reservation = { attachmentId: 'id', uploadUrl: `${environment.supabase.url}/upload`, uploadToken: 'signed', path: 'path', expiresIn: 100 };
    request.flush(reservation);
    await reserved;
    const upload = service.upload(reservation, file, file.type);
    const put = http.expectOne(reservation.uploadUrl);
    expect(put.request.headers.has('Authorization')).toBe(false);
    expect(put.request.headers.has('X-Tenant-Id')).toBe(false);
    put.flush({});
    await upload;
    expect(() => service.upload({ ...reservation, uploadUrl: 'https://example.com/upload' }, file, file.type)).toThrow();
  });

  it('loads previews only from verified storage URLs without tenant credentials', async () => {
    const blob = new Blob(['image'], { type: 'image/png' });
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, blob: () => Promise.resolve(blob) });
    vi.stubGlobal('fetch', fetchMock);
    try {
      const controller = new AbortController();
      const preview = service.attachmentBlob('token', 'tenant', 'receipt', controller.signal);
      http.expectOne(`${environment.apiUrl}/payable-attachments/receipt/url`).flush({
        url: `${environment.supabase.url}/receipt`, expiresIn: 100,
      });
      await expect(preview).resolves.toBe(blob);
      expect(fetchMock).toHaveBeenCalledWith(`${environment.supabase.url}/receipt`, {
        signal: controller.signal, credentials: 'omit', redirect: 'error', cache: 'no-store',
      });
      const invalid = service.attachmentBlob('token', 'tenant', 'receipt', controller.signal);
      http.expectOne(`${environment.apiUrl}/payable-attachments/receipt/url`).flush({ url: 'https://example.com/file', expiresIn: 100 });
      await expect(invalid).rejects.toThrow('URL de anexo inválida.');
      expect(fetchMock).toHaveBeenCalledTimes(1);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
