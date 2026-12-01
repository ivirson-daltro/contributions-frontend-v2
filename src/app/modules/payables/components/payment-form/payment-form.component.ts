import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, inject, input, output, signal, viewChild } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ToastService } from '../../../../core/ui/toast.service';
import { CurrencyInputComponent } from '../../../../shared/components/currency-input/currency-input.component';
import { ExpenseCategory, ExpensePaymentMethod, Occurrence, PayableConfig, PaymentFields } from '../../models/payable';
import { payableError } from '../../services/payable-error';
import { PayablesService } from '../../services/payables.service';
import { PayableAttachmentsComponent } from '../payable-attachments/payable-attachments.component';

@Component({
  selector: 'app-payment-form',
  imports: [ReactiveFormsModule, CurrencyInputComponent, PayableAttachmentsComponent],
  templateUrl: './payment-form.component.html',
  styleUrl: '../payable-dialog.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PaymentFormComponent {
  readonly token = input.required<string>();
  readonly tenantId = input.required<string>();
  readonly categories = input.required<ExpenseCategory[]>();
  readonly paymentMethods = input.required<ExpensePaymentMethod[]>();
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
  protected readonly occurrence = signal<Occurrence | null>(null);
  protected readonly saving = signal(false);
  protected readonly uncertain = signal(false);
  protected readonly stale = signal(false);
  protected readonly form = new FormGroup({
    paidAt: new FormControl('', { nonNullable: true, validators: Validators.required }),
    amount: new FormControl('', { nonNullable: true, validators: Validators.required }),
    categoryId: new FormControl('', { nonNullable: true, validators: Validators.required }),
    paymentMethodId: new FormControl('', { nonNullable: true, validators: Validators.required }),
    notes: new FormControl('', { nonNullable: true, validators: Validators.maxLength(2000) }),
  });

  open(item: Occurrence): void {
    this.occurrence.set(item);
    this.key = crypto.randomUUID();
    this.submittedPayload = null;
    this.uncertain.set(false);
    this.stale.set(false);
    this.attachments().reset();
    this.form.reset({ paidAt: '', amount: item.amount ?? '', categoryId: item.categoryId ?? '', paymentMethodId: '', notes: '' });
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
  protected async save(): Promise<void> {
    const item = this.occurrence();
    if (!item || this.saving() || this.attachments().busy() || this.stale()) return;
    const value = this.form.getRawValue();
    if (this.form.invalid || !/^\d{1,12}(\.\d{1,2})?$/.test(value.amount) || !/[1-9]/.test(value.amount) ||
      !this.categories().some((category) => category.active && category.id === value.categoryId) ||
      !this.paymentMethods().some((method) => method.active && method.id === value.paymentMethodId)) {
      this.toast.warning('Informe a data, um valor positivo, uma categoria e um meio de pagamento ativos.');
      return;
    }
    if (this.attachments().hasErrors()) {
      this.toast.warning('Remova os anexos com falha antes de salvar.');
      return;
    }
    const attachmentIds = this.attachments().ids();
    if (this.config().requirePaymentReceipt && !attachmentIds.length) {
      this.toast.warning('Adicione um comprovante para registrar o pagamento.');
      return;
    }
    const body: PaymentFields = {
      paidAt: value.paidAt, amount: value.amount, categoryId: value.categoryId, paymentMethodId: value.paymentMethodId,
      notes: value.notes.trim() || null, attachmentIds,
    };
    const serialized = JSON.stringify(body);
    if (this.submittedPayload && this.submittedPayload !== serialized) {
      this.toast.warning('Tente novamente com os mesmos dados ou confira a listagem antes de alterar o pagamento.');
      return;
    }
    this.submittedPayload = serialized;
    this.attachments().preserveUploads(true);
    this.saving.set(true);
    try {
      await this.service.pay(this.token(), this.tenantId(), item.id, body, this.key);
      if (this.destroyRef.destroyed) return;
      this.attachments().reset();
      this.dialog().nativeElement.close();
      this.toast.success('Pagamento registrado.');
      this.saved.emit();
    } catch (error) {
      if (this.destroyRef.destroyed) return;
      const code: unknown = error instanceof HttpErrorResponse ? error.error?.code : null;
      if (!this.uncertain() && error instanceof HttpErrorResponse && [
        'VALIDATION_ERROR', 'INVALID_REFERENCE', 'MONTH_CLOSED', 'PAYMENT_RECEIPT_REQUIRED',
        'ATTACHMENT_INVALID', 'ATTACHMENT_LIMIT_EXCEEDED', 'FUTURE_DATE_NOT_ALLOWED',
        'ALREADY_PAID', 'OCCURRENCE_NOT_OPEN',
      ].includes(String(code))) {
        this.submittedPayload = null;
        this.attachments().preserveUploads(false);
        if (code === 'ALREADY_PAID' || code === 'OCCURRENCE_NOT_OPEN') this.stale.set(true);
      } else {
        this.uncertain.set(true);
      }
      this.toast.error(payableError(error));
    } finally {
      if (!this.destroyRef.destroyed) this.saving.set(false);
    }
  }
}
