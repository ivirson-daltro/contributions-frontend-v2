import {
  ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal, viewChild,
} from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TenantContextService } from '../../../../core/tenant/services/tenant-context.service';
import { canWriteDocuments } from '../../../../core/tenant/tenant-access';
import { ToastService } from '../../../../core/ui/toast.service';
import { CustomConfirmComponent } from '../../../../shared/components/custom-confirm/custom-confirm.component';
import { DataPaginationComponent } from '../../../../shared/components/data-pagination/data-pagination.component';
import { GridActionComponent } from '../../../../shared/components/grid-action/grid-action.component';
import {
  DOCUMENT_ACCEPT, DocumentFile, FILE_STATUS_LABELS, MEETING_TYPE_LABELS, MeetingType, Minute, MinuteSearchPage, MinutesPage,
  Paged,
} from '../../models/document';
import {
  DocumentsService, documentError, formatBytes, formatDate, pageRange, snippetParts,
} from '../../services/documents.service';

type Tab = 'minutes' | 'files';

interface UploadItem {
  key: number;
  name: string;
  state: 'sending' | 'done' | 'error';
  message: string;
}

@Component({
  selector: 'app-documents-page',
  imports: [RouterLink, CustomConfirmComponent, DataPaginationComponent, GridActionComponent],
  templateUrl: './documents-page.component.html',
  styleUrls: ['../documents.scss', './documents-page.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DocumentsPageComponent implements OnInit {
  private readonly context = inject(TenantContextService);
  private readonly service = inject(DocumentsService);
  private readonly toast = inject(ToastService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly removeDialog = viewChild.required(CustomConfirmComponent);
  private listRequest = 0;
  private filesRequest = 0;
  private uploadKey = 0;

  protected readonly accept = DOCUMENT_ACCEPT;
  protected readonly typeLabels = MEETING_TYPE_LABELS;
  protected readonly statusLabels = FILE_STATUS_LABELS;
  protected readonly formatDate = formatDate;
  protected readonly formatBytes = formatBytes;
  protected readonly pageRange = pageRange;
  protected readonly snippetParts = snippetParts;

  protected readonly tenant = this.context.current;
  protected readonly canWrite = computed(() => canWriteDocuments(this.tenant()?.membership.roles ?? []));
  protected readonly tab = signal<Tab>('minutes');

  // Atas e busca
  protected readonly filters = signal<{ year: string; type: MeetingType | '' }>({ year: '', type: '' });
  protected readonly minutes = signal<MinutesPage | null>(null);
  protected readonly years = signal<number[]>([]);
  protected readonly query = signal('');
  protected readonly period = signal<{ from: string; to: string }>({ from: '', to: '' });
  protected readonly results = signal<MinuteSearchPage | null>(null);
  protected readonly searching = computed(() => this.results() !== null);
  protected readonly loading = signal(false);
  protected readonly error = signal(false);

  // Arquivos
  protected readonly files = signal<Paged<DocumentFile> | null>(null);
  protected readonly filesLoading = signal(false);
  protected readonly uploads = signal<UploadItem[]>([]);
  protected readonly dragging = signal(false);
  protected readonly removing = signal<DocumentFile | null>(null);
  protected readonly removeBusy = signal(false);

  ngOnInit(): void {
    const params = this.route.snapshot.queryParamMap;
    const q = params.get('q')?.trim() ?? '';
    this.tab.set(params.get('tab') === 'files' ? 'files' : 'minutes');
    if (q) {
      this.query.set(q);
      void this.search(1);
    } else {
      void this.loadMinutes(1);
    }
    if (this.tab() === 'files') void this.loadFiles(1);
  }

  protected selectTab(tab: Tab): void {
    this.tab.set(tab);
    void this.router.navigate([], { relativeTo: this.route, queryParams: { tab: tab === 'files' ? 'files' : null }, queryParamsHandling: 'merge', replaceUrl: true });
    if (tab === 'files' && !this.files()) void this.loadFiles(1);
  }

  protected setFilter(key: 'year' | 'type', value: string): void {
    this.filters.update((filters) => ({ ...filters, [key]: value }));
    void this.loadMinutes(1);
  }

  protected async loadMinutes(page: number): Promise<void> {
    const tenant = this.tenant();
    if (!tenant) return;
    const request = ++this.listRequest;
    this.loading.set(true);
    this.error.set(false);
    try {
      const { year, type } = this.filters();
      const result = await this.service.listMinutes(tenant.accessToken, tenant.membership.tenantId, {
        page, year: year || undefined, type: type || undefined,
      });
      if (request !== this.listRequest || this.destroyRef.destroyed) return;
      this.minutes.set(result);
      if (!year && !type) this.years.set(result.years);
    } catch (error) {
      if (request !== this.listRequest || this.destroyRef.destroyed) return;
      this.error.set(true);
      this.toast.error(documentError(error, 'Não foi possível carregar as atas.'));
    } finally {
      if (request === this.listRequest && !this.destroyRef.destroyed) this.loading.set(false);
    }
  }

  protected submitSearch(event: Event): void {
    event.preventDefault();
    const q = this.query().trim();
    const { from, to } = this.period();
    if (q.length < 2) {
      this.toast.warning('Digite ao menos duas letras para buscar.');
      return;
    }
    if (from && to && from > to) {
      this.toast.warning('O início do período deve ser anterior ao fim.');
      return;
    }
    void this.router.navigate([], { relativeTo: this.route, queryParams: { q }, queryParamsHandling: 'merge', replaceUrl: true });
    void this.search(1);
  }

  protected async search(page: number): Promise<void> {
    const tenant = this.tenant();
    if (!tenant) return;
    const request = ++this.listRequest;
    this.loading.set(true);
    this.error.set(false);
    try {
      const { from, to } = this.period();
      const result = await this.service.search(tenant.accessToken, tenant.membership.tenantId, {
        q: this.query().trim(), from: from || undefined, to: to || undefined, page,
      });
      if (request !== this.listRequest || this.destroyRef.destroyed) return;
      this.results.set(result);
    } catch (error) {
      if (request !== this.listRequest || this.destroyRef.destroyed) return;
      this.error.set(true);
      this.toast.error(documentError(error, 'Não foi possível buscar nas atas.'));
    } finally {
      if (request === this.listRequest && !this.destroyRef.destroyed) this.loading.set(false);
    }
  }

  protected clearSearch(): void {
    this.query.set('');
    this.period.set({ from: '', to: '' });
    this.results.set(null);
    void this.router.navigate([], { relativeTo: this.route, queryParams: { q: null }, queryParamsHandling: 'merge', replaceUrl: true });
    if (!this.minutes()) void this.loadMinutes(1);
  }

  protected async loadFiles(page: number): Promise<void> {
    const tenant = this.tenant();
    if (!tenant) return;
    const request = ++this.filesRequest;
    this.filesLoading.set(true);
    try {
      const result = await this.service.listFiles(tenant.accessToken, tenant.membership.tenantId, page);
      if (request !== this.filesRequest || this.destroyRef.destroyed) return;
      this.files.set(result);
    } catch (error) {
      if (request !== this.filesRequest || this.destroyRef.destroyed) return;
      this.toast.error(documentError(error, 'Não foi possível carregar os arquivos.'));
    } finally {
      if (request === this.filesRequest && !this.destroyRef.destroyed) this.filesLoading.set(false);
    }
  }

  protected onFilesSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const selected = [...(input.files ?? [])];
    input.value = '';
    void this.uploadAll(selected);
  }

  protected onDragOver(event: DragEvent): void {
    if (!this.canWrite()) return;
    event.preventDefault();
    this.dragging.set(true);
  }

  protected onDrop(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(false);
    if (!this.canWrite()) return;
    void this.uploadAll([...(event.dataTransfer?.files ?? [])]);
  }

  /** Envia um arquivo por vez, para não estourar a conexão com livros grandes */
  private async uploadAll(selected: File[]): Promise<void> {
    const tenant = this.tenant();
    if (!tenant || !selected.length) return;
    const items = selected.map((file) => ({ key: ++this.uploadKey, name: file.name, state: 'sending' as const, message: 'Enviando...' }));
    this.uploads.update((current) => [...items, ...current.filter((item) => item.state === 'sending')]);
    let sent = 0;
    for (const [index, file] of selected.entries()) {
      const key = items[index].key;
      try {
        await this.service.upload(tenant.accessToken, tenant.membership.tenantId, file);
        sent++;
        this.updateUpload(key, 'done', 'Enviado');
      } catch (error) {
        this.updateUpload(key, 'error', documentError(error, 'Não foi possível enviar.'));
      }
      if (this.destroyRef.destroyed) return;
    }
    if (sent) {
      this.toast.success(sent === 1 ? 'Arquivo enviado. Cadastre as atas que ele contém.' : `${sent} arquivos enviados.`);
      void this.loadFiles(1);
    }
  }

  private updateUpload(key: number, state: UploadItem['state'], message: string): void {
    this.uploads.update((items) => items.map((item) => (item.key === key ? { ...item, state, message } : item)));
  }

  protected dismissUploads(): void {
    this.uploads.update((items) => items.filter((item) => item.state === 'sending'));
  }

  protected newMinute(file: DocumentFile): void {
    void this.router.navigate(['files', file.id, 'minutes', 'new'], { relativeTo: this.route });
  }

  protected askRemove(file: DocumentFile): void {
    this.removing.set(file);
    this.removeDialog().open();
  }

  protected async removeFile(): Promise<void> {
    const tenant = this.tenant();
    const file = this.removing();
    if (!tenant || !file) return;
    this.removeBusy.set(true);
    try {
      await this.service.removeFile(tenant.accessToken, tenant.membership.tenantId, file.id);
      this.toast.success('Arquivo removido.');
      this.removeDialog().close();
      void this.loadFiles(1);
      void (this.searching() ? this.search(1) : this.loadMinutes(1));
    } catch (error) {
      this.toast.error(documentError(error, 'Não foi possível remover o arquivo.'));
    } finally {
      this.removeBusy.set(false);
    }
  }

  protected rangeText(meta: { page: number; pageSize: number; total: number }, noun: string): string {
    const start = meta.total ? (meta.page - 1) * meta.pageSize + 1 : 0;
    return `${start} a ${Math.min(meta.page * meta.pageSize, meta.total)} de ${meta.total} ${noun}`;
  }

  protected pageCount(meta: { pageSize: number; total: number }): number {
    return Math.max(1, Math.ceil(meta.total / meta.pageSize));
  }

  protected minuteMeta(minute: Minute): string {
    return [
      minute.meetingType ? this.typeLabels[minute.meetingType] : null,
      minute.minuteNumber ? `nº ${minute.minuteNumber}` : null,
      pageRange(minute.pageFrom, minute.pageTo) || null,
    ].filter(Boolean).join(' · ');
  }

  protected valueOf(event: Event): string {
    return (event.target as HTMLInputElement | HTMLSelectElement).value;
  }
}
