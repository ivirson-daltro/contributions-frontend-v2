import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, effect, inject, input, signal, viewChild } from '@angular/core';
import type { PDFDocumentLoadingTask, RenderTask } from 'pdfjs-dist';
import { ToastService } from '../../../../core/ui/toast.service';

@Component({
  selector: 'app-expense-pdf-preview',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (status() === 'loading') { <p role="status">Carregando PDF...</p> }
    @if (status() === 'error') {
      <p role="alert">Não foi possível exibir o PDF. Baixe o comprovante para abri-lo.</p>
    }
    <div #pages class="pages" role="region" [attr.aria-label]="'Prévia de ' + fileName()" tabindex="0"></div>
  `,
  styles: `
    :host { display: block; overflow: auto; }
    p { margin: 16px; color: var(--color-text-secondary); font-size: .75rem; }
    .pages { display: grid; gap: 12px; padding: 12px; }
  `,
})
export class ExpensePdfPreviewComponent {
  readonly file = input.required<Blob>();
  readonly fileName = input.required<string>();
  private readonly pages = viewChild<ElementRef<HTMLDivElement>>('pages');
  private readonly destroyRef = inject(DestroyRef);
  private readonly toast = inject(ToastService);
  protected readonly status = signal<'loading' | 'ready' | 'error'>('loading');

  constructor() {
    effect((onCleanup) => {
      const container = this.pages()?.nativeElement;
      const file = this.file();
      if (!container) return;
      let active = true;
      let loadingTask: PDFDocumentLoadingTask | null = null;
      let renderTask: RenderTask | null = null;
      container.replaceChildren();
      this.status.set('loading');

      const render = async (): Promise<void> => {
        // build legacy: o padrão usa recursos de JavaScript que muitos navegadores ainda não têm (ex.: Uint8Array.toHex)
        const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
        const data = await file.arrayBuffer();
        if (!active) return;
        const assets = new URL('assets/pdfjs/', document.baseURI);
        pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdf.worker.min.mjs', assets).href;
        loadingTask = pdfjs.getDocument({
          data: new Uint8Array(data),
          cMapUrl: new URL('cmaps/', assets).href,
          cMapPacked: true,
          standardFontDataUrl: new URL('standard_fonts/', assets).href,
          wasmUrl: new URL('wasm/', assets).href,
        });
        const pdf = await loadingTask.promise;
        if (!pdf.numPages) throw new Error('PDF sem páginas.');
        for (let number = 1; number <= pdf.numPages && active; number++) {
          const page = await pdf.getPage(number);
          if (!active) return;
          const original = page.getViewport({ scale: 1 });
          const desiredScale = Math.max(1, (container.clientWidth - 24) / original.width) * Math.min(window.devicePixelRatio || 1, 2);
          const scale = Math.min(desiredScale, 4096 / original.width, 4096 / original.height);
          if (!Number.isFinite(scale) || scale <= 0) throw new Error('Página de PDF inválida.');
          const viewport = page.getViewport({ scale });
          const canvas = document.createElement('canvas');
          canvas.width = Math.ceil(viewport.width);
          canvas.height = Math.ceil(viewport.height);
          canvas.style.width = '100%';
          canvas.style.height = 'auto';
          canvas.setAttribute('role', 'img');
          canvas.setAttribute('aria-label', `Página ${number} de ${pdf.numPages}`);
          container.appendChild(canvas);
          renderTask = page.render({ canvas, viewport });
          await renderTask.promise;
          page.cleanup();
          if (active) this.status.set('ready');
        }
      };

      void render().catch(() => {
        if (active) {
          container.replaceChildren();
          this.status.set('error');
        }
      });
      onCleanup(() => {
        active = false;
        renderTask?.cancel();
        if (loadingTask) {
          void loadingTask.destroy().catch(() => {
            if (!this.destroyRef.destroyed) this.toast.warning('Não foi possível liberar a prévia do PDF.');
          });
        }
      });
    });
  }
}
