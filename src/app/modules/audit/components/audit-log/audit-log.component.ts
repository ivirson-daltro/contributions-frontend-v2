import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, OnInit, computed, inject, input, signal, viewChild,
} from '@angular/core';
import { ToastService } from '../../../../core/ui/toast.service';
import { AuditDetail, AuditEntry, AuditFilterOptions, AuditQuery } from '../../models/audit';
import { actionLabel, entityLabel, fieldChanges, snapshotRows, sourceLabel } from '../../models/audit-labels';
import { AuditService, auditError } from '../../services/audit.service';

const dateTime = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

function isoDate(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

/** Período padrão: do primeiro dia do mês anterior até hoje */
export function defaultPeriod(today = new Date()): { from: string; to: string } {
  return { from: isoDate(new Date(today.getFullYear(), today.getMonth() - 1, 1)), to: isoDate(today) };
}

@Component({
  selector: 'app-audit-log',
  templateUrl: './audit-log.component.html',
  styleUrl: './audit-log.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AuditLogComponent implements OnInit {
  readonly token = input.required<string>();
  readonly tenantId = input.required<string>();
  private readonly service = inject(AuditService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly detailDialog = viewChild.required<ElementRef<HTMLDialogElement>>('detailDialog');
  private request = 0;
  private detailRequest = 0;

  protected readonly actionLabel = actionLabel;
  protected readonly entityLabel = entityLabel;
  protected readonly sourceLabel = sourceLabel;
  protected readonly filters = signal<AuditQuery>(defaultPeriod());
  protected readonly options = signal<AuditFilterOptions>({ actors: [], entities: [], actions: [], hasSystem: false, hasV1: false });
  protected readonly items = signal<AuditEntry[]>([]);
  protected readonly nextCursor = signal<string | null>(null);
  protected readonly loading = signal(false);
  protected readonly loadingMore = signal(false);
  protected readonly exporting = signal(false);
  protected readonly error = signal(false);
  protected readonly detail = signal<AuditDetail | null>(null);
  protected readonly detailLoading = signal(false);
  protected readonly changes = computed(() => {
    const detail = this.detail();
    return detail ? fieldChanges(detail.snapshot.before, detail.snapshot.after) : [];
  });
  /** Retrato completo do registro, antes e depois da operação */
  protected readonly portrait = computed(() => {
    const detail = this.detail();
    return detail ? snapshotRows(detail.snapshot.before, detail.snapshot.after) : [];
  });
  /**
   * Retrato sem repetir o que já está em "Campos alterados": numa alteração, só os campos que não mudaram;
   * numa criação ou exclusão, o registro inteiro (há apenas um lado).
   */
  protected readonly portraitValues = computed(() => {
    const snapshot = this.detail()?.snapshot;
    if (!snapshot) return [];
    const both = !!snapshot.before && !!snapshot.after;
    return this.portrait()
      .filter((row) => !both || !row.changed)
      .map((row) => ({ key: row.key, label: row.label, value: snapshot.after ? row.after : row.before }));
  });
  protected readonly rawJson = computed(() => {
    const detail = this.detail();
    return detail ? JSON.stringify({ antes: detail.before, depois: detail.after }, null, 2) : '';
  });
  /** Ações da entidade escolhida (ou todas) */
  protected readonly actionOptions = computed(() => {
    const entity = this.filters().entity;
    const actions = this.options().actions;
    if (!entity) return actions;
    const prefix: Record<string, RegExp> = {
      contribution: /^CONTRIBUTION_/, expense: /^EXPENSE_/, member: /^MEMBERS?_/, payable: /^PAYABLE_/,
      payable_occurrence: /^PAYABLE_OCCURRENCE/, payment: /^PAYMENT_/, invitation: /^invitation\./, membership: /^membership\./,
      monthly_balance: /^(MONTH_|OPENING_|CASH_ON_HAND_)/, cash_transfer: /^CASH_(DEPOSIT|WITHDRAWAL|TRANSFER)/,
      document_file: /^DOCUMENT_/, minute: /^MINUTE_/,
      ebd_period: /^EBD_PERIOD_/, ebd_class: /^EBD_(CLASS|TEACHER)_/, ebd_student: /^EBD_(STUDENT_|NOTE_READ)/,
      ebd_enrollment: /^EBD_(ENROLLED|TRANSFERRED|WITHDRAWN)/, ebd_lesson: /^EBD_(LESSON|ATTENDANCE)_/, ebd_student_note: /^EBD_NOTE_(CREATED|UPDATED|REMOVED)/,
    };
    const pattern = prefix[entity];
    return pattern ? actions.filter((action) => pattern.test(action)) : actions;
  });

  ngOnInit(): void {
    void this.loadOptions();
    void this.load();
  }

  protected setFilter(key: keyof AuditQuery, value: string): void {
    this.filters.update((filters) => {
      const next = { ...filters, [key]: value || undefined };
      if (key === 'entity') next.action = undefined;
      return next;
    });
    void this.load();
  }

  protected clearFilters(): void {
    this.filters.set(defaultPeriod());
    void this.load();
  }

  protected async load(): Promise<void> {
    const request = ++this.request;
    const query = this.filters();
    if (query.from && query.to && query.from > query.to) {
      this.toast.warning('O início do período deve ser anterior ao fim.');
      return;
    }
    this.loading.set(true);
    this.error.set(false);
    try {
      const page = await this.service.list(this.token(), this.tenantId(), query);
      if (request !== this.request || this.destroyRef.destroyed) return;
      this.items.set(page.items);
      this.nextCursor.set(page.nextCursor);
    } catch (error) {
      if (request !== this.request || this.destroyRef.destroyed) return;
      this.error.set(true);
      this.items.set([]);
      this.nextCursor.set(null);
      this.toast.error(auditError(error));
    } finally {
      if (request === this.request && !this.destroyRef.destroyed) this.loading.set(false);
    }
  }

  protected async loadMore(): Promise<void> {
    const cursor = this.nextCursor();
    if (!cursor || this.loadingMore()) return;
    const request = this.request;
    this.loadingMore.set(true);
    try {
      const page = await this.service.list(this.token(), this.tenantId(), { ...this.filters(), cursor });
      if (request !== this.request || this.destroyRef.destroyed) return;
      this.items.update((items) => [...items, ...page.items]);
      this.nextCursor.set(page.nextCursor);
    } catch (error) {
      if (!this.destroyRef.destroyed) this.toast.error(auditError(error));
    } finally {
      if (!this.destroyRef.destroyed) this.loadingMore.set(false);
    }
  }

  protected async open(entry: AuditEntry): Promise<void> {
    const request = ++this.detailRequest;
    this.detail.set(null);
    this.detailLoading.set(true);
    const dialog = this.detailDialog().nativeElement;
    if (!dialog.open) dialog.showModal();
    try {
      const detail = await this.service.detail(this.token(), this.tenantId(), entry.id);
      if (request === this.detailRequest && !this.destroyRef.destroyed) this.detail.set(detail);
    } catch (error) {
      if (request !== this.detailRequest || this.destroyRef.destroyed) return;
      this.toast.error(auditError(error));
      this.closeDetail();
    } finally {
      if (request === this.detailRequest && !this.destroyRef.destroyed) this.detailLoading.set(false);
    }
  }

  protected closeDetail(): void {
    this.detailRequest++;
    this.detailDialog().nativeElement.close();
    this.detail.set(null);
  }

  protected async exportCsv(): Promise<void> {
    if (this.exporting()) return;
    this.exporting.set(true);
    try {
      const csv = await this.service.exportCsv(this.token(), this.tenantId(), this.filters());
      if (this.destroyRef.destroyed) return;
      const url = URL.createObjectURL(csv);
      const link = document.createElement('a');
      try {
        const { from, to } = this.filters();
        link.href = url;
        link.download = `auditoria${from ? '-' + from : ''}${to ? '-a-' + to : ''}.csv`;
        document.body.appendChild(link);
        link.click();
      } finally {
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
      }
    } catch (error) {
      if (!this.destroyRef.destroyed) this.toast.error(auditError(error));
    } finally {
      if (!this.destroyRef.destroyed) this.exporting.set(false);
    }
  }

  protected formatDateTime(value: string): string {
    return dateTime.format(new Date(value)).replace(',', '');
  }

  protected valueOf(event: Event): string {
    return (event.target as HTMLInputElement | HTMLSelectElement).value;
  }

  private async loadOptions(): Promise<void> {
    try {
      const options = await this.service.filters(this.token(), this.tenantId());
      if (!this.destroyRef.destroyed) this.options.set(options);
    } catch {
      // Os filtros continuam funcionando com as opções vazias; a lista mostra o próprio erro
    }
  }
}
