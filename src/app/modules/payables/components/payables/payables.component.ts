import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, OnInit, computed, inject, input, signal, viewChild } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { canWritePayables } from '../../../../core/tenant/tenant-access';
import { ToastService } from '../../../../core/ui/toast.service';
import { CustomConfirmComponent } from '../../../../shared/components/custom-confirm/custom-confirm.component';
import { DataPaginationComponent } from '../../../../shared/components/data-pagination/data-pagination.component';
import { DateRangeComponent } from '../../../../shared/components/date-range/date-range.component';
import { GridActionComponent } from '../../../../shared/components/grid-action/grid-action.component';
import { ExpensesService } from '../../../expenses/services/expenses.service';
import { ExpenseAttachmentsComponent } from '../../../expenses/components/expense-attachments/expense-attachments.component';
import {
  ExpenseAttachment, ExpenseCategory, ExpensePaymentMethod, Occurrence, OccurrenceDetail, OccurrenceStatus, OccurrenceTotals,
  Page, Payable, PayableConfig, Payment, PaymentStatus, PaymentTotals,
} from '../../models/payable';
import { payableError } from '../../services/payable-error';
import { PayablesService } from '../../services/payables.service';
import { PayableFormComponent } from '../payable-form/payable-form.component';
import { PaymentFormComponent } from '../payment-form/payment-form.component';

type Tab = 'occurrences' | 'payables' | 'payments';
type DueDateState = 'overdue' | 'today' | 'upcoming';
type Confirmation = { kind: 'state'; item: Payable } | { kind: 'cancel'; item: Occurrence } | { kind: 'reverse'; item: Payment };

