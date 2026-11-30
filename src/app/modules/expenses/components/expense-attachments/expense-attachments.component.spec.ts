import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import convertHeic from 'heic2any';
import { ToastService } from '../../../../core/ui/toast.service';
import { ExpenseAttachment } from '../../models/expense';
import { ExpensesService } from '../../services/expenses.service';
import { ExpenseAttachmentsComponent } from './expense-attachments.component';

vi.mock('heic2any', () => ({ default: vi.fn() }));

describe('ExpenseAttachmentsComponent', () => {
  const image: ExpenseAttachment = { id: 'image', name: 'imagem.jpg', mimeType: 'image/jpeg', sizeBytes: 10 };
  const pdf: ExpenseAttachment = { id: 'pdf', name: 'recibo.pdf', mimeType: 'application/pdf', sizeBytes: 10 };
  const service = { attachmentBlob: vi.fn(), attachmentDownloadUrl: vi.fn() };
  const toast = { error: vi.fn() };
  const createObjectURL = vi.fn();
  const revokeObjectURL = vi.fn();
  let fixture: ComponentFixture<ExpenseAttachmentsComponent>;
  let originalShowModal: typeof HTMLDialogElement.prototype.showModal;
  let originalClose: typeof HTMLDialogElement.prototype.close;

  beforeEach(() => {
    vi.clearAllMocks();
    service.attachmentBlob.mockReset();
    service.attachmentDownloadUrl.mockReset();
    createObjectURL.mockReset().mockReturnValueOnce('blob:image');
    const NativeURL = URL;
    vi.stubGlobal('URL', Object.assign(class extends NativeURL {}, { createObjectURL, revokeObjectURL }));
    originalShowModal = HTMLDialogElement.prototype.showModal;
    originalClose = HTMLDialogElement.prototype.close;
    HTMLDialogElement.prototype.showModal = vi.fn();
    HTMLDialogElement.prototype.close = vi.fn();
    TestBed.configureTestingModule({
      imports: [ExpenseAttachmentsComponent],
      providers: [{ provide: ExpensesService, useValue: service }, { provide: ToastService, useValue: toast }],
    });
    fixture = TestBed.createComponent(ExpenseAttachmentsComponent);
    fixture.componentRef.setInput('accessToken', 'token');
    fixture.componentRef.setInput('tenantId', 'tenant');
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture.destroy();
    HTMLDialogElement.prototype.showModal = originalShowModal;
    HTMLDialogElement.prototype.close = originalClose;
    vi.unstubAllGlobals();
  });

  it('previews images and PDFs, navigating and releasing the previous file', async () => {
    service.attachmentBlob
      .mockResolvedValueOnce(new Blob(['image'], { type: 'image/jpeg' }))
      .mockResolvedValueOnce(new Blob(['%PDF-1.7'], { type: 'application/pdf' }));
    fixture.componentInstance.open([image, pdf]);
    await fixture.whenStable();
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('img')?.getAttribute('src')).toBe('blob:image');
    expect(element.querySelector('.navigation')?.textContent).toContain('1 de 2');
    expect(element.querySelector<HTMLButtonElement>('[aria-label="Comprovante anterior"]')?.disabled).toBe(true);

    element.querySelector<HTMLButtonElement>('[aria-label="Próximo comprovante"]')!.click();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(element.querySelector('app-expense-pdf-preview')).not.toBeNull();
    });
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:image');
    expect(element.querySelector('.navigation')?.textContent).toContain('2 de 2');
    expect(element.querySelector<HTMLButtonElement>('[aria-label="Próximo comprovante"]')?.disabled).toBe(true);
    element.querySelector<HTMLButtonElement>('footer button')!.click();
    expect(revokeObjectURL).toHaveBeenCalledTimes(1);
  });

  it('ignores late responses after navigation or closing the dialog', async () => {
    let resolveFirst!: (blob: Blob) => void;
    service.attachmentBlob
      .mockImplementationOnce(() => new Promise<Blob>((resolve) => { resolveFirst = resolve; }))
      .mockResolvedValueOnce(new Blob(['image'], { type: 'image/png' }));
    fixture.componentInstance.open([image, pdf]);
    const firstSignal: AbortSignal = service.attachmentBlob.mock.calls[0][3];
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    element.querySelector<HTMLButtonElement>('[aria-label="Próximo comprovante"]')!.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(firstSignal.aborted).toBe(true);
    expect(element.querySelector('img')?.getAttribute('alt')).toContain('recibo.pdf');
    resolveFirst(new Blob(['late'], { type: 'image/jpeg' }));
    await fixture.whenStable();
    expect(createObjectURL).toHaveBeenCalledTimes(1);
    element.querySelector('dialog')!.dispatchEvent(new Event('close'));
    fixture.detectChanges();
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:image');
    expect(element.querySelector('img')).toBeNull();
  });

  it('cancels a pending preview on close and ignores its eventual result', async () => {
    let resolve!: (blob: Blob) => void;
    service.attachmentBlob.mockImplementation(() => new Promise<Blob>((done) => { resolve = done; }));
    fixture.componentInstance.open([image]);
    const requestSignal: AbortSignal = service.attachmentBlob.mock.calls[0][3];
    fixture.detectChanges();
    (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('footer button')!.click();
    expect(requestSignal.aborted).toBe(true);
    resolve(new Blob(['late'], { type: 'image/jpeg' }));
    await fixture.whenStable();
    expect(createObjectURL).not.toHaveBeenCalled();
  });

  it('shows an error and allows retrying when the file is invalid or cannot be displayed', async () => {
    service.attachmentBlob
      .mockResolvedValueOnce(new Blob(['not a PDF'], { type: 'application/pdf' }))
      .mockResolvedValueOnce(new Blob(['image'], { type: 'image/png' }));
    fixture.componentInstance.open([pdf]);
    const element = fixture.nativeElement as HTMLElement;
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(element.querySelector('[role="alert"]')?.textContent).toContain('Não foi possível exibir');
    });
    expect(createObjectURL).not.toHaveBeenCalled();
    element.querySelector<HTMLButtonElement>('[role="alert"] button')!.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(element.querySelector('img')).not.toBeNull();
    element.querySelector('img')!.dispatchEvent(new Event('error'));
    fixture.detectChanges();
    expect(element.querySelector('[role="alert"]')).not.toBeNull();
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:image');
    expect(element.querySelector('.navigation')).toBeNull();
  });

  it('converts HEIC locally before showing the image', async () => {
    const heic = new Blob(['heic'], { type: 'image/heic' });
    const jpeg = new Blob(['jpeg'], { type: 'image/jpeg' });
    service.attachmentBlob.mockResolvedValue(heic);
    vi.mocked(convertHeic).mockResolvedValue(jpeg);
    fixture.componentInstance.open([{ ...image, name: 'imagem.heic', mimeType: 'image/heic' }]);
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect((fixture.nativeElement as HTMLElement).querySelector('img')?.getAttribute('src')).toBe('blob:image');
    });
    expect(convertHeic).toHaveBeenCalledWith({ blob: heic, toType: 'image/jpeg' });
    expect(createObjectURL).toHaveBeenCalledWith(jpeg);
  });
});
