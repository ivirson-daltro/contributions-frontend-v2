import { signal } from '@angular/core';

export const TYPEAHEAD_MIN_CHARS = 3;
const TYPEAHEAD_DELAY_MS = 300;

/**
 * Busca enquanto o usuário digita: espera uma pausa curta, exige um mínimo de letras
 * e descarta respostas que chegam depois de uma busca mais recente.
 */
export class Typeahead<T> {
  readonly results = signal<T[]>([]);
  readonly loading = signal(false);
  /** Buscou e não achou nada: a tela mostra o aviso no lugar da lista */
  readonly noMatch = signal(false);
  private timer: ReturnType<typeof setTimeout> | undefined;
  private sequence = 0;

  constructor(
    private readonly fetch: (term: string) => Promise<T[]>,
    private readonly onError: (error: unknown) => void,
  ) {}

  /** A cada tecla: agenda a busca, ou limpa a lista se o termo ficou curto */
  input(term: string): void {
    clearTimeout(this.timer);
    if (term.trim().length < TYPEAHEAD_MIN_CHARS) {
      this.reset();
      return;
    }
    this.timer = setTimeout(() => void this.run(term.trim()), TYPEAHEAD_DELAY_MS);
  }

  /** Enter: busca na hora, sem esperar a pausa */
  now(term: string): void {
    clearTimeout(this.timer);
    if (term.trim().length < TYPEAHEAD_MIN_CHARS) return;
    void this.run(term.trim());
  }

  reset(): void {
    clearTimeout(this.timer);
    this.sequence++;
    this.results.set([]);
    this.loading.set(false);
    this.noMatch.set(false);
  }

  private async run(term: string): Promise<void> {
    const current = ++this.sequence;
    this.loading.set(true);
    try {
      const found = await this.fetch(term);
      if (current !== this.sequence) return;
      this.results.set(found);
      this.noMatch.set(!found.length);
    } catch (error) {
      if (current === this.sequence) this.onError(error);
    } finally {
      if (current === this.sequence) this.loading.set(false);
    }
  }
}