@Component({
  selector: 'app-payables',
  imports: [ReactiveFormsModule, DateRangeComponent, DataPaginationComponent, CustomConfirmComponent, PayableFormComponent, PaymentFormComponent, ExpenseAttachmentsComponent, GridActionComponent],
  templateUrl: './payables.component.html',
  styleUrl: './payables.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PayablesComponent implements OnInit {
  readonly token = input.required<string>();
  readonly tenantId = input.required<string>();
  readonly roles = input.required<readonly string[]>();
  /** Permissões efetivas nesta igreja (do /me); sem elas vale o padrão dos perfis */
  readonly permissions = input<readonly string[] | undefined>(undefined);
  protected readonly access = computed(() => ({ roles: this.roles(), permissions: this.permissions() }));
  private readonly service = inject(PayablesService);
  private readonly expenses = inject(ExpensesService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly payableForm = viewChild(PayableFormComponent);
  private readonly paymentForm = viewChild(PaymentFormComponent);
  private readonly confirm = viewChild.required(CustomConfirmComponent);
  private readonly historyDialog = viewChild.required<ElementRef<HTMLDialogElement>>('historyDialog');
  private readonly attachmentsDialog = viewChild.required(ExpenseAttachmentsComponent);
  private request = 0;
  protected readonly canWrite = computed(() => canWritePayables(this.access()));
  protected readonly tab = signal<Tab>('occurrences');
  protected readonly loading = signal(false);
  protected readonly loadingDetail = signal(false);
  protected readonly error = signal(false);
  protected readonly configError = signal(false);
  protected readonly config = signal<PayableConfig | null>(null);
  protected readonly categories = signal<ExpenseCategory[]>([]);
  protected readonly paymentMethods = signal<ExpensePaymentMethod[]>([]);
  protected readonly catalogError = signal(false);
  protected readonly catalogLoaded = signal(false);
  protected readonly hasActiveCategories = computed(() => this.categories().some((category) => category.active));
  protected readonly occurrences = signal<Page<Occurrence, OccurrenceTotals> | null>(null);
  protected readonly payables = signal<Page<Payable> | null>(null);
  protected readonly payments = signal<Page<Payment, PaymentTotals> | null>(null);
  protected readonly confirmation = signal<Confirmation | null>(null);
  protected readonly confirmationTitle = computed(() => {
    const action = this.confirmation();
    return action?.kind === 'state' ? (action.item.active ? 'Inativar conta' : 'Reativar conta')
      : action?.kind === 'cancel' ? 'Cancelar ocorrência' : 'Estornar pagamento';
  });
  protected readonly confirming = signal(false);
  protected readonly confirmStale = signal(false);
  protected readonly reason = new FormControl('', { nonNullable: true });
  protected readonly history = signal<OccurrenceDetail | null>(null);
  protected readonly attachmentSource = this.service;
  protected readonly attachmentTitle = signal('Comprovantes');
  protected readonly occurrencePayable = signal<{ id: string; description: string } | null>(null);
  protected readonly selectedOccurrence = signal<string | null>(null);
  protected readonly accountFilters = new FormGroup({
    q: new FormControl('', { nonNullable: true }),
    active: new FormControl<'true' | 'false' | 'all'>('true', { nonNullable: true }),
  });
  protected readonly occurrenceFilters = new FormGroup({
    from: new FormControl('', { nonNullable: true }),
    to: new FormControl('', { nonNullable: true }),
    status: new FormControl<OccurrenceStatus | 'ALL'>('OPEN', { nonNullable: true }),
  });
  protected readonly paymentFilters = new FormGroup({
    from: new FormControl('', { nonNullable: true }),
    to: new FormControl('', { nonNullable: true }),
    status: new FormControl<PaymentStatus | 'ALL'>('ALL', { nonNullable: true }),
  });
  private accountQuery = { q: '', active: 'true', page: 1, pageSize: 20 };
  private occurrenceQuery = { from: '', to: '', status: 'OPEN', payableId: '', page: 1, pageSize: 20 };
  private paymentQuery = { from: '', to: '', status: 'ALL', payableId: '', occurrenceId: '', page: 1, pageSize: 20 };
  protected readonly currentPage = computed(() => {
    const tab = this.tab();
    return tab === 'occurrences' ? this.occurrences()?.meta : tab === 'payables' ? this.payables()?.meta : this.payments()?.meta;
  });
  protected readonly pageCount = computed(() => {
    const meta = this.currentPage();
    return meta ? Math.max(1, Math.ceil(meta.total / meta.pageSize)) : 1;
  });
  protected readonly rangeText = computed(() => {
    const meta = this.currentPage();
    if (!meta || !meta.total) return 'Nenhum registro';
    const start = (meta.page - 1) * meta.pageSize + 1;
    return `${start}–${Math.min(start + meta.pageSize - 1, meta.total)} de ${meta.total} registros`;
  });

  ngOnInit(): void {
    void this.load(1);
    void this.loadConfig();
    if (this.canWrite()) void this.loadCategories();
  }
  protected async loadConfig(): Promise<void> {
    this.configError.set(false);
    try {
      const config = await this.service.config(this.token(), this.tenantId());
      if (!this.destroyRef.destroyed) this.config.set(config);
    } catch (error) {
      if (!this.destroyRef.destroyed) {
        this.configError.set(true);
        this.toast.error(payableError(error));
      }
    }
  }
  protected async loadCategories(): Promise<void> {
    this.catalogError.set(false);
    this.catalogLoaded.set(false);
    try {
      const [categories, paymentMethods] = await Promise.all([
        this.expenses.categories(this.token(), this.tenantId()),
        this.expenses.paymentMethods(this.token(), this.tenantId()),
      ]);
      if (!this.destroyRef.destroyed) {
        this.categories.set(categories);
        this.paymentMethods.set(paymentMethods);
        this.catalogLoaded.set(true);
      }
    } catch (error) {
      if (!this.destroyRef.destroyed) {
        this.catalogError.set(true);
        this.toast.error(payableError(error));
      }
    }
  }
  protected setTab(tab: Tab): void {
    if (this.tab() === tab) return;
    this.tab.set(tab);
    void this.load(1);
  }
  protected async load(page: number): Promise<void> {
    const request = ++this.request;
    const tab = this.tab();
    this.loading.set(true);
    this.error.set(false);
    try {
      if (tab === 'payables') {
        this.accountQuery = { ...this.accountQuery, page };
        const result = await this.service.list(this.token(), this.tenantId(), this.accountQuery);
        if (request === this.request && !this.destroyRef.destroyed) this.payables.set(result);
      } else if (tab === 'occurrences') {
        this.occurrenceQuery = { ...this.occurrenceQuery, page };
        const result = await this.service.occurrences(this.token(), this.tenantId(), this.occurrenceQuery);
        if (request === this.request && !this.destroyRef.destroyed) this.occurrences.set(result);
      } else {
        this.paymentQuery = { ...this.paymentQuery, page };
        const result = await this.service.payments(this.token(), this.tenantId(), this.paymentQuery);
        if (request === this.request && !this.destroyRef.destroyed) this.payments.set(result);
      }
    } catch (error) {
      if (request === this.request && !this.destroyRef.destroyed) {
        this.error.set(true);
        this.toast.error(payableError(error));
      }
    } finally {
      if (request === this.request && !this.destroyRef.destroyed) this.loading.set(false);
    }
  }
  protected applyFilters(): void {
    if (this.tab() === 'payables') {
      const value = this.accountFilters.getRawValue();
      this.accountQuery = { ...this.accountQuery, ...value, q: value.q.trim() };
    } else {
      const value = this.tab() === 'occurrences' ? this.occurrenceFilters.getRawValue() : this.paymentFilters.getRawValue();
      if (value.from && value.to && value.from > value.to) {
        this.toast.warning('Confira o período informado.');
        return;
      }
      if (this.tab() === 'occurrences') this.occurrenceQuery = { ...this.occurrenceQuery, ...value };
      else this.paymentQuery = { ...this.paymentQuery, ...value };
    }
    void this.load(1);
  }
  protected clearFilters(): void {
    if (this.tab() === 'payables') this.accountFilters.reset({ q: '', active: 'true' });
    else if (this.tab() === 'occurrences') {
      this.occurrenceFilters.reset({ from: '', to: '', status: 'OPEN' });
      this.occurrencePayable.set(null);
      this.occurrenceQuery = { ...this.occurrenceQuery, payableId: '' };
    } else {
      this.paymentFilters.reset({ from: '', to: '', status: 'ALL' });
      this.selectedOccurrence.set(null);
      this.paymentQuery = { ...this.paymentQuery, payableId: '', occurrenceId: '' };
    }
    this.applyFilters();
  }
  protected changePageSize(pageSize: number): void {
    if (this.tab() === 'payables') this.accountQuery = { ...this.accountQuery, pageSize };
    else if (this.tab() === 'occurrences') this.occurrenceQuery = { ...this.occurrenceQuery, pageSize };
    else this.paymentQuery = { ...this.paymentQuery, pageSize };
    void this.load(1);
  }
  protected showOccurrences(item: Payable): void {
    this.occurrenceFilters.reset({ from: '', to: '', status: 'OPEN' });
    this.occurrencePayable.set({ id: item.id, description: item.description });
    this.occurrenceQuery = { ...this.occurrenceQuery, from: '', to: '', status: 'OPEN', payableId: item.id };
    this.tab.set('occurrences');
    void this.load(1);
  }
  protected showPayments(item: Occurrence): void {
    this.paymentFilters.reset({ from: '', to: '', status: 'ALL' });
    this.selectedOccurrence.set(item.id);
    this.paymentQuery = { ...this.paymentQuery, from: '', to: '', status: 'ALL', occurrenceId: item.id, payableId: item.payableId };
    this.tab.set('payments');
    void this.load(1);
  }
  protected openNew(): void {
    if (this.canWrite() && this.config() && this.catalogLoaded() && this.hasActiveCategories()) this.payableForm()?.open();
  }
  protected async edit(item: Payable): Promise<void> {
    if (!this.canWrite() || !item.active || this.loadingDetail()) return;
    this.loadingDetail.set(true);
    try {
      const detail = await this.service.detail(this.token(), this.tenantId(), item.id);
      if (this.destroyRef.destroyed) return;
      if (!detail.active) {
        this.toast.warning('Esta conta está inativa. Atualize a listagem.');
        void this.load(1);
        return;
      }
      this.payableForm()?.open(detail);
    } catch (error) {
      if (!this.destroyRef.destroyed) this.toast.error(payableError(error));
    } finally {
      if (!this.destroyRef.destroyed) this.loadingDetail.set(false);
    }
  }
  protected pay(item: Occurrence): void {
    if (this.canWrite() && item.status === 'OPEN' && this.config() && this.catalogLoaded() && this.hasActiveCategories()) this.paymentForm()?.open(item);
  }
  protected askState(item: Payable): void {
    if (!this.canWrite()) return;
    this.confirmation.set({ kind: 'state', item });
    this.confirmStale.set(false);
    this.reason.reset('');
    this.confirm().open();
  }
  protected askCancel(item: Occurrence): void {
    if (!this.canWrite() || item.status !== 'OPEN') return;
    this.confirmation.set({ kind: 'cancel', item });
    this.confirmStale.set(false);
    this.reason.reset('');
    this.confirm().open();
  }
  protected askReverse(item: Payment): void {
    if (!this.canWrite() || item.status !== 'ACTIVE' || item.isMonthClosed !== false) return;
    this.confirmation.set({ kind: 'reverse', item });
    this.confirmStale.set(false);
    this.reason.reset('');
    this.confirm().open();
  }
  protected async confirmAction(): Promise<void> {
    const action = this.confirmation();
    const reason = this.reason.value.trim();
    if (!action || this.confirming() || this.confirmStale()) return;
    if (action.kind !== 'state' && (reason.length < 5 || reason.length > 2000)) {
      this.toast.warning('Informe um motivo com pelo menos 5 caracteres.');
      return;
    }
    this.confirming.set(true);
    try {
      if (action.kind === 'state') await this.service.setActive(this.token(), this.tenantId(), action.item);
      else if (action.kind === 'cancel') await this.service.cancelOccurrence(this.token(), this.tenantId(), action.item.id, reason);
      else await this.service.reverse(this.token(), this.tenantId(), action.item.id, reason);
      if (this.destroyRef.destroyed) return;
      this.confirm().close();
      this.toast.success(action.kind === 'state' ? 'Situação da conta atualizada.' : action.kind === 'cancel' ? 'Ocorrência cancelada.' : 'Pagamento estornado.');
      void this.load(1);
    } catch (error) {
      if (!this.destroyRef.destroyed) {
        this.confirmStale.set(true);
        this.toast.error(payableError(error));
      }
    } finally {
      if (!this.destroyRef.destroyed) this.confirming.set(false);
    }
  }
  protected onConfirmClosed(): void {
    if (this.confirmStale()) void this.load(1);
    this.confirmation.set(null);
  }
  protected async showHistory(item: Occurrence): Promise<void> {
    await this.loadHistory(item.id);
  }
  protected async showPaymentHistory(item: Payment): Promise<void> {
    await this.loadHistory(item.occurrenceId);
  }
  private async loadHistory(id: string): Promise<void> {
    if (this.loadingDetail()) return;
    this.loadingDetail.set(true);
    try {
      const detail = await this.service.occurrence(this.token(), this.tenantId(), id);
      if (this.destroyRef.destroyed) return;
      this.history.set(detail);
      this.historyDialog().nativeElement.showModal();
    } catch (error) {
      if (!this.destroyRef.destroyed) this.toast.error(payableError(error));
    } finally {
      if (!this.destroyRef.destroyed) this.loadingDetail.set(false);
    }
  }
  protected showAttachments(files: readonly ExpenseAttachment[], title: string): void {
    this.attachmentTitle.set(title);
    this.attachmentsDialog().open(files);
  }
  protected money(value: string | null): string {
    return value === null ? 'Não informado' : new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(value));
  }
  protected dueDateState(dueDate: string): DueDateState {
    const now = new Date();
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    return dueDate < today ? 'overdue' : dueDate === today ? 'today' : 'upcoming';
  }
  protected date(value: string): string {
    return value.split('-').reverse().join('/');
  }
}
