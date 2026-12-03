import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { TenantContextService } from '../../../../core/tenant/services/tenant-context.service';
import { canWriteDocuments } from '../../../../core/tenant/tenant-access';
import { ToastService } from '../../../../core/ui/toast.service';
import { DocumentFileDetail, FILE_STATUS_LABELS, MEETING_TYPE_LABELS, Minute } from '../../models/document';
import { DocumentsService, documentError, formatBytes, formatDate, pageRange } from '../../services/documents.service';
import { DocumentViewerComponent } from '../document-viewer/document-viewer.component';

@Component({
  selector: 'app-document-file-page',
  imports: [RouterLink, DocumentViewerComponent],
  templateUrl: './document-file-page.component.html',
  styleUrls: ['../documents.scss', './document-file-page.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DocumentFilePageComponent implements OnInit {
  private readonly context = inject(TenantContextService);
  private readonly service = inject(DocumentsService);
  private readonly toast = inject(ToastService);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly typeLabels = MEETING_TYPE_LABELS;
  protected readonly statusLabels = FILE_STATUS_LABELS;
  protected readonly formatDate = formatDate;
  protected readonly formatBytes = formatBytes;
  protected readonly pageRange = pageRange;
  protected readonly tenant = this.context.current;
  protected readonly canWrite = computed(() => canWriteDocuments(this.tenant()?.membership.roles ?? []));
  protected readonly file = signal<DocumentFileDetail | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal('');
  protected readonly viewerPage = signal<number | null>(null);
  protected readonly fileId = this.route.snapshot.paramMap.get('fileId') ?? '';
  protected readonly confirming = signal<string | null>(null);

  ngOnInit(): void {
    void this.load();
  }

  protected async load(): Promise<void> {
    const tenant = this.tenant();
    if (!tenant) return;
    this.loading.set(true);
    this.error.set('');
    try {
      const file = await this.service.getFile(tenant.accessToken, tenant.membership.tenantId, this.fileId);
      if (this.destroyRef.destroyed) return;
      this.file.set(file);
    } catch (error) {
      if (this.destroyRef.destroyed) return;
      this.error.set(documentError(error, 'Não foi possível carregar o arquivo.'));
    } finally {
      if (!this.destroyRef.destroyed) this.loading.set(false);
    }
  }

  protected show(minute: Minute): void {
    if (minute.pageFrom) this.viewerPage.set(minute.pageFrom);
  }

  protected async confirm(minute: Minute): Promise<void> {
    const tenant = this.tenant();
    if (!tenant || this.confirming()) return;
    this.confirming.set(minute.id);
    try {
      await this.service.confirmMinute(tenant.accessToken, tenant.membership.tenantId, minute.id, minute.version);
      this.toast.success('Ata conferida. Ela já aparece na lista e na busca.');
      await this.load();
    } catch (error) {
      this.toast.error(documentError(error, 'Não foi possível conferir a ata.'));
    } finally {
      this.confirming.set(null);
    }
  }
}
