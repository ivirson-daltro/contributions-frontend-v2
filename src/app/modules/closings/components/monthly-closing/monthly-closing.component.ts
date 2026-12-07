import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, OnInit, computed, inject, input, signal, viewChild,
} from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { canCloseMonth, canGenerateMonthlyReport, canReopenMonth, canSetCashOnHand, canSetOpeningBalance } from '../../../../core/tenant/tenant-access';
import { ToastService } from '../../../../core/ui/toast.service';
import { CurrencyInputComponent } from '../../../../shared/components/currency-input/currency-input.component';
import {
  CashOnHandWeek, CashTransfer, CashTransferDirection, ClosingHistoryEntry, MonthlyClosing, OpeningSource, Period,
} from '../../models/closing';
import { GridActionComponent } from '../../../../shared/components/grid-action/grid-action.component';
import { closingError } from '../../services/closing-errors';
import { ClosingsService } from '../../services/closings.service';

const CATEGORY_LABELS: Record<string, string> = {
  TITHE: 'Dízimos', OFFERING: 'Ofertas gerais', CONSTRUCTION_OFFERING: 'Construção',
  MISSIONS: 'Missões', INCOME: 'Rendimentos', OTHER: 'Outros',
};

const ACTION_LABELS: Record<string, string> = {
  MONTH_CLOSED: 'Mês fechado', MONTH_REOPENED: 'Mês reaberto', OPENING_SET: 'Abertura definida',
  OPENING_ADJUSTED: 'Abertura ajustada', OPENING_CARRIED_OVER: 'Abertura herdada',
  CASH_ON_HAND_SET: 'Conferência informada', CASH_ON_HAND_UPDATED: 'Conferência alterada',
  CASH_ON_HAND_REMOVED: 'Conferência removida',
  CASH_DEPOSIT_CREATED: 'Depósito registrado', CASH_WITHDRAWAL_CREATED: 'Saque registrado',
  CASH_TRANSFER_UPDATED: 'Depósito ou saque alterado', CASH_TRANSFER_REMOVED: 'Depósito ou saque removido',
};

const DIRECTION_LABELS: Record<CashTransferDirection, string> = { DEPOSIT: 'Depósito', WITHDRAWAL: 'Saque' };

const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const monthName = new Intl.DateTimeFormat('pt-BR', { month: 'long', timeZone: 'UTC' });
const dateTime = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

export function shiftPeriod({ year, month }: Period, delta: number): Period {
  const index = year * 12 + (month - 1) + delta;
  return { year: Math.floor(index / 12), month: (index % 12) + 1 };
}

