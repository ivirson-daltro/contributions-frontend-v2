import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TenantContextService } from '../../../../core/tenant/services/tenant-context.service';
import { canWriteDocuments } from '../../../../core/tenant/tenant-access';
import { ToastService } from '../../../../core/ui/toast.service';
import { CustomConfirmComponent } from '../../../../shared/components/custom-confirm/custom-confirm.component';
import { MEETING_TYPE_LABELS, MinuteDetail } from '../../models/document';
import { DocumentsService, documentError, formatDate, pageRange } from '../../services/documents.service';
import { DocumentViewerComponent } from '../document-viewer/document-viewer.component';

@Component({
  selector: 'app-minute-page',
  imports: [RouterLink, DocumentViewerComponent, CustomConfirmComponent],
  templateUrl: './minute-page.component.html',
  styleUrls: ['../documents.scss', './minute-page.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MinutePageComponent implements OnInit {
  private readonly context = inject(TenantContextService);
  private readonly service = inject(DocumentsService);
  private readonly toast = inject(ToastService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly removeDialog = viewChild.required(CustomConfirmComponent);

  protected readonly typeLabels = MEETING_TYPE_LABELS;
  protected readonly formatDate = formatDate;
  protected readonly pageRange = pageRange;
  protected readonly tenant = this.context.current;
  protected readonly canWrite = computed(() => canWriteDocuments(this.tenant()?.membership.roles ?? []));
  protected readonly minuteId = this.route.snapshot.paramMap.get('minuteId') ?? '';
  protected readonly minute = signal<MinuteDetail | null>(null);
  /** Ata de PDF que quem pode editar consegue preencher com "Trazer texto do PDF" */
  protected readonly pdfTextHint = computed(() => this.canWrite() && this.minute()?.file?.mimeType === 'application/pdf');
  protected readonly loading = signal(true);
  protected readonly error = signal('');
  protected readonly busy = signal(false);
  protected readonly viewerPage = signal<number | null>(null);

  ngOnInit(): void {
    const page = Number(this.route.snapshot.queryParamMap.get('page'));
    if (Number.isInteger(page) && page > 0) this.viewerPage.set(page);
    void this.load();
  }

  protected async load(): Promise<void> {
    const tenant = this.tenant();
    if (!tenant) return;
    this.loading.set(true);
    this.error.set('');
    try {
      const minute = await this.service.getMinute(tenant.accessToken, tenant.membership.tenantId, this.minuteId);
      if (this.destroyRef.destroyed) return;
      this.minute.set(minute);
      if (!this.viewerPage() && minute.pageFrom) this.viewerPage.set(minute.pageFrom);
    } catch (error) {
      if (this.destroyRef.destroyed) return;
      this.error.set(documentError(error, 'Não foi possível carregar a ata.'));
    } finally {
      if (!this.destroyRef.destroyed) this.loading.set(false);
    }
  }

  protected async confirm(): Promise<void> {
    const tenant = this.tenant();
    const minute = this.minute();
    if (!tenant || !minute) return;
    this.busy.set(true);
    try {
      const updated = await this.service.confirmMinute(tenant.accessToken, tenant.membership.tenantId, minute.id, minute.version);
      this.minute.set(updated);
      this.toast.success('Ata conferida. Ela já aparece na lista e na busca.');
    } catch (error) {
      this.toast.error(documentError(error, 'Não foi possível conferir a ata.'));
    } finally {
      this.busy.set(false);
    }
  }

  protected askRemove(): void {
    this.removeDialog().open();
  }

  protected async remove(): Promise<void> {
    const tenant = this.tenant();
    const minute = this.minute();
    if (!tenant || !minute) return;
    this.busy.set(true);
    try {
      await this.service.removeMinute(tenant.accessToken, tenant.membership.tenantId, minute.id, minute.version);
      this.removeDialog().close();
      this.toast.success('Ata removida.');
      await this.router.navigate(['/tenant', tenant.membership.slug, 'documents', 'files', minute.file.id]);
    } catch (error) {
      this.toast.error(documentError(error, 'Não foi possível remover a ata.'));
    } finally {
      this.busy.set(false);
    }
  }
}
