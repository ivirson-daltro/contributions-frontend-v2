import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, signal, untracked } from '@angular/core';
import { TenantContextService } from '../../../../core/tenant/services/tenant-context.service';
import { ToastService } from '../../../../core/ui/toast.service';
import { roleLabel } from '../../../team/models/team';
import { AccessLevel, AccessMatrix, RoleAccessService, RoleAccessView } from '../../services/role-access.service';

const MODULE_LABELS: Record<string, { label: string; hint: string }> = {
  dashboard: { label: 'Visão geral', hint: 'Painel com os totais do mês' },
  members: { label: 'Membros', hint: 'Lista, ficha e cadastro de membros' },
  contributions: { label: 'Contribuições', hint: 'Lançamentos, relatório e contribuintes do ano' },
  expenses: { label: 'Despesas', hint: 'Lançamentos e relatório mensal' },
  closings: { label: 'Fechamento mensal', hint: 'Abertura, saldo em mãos, fechar e reabrir' },
  payables: { label: 'Contas a pagar', hint: 'Contas, vencimentos e baixas' },
  fees: { label: 'Repasses', hint: 'Cálculo de repasses sobre as entradas' },
  documents: { label: 'Atas e documentos', hint: 'Arquivos e atas da igreja' },
  ebd: { label: 'Escola Bíblica', hint: 'Classes, alunos, chamadas e anotações' },
  schedule: { label: 'Escala do mês', hint: 'Dirigentes e mensagens dos cultos e programações dos ministérios' },
  audit: { label: 'Auditoria', hint: 'Histórico de alterações' },
};

export const LEVEL_LABELS: Record<AccessLevel, string> = {
  NONE: 'Sem acesso',
  READ: 'Só ver',
  WRITE: 'Ver e alterar',
};

@Component({
  selector: 'app-role-access-page',
  templateUrl: './role-access-page.component.html',
  styleUrl: './role-access-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RoleAccessPageComponent {
  private readonly context = inject(TenantContextService);
  private readonly service = inject(RoleAccessService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private request = 0;

  protected readonly tenant = this.context.current;
  protected readonly state = signal<'loading' | 'ready' | 'error'>('loading');
  protected readonly saving = signal(false);
  protected readonly view = signal<RoleAccessView | null>(null);
  protected readonly draft = signal<AccessMatrix>({});
  protected readonly levelLabels = LEVEL_LABELS;
  protected readonly roleLabel = roleLabel;

  /** Alterações ainda não salvas */
  protected readonly dirty = computed(() => {
    const view = this.view();
    return !!view && JSON.stringify(this.draft()) !== JSON.stringify(view.access);
  });
  /** Matriz em rascunho difere do padrão do sistema? */
  protected readonly customized = computed(() => {
    const view = this.view();
    return !!view && JSON.stringify(this.draft()) !== JSON.stringify(view.defaults);
  });

  private readonly tenantEffect = effect(() => {
    const tenant = this.tenant();
    untracked(() => {
      this.request++;
      this.view.set(null);
      this.draft.set({});
      this.saving.set(false);
      if (tenant) void this.load();
    });
  });

  protected async load(): Promise<void> {
    const tenant = this.tenant();
    if (!tenant) return;
    const request = ++this.request;
    this.state.set('loading');
    try {
      const view = await this.service.get(tenant.accessToken, tenant.membership.tenantId);
      if (!this.isCurrent(request)) return;
      this.apply(view);
      this.state.set('ready');
    } catch {
      if (this.isCurrent(request)) this.state.set('error');
    }
  }

  protected moduleLabel(key: string): string {
    return MODULE_LABELS[key]?.label ?? key;
  }

  protected moduleHint(key: string): string {
    return MODULE_LABELS[key]?.hint ?? '';
  }

  protected levelsFor(hasWrite: boolean): AccessLevel[] {
    return hasWrite ? ['NONE', 'READ', 'WRITE'] : ['NONE', 'READ'];
  }

  protected level(role: string, module: string): AccessLevel {
    return this.draft()[role]?.[module] ?? 'NONE';
  }

  protected isDefault(role: string, module: string): boolean {
    return this.view()?.defaults[role]?.[module] === this.level(role, module);
  }

  protected defaultLabel(role: string, module: string): string {
    const level = this.view()?.defaults[role]?.[module];
    return level ? LEVEL_LABELS[level] : '';
  }

  protected setLevel(role: string, module: string, event: Event): void {
    const value = (event.target as HTMLSelectElement).value as AccessLevel;
    this.draft.update((current) => ({ ...current, [role]: { ...current[role], [module]: value } }));
  }

  protected restoreDefaults(): void {
    const view = this.view();
    if (view) this.draft.set(structuredClone(view.defaults));
  }

  protected discard(): void {
    const view = this.view();
    if (view) this.draft.set(structuredClone(view.access));
  }

  protected async save(): Promise<void> {
    const tenant = this.tenant();
    if (!tenant || this.saving() || !this.dirty()) return;
    const request = this.request;
    this.saving.set(true);
    try {
      const view = await this.service.save(tenant.accessToken, tenant.membership.tenantId, this.draft());
      if (!this.isCurrent(request)) return;
      this.apply(view);
      this.toast.success('Acesso dos perfis atualizado. Vale a partir da próxima ação de cada usuário.');
    } catch (error) {
      if (!this.isCurrent(request)) return;
      const detail = error instanceof HttpErrorResponse && error.status === 403
        ? 'Só o administrador da igreja pode alterar o acesso dos perfis.'
        : 'Não foi possível salvar o acesso dos perfis. Tente novamente.';
      this.toast.error(detail);
    } finally {
      if (this.isCurrent(request)) this.saving.set(false);
    }
  }

  private apply(view: RoleAccessView): void {
    this.view.set(view);
    this.draft.set(structuredClone(view.access));
  }

  private isCurrent(request: number): boolean {
    return !this.destroyRef.destroyed && request === this.request;
  }
}
