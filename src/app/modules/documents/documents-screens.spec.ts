import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, Routes, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { vi } from 'vitest';
import { TenantContextService } from '../../core/tenant/services/tenant-context.service';
import { ToastService } from '../../core/ui/toast.service';
import { DocumentFile, Minute, MinuteDetail } from './models/document';
import { DocumentsService } from './services/documents.service';
import { DocumentFilePageComponent } from './components/document-file-page/document-file-page.component';
import { DocumentsPageComponent } from './components/documents-page/documents-page.component';
import { MinuteEditorComponent } from './components/minute-editor/minute-editor.component';
import { MinutePageComponent } from './components/minute-page/minute-page.component';

/** Apoio aos testes das telas de documentos: rotas reais, serviço e contexto simulados */
const DOCUMENT_ROUTES: Routes = [{
  path: 'tenant/:slug/documents',
  children: [
    { path: '', pathMatch: 'full', component: DocumentsPageComponent },
    { path: 'files/:fileId', component: DocumentFilePageComponent },
    { path: 'files/:fileId/minutes/new', component: MinuteEditorComponent },
    { path: 'minutes/:minuteId', component: MinutePageComponent },
    { path: 'minutes/:minuteId/edit', component: MinuteEditorComponent },
  ],
}];

function documentFile(overrides: Partial<DocumentFile> = {}): DocumentFile {
  return {
    id: 'f1', name: 'Livro de atas 2025.pdf', mimeType: 'application/pdf', sizeBytes: 2_621_440, pageCount: 12,
    status: 'UPLOADED', createdAt: '2026-11-20T10:00:00Z', minutes: { confirmed: 1, draft: 1 }, ...overrides,
  };
}

function minute(overrides: Partial<Minute> = {}): Minute {
  return {
    id: 'm1', file: { id: 'f1', name: 'Livro de atas 2025.pdf', mimeType: 'application/pdf', pageCount: 12 }, seq: 1,
    title: 'Assembleia ordinária de março', meetingDate: '2025-03-02', meetingType: 'ORDINARY', minuteNumber: '12/2025',
    pageFrom: 1, pageTo: 3, summary: null, topics: [], status: 'CONFIRMED', source: 'MANUAL', needsReview: false,
    confirmedAt: '2026-11-20T10:00:00Z', version: 2, ...overrides,
  };
}

function minuteDetail(overrides: Partial<MinuteDetail> = {}): MinuteDetail {
  return { ...minute(), text: [{ page: 2, content: 'Foi aprovada a compra de um ventilador.' }], ...overrides };
}

function documentsServiceMock() {
  return {
    listFiles: vi.fn(), getFile: vi.fn(), removeFile: vi.fn(), fileUrl: vi.fn().mockResolvedValue('https://storage.test/doc.pdf'),
    upload: vi.fn(), listMinutes: vi.fn(), search: vi.fn(), getMinute: vi.fn(), createMinute: vi.fn(), updateMinute: vi.fn(),
    confirmMinute: vi.fn(), removeMinute: vi.fn(), pdfText: vi.fn(),
  };
}

const toastMock = () => ({ error: vi.fn(), success: vi.fn(), warning: vi.fn() });

async function renderDocuments(url: string, service: ReturnType<typeof documentsServiceMock>, roles = ['SECRETARY']) {
  const toast = toastMock();
  TestBed.configureTestingModule({
    providers: [
      provideRouter(DOCUMENT_ROUTES),
      { provide: DocumentsService, useValue: service },
      { provide: ToastService, useValue: toast },
      { provide: TenantContextService, useValue: { current: signal({
        accessToken: 'token', userId: 'u1', canSwitchChurch: false,
        membership: { tenantId: 'tenant', slug: 'graca', name: 'Igreja da Graça', status: 'ACTIVE', roles },
      }) } },
    ],
  });
  const harness = await RouterTestingHarness.create();
  const component = await harness.navigateByUrl(url);
  await harness.fixture.whenStable();
  harness.detectChanges();
  return { harness, toast, host: harness.routeNativeElement as HTMLElement, component: component as unknown as Record<string, any> };
}

