import { Injectable, signal } from '@angular/core';
import { PlatformAdmin } from '../models/platform';

/** Sessão validada pelo layout do console: as páginas só renderizam depois dela */
@Injectable({ providedIn: 'root' })
export class PlatformContextService {
  readonly token = signal('');
  readonly self = signal<PlatformAdmin | null>(null);
}
