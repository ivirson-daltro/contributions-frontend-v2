import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, inject, input, signal, viewChild } from '@angular/core';
import { ToastService } from '../../../../core/ui/toast.service';
import { FeeCalculation, FeeRounding, FeesService, feesError } from '../../services/fees.service';

type Period = { year: number; month: number };

const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const monthName = new Intl.DateTimeFormat('pt-BR', { month: 'long', timeZone: 'UTC' });

/** Diálogo "Taxas associativas": consulta do mês, sem gerar despesa (RN-18.5) */
@Component({
  selector: 'app-fee-calculator',
  templateUrl: './fee-calculator.component.html',
  styleUrl: './fee-calculator.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FeeCalculatorComponent {
  readonly token = input.required<string>();
  readonly tenantId = input.required<string>();
  private readonly service = inject(FeesService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private request = 0;

  protected readonly period = signal<Period | null>(null);
  protected readonly data = signal<FeeCalculation | null>(null);
  protected readonly loading = signal(false);
  protected readonly error = signal(false);
  protected readonly legacyRules = computed(() => this.data()?.rules.filter((rule) => rule.rounding === 'LEGACY_CENTS_09') ?? []);

  open(period: Period): void {
    const dialog = this.dialog().nativeElement;
    if (!dialog.open) dialog.showModal();
    void this.load(period);
  }

  protected close(): void {
    this.request++;
    this.dialog().nativeElement.close();
  }

  protected navigate(delta: number): void {
    const current = this.period();
    if (!current || this.loading()) return;
    const index = current.year * 12 + current.month - 1 + delta;
    void this.load({ year: Math.floor(index / 12), month: (index % 12) + 1 });
  }

  protected async load(period: Period): Promise<void> {
    const request = ++this.request;
    this.period.set(period);
    this.loading.set(true);
    this.error.set(false);
    try {
      const data = await this.service.calculate(this.token(), this.tenantId(), period);
      if (request !== this.request || this.destroyRef.destroyed) return;
      this.data.set(data);
    } catch (error) {
      if (request !== this.request || this.destroyRef.destroyed) return;
      this.data.set(null);
      this.error.set(true);
      this.toast.error(feesError(error));
    } finally {
      if (request === this.request && !this.destroyRef.destroyed) this.loading.set(false);
    }
  }

  protected async copy(value: string, label: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.plain(value));
      this.toast.success(`${label} copiado: ${this.money(value)}.`);
    } catch {
      this.toast.warning('Não foi possível copiar automaticamente. Selecione o valor e copie manualmente.');
    }
  }

  protected money(value: string): string {
    return money.format(Number(value));
  }

  /** Formato de colagem em planilhas e bancos: 1778,09 */
  protected plain(value: string): string {
    return value.replace('.', ',');
  }

  protected periodLabel(period: Period): string {
    const name = monthName.format(new Date(Date.UTC(period.year, period.month - 1, 1)));
    return `${name.charAt(0).toUpperCase()}${name.slice(1)} de ${period.year}`;
  }

  protected roundingLabel(rounding: FeeRounding): string {
    return rounding === 'LEGACY_CENTS_09' ? 'Arredondamento legado' : 'Meio para cima, 2 casas';
  }

  protected percentLabel(percent: string): string {
    return `${Number(percent).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%`;
  }

  protected countLabel(count: number): string {
    return `${count} ${count === 1 ? 'lançamento' : 'lançamentos'}`;
  }
}
