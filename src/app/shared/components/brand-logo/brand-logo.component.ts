import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { ThemeService } from '../../../core/theme/theme.service';

/**
 * Logo da Eklesis nas telas fora da igreja (login, convite, escolha de igreja, documentos legais).
 * `surface="dark"`: sempre a versão negativa, para fundos escuros fixos (ex.: painel roxo do login).
 * `surface="auto"`: acompanha o tema, como no layout da igreja e da plataforma.
 * O texto alternativo fica com o link que envolve a logo (aria-label), por isso a imagem é decorativa.
 */
@Component({
  selector: 'app-brand-logo',
  template: `<img class="brand-logo" [src]="src()" alt="" />`,
  styles: `
    :host { display: block; line-height: 0; }
    .brand-logo { display: block; width: auto; height: var(--brand-logo-height, 40px); }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BrandLogoComponent {
  private readonly theme = inject(ThemeService);
  readonly surface = input<'auto' | 'dark'>('auto');
  protected readonly src = computed(() =>
    this.surface() === 'dark' || this.theme.isDarkTheme() ? '/eklesis-negativo.svg' : '/eklesis-horizontal.svg');
}
