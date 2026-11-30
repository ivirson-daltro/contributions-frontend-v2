import { Component, ElementRef, OnDestroy, computed, input, output, viewChild } from '@angular/core';

let nextTooltipId = 0;

/**
 * Botão padrão das ações de grid: apenas ícone + tooltip.
 *
 * Uso:
 *   <app-grid-action icon="edit" label="Editar despesa" (action)="edit(item)" />
 *
 * - `icon`: nome do arquivo em `public/icons` (sem extensão); o SVG deve ter `id` igual ao nome.
 * - `label`: texto do tooltip (e do aria-label, se `ariaLabel` não for informado).
 * - `ariaLabel`: rótulo acessível mais específico (ex.: "Editar Aluguel").
 */
@Component({
  selector: 'app-grid-action',
  templateUrl: './grid-action.component.html',
  styleUrl: './grid-action.component.scss',
  host: {
    '(mouseenter)': 'show()',
    '(mouseleave)': 'hide()',
    '(focusin)': 'show()',
    '(focusout)': 'hide()',
    '(keydown.escape)': 'hide()',
  },
})
export class GridActionComponent implements OnDestroy {
  readonly icon = input.required<string>();
  readonly label = input.required<string>();
  readonly ariaLabel = input<string | null | undefined>(null);
  readonly disabled = input(false);
  readonly action = output<void>();

  protected readonly tooltipId = `grid-action-tooltip-${nextTooltipId++}`;
  protected readonly iconHref = computed(() => `icons/${this.icon()}.svg#${this.icon()}`);
  protected readonly accessibleLabel = computed(() => this.ariaLabel() || this.label());
  protected readonly describedBy = computed(() =>
    this.accessibleLabel() !== this.label() ? this.tooltipId : null,
  );

  private readonly button = viewChild.required<ElementRef<HTMLButtonElement>>('button');
  private readonly tooltip = viewChild.required<ElementRef<HTMLElement>>('tooltip');
  private visible = false;
  private readonly onScroll = () => this.hide();

  protected onClick(): void {
    this.hide();
    this.action.emit();
  }

  protected show(): void {
    const tip = this.tooltip().nativeElement;
    if (this.visible || !this.label() || typeof tip.showPopover !== 'function') return;
    tip.showPopover();
    this.visible = true;
    this.position(tip);
    window.addEventListener('scroll', this.onScroll, { capture: true, passive: true });
  }

  protected hide(): void {
    if (!this.visible) return;
    this.visible = false;
    window.removeEventListener('scroll', this.onScroll, { capture: true });
    const tip = this.tooltip().nativeElement;
    if (typeof tip.hidePopover === 'function' && tip.matches(':popover-open')) tip.hidePopover();
  }

  ngOnDestroy(): void {
    this.hide();
  }

  private position(tip: HTMLElement): void {
    const gap = 8;
    const margin = 4;
    const anchor = this.button().nativeElement.getBoundingClientRect();
    const { width, height } = tip.getBoundingClientRect();
    let top = anchor.top - height - gap;
    let placement: 'top' | 'bottom' = 'top';
    if (top < margin) {
      top = anchor.bottom + gap;
      placement = 'bottom';
    }
    const maxLeft = window.innerWidth - width - margin;
    const left = Math.min(Math.max(anchor.left + anchor.width / 2 - width / 2, margin), maxLeft);
    tip.style.top = `${top}px`;
    tip.style.left = `${left}px`;
    tip.dataset['placement'] = placement;
  }
}
