import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, inject, input, signal, viewChild } from '@angular/core';
import { ToastService } from '../../../../core/ui/toast.service';
import type { ExpenseAttachment } from '../../models/expense';
import { expenseError } from '../../services/expense-errors';
import { ExpensesService } from '../../services/expenses.service';
import { ExpensePdfPreviewComponent } from '../expense-pdf-preview/expense-pdf-preview.component';

type Preview =
  | { kind: 'loading' }
  | { kind: 'error' }
  | { kind: 'image'; url: string }
  | { kind: 'pdf'; file: Blob };

export interface AttachmentSource {
  attachmentBlob(token: string, tenantId: string, id: string, signal: AbortSignal): Promise<Blob>;
  attachmentDownloadUrl(token: string, tenantId: string, id: string): Promise<string>;
}

@Component({
  selector: 'app-expense-attachments',
  imports: [ExpensePdfPreviewComponent],
  templateUrl: './expense-attachments.component.html',
  styleUrl: './expense-attachments.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ExpenseAttachmentsComponent {
  readonly accessToken = input.required<string>();
  readonly tenantId = input.required<string>();
  readonly source = input<AttachmentSource | null>(null);
  readonly title = input('Comprovantes');
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly service = inject(ExpensesService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private controller: AbortController | null = null;
  private objectUrl: string | null = null;
  private request = 0;
  protected readonly attachments = signal<readonly ExpenseAttachment[]>([]);
  protected readonly index = signal(0);
  protected readonly current = computed(() => this.attachments()[this.index()]);
  protected readonly preview = signal<Preview>({ kind: 'loading' });
  protected readonly downloading = signal(false);

  constructor() {
    this.destroyRef.onDestroy(() => this.resetPreview());
  }

  open(attachments: readonly ExpenseAttachment[]): void {
    this.resetPreview();
    this.attachments.set(attachments);
    this.index.set(0);
    this.dialog().nativeElement.showModal();
    if (attachments.length) void this.loadPreview();
  }

  protected close(): void {
    this.resetPreview();
    this.dialog().nativeElement.close();
  }

  protected onClosed(): void {
    this.resetPreview();
    this.attachments.set([]);
  }

  protected navigate(offset: number): void {
    const next = this.index() + offset;
    if (next < 0 || next >= this.attachments().length) return;
    this.index.set(next);
    void this.loadPreview();
  }

  protected async loadPreview(): Promise<void> {
    this.resetPreview();
    const file = this.current();
    if (!file) return;
    const request = this.request;
    const controller = new AbortController();
    this.controller = controller;
    this.preview.set({ kind: 'loading' });
    try {
      let blob = await (this.source() ?? this.service).attachmentBlob(this.accessToken(), this.tenantId(), file.id, controller.signal);
      if (!this.isCurrent(request)) return;
      if (!blob.size) throw new Error('Comprovante vazio.');
      let type = blob.type.toLowerCase();
      if (type === 'image/heic') {
        const { default: convert } = await import('heic2any');
        if (!this.isCurrent(request)) return;
        const converted = await convert({ blob, toType: 'image/jpeg' });
        blob = Array.isArray(converted) ? converted[0] : converted;
        if (!this.isCurrent(request)) return;
        if (!blob?.size || blob.type !== 'image/jpeg') throw new Error('Imagem HEIC inválida.');
        type = blob.type;
      }
      if (type === 'application/pdf') {
        if (await this.readPdfHeader(blob) !== '%PDF-') throw new Error('PDF inválido.');
        if (!this.isCurrent(request)) return;
        this.preview.set({ kind: 'pdf', file: blob });
      } else if (['image/jpeg', 'image/png', 'image/webp'].includes(type)) {
        this.objectUrl = URL.createObjectURL(blob);
        this.preview.set({ kind: 'image', url: this.objectUrl });
      } else {
        throw new Error('Formato de comprovante não suportado.');
      }
    } catch {
      if (this.isCurrent(request)) this.preview.set({ kind: 'error' });
    }
  }

  protected onImageError(): void {
    this.resetPreview();
    this.preview.set({ kind: 'error' });
  }

  protected async download(): Promise<void> {
    const file = this.current();
    if (!file || this.downloading()) return;
    this.downloading.set(true);
    try {
      const url = await (this.source() ?? this.service).attachmentDownloadUrl(this.accessToken(), this.tenantId(), file.id);
      if (this.destroyRef.destroyed) return;
      const link = document.createElement('a');
      link.href = url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      document.body.appendChild(link);
      try {
        link.click();
      } finally {
        link.remove();
      }
    } catch (error) {
      if (!this.destroyRef.destroyed) this.toast.error(expenseError(error));
    } finally {
      if (!this.destroyRef.destroyed) this.downloading.set(false);
    }
  }

  private resetPreview(): void {
    this.request++;
    this.controller?.abort();
    this.controller = null;
    if (this.objectUrl) URL.revokeObjectURL(this.objectUrl);
    this.objectUrl = null;
  }

  private isCurrent(request: number): boolean {
    return request === this.request && !this.destroyRef.destroyed;
  }

  private readPdfHeader(blob: Blob): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
      reader.onerror = () => reject(new Error('Não foi possível ler o PDF.'));
      reader.readAsText(blob.slice(0, 5));
    });
  }
}