function buttonWith(root: ParentNode, selector: string, text: string): HTMLButtonElement {
  return [...root.querySelectorAll<HTMLButtonElement>(selector)].find((button) => `${button.textContent} ${button.getAttribute('aria-label') ?? ''}`.includes(text))!;
}

describe('Atas e documentos', () => {
  let service: ReturnType<typeof documentsServiceMock>;
  let showModal: typeof HTMLDialogElement.prototype.showModal;
  let close: typeof HTMLDialogElement.prototype.close;

  beforeEach(() => {
    service = documentsServiceMock();
    service.listMinutes.mockResolvedValue({ data: [minute()], meta: { page: 1, pageSize: 20, total: 1 }, years: [2025, 2024] });
    service.listFiles.mockResolvedValue({ data: [documentFile()], meta: { page: 1, pageSize: 20, total: 1 } });
    showModal = HTMLDialogElement.prototype.showModal;
    close = HTMLDialogElement.prototype.close;
    HTMLDialogElement.prototype.showModal = vi.fn(function (this: HTMLDialogElement) { this.setAttribute('open', ''); });
    HTMLDialogElement.prototype.close = vi.fn(function (this: HTMLDialogElement) { this.removeAttribute('open'); });
  });
  afterEach(() => {
    HTMLDialogElement.prototype.showModal = showModal;
    HTMLDialogElement.prototype.close = close;
  });

  it('lists confirmed minutes with filters and links to the minute and its file', async () => {
    const { host, harness } = await renderDocuments('/tenant/graca/documents', service);
    expect(service.listMinutes).toHaveBeenCalledWith('token', 'tenant', { page: 1, year: undefined, type: undefined });
    const row = host.querySelector('tbody tr')!;
    expect(row.textContent).toContain('02/03/2025');
    expect(row.textContent).toContain('Ordinária');
    expect(row.textContent).toContain('págs. 1–3');
    expect(row.querySelector('a')!.getAttribute('href')).toBe('/tenant/graca/documents/minutes/m1');
    expect(row.querySelector('.file-cell a')!.getAttribute('href')).toBe('/tenant/graca/documents/files/f1');
    expect([...host.querySelectorAll('.filters option')].map((option) => option.textContent)).toContain('2024');

    const type = host.querySelectorAll<HTMLSelectElement>('.filters select')[1];
    type.value = 'EXTRAORDINARY';
    type.dispatchEvent(new Event('change'));
    await harness.fixture.whenStable();
    expect(service.listMinutes).toHaveBeenLastCalledWith('token', 'tenant', { page: 1, year: undefined, type: 'EXTRAORDINARY' });
  });

  it('searches the minutes and highlights the matching words without rendering server HTML', async () => {
    service.search.mockResolvedValue({
      data: [{ minute: minute(), score: 0.6, hits: [{ page: 2, snippet: 'a [[compra]] de um <b>[[ventilador]]</b>' }] }],
      meta: { page: 1, pageSize: 20, total: 1 }, terms: ['compra de ventilador'],
    });
    const { host, harness } = await renderDocuments('/tenant/graca/documents', service);
    const input = host.querySelector<HTMLInputElement>('input[type="search"]')!;
    input.value = 'compra de ventilador';
    input.dispatchEvent(new Event('input'));
    host.querySelector('form.search')!.dispatchEvent(new Event('submit', { cancelable: true }));
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(service.search).toHaveBeenCalledWith('token', 'tenant', { q: 'compra de ventilador', from: undefined, to: undefined, page: 1 });
    expect(host.querySelector('.results-head')!.textContent).toContain('1 ata menciona “compra de ventilador”');
    expect([...host.querySelectorAll('.hit mark')].map((mark) => mark.textContent)).toEqual(['compra', 'ventilador']);
    expect(host.querySelector('.hit b')).toBeNull();
    expect(host.querySelector('.hit q')!.textContent).toContain('<b>');
    expect(host.querySelector('.page-link')!.getAttribute('href')).toBe('/tenant/graca/documents/minutes/m1?page=2');

    buttonWith(host, '.results-head button', 'Limpar').click();
    harness.detectChanges();
    expect(host.querySelector('.results-head')).toBeNull();
    expect(host.querySelector('tbody tr')!.textContent).toContain('Assembleia ordinária de março');
  });

  it('asks for at least two letters before searching', async () => {
    const { host, toast } = await renderDocuments('/tenant/graca/documents', service);
    host.querySelector('form.search')!.dispatchEvent(new Event('submit', { cancelable: true }));
    expect(toast.warning).toHaveBeenCalledWith('Digite ao menos duas letras para buscar.');
    expect(service.search).not.toHaveBeenCalled();
  });

  it('uploads files one by one and removes a file after confirmation', async () => {
    service.upload.mockResolvedValueOnce(documentFile({ id: 'f2' })).mockRejectedValueOnce(
      new HttpErrorResponse({ status: 409, error: { code: 'DOCUMENT_DUPLICATE', detail: 'Este arquivo já foi enviado como "Livro.pdf".' } }));
    const { host, harness, toast } = await renderDocuments('/tenant/graca/documents?tab=files', service);
    expect(host.querySelector('.file-cell')!.textContent).toContain('Livro de atas 2025.pdf');
    expect(host.querySelector('tbody')!.textContent).toContain('1 rascunho');

    const input = host.querySelector<HTMLInputElement>('.dropzone input')!;
    const files = [new File(['%PDF-'], 'a.pdf', { type: 'application/pdf' }), new File(['%PDF-'], 'b.pdf', { type: 'application/pdf' })];
    Object.defineProperty(input, 'files', { value: files });
    input.dispatchEvent(new Event('change'));
    await vi.waitFor(() => expect(service.upload).toHaveBeenCalledTimes(2));
    await vi.waitFor(() => expect(toast.success).toHaveBeenCalledWith('Arquivo enviado. Cadastre as atas que ele contém.'));
    harness.detectChanges();
    const items = [...host.querySelectorAll('.uploads li')].map((item) => item.textContent);
    expect(items[0]).toContain('Enviado');
    expect(items[1]).toContain('Este arquivo já foi enviado como "Livro.pdf".');
    expect(service.listFiles).toHaveBeenCalledTimes(2);

    service.removeFile.mockResolvedValue(undefined);
    buttonWith(host, 'td.table-actions button', 'Remover').click();
    harness.detectChanges();
    const dialog = host.ownerDocument.querySelector('dialog[open]')!;
    expect(dialog.textContent).toContain('Livro de atas 2025.pdf');
    dialog.querySelector<HTMLButtonElement>('button.confirm')!.click();
    await vi.waitFor(() => expect(service.removeFile).toHaveBeenCalledWith('token', 'tenant', 'f1'));
  });

  it('hides upload and write actions from read-only roles', async () => {
    const { host } = await renderDocuments('/tenant/graca/documents?tab=files', service, ['FISCAL']);
    expect(host.querySelector('.dropzone')).toBeNull();
    expect(host.querySelector('td.actions')).toBeNull();
    expect(host.querySelector('.file-cell a')).not.toBeNull();
  });

  it('shows the minutes of a file and confirms a draft', async () => {
    service.getFile.mockResolvedValue({ ...documentFile(), minuteList: [
      minute(), minute({ id: 'm2', seq: 2, title: 'Extraordinária de junho', status: 'DRAFT', pageFrom: 4, pageTo: 5, version: 1 }),
    ] });
    service.confirmMinute.mockResolvedValue(minuteDetail({ id: 'm2', status: 'CONFIRMED' }));
    const { host, harness, toast } = await renderDocuments('/tenant/graca/documents/files/f1', service);
    expect(host.querySelector('h1')!.textContent).toContain('Livro de atas 2025.pdf');
    const draft = host.querySelectorAll('.minutes li')[1];
    expect(draft.textContent).toContain('Rascunho');
    expect(draft.querySelector('a')!.getAttribute('href')).toBe('/tenant/graca/documents/minutes/m2');
    expect(host.querySelector('a.button.primary')!.getAttribute('href')).toBe('/tenant/graca/documents/files/f1/minutes/new');

    buttonWith(draft, 'button', 'Ver').click();
    await vi.waitFor(() => {
      harness.detectChanges();
      expect(host.querySelector('iframe')?.getAttribute('src')).toBe('https://storage.test/doc.pdf#page=4');
    });

    buttonWith(draft, 'button', 'Conferir').click();
    await vi.waitFor(() => expect(service.confirmMinute).toHaveBeenCalledWith('token', 'tenant', 'm2', 1));
    await vi.waitFor(() => expect(toast.success).toHaveBeenCalled());
    expect(service.getFile).toHaveBeenCalledTimes(2);
  });

  it('reads a minute, opens the original on the requested page and removes it', async () => {
    service.getMinute.mockResolvedValue(minuteDetail({ status: 'DRAFT', topics: ['patrimônio'], summary: 'Compra aprovada.' }));
    service.removeMinute.mockResolvedValue(undefined);
    const { host, harness } = await renderDocuments('/tenant/graca/documents/minutes/m1?page=2', service);
    expect(host.querySelector('h1')!.textContent).toContain('Assembleia ordinária de março');
    expect(host.querySelector('.notice')!.textContent).toContain('ainda não aparece');
    expect(host.querySelector('.topics')!.textContent).toContain('patrimônio');
    expect(host.querySelector('.text article')!.textContent).toContain('Foi aprovada a compra de um ventilador.');
    await vi.waitFor(() => {
      harness.detectChanges();
      expect(host.querySelector('iframe')?.getAttribute('src')).toBe('https://storage.test/doc.pdf#page=2');
    });

    buttonWith(host, '.heading-actions button', 'Remover').click();
    host.ownerDocument.querySelector<HTMLButtonElement>('dialog[open] button.confirm')!.click();
    await vi.waitFor(() => expect(service.removeMinute).toHaveBeenCalledWith('token', 'tenant', 'm1', 2));
    await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe('/tenant/graca/documents/files/f1'));
  });

  it('registers a new minute, suggesting the next free page and requiring a title to confirm', async () => {
    service.getFile.mockResolvedValue({ ...documentFile(), minuteList: [minute({ pageFrom: 1, pageTo: 3 })] });
    service.createMinute.mockResolvedValue(minuteDetail({ id: 'm9', status: 'CONFIRMED' }));
    const { component, toast } = await renderDocuments('/tenant/graca/documents/files/f1/minutes/new', service);
    const form = component['form'];
    expect(form.getRawValue().pageFrom).toBe(4);

    await component['save'](true);
    expect(toast.warning).toHaveBeenCalledWith('Informe o título para conferir a ata.');
    expect(service.createMinute).not.toHaveBeenCalled();

    form.patchValue({ title: ' Assembleia de abril ', pageTo: 5, topics: 'reforma; eleição, reforma', summary: ' ' });
    component['splitByPage']();
    expect(form.getRawValue().text.map((block: { page: number }) => block.page)).toEqual([4, 5]);
    form.controls.text.at(1).controls.content.setValue('Texto da página 5');
    await component['save'](true);
    expect(service.createMinute).toHaveBeenCalledWith('token', 'tenant', 'f1', {
      title: 'Assembleia de abril', meetingDate: null, meetingType: null, minuteNumber: null, pageFrom: 4, pageTo: 5,
      summary: null, topics: ['reforma', 'eleição'], text: [{ page: 5, content: 'Texto da página 5' }], textSource: 'MANUAL', confirm: true,
    });
    await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe('/tenant/graca/documents/minutes/m9'));
  });

  it('edits a minute with its version and rejects pages beyond the file', async () => {
    service.getMinute.mockResolvedValue(minuteDetail({ version: 3 }));
    service.updateMinute.mockResolvedValue(minuteDetail({ version: 4 }));
    const { component, toast } = await renderDocuments('/tenant/graca/documents/minutes/m1/edit', service);
    const form = component['form'];
    expect(form.getRawValue()).toMatchObject({ title: 'Assembleia ordinária de março', minuteNumber: '12/2025', pageFrom: 1, pageTo: 3 });
    expect(form.getRawValue().text).toEqual([{ page: 2, content: 'Foi aprovada a compra de um ventilador.' }]);

    form.patchValue({ pageTo: 30 });
    await component['save'](false);
    expect(toast.warning).toHaveBeenCalledWith('O arquivo tem 12 páginas.');

    form.patchValue({ pageTo: 3, title: '' });
    await component['save'](false);
    expect(toast.warning).toHaveBeenCalledWith('Informe o título para conferir a ata.');

    form.patchValue({ title: 'Assembleia de março' });
    await component['save'](false);
    expect(service.updateMinute).toHaveBeenCalledWith('token', 'tenant', 'm1', expect.objectContaining({ title: 'Assembleia de março', version: 3 }));
    expect(service.updateMinute.mock.calls[0][3]).not.toHaveProperty('confirm');
    expect(service.updateMinute.mock.calls[0][3]).not.toHaveProperty('textSource');
  });

  it('brings the text of each page from the PDF, keeping what was already typed', async () => {
    service.getMinute.mockResolvedValue(minuteDetail({ version: 3 }));
    service.updateMinute.mockResolvedValue(minuteDetail({ version: 4 }));
    service.pdfText.mockResolvedValue({ pages: [
      { page: 1, content: 'Ata número doze, assembleia ordinária.' },
      { page: 2, content: 'Texto do PDF da página 2' },
      { page: 3, content: '' },
    ] });
    const { component, toast, host, harness } = await renderDocuments('/tenant/graca/documents/minutes/m1/edit', service);
    buttonWith(host, '.pdf-text button', 'Trazer texto do PDF').click();
    await vi.waitFor(() => expect(service.pdfText).toHaveBeenCalledWith('token', 'tenant', 'f1', 1, 3));
    await harness.fixture.whenStable();
    expect(component['form'].getRawValue().text).toEqual([
      { page: 1, content: 'Ata número doze, assembleia ordinária.' },
      { page: 2, content: 'Foi aprovada a compra de um ventilador.' },
      { page: 3, content: '' },
    ]);
    expect(toast.success).toHaveBeenCalledWith(
      'Texto de 1 página trazido do PDF. Confira com o original antes de salvar. A página 2 já tinha texto digitado e não foi alterada. Sem texto no PDF: página 3.');

    await component['save'](false);
    expect(service.updateMinute.mock.calls[0][3]).toMatchObject({ textSource: 'PDF_TEXT', version: 3 });
  });

  it('warns when the PDF pages have no text (scanned) and keeps the typed text', async () => {
    service.getMinute.mockResolvedValueOnce(minuteDetail());
    service.pdfText.mockResolvedValue({ pages: [{ page: 1, content: '' }, { page: 2, content: '' }, { page: 3, content: '' }] });
    const { component, toast } = await renderDocuments('/tenant/graca/documents/minutes/m1/edit', service);
    await component['loadPdfText']();
    expect(toast.warning).toHaveBeenCalledWith('Estas páginas não têm texto no PDF (o arquivo deve ser digitalizado). Digite o texto.');
    expect(component['form'].getRawValue().text).toEqual([{ page: 2, content: 'Foi aprovada a compra de um ventilador.' }]);
  });

  it('suggests bringing the PDF text when a minute has no text', async () => {
    service.getMinute.mockResolvedValue(minuteDetail({ text: [] }));
    const { host } = await renderDocuments('/tenant/graca/documents/minutes/m1', service);
    expect(host.querySelector('.text .muted')!.textContent).toContain('Trazer texto do PDF');
  });

  it('does not offer PDF text for image files', async () => {
    service.getMinute.mockResolvedValue(minuteDetail({ file: { id: 'f1', name: 'foto.jpg', mimeType: 'image/jpeg', pageCount: 1 }, pageFrom: 1, pageTo: 1 }));
    const { host } = await renderDocuments('/tenant/graca/documents/minutes/m1/edit', service);
    expect(host.querySelector('.pdf-text')).toBeNull();
  });
});
