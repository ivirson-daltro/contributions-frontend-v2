import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, inject, input, output, signal, viewChild } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ToastService } from '../../../../core/ui/toast.service';
import { CurrencyInputComponent } from '../../../../shared/components/currency-input/currency-input.component';
import { DuePreview, ExpenseCategory, Payable, PayableConfig, PayableFields, PayableType } from '../../models/payable';
import { payableError } from '../../services/payable-error';
import { PayablesService } from '../../services/payables.service';
import { PayableAttachmentsComponent } from '../payable-attachments/payable-attachments.component';

@Component({
  selector: 'app-payable-form',
  imports: [ReactiveFormsModule, CurrencyInputComponent, PayableAttachmentsComponent],
  templateUrl: './payable-form.component.html',
  styleUrl: '../payable-dialog.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PayableFormComponent {
  readonly token = input.required<string>();
  readonly tenantId = input.required<string>();
  readonly categories = input.required<ExpenseCategory[]>();
  readonly config = input.required<PayableConfig>();
  readonly saved = output<void>();
  readonly refreshRequested = output<void>();
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly attachments = viewChild.required(PayableAttachmentsComponent);
  private readonly service = inject(PayablesService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private key = '';
  private submittedPayload: string | null = null;
  private previewRequest = 0;
  protected readonly editing = signal<Payable | null>(null);
  protected readonly saving = signal(false);
  protected readonly uncertain = signal(false);
  protected readonly stale = signal(false);
  protected readonly previewLoading = signal(false);
  protected readonly preview = signal<DuePreview[] | null>(null);
  protected readonly form = new FormGroup({
    description: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(500)] }),
    categoryId: new FormControl('', { nonNullable: true, validators: Validators.required }),
    amount: new FormControl('', { nonNullable: true }),
    type: new FormControl<PayableType>('MONTHLY', { nonNullable: true }),
    startDate: new FormControl('', { nonNullable: true, validators: Validators.required }),
    dueDay: new FormControl<number | null>(null),
    dueDate: new FormControl('', { nonNullable: true }),
    endDate: new FormControl('', { nonNullable: true }),
    notes: new FormControl('', { nonNullable: true, validators: Validators.maxLength(2000) }),
  });

  open(item: Payable | null = null): void {
    this.editing.set(item);
    this.key = crypto.randomUUID();
    this.submittedPayload = null;
    this.previewRequest++;
    this.preview.set(null);
    this.previewLoading.set(false);
    this.uncertain.set(false);
    this.stale.set(false);
    this.attachments().reset();
    this.form.reset({
      description: item?.description ?? '', categoryId: item?.categoryId ?? '', amount: item?.amount ?? '',
      type: item?.type ?? 'MONTHLY', startDate: item?.startDate ?? '', dueDay: item?.dueDay ?? null,
      dueDate: item?.dueDate ?? '', endDate: item?.endDate ?? '', notes: item?.notes ?? '',
    });
    if (item) this.form.controls.type.disable();
    else this.form.controls.type.enable();
    this.dialog().nativeElement.showModal();
  }
  protected async close(): Promise<void> {
    if (this.saving() || this.attachments().busy()) return;
    if (this.uncertain() && !window.confirm('Confira a listagem antes de refazer a operação. Deseja fechar?')) return;
    if (!this.uncertain() && !await this.attachments().cleanup()) return;
    this.dialog().nativeElement.close();
    if (this.uncertain() || this.stale()) this.refreshRequested.emit();
  }
  protected preventClose(event: Event): void {
    event.preventDefault();
    void this.close();
  }
  protected removed(id: string): void {
    this.editing.update((item) => item ? { ...item, attachments: item.attachments.filter((file) => file.id !== id) } : item);
    this.refreshRequested.emit();
  }
  protected hasCategory(id: string): boolean {
    return this.categories().some((category) => category.id === id);
  }
  protected async loadPreview(): Promise<void> {
    const value = this.form.getRawValue();
    if (!value.dueDay || value.dueDay < 1 || value.dueDay > 31 || !value.startDate ||
        (value.endDate && value.endDate < value.startDate)) {
      this.toast.warning('Informe dia e período válidos para a prévia.');
      return;
    }
    const request = ++this.previewRequest;
    this.previewLoading.set(true);
    try {
      const result = await this.service.preview(this.token(), this.tenantId(), {
        dueDay: value.dueDay, startDate: value.startDate, endDate: value.endDate || null,
      });
      if (request === this.previewRequest && !this.destroyRef.destroyed) this.preview.set(result);
    } catch (error) {
      if (request === this.previewRequest && !this.destroyRef.destroyed) this.toast.error(payableError(error));
    } finally {
      if (request === this.previewRequest && !this.destroyRef.destroyed) this.previewLoading.set(false);
    }
  }
  protected clearPreview(): void {
    this.previewRequest++;
    this.preview.set(null);
    this.previewLoading.set(false);
  }
  protected async save(): Promise<void> {
    if (this.saving() || this.attachments().busy() || this.stale()) return;
    const value = this.form.getRawValue();
    if (this.form.invalid || !value.description.trim() ||
      !this.categories().some((category) => category.active && category.id === value.categoryId) ||
      (value.amount !== '' && (!/^\d{1,12}(\.\d{1,2})?$/.test(value.amount) || !/[1-9]/.test(value.amount))) ||
      (value.type === 'MONTHLY' && (!Number.isInteger(value.dueDay) || !value.dueDay || value.dueDay < 1 || value.dueDay > 31 ||
        (!!value.endDate && value.endDate < value.startDate))) ||
      (value.type === 'ONCE' && (!value.dueDate || value.dueDate < value.startDate))) {
      this.toast.warning('Confira os campos obrigatórios, a categoria, o valor e as datas.');
      return;
    }
    if (this.attachments().hasErrors()) {
      this.toast.warning('Remova os anexos com falha antes de salvar.');
      return;
    }
    const body: PayableFields = {
      description: value.description.trim(), categoryId: value.categoryId, amount: value.amount || null,
      type: value.type, startDate: value.startDate, notes: value.notes.trim() || null,
      attachmentIds: this.attachments().ids(),
      ...(value.type === 'MONTHLY' ? { dueDay: value.dueDay!, endDate: value.endDate || null } : { dueDate: value.dueDate }),
    };
    const item = this.editing();
    const payload = item ? { ...body, version: item.version } : body;
    const serialized = JSON.stringify(payload);
    if (this.submittedPayload && this.submittedPayload !== serialized) {
      this.toast.warning('Tente novamente com os mesmos dados ou confira a listagem antes de alterar a conta.');
      return;
    }
    this.submittedPayload = serialized;
    this.attachments().preserveUploads(true);
    this.saving.set(true);
    try {
      if (item) await this.service.update(this.token(), this.tenantId(), item.id, { ...body, version: item.version });
      else await this.service.create(this.token(), this.tenantId(), body, this.key);
      if (this.destroyRef.destroyed) return;
      this.attachments().reset();
      this.dialog().nativeElement.close();
      this.toast.success(item ? 'Conta atualizada.' : 'Conta cadastrada.');
      this.saved.emit();
    } catch (error) {
      if (this.destroyRef.destroyed) return;
      const code: unknown = error instanceof HttpErrorResponse ? error.error?.code : null;
      if (!this.uncertain() && error instanceof HttpErrorResponse && [
        'VALIDATION_ERROR', 'INVALID_REFERENCE', 'ATTACHMENT_INVALID', 'ATTACHMENT_LIMIT_EXCEEDED',
        'VERSION_MISMATCH', 'PAYABLE_INACTIVE', 'PAYABLE_TYPE_IMMUTABLE',
      ].includes(String(code))) {
        this.submittedPayload = null;
        this.attachments().preserveUploads(false);
        if (code === 'VERSION_MISMATCH' || code === 'PAYABLE_INACTIVE') this.stale.set(true);
      } else {
        this.uncertain.set(true);
      }
      this.toast.error(payableError(error));
    } finally {
      if (!this.destroyRef.destroyed) this.saving.set(false);
    }
  }
  protected formatDate(date: string): string {
    return date.split('-').reverse().join('/');
  }
}
