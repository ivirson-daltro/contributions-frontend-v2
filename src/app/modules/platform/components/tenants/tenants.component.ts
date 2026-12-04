import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ToastService } from '../../../../core/ui/toast.service';
import { DataPaginationComponent } from '../../../../shared/components/data-pagination/data-pagination.component';
import { PlatformTenant } from '../../dtos/platform-tenant.dto';
import { TENANT_STATUS_LABELS, formatDate, formatStorage } from '../../models/platform';
import { PlatformContextService } from '../../services/platform-context.service';
import { PlatformService } from '../../services/platform.service';

const PAGE_SIZE = 10;

@Component({
  selector: 'app-platform-tenants',
  imports: [ReactiveFormsModule, RouterLink, DataPaginationComponent],
  templateUrl: './tenants.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TenantsComponent implements OnInit {
  private readonly platform = inject(PlatformService);
  private readonly context = inject(PlatformContextService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly statusLabels = TENANT_STATUS_LABELS;
  protected readonly statuses = Object.keys(TENANT_STATUS_LABELS);
  protected readonly formatStorage = formatStorage;
  protected readonly formatDate = formatDate;
  protected readonly tenants = signal<PlatformTenant[]>([]);
  protected readonly loading = signal(true);
  protected readonly loadError = signal(false);
  protected readonly page = signal(1);
  protected readonly search = new FormControl('', { nonNullable: true });
  protected readonly status = new FormControl('ALL', { nonNullable: true });
  private readonly filters = signal({ search: '', status: 'ALL' });

  protected readonly kpis = computed(() => {
    const items = this.tenants();
    const count = (...statuses: string[]) => items.filter((tenant) => statuses.includes(tenant.status)).length;
    return {
      total: items.length,
      active: count('ACTIVE'),
      trial: count('TRIAL'),
      attention: count('SUSPENDED', 'PAST_DUE'),
    };
  });

  protected readonly filtered = computed(() => {
    const { search, status } = this.filters();
    const term = search.trim().toLocaleLowerCase('pt-BR');
    return this.tenants().filter((tenant) =>
      (status === 'ALL' || tenant.status === status || (status === 'CANCEL_REQUESTED' && !!tenant.cancelRequest)) &&
      (!term || tenant.name.toLocaleLowerCase('pt-BR').includes(term) || tenant.slug.includes(term)));
  });

  protected readonly pageCount = computed(() => Math.max(1, Math.ceil(this.filtered().length / PAGE_SIZE)));
  protected readonly pageItems = computed(() => {
    const start = (this.page() - 1) * PAGE_SIZE;
    return this.filtered().slice(start, start + PAGE_SIZE);
  });
  protected readonly rangeText = computed(() => {
    const total = this.filtered().length;
    if (!total) return '0 igrejas';
    const start = (this.page() - 1) * PAGE_SIZE + 1;
    return `${start}-${Math.min(start + PAGE_SIZE - 1, total)} de ${total} ${total === 1 ? 'igreja' : 'igrejas'}`;
  });

  ngOnInit(): void {
    this.search.valueChanges.subscribe((search) => this.applyFilters({ search }));
    this.status.valueChanges.subscribe((status) => this.applyFilters({ status }));
    void this.load();
  }

  protected async load(): Promise<void> {
    this.loading.set(true);
    this.loadError.set(false);
    try {
      const { items } = await this.platform.listTenants(this.context.token());
      if (!this.destroyRef.destroyed) this.tenants.set(items);
    } catch {
      if (!this.destroyRef.destroyed) this.loadError.set(true);
    } finally {
      if (!this.destroyRef.destroyed) this.loading.set(false);
    }
  }

  protected open(tenant: PlatformTenant): void {
    void this.router.navigate(['/platform/tenants', tenant.id]);
  }

  protected exportCsv(): void {
    const rows = this.filtered();
    if (!rows.length) {
      this.toast.warning('Nenhuma igreja para exportar com os filtros atuais.');
      return;
    }
    const header = ['Igreja', 'Identificador', 'Status', 'Usuários ativos', 'Membros', 'Anexos (bytes)', 'Administrador', 'Criada em',
      'Cancelamento solicitado em', 'Motivo do cancelamento'];
    const lines = rows.map((tenant) => [
      tenant.name, tenant.slug, this.statusLabels[tenant.status] ?? tenant.status, tenant.metrics.activeUsers,
      tenant.metrics.activeMembers, tenant.metrics.storageBytes, this.adminLabel(tenant), formatDate(tenant.createdAt),
      tenant.cancelRequest ? formatDate(tenant.cancelRequest.requestedAt) : '', tenant.cancelRequest?.reason ?? '',
    ]);
    const csv = [header, ...lines]
      .map((line) => line.map((value) => `"${String(value).replace(/"/g, '""')}"`).join(';'))
      .join('\r\n');
    const url = URL.createObjectURL(new Blob([`﻿${csv}`], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `igrejas-${new Date().toLocaleDateString('en-CA')}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  protected adminLabel(tenant: PlatformTenant): string {
    if (tenant.hasActiveTenantAdmin) return 'Ativo';
    return tenant.pendingInvitation || tenant.pendingAdminInvitationExpiresAt ? 'Convite pendente' : 'Sem admin';
  }

  private applyFilters(change: Partial<{ search: string; status: string }>): void {
    this.filters.update((current) => ({ ...current, ...change }));
    this.page.set(1);
  }
}
