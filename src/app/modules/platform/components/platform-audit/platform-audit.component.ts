import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ToastService } from '../../../../core/ui/toast.service';
import { PlatformTenant } from '../../dtos/platform-tenant.dto';
import {
  PLATFORM_ACTION_LABELS, PlatformAdmin, PlatformAuditEntry, TENANT_STATUS_LABELS, formatDateTime,
} from '../../models/platform';
import { PlatformContextService } from '../../services/platform-context.service';
import { PlatformService } from '../../services/platform.service';

const PAGE_SIZE = 50;

function isoDate(date: Date): string {
  return date.toLocaleDateString('en-CA');
}

@Component({
  selector: 'app-platform-audit',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './platform-audit.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PlatformAuditComponent implements OnInit {
  private readonly platform = inject(PlatformService);
  private readonly context = inject(PlatformContextService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly actionLabels = PLATFORM_ACTION_LABELS;
  protected readonly actions = Object.keys(PLATFORM_ACTION_LABELS);
  protected readonly formatDateTime = formatDateTime;
  protected readonly entries = signal<PlatformAuditEntry[]>([]);
  protected readonly admins = signal<PlatformAdmin[]>([]);
  protected readonly tenants = signal<PlatformTenant[]>([]);
  protected readonly next = signal<string | null>(null);
  protected readonly loading = signal(true);
  protected readonly loadingMore = signal(false);
  protected readonly loadError = signal(false);
  private request = 0;

  protected readonly filters = new FormGroup({
    from: new FormControl(isoDate(new Date(Date.now() - 30 * 86_400_000)), { nonNullable: true }),
    to: new FormControl(isoDate(new Date()), { nonNullable: true }),
    actor: new FormControl('', { nonNullable: true }),
    tenantId: new FormControl('', { nonNullable: true }),
    action: new FormControl('', { nonNullable: true }),
  });

  ngOnInit(): void {
    this.filters.valueChanges.subscribe(() => void this.load());
    void this.loadOptions();
    void this.load();
  }

  protected async load(): Promise<void> {
    const request = ++this.request;
    this.loading.set(true);
    this.loadError.set(false);
    try {
      const result = await this.platform.audit(this.context.token(), { ...this.filters.getRawValue(), limit: PAGE_SIZE });
      if (this.destroyRef.destroyed || request !== this.request) return;
      this.entries.set(result.items);
      this.next.set(result.meta.next);
    } catch {
      if (!this.destroyRef.destroyed && request === this.request) this.loadError.set(true);
    } finally {
      if (!this.destroyRef.destroyed && request === this.request) this.loading.set(false);
    }
  }

  protected async loadMore(): Promise<void> {
    const cursor = this.next();
    if (!cursor || this.loadingMore()) return;
    const request = this.request;
    this.loadingMore.set(true);
    try {
      const result = await this.platform.audit(this.context.token(), { ...this.filters.getRawValue(), limit: PAGE_SIZE, cursor });
      if (this.destroyRef.destroyed || request !== this.request) return;
      this.entries.update((current) => [...current, ...result.items]);
      this.next.set(result.meta.next);
    } catch {
      if (!this.destroyRef.destroyed) this.toast.error('Não foi possível carregar mais registros.');
    } finally {
      if (!this.destroyRef.destroyed) this.loadingMore.set(false);
    }
  }

  /** Resumo curto do evento, sem expor dados internos */
  protected detail(entry: PlatformAuditEntry): string {
    const detail = entry.detail ?? {};
    const status = (value: unknown) => TENANT_STATUS_LABELS[String(value)] ?? String(value ?? '');
    switch (entry.action) {
      case 'platform.tenant.created': return 'Teste iniciado';
      case 'platform.tenant.status_changed': return `${status(detail['from'])} → ${status(detail['to'])}`;
      case 'platform.admin_invitation.issued': return `Convite para ${String(detail['email'] ?? '')}`;
      case 'platform.admin_invitation.revoked': return 'Link invalidado';
      case 'platform.admin.added': return String(detail['name'] || detail['email'] || this.adminName(detail['user_id']));
      case 'platform.admin.status_changed':
        return `${this.adminName(detail['user_id'])} · ${detail['status'] === 'SUSPENDED' ? 'Suspenso' : 'Reativado'}`;
      case 'platform.admin.removed': return this.adminName(detail['user_id']);
      default: return '';
    }
  }

  private adminName(userId: unknown): string {
    const admin = this.admins().find((item) => item.userId === userId);
    return admin?.name || admin?.email || 'Administrador';
  }

  private async loadOptions(): Promise<void> {
    try {
      const [admins, tenants] = await Promise.all([
        this.platform.listAdmins(this.context.token()),
        this.platform.listTenants(this.context.token()),
      ]);
      if (this.destroyRef.destroyed) return;
      this.admins.set(admins.items);
      this.tenants.set([...tenants.items].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')));
    } catch {
      // Filtros de responsável e igreja ficam só com "Todos"
    }
  }
}
