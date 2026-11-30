import { ChangeDetectionStrategy, Component, DestroyRef, inject, input, output, signal } from '@angular/core';
import { ToastService } from '../../../../core/ui/toast.service';
import { ExpenseAttachment, PayableConfig } from '../../models/payable';
import { payableError } from '../../services/payable-error';
import { PayablesService } from '../../services/payables.service';

interface PendingAttachment {
  file: File;
  id: string | null;
  state: 'uploading' | 'ready' | 'error';
}

const FILE_TYPES: Record<string, readonly string[]> = {
  'application/pdf': ['pdf'],
  'image/png': ['png'],
  'image/jpeg': ['jpg', 'jpeg'],
  'image/heic': ['heic'],
  'image/webp': ['webp'],
};

@Component({
  selector: 'app-payable-attachments',
  template: `
    <div class="attachments">
      <label>{{ purpose() === 'PAYMENT' ? 'Comprovantes' : 'Contratos e boletos' }}
        <input type="file" accept=".pdf,.png,.jpg,.jpeg,.heic,.webp" multiple
          [disabled]="disabled() || busy()" (change)="add($event)" />
      </label>
      <p>PDF, PNG, JPEG, HEIC ou WebP. Até {{ config().attachmentMaxFiles }} arquivos de {{ config().attachmentMaxMb }} MB.</p>
      @for (file of existing(); track file.id) {
        <div class="file">
          <span>{{ file.name }}</span>
          <button type="button" (click)="download(file.id)" [disabled]="busy()">Abrir</button>
          @if (purpose() === 'PAYABLE') {
            <button type="button" (click)="removeExisting(file.id)" [disabled]="disabled() || busy()">Remover</button>
          }
        </div>
      }
      @for (file of files(); track file) {
        <div class="file">
          <span>{{ file.file.name }} · {{ file.state === 'ready' ? 'Enviado' : file.state === 'uploading' ? 'Enviando...' : 'Falha no envio' }}</span>
          <button type="button" (click)="remove(file)" [disabled]="disabled() || busy()">Remover</button>
        </div>
      }
    </div>
  `,
  styles: `
    .attachments { padding: 12px; border: 1px solid var(--color-border-default); border-radius: 8px; }
    label { display: grid; gap: 7px; font-size: .75rem; font-weight: 600; }
    p { color: var(--color-text-secondary); font-size: .75rem; }
    .file { display: flex; align-items: center; gap: 8px; padding: 4px 0; font-size: .75rem; }
    .file span { flex: 1; overflow-wrap: anywhere; }
    button { cursor: pointer; border: 1px solid var(--color-border-default); border-radius: 5px; background: var(--color-surface-default); color: var(--color-text-primary); padding: 5px 8px; }
    button:disabled { opacity: .55; cursor: not-allowed; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PayableAttachmentsComponent {
  readonly token = input.required<string>();
  readonly tenantId = input.required<string>();
  readonly config = input.required<PayableConfig>();
  readonly purpose = input.required<'PAYABLE' | 'PAYMENT'>();
  readonly existing = input<readonly ExpenseAttachment[]>([]);
  readonly disabled = input(false);
  readonly existingRemoved = output<string>();
  private readonly service = inject(PayablesService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly files = signal<PendingAttachment[]>([]);
  readonly busy = signal(false);
  private preserve = false;

  constructor() {
    this.destroyRef.onDestroy(() => {
      if (!this.preserve) {
        for (const file of this.files()) {
          if (file.id) void this.service.removeAttachment(this.token(), this.tenantId(), file.id)
            .catch(() => this.toast.error('Não foi possível cancelar um anexo pendente.'));
        }
      }
    });
  }

  reset(): void {
    this.files.set([]);
    this.preserve = false;
  }
  ids(): string[] {
    return this.files().flatMap((file) => file.state === 'ready' && file.id ? [file.id] : []);
  }
  hasErrors(): boolean {
    return this.files().some((file) => file.state !== 'ready' || !file.id);
  }
  preserveUploads(value: boolean): void {
    this.preserve = value;
  }
  async cleanup(): Promise<boolean> {
    if (this.busy()) return false;
    this.busy.set(true);
    try {
      for (const file of this.files()) {
        if (file.id) await this.service.removeAttachment(this.token(), this.tenantId(), file.id);
        this.files.update((items) => items.filter((item) => item !== file));
      }
      return true;
    } catch (error) {
      this.toast.error(payableError(error));
      return false;
    } finally {
      if (!this.destroyRef.destroyed) this.busy.set(false);
    }
  }

  protected async add(event: Event): Promise<void> {
    const target = event.target;
    if (!(target instanceof HTMLInputElement) || !target.files || this.busy() || this.disabled()) return;
    const files = Array.from(target.files);
    target.value = '';
    if (this.existing().length + this.files().length + files.length > this.config().attachmentMaxFiles) {
      this.toast.warning(`A igreja permite até ${this.config().attachmentMaxFiles} anexos.`);
      return;
    }
    for (const file of files) {
      const extension = file.name.split('.').pop()?.toLowerCase() ?? '';
      const type = file.type || Object.keys(FILE_TYPES).find((key) => FILE_TYPES[key].includes(extension)) || '';
      if (!FILE_TYPES[type]?.includes(extension) || !file.size || file.size > this.config().attachmentMaxMb * 1024 * 1024) {
        this.toast.warning('Confira o formato e o tamanho dos arquivos selecionados.');
        return;
      }
    }
    this.busy.set(true);
    try {
      for (const file of files) {
        const extension = file.name.split('.').pop()?.toLowerCase() ?? '';
        const mimeType = file.type || Object.keys(FILE_TYPES).find((key) => FILE_TYPES[key].includes(extension)) || '';
        const pending: PendingAttachment = { file, id: null, state: 'uploading' };
        this.files.update((items) => [...items, pending]);
        try {
          const reservation = await this.service.reserveUpload(this.token(), this.tenantId(), file, mimeType, this.purpose());
          pending.id = reservation.attachmentId;
          if (this.destroyRef.destroyed) {
            await this.service.removeAttachment(this.token(), this.tenantId(), reservation.attachmentId);
            return;
          }
          await this.service.upload(reservation, file, mimeType);
          pending.state = 'ready';
        } catch (error) {
          pending.state = 'error';
          if (!this.destroyRef.destroyed) this.toast.error(payableError(error));
        }
        if (this.destroyRef.destroyed) return;
        this.files.update((items) => [...items]);
      }
    } finally {
      if (!this.destroyRef.destroyed) this.busy.set(false);
    }
  }
  protected async remove(file: PendingAttachment): Promise<void> {
    if (this.busy() || this.disabled()) return;
    this.busy.set(true);
    try {
      if (file.id) await this.service.removeAttachment(this.token(), this.tenantId(), file.id);
      this.files.update((items) => items.filter((item) => item !== file));
    } catch (error) {
      this.toast.error(payableError(error));
    } finally {
      if (!this.destroyRef.destroyed) this.busy.set(false);
    }
  }
  protected async removeExisting(id: string): Promise<void> {
    if (this.busy() || this.disabled() || !window.confirm('O anexo será removido imediatamente. Deseja continuar?')) return;
    this.busy.set(true);
    try {
      await this.service.removeAttachment(this.token(), this.tenantId(), id);
      if (!this.destroyRef.destroyed) this.existingRemoved.emit(id);
    } catch (error) {
      if (!this.destroyRef.destroyed) this.toast.error(payableError(error));
    } finally {
      if (!this.destroyRef.destroyed) this.busy.set(false);
    }
  }
  protected async download(id: string): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    try {
      const url = await this.service.attachmentDownloadUrl(this.token(), this.tenantId(), id);
      if (this.destroyRef.destroyed) return;
      const link = document.createElement('a');
      link.href = url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (error) {
      if (!this.destroyRef.destroyed) this.toast.error(payableError(error));
    } finally {
      if (!this.destroyRef.destroyed) this.busy.set(false);
    }
  }
}
