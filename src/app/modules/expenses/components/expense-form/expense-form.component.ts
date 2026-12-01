import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, inject, input, output, signal, viewChild } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { CurrencyInputComponent } from '../../../../shared/components/currency-input/currency-input.component';
import { ToastService } from '../../../../core/ui/toast.service';
import { CreateExpense, ExpenseCategory, ExpenseDetail, ExpenseFields, ExpensePaymentMethod, UpdateExpense } from '../../models/expense';
import { expenseError, isStaleExpense } from '../../services/expense-errors';
import { ExpensesService } from '../../services/expenses.service';

interface PendingFile {
  file: File;
  mimeType: string;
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
  selector: 'app-expense-form',
  imports: [ReactiveFormsModule, CurrencyInputComponent],
  templateUrl: './expense-form.component.html',
  styleUrl: './expense-form.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ExpenseFormComponent {
  readonly accessToken = input.required<string>();
  readonly tenantId = input.required<string>();
  readonly categories = input.required<ExpenseCategory[]>();
  readonly paymentMethods = input.required<ExpensePaymentMethod[]>();
  readonly limits = input<{ maxMb: number; maxFiles: number } | null>(null);
  readonly saved = output<void>();
  readonly refreshRequested = output<void>();

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly service = inject(ExpensesService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private key = '';
  private submittedPayload: string | null = null;
  private submitted = false;
  protected readonly editing = signal<ExpenseDetail | null>(null);
  protected readonly pendingFiles = signal<PendingFile[]>([]);
  protected readonly saving = signal(false);
  protected readonly busy = signal(false);
  protected readonly stale = signal(false);
  protected readonly uncertain = signal(false);
  protected readonly form = new FormGroup({
    description: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(500)] }),
    amount: new FormControl('', { nonNullable: true, validators: Validators.required }),
    occurredOn: new FormControl('', { nonNullable: true, validators: Validators.required }),
    categoryId: new FormControl('', { nonNullable: true, validators: Validators.required }),
    paymentMethodId: new FormControl('', { nonNullable: true, validators: Validators.required }),
    notes: new FormControl('', { nonNullable: true, validators: Validators.maxLength(2000) }),
  });

  constructor() {
    this.destroyRef.onDestroy(() => {
      if (!this.submitted) {
        for (const item of this.pendingFiles()) {
          if (item.id) void this.service.removeAttachment(this.accessToken(), this.tenantId(), item.id)
            .catch(() => this.toast.error('Não foi possível cancelar um comprovante pendente.'));
        }
      }
    });
  }

  open(item: ExpenseDetail | null = null): void {
    this.editing.set(item);
    this.pendingFiles.set([]);
    this.stale.set(false);
    this.uncertain.set(false);
    this.submitted = false;
    this.submittedPayload = null;
    this.key = crypto.randomUUID();
    this.form.reset({
      description: item?.description ?? '',
      amount: item?.amount ?? '',
      occurredOn: item?.occurredOn ?? '',
      categoryId: item?.category?.id ?? '',
      paymentMethodId: item?.paymentMethod?.id ?? '',
      notes: item?.notes ?? '',
    });
    if (item && item.isMonthClosed !== false) {
      this.form.controls.amount.disable();
      this.form.controls.occurredOn.disable();
      this.form.controls.categoryId.disable();
      this.form.controls.paymentMethodId.disable();
    } else {
      this.form.controls.amount.enable();
      this.form.controls.occurredOn.enable();
      this.form.controls.categoryId.enable();
      this.form.controls.paymentMethodId.enable();
    }
    this.dialog().nativeElement.showModal();
  }

  protected hasCategory(id: string): boolean {
    return this.categories().some((category) => category.id === id);
  }

  protected hasPaymentMethod(id: string): boolean {
    return this.paymentMethods().some((method) => method.id === id);
  }

  protected preventClose(event: Event): void {
    event.preventDefault();
    void this.close();
  }

  protected async close(): Promise<void> {
    if (this.saving() || this.busy()) return;
    if (this.submitted && !window.confirm(
      'Não foi possível confirmar o resultado do salvamento. Confira a listagem antes de tentar novamente. Deseja fechar?',
    )) return;
    if (!this.submitted && !(await this.clearPending())) return;
    this.dialog().nativeElement.close();
    if (this.stale() || this.submitted) this.refreshRequested.emit();
  }

  protected async addFiles(event: Event): Promise<void> {
    const input = event.target;
    if (!(input instanceof HTMLInputElement) || !input.files || this.busy() || this.submitted) return;
    const files = Array.from(input.files);
    input.value = '';
    const limit = this.limits();
    const count = (this.editing()?.attachments.length ?? 0) + this.pendingFiles().length + files.length;
    if (count > (limit?.maxFiles ?? 20)) {
      this.toast.warning(limit ? `A igreja permite até ${limit.maxFiles} comprovantes.` : 'São permitidos no máximo 20 comprovantes por operação.');
      return;
    }
    for (const file of files) {
      const extension = file.name.split('.').pop()?.toLowerCase() ?? '';
      const mimeType = file.type || Object.keys(FILE_TYPES).find((type) => FILE_TYPES[type].includes(extension)) || '';
      if (!FILE_TYPES[mimeType]?.includes(extension) || file.size === 0 || (limit && file.size > limit.maxMb * 1024 * 1024)) {
        this.toast.warning('Confira o formato e o tamanho dos comprovantes selecionados.');
        return;
      }
    }
    this.busy.set(true);
    try {
      for (const file of files) {
        const extension = file.name.split('.').pop()?.toLowerCase() ?? '';
        const mimeType = file.type || Object.keys(FILE_TYPES).find((type) => FILE_TYPES[type].includes(extension)) || '';
        const pending: PendingFile = { file, mimeType, id: null, state: 'uploading' };
        this.pendingFiles.update((items) => [...items, pending]);
        try {
          const reservation = await this.service.reserveUpload(this.accessToken(), this.tenantId(), file, mimeType);
          pending.id = reservation.attachmentId;
          if (this.destroyRef.destroyed) {
            await this.service.removeAttachment(this.accessToken(), this.tenantId(), reservation.attachmentId);
            return;
          }
          await this.service.upload(reservation, file, mimeType);
          pending.state = 'ready';
        } catch (error) {
          pending.state = 'error';
          if (!this.destroyRef.destroyed) this.toast.error(expenseError(error));
        }
        if (this.destroyRef.destroyed) return;
        this.pendingFiles.update((items) => [...items]);
      }
    } finally {
      if (!this.destroyRef.destroyed) this.busy.set(false);
    }
  }

  protected async removePending(item: PendingFile): Promise<void> {
    if (this.busy() || this.submitted) return;
    this.busy.set(true);
    try {
      if (item.id) await this.service.removeAttachment(this.accessToken(), this.tenantId(), item.id);
      if (!this.destroyRef.destroyed) this.pendingFiles.update((items) => items.filter((value) => value !== item));
    } catch (error) {
      if (!this.destroyRef.destroyed) this.toast.error(expenseError(error));
    } finally {
      if (!this.destroyRef.destroyed) this.busy.set(false);
    }
  }

  protected async removeExisting(id: string): Promise<void> {
    if (this.busy() || !window.confirm('O comprovante será removido imediatamente. Deseja continuar?')) return;
    this.busy.set(true);
    try {
      await this.service.removeAttachment(this.accessToken(), this.tenantId(), id);
      if (!this.destroyRef.destroyed) {
        this.editing.update((item) => item ? { ...item, attachments: item.attachments.filter((file) => file.id !== id) } : item);
        this.toast.success('Comprovante removido.');
        this.refreshRequested.emit();
      }
    } catch (error) {
      if (!this.destroyRef.destroyed) {
        this.stale.set(isStaleExpense(error) || (error instanceof HttpErrorResponse && error.error?.code === 'MONTH_CLOSED'));
        this.toast.error(expenseError(error));
      }
    } finally {
      if (!this.destroyRef.destroyed) this.busy.set(false);
    }
  }

  protected async save(): Promise<void> {
    if (this.saving() || this.busy() || this.stale()) return;
    this.form.markAllAsTouched();
    const value = this.form.getRawValue();
    if (this.form.invalid || !value.description.trim() ||
        !/^\d{1,12}(\.\d{1,2})?$/.test(value.amount) || !/[1-9]/.test(value.amount) ||
        (this.form.controls.categoryId.enabled &&
          !this.categories().some((category) => category.active && category.id === value.categoryId))) {
      this.toast.warning('Preencha os campos obrigatórios, com categoria ativa e valor positivo.');
      return;
    }
    const currentMethodId = this.editing()?.paymentMethod?.id;
    if (this.form.controls.paymentMethodId.enabled && value.paymentMethodId !== currentMethodId &&
        !this.paymentMethods().some((method) => method.active && method.id === value.paymentMethodId)) {
      this.toast.warning('Selecione um meio de pagamento ativo.');
      return;
    }
    if (this.pendingFiles().some((file) => file.state !== 'ready' || !file.id)) {
      this.toast.warning('Remova os comprovantes com erro antes de salvar.');
      return;
    }
    const fields: ExpenseFields = {
      description: value.description.trim(), amount: value.amount, occurredOn: value.occurredOn,
      categoryId: value.categoryId, paymentMethodId: value.paymentMethodId, notes: value.notes.trim() || null,
    };
    const attachmentIds = this.pendingFiles().flatMap((file) => file.id ? [file.id] : []);
    const item = this.editing();
    const payload: CreateExpense = { ...fields, attachmentIds };
    const update: UpdateExpense = { version: item?.version ?? 0 };
    if (item) {
      if (fields.description !== item.description) update.description = fields.description;
      if (item.isMonthClosed === false && fields.amount !== item.amount) update.amount = fields.amount;
      if (item.isMonthClosed === false && fields.occurredOn !== item.occurredOn) update.occurredOn = fields.occurredOn;
      if (item.isMonthClosed === false && fields.categoryId !== item.category?.id) update.categoryId = fields.categoryId;
      if (item.isMonthClosed === false && fields.paymentMethodId !== item.paymentMethod?.id) {
        update.paymentMethodId = fields.paymentMethodId;
      }
      if (fields.notes !== item.notes) update.notes = fields.notes;
      if (attachmentIds.length) update.attachmentIds = attachmentIds;
      if (Object.keys(update).length === 1) {
        this.toast.warning('Altere algum campo ou adicione um comprovante para salvar.');
        return;
      }
    }
    const serialized = JSON.stringify(item ? update : payload);
    if (this.submittedPayload && this.submittedPayload !== serialized) {
      this.toast.warning('Tente novamente com os mesmos dados ou confira a listagem antes de alterar a despesa.');
      return;
    }
    this.submittedPayload = serialized;
    this.submitted = true;
    this.saving.set(true);
    try {
      if (item) await this.service.update(this.accessToken(), this.tenantId(), item.id, update);
      else await this.service.create(this.accessToken(), this.tenantId(), payload, this.key);
      if (this.destroyRef.destroyed) return;
      this.pendingFiles.set([]);
      this.submitted = false;
      this.dialog().nativeElement.close();
      this.toast.success(item ? 'Despesa atualizada com sucesso.' : 'Despesa registrada com sucesso.');
      this.saved.emit();
    } catch (error) {
      if (this.destroyRef.destroyed) return;
      if (item) this.stale.set(isStaleExpense(error));
      if (item && error instanceof HttpErrorResponse && error.error?.code === 'MONTH_CLOSED') {
        this.refreshRequested.emit();
      }
      if (!this.uncertain() && error instanceof HttpErrorResponse &&
        ['MONTH_CLOSED', 'VERSION_MISMATCH', 'EXPENSE_FROM_PAYABLE', 'EXPENSE_VOIDED', 'INVALID_REFERENCE', 'ATTACHMENT_INVALID', 'ATTACHMENT_LIMIT_EXCEEDED', 'FUTURE_DATE_NOT_ALLOWED', 'INVALID_AMOUNT'].includes(error.error?.code)) {
        this.submitted = false;
        this.submittedPayload = null;
      } else {
        this.uncertain.set(true);
      }
      this.toast.error(expenseError(error));
    } finally {
      if (!this.destroyRef.destroyed) this.saving.set(false);
    }
  }

  private async clearPending(): Promise<boolean> {
    this.busy.set(true);
    try {
      for (const item of this.pendingFiles()) {
        if (item.id) await this.service.removeAttachment(this.accessToken(), this.tenantId(), item.id);
        this.pendingFiles.update((items) => items.filter((value) => value !== item));
      }
      return true;
    } catch (error) {
      this.toast.error(expenseError(error));
      return false;
    } finally {
      if (!this.destroyRef.destroyed) this.busy.set(false);
    }
  }
}
