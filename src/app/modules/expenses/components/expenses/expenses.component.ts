import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, input, signal, viewChild } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { canWriteExpenses } from '../../../../core/tenant/tenant-access';
import { ToastService } from '../../../../core/ui/toast.service';
import { CustomConfirmComponent } from '../../../../shared/components/custom-confirm/custom-confirm.component';
import { DataPaginationComponent } from '../../../../shared/components/data-pagination/data-pagination.component';
import { DateRangeComponent } from '../../../../shared/components/date-range/date-range.component';
import { GridActionComponent } from '../../../../shared/components/grid-action/grid-action.component';
import { SettingsService } from '../../../settings/services/settings.service';
import { Expense, ExpenseCategory, ExpenseDetail, ExpenseList, ExpensePaymentMethod, ExpenseQuery, ExpenseSort } from '../../models/expense';
import { expenseError, isStaleExpense } from '../../services/expense-errors';
import { ExpensesService } from '../../services/expenses.service';
import { ExpenseAttachmentsComponent } from '../expense-attachments/expense-attachments.component';
import { ExpenseFormComponent } from '../expense-form/expense-form.component';

@Component({
  selector: 'app-expenses',
  imports: [ReactiveFormsModule, DataPaginationComponent, CustomConfirmComponent, ExpenseFormComponent, ExpenseAttachmentsComponent, DateRangeComponent, GridActionComponent],
  templateUrl: './expenses.component.html',
  styleUrl: './expenses.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ExpensesComponent implements OnInit {
  readonly accessToken = input.required<string>();
  readonly tenantId = input.required<string>();
  readonly roles = input.required<readonly string[]>();
  /** Permissões efetivas nesta igreja (do /me); sem elas vale o padrão dos perfis */
  readonly permissions = input<readonly string[] | undefined>(undefined);
  protected readonly access = computed(() => ({ roles: this.roles(), permissions: this.permissions() }));
  private readonly service = inject(ExpensesService);
  private readonly settings = inject(SettingsService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly expenseForm = viewChild.required(ExpenseFormComponent);
  private readonly attachmentsDialog = viewChild.required(ExpenseAttachmentsComponent);
  private readonly voidDialog = viewChild.required(CustomConfirmComponent);
  private readonly dateRange = viewChild.required(DateRangeComponent);
  private listRequest = 0;
  private expenseRequest = 0;
  protected readonly canWrite = computed(() => canWriteExpenses(this.access()));
  protected readonly categories = signal<ExpenseCategory[]>([]);
  protected readonly paymentMethods = signal<ExpensePaymentMethod[]>([]);
  protected readonly catalogError = signal(false);
  protected readonly catalogLoading = signal(true);
  protected readonly limits = signal<{ maxMb: number; maxFiles: number } | null>(null);
  protected readonly list = signal<ExpenseList | null>(null);
  protected readonly loading = signal(false);
  protected readonly listError = signal(false);
  protected readonly opening = signal(false);
  protected readonly reportLoading = signal(false);
  protected readonly voiding = signal<Expense | null>(null);
  protected readonly voidBusy = signal(false);
  protected readonly voidStale = signal(false);
  protected readonly voidReason = new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.minLength(5), Validators.maxLength(2000)] });
  protected readonly reportMonth = new FormControl(this.currentMonth(), { nonNullable: true });
  protected readonly filters = new FormGroup({
    q: new FormControl('', { nonNullable: true, validators: Validators.maxLength(120) }),
    categoryId: new FormControl('', { nonNullable: true }),
    origin: new FormControl<'' | 'MANUAL' | 'PAYABLE'>('', { nonNullable: true }),
    from: new FormControl('', { nonNullable: true }),
    to: new FormControl('', { nonNullable: true }),
    status: new FormControl<'ACTIVE' | 'VOIDED' | 'ALL'>('ACTIVE', { nonNullable: true }),
  });
  protected applied: ExpenseQuery = { page: 1, pageSize: 20, status: 'ACTIVE', sort: 'date', order: 'desc' };
  protected readonly pageSizes = [10, 20, 50, 100];
  protected readonly pageCount = computed(() => {
    const meta = this.list()?.meta;
    return meta ? Math.max(1, Math.ceil(meta.total / meta.pageSize)) : 1;
  });
  protected readonly rangeText = computed(() => {
    const result = this.list();
    if (!result || !result.data.length) return 'Nenhuma despesa';
    const start = (result.meta.page - 1) * result.meta.pageSize + 1;
    return `${start}–${start + result.data.length - 1} de ${result.meta.total} despesas`;
  });

  ngOnInit(): void {
    void this.loadList(1);
    void this.loadCategories();
    if (this.roles().includes('TENANT_ADMIN')) void this.loadLimits();
  }

  protected async loadList(page: number): Promise<void> {
    const request = ++this.listRequest;
    this.applied = { ...this.applied, page };
    this.loading.set(true);
    this.listError.set(false);
    try {
      const result = await this.service.list(this.accessToken(), this.tenantId(), this.applied);
      if (request !== this.listRequest || this.destroyRef.destroyed) return;
      if (!result.data.length && page > 1 && result.meta.total <= (page - 1) * result.meta.pageSize) {
        await this.loadList(Math.max(1, Math.ceil(result.meta.total / result.meta.pageSize)));
        return;
      }
      this.list.set(result);
    } catch (error) {
      if (request === this.listRequest && !this.destroyRef.destroyed) {
        this.list.set(null);
        this.listError.set(true);
        this.toast.error(expenseError(error));
      }
    } finally {
      if (request === this.listRequest && !this.destroyRef.destroyed) this.loading.set(false);
    }
  }

  protected async loadCategories(): Promise<void> {
    this.catalogLoading.set(true);
    this.catalogError.set(false);
    try {
      const [categories, paymentMethods] = await Promise.all([
        this.service.categories(this.accessToken(), this.tenantId()),
        this.service.paymentMethods(this.accessToken(), this.tenantId()),
      ]);
      if (!this.destroyRef.destroyed) {
        this.categories.set(categories);
        this.paymentMethods.set(paymentMethods);
      }
    } catch (error) {
      if (!this.destroyRef.destroyed) {
        this.catalogError.set(true);
        this.toast.error(expenseError(error));
      }
    } finally {
      if (!this.destroyRef.destroyed) this.catalogLoading.set(false);
    }
  }

  protected applyFilters(): void {
    const values = this.filters.getRawValue();
    if (this.filters.invalid || (values.from && values.to && values.from > values.to)) {
      this.toast.warning('Confira a busca e o período informado.');
      if (values.from && values.to && values.from > values.to) this.dateRange().setOpen(true);
      return;
    }
    this.dateRange().setOpen(false);
    this.applied = { ...this.applied, ...values, q: values.q.trim(), page: 1 };
    void this.loadList(1);
  }

  protected clearFilters(): void {
    this.filters.reset({ q: '', categoryId: '', origin: '', from: '', to: '', status: 'ACTIVE' });
    this.applyFilters();
  }

  protected changePageSize(size: number): void {
    if (!this.pageSizes.includes(size)) return;
    this.applied = { ...this.applied, pageSize: size };
    void this.loadList(1);
  }

  protected sortBy(sort: ExpenseSort): void {
    const order = this.applied.sort === sort && this.applied.order === 'asc' ? 'desc' : 'asc';
    this.applied = { ...this.applied, sort, order };
    void this.loadList(1);
  }

  protected openNew(): void {
    this.expenseForm().open();
  }

  protected async openEdit(item: Expense): Promise<void> {
    if (!this.canWrite() || item.origin !== 'MANUAL' || item.status !== 'ACTIVE') return;
    const detail = await this.loadExpense(item);
    if (!detail) return;
    if (detail.origin !== 'MANUAL' || detail.status !== 'ACTIVE') {
      this.toast.warning('Esta despesa não pode ser editada.');
      void this.loadList(this.applied.page);
      return;
    }
    this.expenseForm().open(detail);
  }

  protected async openAttachments(item: Expense): Promise<void> {
    const detail = await this.loadExpense(item);
    if (!detail) return;
    this.attachmentsDialog().open(detail.attachments);
  }

  private async loadExpense(item: Expense): Promise<ExpenseDetail | null> {
    if (this.opening()) return null;
    const request = ++this.expenseRequest;
    this.opening.set(true);
    try {
      const detail = await this.service.get(this.accessToken(), this.tenantId(), item.id);
      if (request !== this.expenseRequest || this.destroyRef.destroyed) return null;
      return detail;
    } catch (error) {
      if (!this.destroyRef.destroyed) this.toast.error(expenseError(error));
      return null;
    } finally {
      if (request === this.expenseRequest && !this.destroyRef.destroyed) this.opening.set(false);
    }
  }

  protected openVoid(item: Expense): void {
    if (!this.canWrite() || item.origin !== 'MANUAL' || item.status !== 'ACTIVE' || item.isMonthClosed !== false) return;
    this.voiding.set(item);
    this.voidReason.reset('');
    this.voidStale.set(false);
    this.voidDialog().open();
  }

  protected async confirmVoid(): Promise<void> {
    const item = this.voiding();
    const reason = this.voidReason.value.trim();
    if (!item || this.voidBusy() || this.voidStale()) return;
    if (reason.length < 5 || reason.length > 2000) {
      this.toast.warning('Informe um motivo com pelo menos 5 caracteres.');
      return;
    }
    this.voidBusy.set(true);
    try {
      await this.service.void(this.accessToken(), this.tenantId(), item.id, reason, item.version);
      if (this.destroyRef.destroyed) return;
      this.voidDialog().close();
      this.toast.success('Despesa cancelada.');
      void this.loadList(this.applied.page);
    } catch (error) {
      if (!this.destroyRef.destroyed) {
        this.voidStale.set(isStaleExpense(error) || (error instanceof HttpErrorResponse && error.error?.code === 'MONTH_CLOSED'));
        this.toast.error(expenseError(error));
      }
    } finally {
      if (!this.destroyRef.destroyed) this.voidBusy.set(false);
    }
  }

  protected onVoidClosed(): void {
    if (this.voidStale()) void this.loadList(this.applied.page);
    this.voiding.set(null);
  }

  protected async report(): Promise<void> {
    if (!this.canWrite() || this.reportLoading()) return;
    const match = /^(\d{4})-(\d{2})$/.exec(this.reportMonth.value);
    if (!match || Number(match[1]) < 2000 || Number(match[1]) > 2200 || Number(match[2]) < 1 || Number(match[2]) > 12) {
      this.toast.warning('Selecione um mês válido para o relatório.');
      return;
    }
    this.reportLoading.set(true);
    try {
      const pdf = await this.service.report(this.accessToken(), this.tenantId(), Number(match[1]), Number(match[2]));
      if (this.destroyRef.destroyed) return;
      if (!pdf.size || !pdf.type.toLowerCase().startsWith('application/pdf')) throw new Error('PDF inválido.');
      const url = URL.createObjectURL(pdf);
      const link = document.createElement('a');
      try {
        link.href = url;
        link.download = `despesas-${match[1]}-${match[2]}.pdf`;
        document.body.appendChild(link);
        link.click();
      } finally {
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
      }
    } catch (error) {
      if (!this.destroyRef.destroyed) this.toast.error(expenseError(error));
    } finally {
      if (!this.destroyRef.destroyed) this.reportLoading.set(false);
    }
  }

  protected formatMoney(value: string): string {
    return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(value));
  }

  protected formatDate(value: string): string {
    const [year, month, day] = value.split('-');
    return `${day}/${month}/${year}`;
  }

  private currentMonth(): string {
    const date = new Date();
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
  }

  private async loadLimits(): Promise<void> {
    try {
      const preferences = await this.settings.getPreferences(this.accessToken(), this.tenantId());
      if (!this.destroyRef.destroyed) this.limits.set({ maxMb: preferences.attachmentMaxMb, maxFiles: preferences.attachmentMaxFiles });
    } catch {
      if (!this.destroyRef.destroyed) this.toast.warning('Não foi possível consultar os limites de comprovantes; o servidor os verificará ao salvar.');
    }
  }
}
