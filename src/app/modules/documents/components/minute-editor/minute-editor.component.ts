import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { FormArray, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TenantContextService } from '../../../../core/tenant/services/tenant-context.service';
import { ToastService } from '../../../../core/ui/toast.service';
import { MeetingType, MinuteFileRef, MinutePayload, MinuteStatus } from '../../models/document';
import { DocumentsService, documentError } from '../../services/documents.service';
import { DocumentViewerComponent } from '../document-viewer/document-viewer.component';

type TextBlock = FormGroup<{ page: FormControl<number | null>; content: FormControl<string> }>;

function textBlock(page: number | null = null, content = ''): TextBlock {
  return new FormGroup({
    page: new FormControl<number | null>(page, [Validators.min(1), Validators.max(200)]),
    content: new FormControl(content, { nonNullable: true, validators: [Validators.maxLength(60000)] }),
  });
}

/** Separa os assuntos digitados por vírgula ou ponto e vírgula, sem repetir */
export function parseTopics(value: string): string[] {
  const topics = value.split(/[,;\n]/).map((topic) => topic.trim().slice(0, 60)).filter(Boolean);
  return [...new Set(topics)].slice(0, 20);
}

@Component({
  selector: 'app-minute-editor',
  imports: [ReactiveFormsModule, RouterLink, DocumentViewerComponent],
  templateUrl: './minute-editor.component.html',
  styleUrls: ['../documents.scss', './minute-editor.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MinuteEditorComponent implements OnInit {
  private readonly context = inject(TenantContextService);
  private readonly service = inject(DocumentsService);
  private readonly toast = inject(ToastService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly tenant = this.context.current;
  protected readonly minuteId = this.route.snapshot.paramMap.get('minuteId');
  protected readonly file = signal<MinuteFileRef | null>(null);
  protected readonly status = signal<MinuteStatus | null>(null);
  protected readonly loading = signal(true);
  protected readonly loadError = signal('');
  protected readonly saving = signal(false);
  protected readonly viewerPage = signal<number | null>(null);
  protected readonly isEdit = this.minuteId !== null;
  protected readonly confirmed = computed(() => this.status() === 'CONFIRMED');
  protected readonly extracting = signal(false);
  protected readonly isPdf = computed(() => this.file()?.mimeType === 'application/pdf');
  private version = 0;
  /** O texto foi trazido do PDF nesta edição (a origem é gravada como PDF_TEXT) */
  private pdfTextUsed = false;

  protected readonly form = new FormGroup({
    title: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(200)] }),
    meetingDate: new FormControl<string | null>(null),
    meetingType: new FormControl<MeetingType | null>(null),
    minuteNumber: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(40)] }),
    pageFrom: new FormControl<number | null>(null, [Validators.min(1), Validators.max(200)]),
    pageTo: new FormControl<number | null>(null, [Validators.min(1), Validators.max(200)]),
    summary: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(4000)] }),
    topics: new FormControl('', { nonNullable: true }),
    text: new FormArray<TextBlock>([textBlock()]),
  });

  ngOnInit(): void {
    void this.load();
  }

  protected get blocks(): FormArray<TextBlock> {
    return this.form.controls.text;
  }

  protected async load(): Promise<void> {
    const tenant = this.tenant();
    if (!tenant) return;
    this.loading.set(true);
    this.loadError.set('');
    try {
      if (this.minuteId) {
        const minute = await this.service.getMinute(tenant.accessToken, tenant.membership.tenantId, this.minuteId);
        if (this.destroyRef.destroyed) return;
        this.file.set(minute.file);
        this.status.set(minute.status);
        this.version = minute.version;
        this.form.patchValue({
          title: minute.title, meetingDate: minute.meetingDate, meetingType: minute.meetingType,
          minuteNumber: minute.minuteNumber ?? '', pageFrom: minute.pageFrom, pageTo: minute.pageTo,
          summary: minute.summary ?? '', topics: minute.topics.join(', '),
        });
        this.blocks.clear();
        for (const block of minute.text.length ? minute.text : [{ page: minute.pageFrom, content: '' }]) {
          this.blocks.push(textBlock(block.page, block.content));
        }
        this.viewerPage.set(minute.pageFrom);
      } else {
        const fileId = this.route.snapshot.paramMap.get('fileId') ?? '';
        const file = await this.service.getFile(tenant.accessToken, tenant.membership.tenantId, fileId);
        if (this.destroyRef.destroyed) return;
        this.file.set({ id: file.id, name: file.name, mimeType: file.mimeType, pageCount: file.pageCount });
        // sugere começar depois da última página já usada por outra ata
        const lastPage = Math.max(0, ...file.minuteList.map((minute) => minute.pageTo ?? minute.pageFrom ?? 0));
        if (file.pageCount && lastPage < file.pageCount) {
          this.form.controls.pageFrom.setValue(lastPage + 1);
          this.blocks.at(0).controls.page.setValue(lastPage + 1);
          this.viewerPage.set(lastPage + 1);
        }
      }
    } catch (error) {
      if (this.destroyRef.destroyed) return;
      this.loadError.set(documentError(error, 'Não foi possível abrir a ata.'));
    } finally {
      if (!this.destroyRef.destroyed) this.loading.set(false);
    }
  }

  /** Cria um bloco de texto para cada página do intervalo, mantendo o que já foi digitado */
  protected splitByPage(): void {
    const { pageFrom, pageTo } = this.form.getRawValue();
    if (!pageFrom) return;
    const last = Math.max(pageFrom, pageTo ?? pageFrom);
    if (last - pageFrom >= 60) {
      this.toast.warning('Intervalo grande demais para separar por página. Digite o texto em blocos.');
      return;
    }
    const existing = new Map<number | null, string[]>();
    for (const block of this.blocks.getRawValue()) {
      if (!block.content.trim()) continue;
      existing.set(block.page, [...(existing.get(block.page) ?? []), block.content]);
    }
    const unassigned = existing.get(null)?.join('\n\n') ?? '';
    this.blocks.clear();
    for (let page = pageFrom; page <= last; page++) {
      const content = [page === pageFrom ? unassigned : '', ...(existing.get(page) ?? [])].filter(Boolean).join('\n\n');
      this.blocks.push(textBlock(page, content));
    }
    this.form.markAsDirty();
  }

  /**
   * Preenche um bloco por página com o texto lido do próprio PDF (sem IA).
   * Trecho já digitado numa página é mantido; só páginas vazias recebem o texto do arquivo.
   */
  protected async loadPdfText(): Promise<void> {
    const tenant = this.tenant();
    const file = this.file();
    const { pageFrom, pageTo } = this.form.getRawValue();
    if (!tenant || !file || !pageFrom || this.extracting()) return;
    const last = Math.max(pageFrom, pageTo ?? pageFrom);
    if (last - pageFrom >= 60) {
      this.toast.warning('Traga o texto de no máximo 60 páginas por vez.');
      return;
    }
    this.extracting.set(true);
    try {
      const { pages } = await this.service.pdfText(tenant.accessToken, tenant.membership.tenantId, file.id, pageFrom, last);
      if (this.destroyRef.destroyed) return;
      const found = pages.filter((page) => page.content.trim());
      if (!found.length) {
        this.toast.warning('Estas páginas não têm texto no PDF (o arquivo deve ser digitalizado). Digite o texto.');
        return;
      }
      const typed = new Map<number | null, string[]>();
      for (const block of this.blocks.getRawValue()) {
        if (block.content.trim()) typed.set(block.page, [...(typed.get(block.page) ?? []), block.content]);
      }
      const extracted = new Map(found.map((page) => [page.page, page.content]));
      const kept: number[] = [];
      this.blocks.clear();
      const unassigned = typed.get(null)?.join('\n\n') ?? '';
      if (unassigned) this.blocks.push(textBlock(null, unassigned));
      for (let page = pageFrom; page <= last; page++) {
        const own = typed.get(page)?.join('\n\n');
        if (own && extracted.has(page)) kept.push(page);
        this.blocks.push(textBlock(page, own || extracted.get(page) || ''));
      }
      // trechos digitados em páginas fora do intervalo continuam no fim
      for (const [page, contents] of typed) {
        if (page !== null && (page < pageFrom || page > last)) this.blocks.push(textBlock(page, contents.join('\n\n')));
      }
      this.pdfTextUsed = true;
      this.form.markAsDirty();
      const missing = pages.filter((page) => !page.content.trim()).map((page) => page.page);
      const filled = found.length - kept.length;
      const parts = filled
        ? [`Texto de ${filled} ${filled === 1 ? 'página' : 'páginas'} trazido do PDF. Confira com o original antes de salvar.`]
        : ['Nenhum texto novo foi trazido do PDF.'];
      if (kept.length) parts.push(`${kept.length === 1 ? 'A página' : 'As páginas'} ${kept.join(', ')} já ${kept.length === 1 ? 'tinha' : 'tinham'} texto digitado e não ${kept.length === 1 ? 'foi alterada' : 'foram alteradas'}.`);
      if (missing.length) parts.push(`Sem texto no PDF: ${missing.length === 1 ? 'página' : 'páginas'} ${missing.join(', ')}.`);
      this.toast.success(parts.join(' '));
    } catch (error) {
      this.toast.error(documentError(error, 'Não foi possível ler o texto do PDF.'));
    } finally {
      if (!this.destroyRef.destroyed) this.extracting.set(false);
    }
  }

  protected addBlock(): void {
    const pages = this.blocks.getRawValue().map((block) => block.page ?? 0);
    const next = pages.length ? Math.max(...pages) + 1 : this.form.controls.pageFrom.value;
    this.blocks.push(textBlock(next || null));
  }

  protected removeBlock(index: number): void {
    if (this.blocks.length > 1) this.blocks.removeAt(index);
    else this.blocks.at(0).setValue({ page: null, content: '' });
  }

  protected async save(confirm: boolean): Promise<void> {
    const tenant = this.tenant();
    const file = this.file();
    if (!tenant || !file || this.saving()) return;
    const value = this.form.getRawValue();
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.toast.warning('Confira os campos destacados.');
      return;
    }
    if ((confirm || this.confirmed()) && !value.title.trim()) {
      this.form.controls.title.setErrors({ required: true });
      this.form.controls.title.markAsTouched();
      this.toast.warning('Informe o título para conferir a ata.');
      return;
    }
    if (value.pageFrom && value.pageTo && value.pageFrom > value.pageTo) {
      this.toast.warning('A página inicial deve ser anterior ou igual à final.');
      return;
    }
    if (file.pageCount && ((value.pageFrom ?? 0) > file.pageCount || (value.pageTo ?? 0) > file.pageCount)) {
      this.toast.warning(`O arquivo tem ${file.pageCount} ${file.pageCount === 1 ? 'página' : 'páginas'}.`);
      return;
    }
    const payload: MinutePayload = {
      title: value.title.trim(),
      meetingDate: value.meetingDate || null,
      meetingType: value.meetingType || null,
      minuteNumber: value.minuteNumber.trim() || null,
      pageFrom: value.pageFrom || null,
      pageTo: value.pageTo || null,
      summary: value.summary.trim() || null,
      topics: parseTopics(value.topics),
      text: value.text.filter((block) => block.content.trim()).map((block) => ({ page: block.page || null, content: block.content })),
      ...(this.pdfTextUsed ? { textSource: 'PDF_TEXT' as const } : this.minuteId ? {} : { textSource: 'MANUAL' as const }),
      ...(confirm ? { confirm: true } : {}),
    };
    this.saving.set(true);
    try {
      const saved = this.minuteId
        ? await this.service.updateMinute(tenant.accessToken, tenant.membership.tenantId, this.minuteId, { ...payload, version: this.version })
        : await this.service.createMinute(tenant.accessToken, tenant.membership.tenantId, file.id, payload);
      this.form.markAsPristine();
      this.toast.success(saved.status === 'CONFIRMED'
        ? (confirm ? 'Ata conferida. Ela já aparece na lista e na busca.' : 'Ata atualizada.')
        : 'Rascunho salvo. Confira a ata para que ela apareça na busca.');
      await this.router.navigate(['/tenant', tenant.membership.slug, 'documents', 'minutes', saved.id]);
    } catch (error) {
      this.toast.error(documentError(error, 'Não foi possível salvar a ata.'));
    } finally {
      this.saving.set(false);
    }
  }

  protected backLink(): unknown[] {
    const tenant = this.tenant();
    const base = ['/tenant', tenant?.membership.slug ?? '', 'documents'];
    if (this.minuteId) return [...base, 'minutes', this.minuteId];
    return [...base, 'files', this.route.snapshot.paramMap.get('fileId') ?? ''];
  }

  protected invalid(control: FormControl<unknown>): boolean {
    return control.invalid && control.touched;
  }
}
