import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { ToastService } from '../../../../core/ui/toast.service';
import { ExpensePdfPreviewComponent } from './expense-pdf-preview.component';

const pdf = vi.hoisted(() => {
  const render = vi.fn();
  const cleanup = vi.fn();
  const getPage = vi.fn();
  const destroy = vi.fn();
  const getDocument = vi.fn();
  return { render, cleanup, getPage, destroy, getDocument, GlobalWorkerOptions: { workerSrc: '' } };
});

vi.mock('pdfjs-dist/legacy/build/pdf.mjs', () => ({
  getDocument: pdf.getDocument,
  GlobalWorkerOptions: pdf.GlobalWorkerOptions,
}));

describe('ExpensePdfPreviewComponent', () => {
  let fixture: ComponentFixture<ExpensePdfPreviewComponent>;

  function file(): Blob {
    const blob = new Blob(['%PDF-1.7'], { type: 'application/pdf' });
    Object.defineProperty(blob, 'arrayBuffer', { value: () => Promise.resolve(new ArrayBuffer(8)) });
    return blob;
  }

  beforeEach(() => {
    vi.clearAllMocks();
    pdf.render.mockReturnValue({ promise: Promise.resolve(), cancel: vi.fn() });
    pdf.getPage.mockResolvedValue({
      getViewport: () => ({ width: 600, height: 800 }),
      render: pdf.render,
      cleanup: pdf.cleanup,
    });
    pdf.destroy.mockResolvedValue(undefined);
    pdf.getDocument.mockReturnValue({ promise: Promise.resolve({ numPages: 2, getPage: pdf.getPage }), destroy: pdf.destroy });
    TestBed.configureTestingModule({
      imports: [ExpensePdfPreviewComponent],
      providers: [{ provide: ToastService, useValue: { warning: vi.fn() } }],
    });
    fixture = TestBed.createComponent(ExpensePdfPreviewComponent);
    fixture.componentRef.setInput('file', file());
    fixture.componentRef.setInput('fileName', 'recibo.pdf');
    fixture.detectChanges();
  });

  afterEach(() => fixture.destroy());

  it('renders every PDF page and releases the worker when removed', async () => {
    const element = fixture.nativeElement as HTMLElement;
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(element.querySelectorAll('canvas')).toHaveLength(2);
      expect(element.querySelector('[role="status"]')).toBeNull();
    });
    expect(element.querySelector('canvas')?.getAttribute('aria-label')).toBe('Página 1 de 2');
    expect(pdf.render).toHaveBeenCalledTimes(2);
    fixture.destroy();
    expect(pdf.destroy).toHaveBeenCalledOnce();
  });

  it('shows a download alternative when PDF rendering fails', async () => {
    pdf.getDocument.mockReturnValue({ promise: Promise.reject(new Error('Invalid PDF')), destroy: pdf.destroy });
    const element = fixture.nativeElement as HTMLElement;
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(element.querySelector('[role="alert"]')?.textContent).toContain('Baixe o comprovante');
    });
  });
});
