import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { DocumentsService, documentError } from '../../services/documents.service';

/** Mostra o arquivo original (PDF na página pedida ou imagem) por URL temporária */
@Component({
  selector: 'app-document-viewer',
  template: `
    <section class="viewer" aria-label="Arquivo original">
      <header>
        <strong>{{ name() }}</strong>
        @if (url(); as href) {
          <a [href]="href" target="_blank" rel="noopener">Abrir em nova aba</a>
        }
      </header>
      @if (loading()) {
        <p class="state" role="status">Carregando o original...</p>
      } @else if (error()) {
        <p class="state">{{ error() }} <button type="button" class="link" (click)="load()">Tentar novamente</button></p>
      } @else if (kind() === 'pdf') {
        @for (src of frameSrc(); track src) {
          <iframe [src]="src" [title]="'Original: ' + name()"></iframe>
        }
      } @else if (kind() === 'image') {
        <img [src]="url()" [alt]="'Página digitalizada: ' + name()" />
      } @else {
        <p class="state">O navegador não mostra fotos HEIC. Use "Abrir em nova aba" para baixar o arquivo.</p>
      }
    </section>
  `,
  styles: `
    :host { display: block; }
    .viewer { overflow: hidden; border: 1px solid var(--color-border-default); border-radius: 10px; background: var(--color-surface-default); }
    header { display: flex; justify-content: space-between; gap: 12px; padding: 12px 14px; border-bottom: 1px solid var(--color-border-default); font-size: .6875rem; }
    header strong { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    header a { flex: none; color: var(--color-brand-foreground); }
    iframe { display: block; width: 100%; height: min(78vh, 900px); border: 0; background: var(--color-surface-subtle); }
    img { display: block; max-width: 100%; margin: 0 auto; }
    .state { margin: 0; padding: 40px 16px; color: var(--color-text-secondary); font-size: .75rem; text-align: center; }
    .link { padding: 0; border: 0; background: none; color: var(--color-brand-foreground); font: inherit; cursor: pointer; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DocumentViewerComponent {
  readonly token = input.required<string>();
  readonly tenantId = input.required<string>();
  readonly fileId = input.required<string>();
  readonly name = input('');
  readonly mimeType = input('application/pdf');
  readonly page = input<number | null>(null);
  private readonly service = inject(DocumentsService);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly destroyRef = inject(DestroyRef);
  private request = 0;

  protected readonly url = signal<string | null>(null);
  protected readonly loading = signal(false);
  protected readonly error = signal('');
  protected readonly kind = computed(() => {
    const mime = this.mimeType();
    if (mime === 'application/pdf') return 'pdf';
    return mime === 'image/heic' ? 'other' : 'image';
  });
  /** Um item por endereço: trocar a página recria o quadro, pois só mudar o "#page" não navega em todos os navegadores */
  protected readonly frameSrc = computed<SafeResourceUrl[]>(() => {
    const url = this.url();
    if (!url) return [];
    const page = this.page();
    return [this.sanitizer.bypassSecurityTrustResourceUrl(page ? `${url}#page=${page}` : url)];
  });

  private readonly loadEffect = effect(() => {
    this.fileId();
    this.token();
    untracked(() => void this.load());
  });

  protected async load(): Promise<void> {
    const request = ++this.request;
    this.loading.set(true);
    this.error.set('');
    try {
      const url = await this.service.fileUrl(this.token(), this.tenantId(), this.fileId());
      if (request !== this.request || this.destroyRef.destroyed) return;
      this.url.set(url);
    } catch (error) {
      if (request !== this.request || this.destroyRef.destroyed) return;
      this.url.set(null);
      this.error.set(documentError(error, 'Não foi possível abrir o original.'));
    } finally {
      if (request === this.request && !this.destroyRef.destroyed) this.loading.set(false);
    }
  }
}