@Component({
  selector: 'app-monthly-closing',
  imports: [ReactiveFormsModule, CurrencyInputComponent, GridActionComponent],
  templateUrl: './monthly-closing.component.html',
  styleUrl: './monthly-closing.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MonthlyClosingComponent implements OnInit {
  readonly token = input.required<string>();
  readonly tenantId = input.required<string>();
  readonly roles = input.required<readonly string[]>();
  /** Permissões efetivas nesta igreja (do /me); sem elas vale o padrão dos perfis */
  readonly permissions = input<readonly string[] | undefined>(undefined);
  protected readonly access = computed(() => ({ roles: this.roles(), permissions: this.permissions() }));
  private readonly service = inject(ClosingsService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly openingDialog = viewChild.required<ElementRef<HTMLDialogElement>>('openingDialog');
  private readonly closeDialog = viewChild.required<ElementRef<HTMLDialogElement>>('closeDialog');
  private readonly reopenDialog = viewChild.required<ElementRef<HTMLDialogElement>>('reopenDialog');
  private readonly cashDialog = viewChild.required<ElementRef<HTMLDialogElement>>('cashDialog');
  private readonly transferDialog = viewChild.required<ElementRef<HTMLDialogElement>>('transferDialog');
  private request = 0;

  protected readonly data = signal<MonthlyClosing | null>(null);
  protected readonly loading = signal(false);
  protected readonly error = signal(false);
  protected readonly busy = signal(false);
  protected readonly reportLoading = signal(false);
  protected readonly openingAmount = new FormControl('', { nonNullable: true });
  protected readonly openingReason = new FormControl('', { nonNullable: true });
  protected readonly openingCash = new FormControl('', { nonNullable: true });
  protected readonly reopenReason = new FormControl('', { nonNullable: true });
  protected readonly cascade = new FormControl(false, { nonNullable: true });
  protected readonly cashAmount = new FormControl('', { nonNullable: true });
  protected readonly cashNotes = new FormControl('', { nonNullable: true });
  protected readonly cashWeek = signal<CashOnHandWeek | null>(null);
  /** Diálogo de depósito/saque: null fechado, 'new' para registrar, ou a transferência em edição */
  protected readonly transferEditing = signal<CashTransfer | 'new' | null>(null);
  protected readonly transferDirection = new FormControl<CashTransferDirection>('DEPOSIT', { nonNullable: true });
  protected readonly transferDate = new FormControl('', { nonNullable: true });
  protected readonly transferAmount = new FormControl('', { nonNullable: true });
  protected readonly transferNotes = new FormControl('', { nonNullable: true });

  protected readonly canClose = computed(() => canCloseMonth(this.access()));
  protected readonly canReopen = computed(() => canReopenMonth(this.access()));
  protected readonly canReport = computed(() => canGenerateMonthlyReport(this.access()));
  protected readonly isAdmin = computed(() => this.roles().includes('TENANT_ADMIN'));
  protected readonly closed = computed(() => this.data()?.status === 'CLOSED');
  protected readonly firstUse = computed(() => {
    const data = this.data();
    return !!data && data.status === 'OPEN' && data.checks.firstPeriod && !data.checks.openingDefined;
  });
  protected readonly canEditOpening = computed(() => {
    const data = this.data();
    return !!data && canSetOpeningBalance(this.access()) && data.status === 'OPEN' && !data.isFutureMonth;
  });
  protected readonly canEditCash = computed(() => {
    const data = this.data();
    return !!data && canSetCashOnHand(this.access()) && data.status === 'OPEN' && !data.isFutureMonth;
  });
  protected readonly hasOpening = computed(() => this.data()?.opening.amount != null);
  protected readonly composition = computed(() => {
    const items = this.data()?.incomeByCategory ?? [];
    const max = Math.max(0, ...items.map((item) => Number(item.amount)));
    return items.map((item) => ({
      label: CATEGORY_LABELS[item.category] ?? item.category,
      amount: item.amount,
      percent: max > 0 ? Math.max(2, Math.round((Number(item.amount) / max) * 100)) : 0,
    }));
  });
  protected readonly carriedEntry = computed(() => {
    const data = this.data();
    if (!data || data.opening.source !== 'CARRIED_OVER') return null;
    return data.history.find((entry) => entry.action === 'OPENING_CARRIED_OVER') ?? null;
  });
  /** Meses a reabrir, do mais recente para o selecionado */
  protected readonly reopenChain = computed(() => {
    const data = this.data();
    return data ? [...data.laterClosedMonths, data.period] : [];
  });
  protected readonly cascadeAllowed = computed(() => !!this.data()?.cascadeReopenEnabled && this.isAdmin());
  protected readonly remainsOpen = computed(() => {
    const chain = this.reopenChain();
    return chain.length ? shiftPeriod(chain[0], 1) : null;
  });

  ngOnInit(): void {
    const params = this.route.snapshot.queryParamMap;
    const year = Number(params.get('year'));
    const month = Number(params.get('month'));
    const valid = Number.isInteger(year) && year >= 2000 && year <= 2200 && Number.isInteger(month) && month >= 1 && month <= 12;
    void this.load(valid ? { year, month } : null);
  }

  protected async load(period: Period | null): Promise<void> {
    const request = ++this.request;
    this.loading.set(true);
    this.error.set(false);
    try {
      const data = period
        ? await this.service.get(this.token(), this.tenantId(), period)
        : await this.service.current(this.token(), this.tenantId());
      if (this.destroyRef.destroyed || request !== this.request) return;
      this.data.set(data);
      if (period) this.syncUrl(data.period);
    } catch (error) {
      if (this.destroyRef.destroyed || request !== this.request) return;
      this.error.set(true);
      this.toast.error(closingError(error));
    } finally {
      if (!this.destroyRef.destroyed && request === this.request) this.loading.set(false);
    }
  }

  protected navigate(delta: number): void {
    const data = this.data();
    if (data) void this.load(shiftPeriod(data.period, delta));
  }

  protected goTo(period: Period): void {
    void this.load(period);
  }

  protected reload(): void {
    void this.load(this.data()?.period ?? null);
  }

  protected openOpening(): void {
    const data = this.data();
    if (!data || !this.canEditOpening()) return;
    this.openingAmount.setValue(data.opening.amount && !data.opening.amount.startsWith('-') ? data.opening.amount : '');
    this.openingCash.setValue(data.opening.cash.startsWith('-') ? '' : data.opening.cash);
    this.openingReason.setValue('');
    this.openingDialog().nativeElement.showModal();
  }

  protected openingValid(): boolean {
    const amount = this.openingAmount.value;
    if (!/^\d{1,12}(\.\d{1,2})?$/.test(amount)) return false;
    if (this.openingCash.value && !/^\d{1,12}(\.\d{1,2})?$/.test(this.openingCash.value)) return false;
    return !this.hasOpening() || this.openingReason.value.trim().length >= 5;
  }

  /** Saldo negativo aparece em vermelho */
  protected isNegative(value: string | null | undefined): boolean {
    return !!value && Number(value) < 0;
  }

  protected cashNegative(): boolean {
    return this.data()?.totals.cashOnHand.startsWith('-') ?? false;
  }

  /** Semanas conferidas cujo valor contado difere do calculado */
  protected cashMismatchWeeks(): number {
    return this.data()?.cashOnHand.weeks.filter((week) => week.difference !== null && week.difference !== '0.00').length ?? 0;
  }

  /** Diferença da conferência com sinal: "+R$ 5,00" sobra, "−R$ 5,00" falta */
  protected signedMoney(value: string): string {
    const negative = value.startsWith('-');
    return `${negative ? '−' : '+'}${this.formatMoney(negative ? value.slice(1) : value)}`;
  }

  protected async saveOpening(): Promise<void> {
    const data = this.data();
    if (!data || this.busy() || !this.openingValid()) return;
    await this.run(
      () => this.service.setOpening(this.token(), this.tenantId(), data.period, this.openingAmount.value,
        this.hasOpening() ? this.openingReason.value.trim() : null, this.openingCash.value || '0'),
      this.openingDialog(),
      this.hasOpening() ? 'Saldo de abertura ajustado.' : 'Saldo de abertura definido.',
    );
  }

  protected openCash(week: CashOnHandWeek): void {
    if (!this.canEditCash() || week.isFuture) return;
    this.cashWeek.set(week);
    this.cashAmount.setValue(week.amount ?? '');
    this.cashNotes.setValue(week.notes ?? '');
    this.cashDialog().nativeElement.showModal();
  }

  protected cashValid(): boolean {
    return /^\d{1,12}(\.\d{1,2})?$/.test(this.cashAmount.value) && this.cashNotes.value.trim().length <= 500;
  }

  protected async saveCash(): Promise<void> {
    const data = this.data();
    const week = this.cashWeek();
    if (!data || !week || this.busy() || !this.cashValid()) return;
    await this.run(
      () => this.service.setCashOnHand(this.token(), this.tenantId(), data.period, week.start, this.cashAmount.value,
        this.cashNotes.value.trim() || null),
      this.cashDialog(),
      `Conferência da semana ${this.weekLabel(week)} ${week.amount === null ? 'registrada' : 'atualizada'}.`,
    );
  }

  protected async removeCash(): Promise<void> {
    const data = this.data();
    const week = this.cashWeek();
    if (!data || !week || week.amount === null || this.busy()) return;
    await this.run(
      () => this.service.removeCashOnHand(this.token(), this.tenantId(), data.period, week.start),
      this.cashDialog(),
      `Conferência da semana ${this.weekLabel(week)} removida.`,
    );
  }

  /** Diferença entre o valor contado no diálogo e o saldo em mãos calculado da semana */
  protected cashPreview(): string | null {
    const week = this.cashWeek();
    if (!week || week.expected === null || !this.cashValid()) return null;
    const cents = (value: string) => Math.round(Number(value) * 100);
    return ((cents(this.cashAmount.value) - cents(week.expected)) / 100).toFixed(2);
  }

  protected openTransfer(item: CashTransfer | null = null): void {
    const data = this.data();
    if (!data || !this.canEditCash()) return;
    this.transferEditing.set(item ?? 'new');
    this.transferDirection.setValue(item?.direction ?? 'DEPOSIT');
    // Novo lançamento: hoje no mês corrente; em mês anterior, o último dia dele
    this.transferDate.setValue(item?.occurredOn ?? (data.isCurrentMonth ? data.today : this.lastDay(data.period)));
    this.transferAmount.setValue(item?.amount ?? '');
    this.transferNotes.setValue(item?.notes ?? '');
    this.transferDialog().nativeElement.showModal();
  }

  protected transferDateMin(): string {
    const data = this.data();
    return data ? `${data.period.year}-${String(data.period.month).padStart(2, '0')}-01` : '';
  }

  protected transferDateMax(): string {
    const data = this.data();
    if (!data) return '';
    const last = this.lastDay(data.period);
    return data.today < last ? data.today : last;
  }

  protected transferValid(): boolean {
    const date = this.transferDate.value;
    return /^\d{1,12}(\.\d{1,2})?$/.test(this.transferAmount.value) && /[1-9]/.test(this.transferAmount.value) &&
      /^\d{4}-\d{2}-\d{2}$/.test(date) && date >= this.transferDateMin() && date <= this.transferDateMax() &&
      this.transferNotes.value.trim().length <= 500;
  }

  protected async saveTransfer(): Promise<void> {
    const data = this.data();
    const editing = this.transferEditing();
    if (!data || !editing || this.busy() || !this.transferValid()) return;
    const body = {
      direction: this.transferDirection.value,
      occurredOn: this.transferDate.value,
      amount: this.transferAmount.value,
      notes: this.transferNotes.value.trim() || null,
    };
    const label = this.directionLabel(body.direction);
    await this.run(
      () => editing === 'new'
        ? this.service.createTransfer(this.token(), this.tenantId(), data.period, body)
        : this.service.updateTransfer(this.token(), this.tenantId(), data.period, editing.id, body),
      this.transferDialog(),
      editing === 'new' ? `${label} registrado.` : `${label} atualizado.`,
    );
  }

  protected async removeTransfer(): Promise<void> {
    const data = this.data();
    const editing = this.transferEditing();
    if (!data || !editing || editing === 'new' || this.busy()) return;
    await this.run(
      () => this.service.removeTransfer(this.token(), this.tenantId(), data.period, editing.id),
      this.transferDialog(),
      `${this.directionLabel(editing.direction)} removido.`,
    );
  }

  protected directionLabel(direction: CashTransferDirection): string {
    return DIRECTION_LABELS[direction];
  }

  protected transferTarget(item: CashTransfer): string {
    return `${this.directionLabel(item.direction)} de ${this.formatMoney(item.amount)} em ${this.formatDate(item.occurredOn)}`;
  }

  private lastDay(period: Period): string {
    const day = new Date(Date.UTC(period.year, period.month, 0)).getUTCDate();
    return `${period.year}-${String(period.month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  }

  protected weekLabel(week: CashOnHandWeek): string {
    const short = (value: string) => value.slice(8, 10) + '/' + value.slice(5, 7);
    return week.start === week.end ? short(week.start) : `${short(week.start)} a ${short(week.end)}`;
  }

  protected openClose(): void {
    if (this.data()?.canClose && this.canClose()) this.closeDialog().nativeElement.showModal();
  }

  protected async confirmClose(): Promise<void> {
    const data = this.data();
    if (!data || this.busy()) return;
    await this.run(
      () => this.service.close(this.token(), this.tenantId(), data.period),
      this.closeDialog(),
      `${this.periodLabel(data.period)} fechado. A abertura do mês seguinte foi atualizada.`,
    );
  }

  protected openReopen(): void {
    if (!this.closed() || !this.canReopen()) return;
    this.reopenReason.setValue('');
    this.cascade.setValue(false);
    this.reopenDialog().nativeElement.showModal();
  }

  protected reopenValid(): boolean {
    const needsCascade = (this.data()?.laterClosedMonths.length ?? 0) > 0;
    return this.reopenReason.value.trim().length >= 5 && (!needsCascade || (this.cascadeAllowed() && this.cascade.value));
  }

  protected async confirmReopen(): Promise<void> {
    const data = this.data();
    if (!data || this.busy() || !this.reopenValid()) return;
    const count = this.reopenChain().length;
    await this.run(
      () => this.service.reopen(this.token(), this.tenantId(), data.period, this.reopenReason.value.trim(), data.laterClosedMonths.length > 0),
      this.reopenDialog(),
      count > 1 ? `${count} meses reabertos.` : `${this.periodLabel(data.period)} reaberto.`,
    );
  }

  protected dismiss(dialog: HTMLDialogElement): void {
    if (!this.busy()) dialog.close();
  }

  protected preventWhileBusy(event: Event): void {
    if (this.busy()) event.preventDefault();
  }

  protected async report(): Promise<void> {
    const data = this.data();
    if (!data || this.reportLoading() || !this.canReport()) return;
    this.reportLoading.set(true);
    try {
      const pdf = await this.service.report(this.token(), this.tenantId(), data.period);
      if (this.destroyRef.destroyed) return;
      if (!pdf.size || !pdf.type.toLowerCase().startsWith('application/pdf')) throw new Error('PDF inválido.');
      const url = URL.createObjectURL(pdf);
      const link = document.createElement('a');
      try {
        link.href = url;
        link.download = `relatorio-mensal-${data.period.year}-${String(data.period.month).padStart(2, '0')}.pdf`;
        document.body.appendChild(link);
        link.click();
      } finally {
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
      }
    } catch (error) {
      if (!this.destroyRef.destroyed) this.toast.error(closingError(error));
    } finally {
      if (!this.destroyRef.destroyed) this.reportLoading.set(false);
    }
  }

  protected formatMoney(value: string | null | undefined): string {
    return value == null ? 'Não definido' : money.format(Number(value));
  }

  protected formatDateTime(value: string): string {
    return dateTime.format(new Date(value)).replace(', ', ' às ');
  }

  protected formatDate(value: string): string {
    const [year, month, day] = value.split('-');
    return `${day}/${month}/${year}`;
  }

  protected monthLabel(period: Period): string {
    return monthName.format(new Date(Date.UTC(period.year, period.month - 1, 1)));
  }

  protected monthTitle(period: Period): string {
    const name = this.monthLabel(period);
    return `${name.charAt(0).toUpperCase()}${name.slice(1)}`;
  }

  protected periodLabel(period: Period): string {
    return `${this.monthTitle(period)} de ${period.year}`;
  }

  protected sourceLabel(source: OpeningSource | null, inheritedFrom: Period | null): string {
    if (source === 'ADJUSTED') return 'Ajustado manualmente';
    if (source === 'MANUAL') return 'Definido manualmente';
    if (inheritedFrom) return `Herdado de ${this.monthLabel(inheritedFrom)}`;
    return 'Informe para começar';
  }

  protected actionLabel(entry: ClosingHistoryEntry): string {
    return ACTION_LABELS[entry.action] ?? entry.action;
  }

  protected actorLabel(entry: ClosingHistoryEntry): string {
    return entry.source === 'SYSTEM' ? 'Sistema' : entry.actor || '—';
  }

  protected detailLabel(entry: ClosingHistoryEntry): string {
    const amount = typeof entry.after?.['amount'] === 'string' ? this.formatMoney(entry.after['amount'] as string) : null;
    switch (entry.action) {
      case 'MONTH_CLOSED': return 'Valores conferidos e preservados';
      case 'MONTH_REOPENED': return [Array.isArray(entry.after?.['months']) ? 'Em cascata' : null, entry.reason].filter(Boolean).join(' · ');
      case 'OPENING_CARRIED_OVER': return `Encadeamento mensal · ${amount ?? ''}`;
      case 'OPENING_SET': return amount ?? '';
      case 'OPENING_ADJUSTED': return [amount, entry.reason].filter(Boolean).join(' · ');
      case 'CASH_ON_HAND_SET':
      case 'CASH_ON_HAND_UPDATED':
      case 'CASH_ON_HAND_REMOVED': {
        const week = typeof entry.after?.['week'] === 'string' ? `Semana de ${this.formatDate(entry.after['week'] as string)}` : null;
        const total = typeof entry.after?.['expected'] === 'string' ? `calculado ${this.formatMoney(entry.after['expected'] as string)}`
          : typeof entry.after?.['total'] === 'string' ? `total ${this.formatMoney(entry.after['total'] as string)}` : null;
        return [week, amount, total].filter(Boolean).join(' · ');
      }
      case 'CASH_DEPOSIT_CREATED':
      case 'CASH_WITHDRAWAL_CREATED':
      case 'CASH_TRANSFER_UPDATED':
      case 'CASH_TRANSFER_REMOVED': {
        const direction = entry.after?.['direction'];
        const date = typeof entry.after?.['occurredOn'] === 'string' ? this.formatDate(entry.after['occurredOn'] as string) : null;
        const kind = direction === 'DEPOSIT' || direction === 'WITHDRAWAL' ? this.directionLabel(direction) : null;
        return [kind, date, amount, entry.after?.['notes'] as string | null].filter(Boolean).join(' · ');
      }
      default: return entry.reason ?? '';
    }
  }

  private async run(action: () => Promise<MonthlyClosing>, dialog: ElementRef<HTMLDialogElement>, success: string): Promise<void> {
    this.busy.set(true);
    try {
      const data = await action();
      if (this.destroyRef.destroyed) return;
      this.request++;
      this.data.set(data);
      this.busy.set(false);
      dialog.nativeElement.close();
      this.toast.success(success);
    } catch (error) {
      if (this.destroyRef.destroyed) return;
      this.toast.error(closingError(error));
    } finally {
      if (!this.destroyRef.destroyed) this.busy.set(false);
    }
  }

  private syncUrl(period: Period): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { year: period.year, month: period.month },
      replaceUrl: true,
    });
  }
}
