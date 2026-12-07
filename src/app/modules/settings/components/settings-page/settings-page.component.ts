import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { TenantContextService } from '../../../../core/tenant/services/tenant-context.service';
import { ToastService } from '../../../../core/ui/toast.service';
import { CancelRequest, CatalogItem, CatalogKind, CatalogPayload, ChurchSettings, FeeRule, LogoTheme, Preferences, SettingsService } from '../../services/settings.service';
import { cnpjDigits, formatCnpj } from '../../../../shared/utils/cnpj-mask';
import { BRAZIL_STATES } from '../../../../shared/utils/brazil-states';
import { formatPhoneInput } from '../../../../shared/utils/phone-mask';
import { formatZipCode } from '../../../../shared/utils/zip-mask';
import { TenantDashboardService } from '../../../dashboard/services/tenant-dashboard.service';
import { RegularService, RegularServicePayload, WEEKDAY_LABELS } from '../../../schedule/models/schedule';
import { ScheduleService } from '../../../schedule/services/schedule.service';
import { GridActionComponent } from '../../../../shared/components/grid-action/grid-action.component';

type Tab = 'church' | 'preferences' | 'catalogs' | 'fees' | 'services';
const TABS: Tab[] = ['church', 'preferences', 'catalogs', 'fees', 'services'];

@Component({
  selector: 'app-settings-page',
  imports: [FormsModule, GridActionComponent, RouterLink],
  templateUrl: './settings-page.component.html',
  styleUrl: './settings-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SettingsPageComponent {
  private readonly context = inject(TenantContextService);
  private readonly service = inject(SettingsService);
  private readonly dashboardService = inject(TenantDashboardService);
  private readonly scheduleService = inject(ScheduleService);
  private readonly route = inject(ActivatedRoute);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  constructor() {
    this.destroyRef.onDestroy(() => this.clearLogoPreview());
  }
  private request = 0;
  private dashboardCardRequest = 0;
  protected readonly tenant = this.context.current;
  protected readonly tab = signal<Tab>(initialTab(this.route.snapshot.queryParamMap.get('tab')));
  protected readonly weekdays = WEEKDAY_LABELS.map((label, value) => ({ value, label }));
  /** Cultos regulares: dia da semana e horário; a escala do mês gera as datas a partir deles */
  protected regularServices: RegularServicePayload[] = [];
  protected readonly formatCnpj = formatCnpj;
  protected readonly formatPhone = formatPhoneInput;
  protected readonly formatZipCode = formatZipCode;
  protected readonly states = BRAZIL_STATES;
  protected readonly zipLoading = signal(false);
  protected readonly zipError = signal('');
  private zipLookupRequest = 0;
  /** Começa carregando: o formulário não aparece vazio antes dos dados (o que fosse digitado seria sobrescrito) */
  protected readonly loading = signal(true);
  protected readonly failed = signal(false);
  protected readonly saving = signal(false);
  protected readonly dashboardCardState = signal<'loading' | 'ready' | 'error'>('loading');
  protected readonly dashboardCardSelection = signal('');
  protected readonly savedDashboardCard = signal('');
  protected readonly exporting = signal(false);
  protected readonly exportIncludeMembers = signal(true);
  protected readonly cancellationFormOpen = signal(false);
  protected readonly cancellationReason = signal('');
  /** Pedido de cancelamento registrado no cadastro da igreja (visto pela plataforma na grade de igrejas). */
  protected readonly cancelRequest = signal<CancelRequest | null>(null);
  protected readonly cancellationReasonValid = computed(() => {
    const reason = this.cancellationReason().trim();
    return reason.length >= 5 && reason.length <= 500;
  });
  protected readonly lightLogoPreview = signal<string | null>(null);
  protected readonly darkLogoPreview = signal<string | null>(null);
  protected readonly logoStates = signal<Record<LogoTheme, 'loading' | 'missing' | 'ready' | 'error'>>({
    LIGHT: 'loading', DARK: 'loading',
  });
  private readonly logoRequests: Record<LogoTheme, number> = { LIGHT: 0, DARK: 0 };
  protected readonly catalogKind = signal<CatalogKind>('member-types');
  protected readonly catalogs = signal<Record<CatalogKind, CatalogItem[]>>({
    'member-types': [], 'contribution-types': [], 'receipt-methods': [], 'payment-methods': [], 'expense-categories': [], ministries: [],
  });
  protected readonly showInactive = signal(false);
  protected readonly editing = signal<CatalogItem | null>(null);
  protected readonly catalogFormOpen = signal(false);
  protected catalogDraft: CatalogPayload = { description: '', active: true };
  protected church: ChurchSettings = { name: '', document: null, timezone: '' };
  protected preferences: Preferences = {
    weekStartsOn: 0, allowFutureDates: false, payableWindowDays: 0, payableAlertDays: 0,
    attachmentMaxMb: 1, attachmentMaxFiles: 1, cascadeReopen: false,
  };
  protected fees: FeeRule[] = [];
  protected readonly kinds: { value: CatalogKind; label: string }[] = [
    { value: 'member-types', label: 'Tipos de membro' },
    { value: 'contribution-types', label: 'Tipos de contribuição' },
    { value: 'receipt-methods', label: 'Meios de recebimento (contribuições)' },
    { value: 'payment-methods', label: 'Meios de pagamento (despesas)' },
    { value: 'expense-categories', label: 'Categorias de despesa' },
    { value: 'ministries', label: 'Ministérios (escala do mês)' },
  ];
  protected readonly categories = [
    { value: 'TITHE', label: 'Dízimo' }, { value: 'OFFERING', label: 'Oferta' },
    { value: 'CONSTRUCTION_OFFERING', label: 'Oferta de construção' },
    { value: 'MISSIONS', label: 'Missões' }, { value: 'INCOME', label: 'Rendimento' },
    { value: 'OTHER', label: 'Outro' },
  ];
  protected readonly paymentKinds = [
    { value: 'CASH', label: 'Espécie' }, { value: 'PIX', label: 'Pix' },
    { value: 'CARD', label: 'Cartão' }, { value: 'TRANSFER', label: 'Transferência' },
    { value: 'CHECK', label: 'Cheque' }, { value: 'OTHER', label: 'Outro' },
  ];

  private readonly tenantEffect = effect(() => {
    const tenant = this.tenant();
    untracked(() => {
      this.request++;
      this.dashboardCardRequest++;
      this.failed.set(false);
      this.saving.set(false);
      this.dashboardCardState.set('loading');
      this.dashboardCardSelection.set('');
      this.savedDashboardCard.set('');
      this.catalogFormOpen.set(false);
      this.cancellationFormOpen.set(false);
      this.cancellationReason.set('');
      this.cancelRequest.set(null);
      this.church = { name: '', document: null, timezone: '' };
      this.fees = [];
      this.catalogs.set({ 'member-types': [], 'contribution-types': [], 'receipt-methods': [], 'payment-methods': [], 'expense-categories': [], ministries: [] });
      this.regularServices = [];
      this.clearLogoPreview();
      if (tenant) {
        void this.load();
        void this.loadLogo();
        void this.loadDashboardCard();
      }
    });
  });

  private lightLogoObjectUrl: string | null = null;
  private darkLogoObjectUrl: string | null = null;

  protected async load(): Promise<void> {
    const tenant = this.tenant();
    if (!tenant) return;
    const request = ++this.request;
    this.loading.set(true);
    this.failed.set(false);
    try {
      const [church, preferences, fees, regularServices, ...catalogs] = await Promise.all([
        this.service.getChurch(tenant.accessToken, tenant.membership.tenantId),
        this.service.getPreferences(tenant.accessToken, tenant.membership.tenantId),
        this.service.getFees(tenant.accessToken, tenant.membership.tenantId),
        this.scheduleService.listRegularServices(tenant.accessToken, tenant.membership.tenantId),
        ...this.kinds.map(({ value }) => this.service.listCatalog(tenant.accessToken, tenant.membership.tenantId, value)),
      ]);
      if (!this.isCurrent(tenant, request)) return;
      this.church = this.forForm(church);
      this.cancelRequest.set(church.cancelRequest ?? null);
      this.preferences = preferences;
      this.fees = fees;
      this.regularServices = regularServices.map(toPayload);
      this.catalogs.set(Object.fromEntries(this.kinds.map(({ value }, index) => [value, catalogs[index]])) as Record<CatalogKind, CatalogItem[]>);
    } catch {
      if (this.isCurrent(tenant, request)) this.failed.set(true);
    } finally {
      if (this.isCurrent(tenant, request)) this.loading.set(false);
    }
  }

  protected async saveChurch(): Promise<void> {
    await this.perform('Dados da igreja atualizados.', async (token, tenantId, current) => {
      const text = (value: string | null | undefined) => value?.trim() || null;
      const digits = (value: string | null | undefined) => value?.replace(/\D/g, '') || null;
      const church = this.church;
      const result = await this.service.saveChurch(token, tenantId, {
        name: church.name, document: cnpjDigits(church.document),
        zipCode: digits(church.zipCode), street: text(church.street), number: text(church.number),
        complement: text(church.complement), neighborhood: text(church.neighborhood), city: text(church.city),
        state: text(church.state), pastorName: text(church.pastorName), phone: digits(church.phone), email: text(church.email),
      });
      if (current()) this.church = this.forForm(result);
    });
  }

  /** CEP com máscara; com 8 dígitos preenche logradouro, bairro, cidade e UF */
  protected async onZipCodeChange(value: string): Promise<void> {
    const zipCode = formatZipCode(value);
    this.church.zipCode = zipCode;
    const request = ++this.zipLookupRequest;
    const digits = zipCode.replace(/\D/g, '');
    this.zipError.set('');
    if (digits.length !== 8) {
      this.zipLoading.set(false);
      return;
    }
    this.zipLoading.set(true);
    try {
      const address = await this.service.lookupZipCode(digits);
      if (request !== this.zipLookupRequest) return;
      if (!address) {
        this.zipError.set('CEP não encontrado.');
        return;
      }
      this.church = { ...this.church, ...address };
    } catch {
      if (request === this.zipLookupRequest) this.zipError.set('Não foi possível consultar o CEP.');
    } finally {
      if (request === this.zipLookupRequest) this.zipLoading.set(false);
    }
  }

  /** Valores gravados só com números aparecem com máscara no formulário */
  private forForm(church: ChurchSettings): ChurchSettings {
    return {
      ...church, document: formatCnpj(church.document),
      zipCode: formatZipCode(church.zipCode), phone: formatPhoneInput(church.phone),
    };
  }

  protected async requestCancellation(): Promise<void> {
    if (!this.cancellationReasonValid()) return;
    const reason = this.cancellationReason().trim();
    await this.perform('Pedido de cancelamento registrado.', async (token, tenantId, current) => {
      const result = await this.service.requestCancellation(token, tenantId, reason);
      if (!current()) return;
      this.cancelRequest.set(result.cancelRequest ?? null);
      this.cancellationFormOpen.set(false);
      this.cancellationReason.set('');
    });
  }

  protected async withdrawCancellation(): Promise<void> {
    await this.perform('Pedido de cancelamento retirado.', async (token, tenantId, current) => {
      const result = await this.service.withdrawCancellation(token, tenantId);
      if (current()) this.cancelRequest.set(result.cancelRequest ?? null);
    });
  }

  protected formatDateTime(value: string): string {
    return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(value));
  }

  protected async savePreferences(): Promise<void> {
    await this.perform('Preferências atualizadas.', async (token, tenantId, current) => {
      const result = await this.service.savePreferences(token, tenantId, this.preferences);
      if (current()) this.preferences = result;
    });
  }

  protected async loadDashboardCard(): Promise<void> {
    const tenant = this.tenant();
    if (!tenant) return;
    const request = ++this.dashboardCardRequest;
    this.dashboardCardState.set('loading');
    try {
      const { customCard } = await this.dashboardService.getSummary(tenant.accessToken, tenant.membership.tenantId);
      if (this.destroyRef.destroyed || this.tenant() !== tenant || request !== this.dashboardCardRequest) return;
      const selection = customCard.contributionTypeId ?? '';
      this.savedDashboardCard.set(selection);
      this.dashboardCardSelection.set(selection);
      this.dashboardCardState.set('ready');
    } catch {
      if (!this.destroyRef.destroyed && this.tenant() === tenant && request === this.dashboardCardRequest) {
        this.dashboardCardState.set('error');
      }
    }
  }

  protected async saveDashboardCard(): Promise<void> {
    const selection = this.dashboardCardSelection();
    await this.perform('Indicador atualizado para toda a igreja.', async (token, tenantId, current) => {
      await this.dashboardService.updateCard(token, tenantId, selection || null);
      if (current()) this.savedDashboardCard.set(selection);
    });
  }

  protected async exportData(): Promise<void> {
    const tenant = this.tenant();
    if (!tenant || this.exporting()) return;
    this.exporting.set(true);
    const current = () => !this.destroyRef.destroyed && this.tenant() === tenant;
    try {
      const file = await this.service.exportData(tenant.accessToken, tenant.membership.tenantId, this.exportIncludeMembers());
      if (!current()) return;
      const url = URL.createObjectURL(file);
      const link = document.createElement('a');
      try {
        link.href = url;
        link.download = `exportacao-${new Date().toISOString().slice(0, 10)}.xlsx`;
        document.body.appendChild(link);
        link.click();
      } finally {
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
      }
      this.toast.success('Exportação gerada.');
    } catch {
      if (current()) this.toast.error('Não foi possível gerar a exportação. Tente novamente.');
    } finally {
      if (current()) this.exporting.set(false);
    }
  }

  protected async uploadLogo(event: Event, theme: LogoTheme): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 2_097_152 || !file.size) {
      this.toast.error('Selecione uma imagem PNG, JPEG ou WebP de até 2 MB.');
      return;
    }
    await this.perform('Logo atualizada.', async (token, tenantId, current) => {
      await this.service.uploadLogo(token, tenantId, file, theme);
      if (current()) {
        this.context.invalidateLogo(tenantId, theme);
        this.context.cacheLogo(tenantId, theme, file);
        this.logoRequests[theme]++;
        if (typeof URL.createObjectURL === 'function') this.setLogoPreview(URL.createObjectURL(file), theme);
        this.logoStates.update((states) => ({ ...states, [theme]: 'ready' }));
        this.context.logoVersion.update((version) => version + 1);
      }
    });
  }

  protected changeCatalog(kind: CatalogKind): void {
    this.catalogKind.set(kind);
    this.catalogFormOpen.set(false);
  }

  protected editCatalog(item?: CatalogItem): void {
    this.editing.set(item ?? null);
    const kind = this.catalogKind();
    this.catalogDraft = kind === 'contribution-types'
      ? { description: item?.description ?? '', active: item?.active ?? true, category: item?.category ?? 'TITHE',
          requiresMember: item?.requiresMember ?? true, countsForFees: item?.countsForFees ?? false,
          countsAsContributor: item?.countsAsContributor ?? false }
      : kind === 'payment-methods' || kind === 'receipt-methods'
        ? { description: item?.description ?? '', active: item?.active ?? true, kind: item?.kind ?? 'CASH' }
        : { description: item?.description ?? '', active: item?.active ?? true };
    this.catalogFormOpen.set(true);
  }

  protected async saveCatalog(): Promise<void> {
    const item = this.editing();
    const kind = this.catalogKind();
    const draft = { ...this.catalogDraft, description: this.catalogDraft.description.trim() };
    if (!draft.description) {
      this.toast.error('Informe a descrição do item.');
      return;
    }
    const changed = item && item.usageCount > 0 &&
      (['category', 'kind', 'requiresMember', 'countsForFees', 'countsAsContributor'] as const)
        .some((key) => draft[key] !== undefined && draft[key] !== item[key]);
    if (changed && !window.confirm('Esta classificação já foi utilizada e pode alterar cálculos históricos. Confirmar?')) return;
    await this.perform('Catálogo atualizado.', async (token, tenantId, current) => {
      const result = item
        ? await this.service.updateCatalog(token, tenantId, kind, item.id, draft, !!changed)
        : await this.service.createCatalog(token, tenantId, kind, draft);
      if (!current()) return;
      this.catalogs.update((all) => ({ ...all, [kind]: item
        ? all[kind].map((current) => current.id === item.id ? result : current)
        : [...all[kind], result] }));
      this.catalogFormOpen.set(false);
    });
  }

  protected async deleteCatalog(item: CatalogItem): Promise<void> {
    if (!window.confirm(`Excluir "${item.description}"?`)) return;
    const kind = this.catalogKind();
    await this.perform('Item excluído.', async (token, tenantId, current) => {
      await this.service.deleteCatalog(token, tenantId, kind, item.id);
      if (current()) {
        this.catalogs.update((all) => ({ ...all, [kind]: all[kind].filter((current) => current.id !== item.id) }));
      }
    });
  }

  protected hasLegacyFee(): boolean {
    return this.fees.some((rule) => rule.rounding === 'LEGACY_CENTS_09');
  }

  protected addFee(): void {
    this.fees = [...this.fees, { name: '', percent: '0', rounding: 'HALF_UP_2', active: true, sortOrder: this.fees.length }];
  }

  protected removeFee(index: number): void {
    if (window.confirm('Remover esta regra de taxa? A alteração será aplicada ao salvar.')) {
      this.fees = this.fees.filter((_, position) => position !== index);
    }
  }

  protected async saveFees(): Promise<void> {
    const rules = this.fees.map((rule) => ({ ...rule, name: rule.name.trim(), percent: String(rule.percent) }));
    if (rules.some((rule) => !rule.name || !/^\d{1,3}(\.\d{1,2})?$/.test(rule.percent)) ||
        new Set(rules.map((rule) => rule.name)).size !== rules.length) {
      this.toast.error('Confira os nomes e percentuais das regras.');
      return;
    }
    await this.perform('Regras de taxas atualizadas.', async (token, tenantId, current) => {
      const result = await this.service.saveFees(token, tenantId, rules);
      if (current()) this.fees = result;
    });
  }

  protected addRegularService(): void {
    const last = this.regularServices.at(-1);
    this.regularServices = [...this.regularServices, { name: '', weekday: last?.weekday ?? 0, startsAt: '19:00', active: true, hasMessage: true, inSchedule: true }];
  }

  protected removeRegularService(index: number): void {
    if (window.confirm('Remover este culto? As escalas já gravadas mantêm os nomes; a alteração será aplicada ao salvar.')) {
      this.regularServices = this.regularServices.filter((_, position) => position !== index);
    }
  }

  protected moveRegularService(index: number, delta: number): void {
    const target = index + delta;
    if (target < 0 || target >= this.regularServices.length) return;
    const list = [...this.regularServices];
    [list[index], list[target]] = [list[target], list[index]];
    this.regularServices = list;
  }

  protected async saveRegularServices(): Promise<void> {
    const services = this.regularServices.map((service) => ({ ...service, name: service.name.trim(), weekday: Number(service.weekday) }));
    if (services.some((service) => !service.name || !/^\d{2}:\d{2}$/.test(service.startsAt))) {
      this.toast.error('Informe o nome e o horário de todos os cultos.');
      return;
    }
    const slots = services.map((service) => `${service.weekday}-${service.startsAt}`);
    if (new Set(slots).size !== slots.length) {
      this.toast.error('Há dois cultos no mesmo dia e horário.');
      return;
    }
    await this.perform('Cultos regulares atualizados.', async (token, tenantId, current) => {
      const result = await this.scheduleService.replaceRegularServices(token, tenantId, services);
      if (current()) this.regularServices = result.map(toPayload);
    });
  }

  private isCurrent(tenant: NonNullable<ReturnType<typeof this.tenant>>, request: number): boolean {
    return !this.destroyRef.destroyed && this.tenant() === tenant && this.request === request;
  }

  protected async loadLogo(): Promise<void> {
    const tenant = this.tenant();
    if (!tenant) return;
    await Promise.all((['LIGHT', 'DARK'] as const).map(async (theme) => {
      const request = ++this.logoRequests[theme];
      this.logoStates.update((states) => ({ ...states, [theme]: 'loading' }));
      const cached = this.context.getCachedLogo(tenant.membership.tenantId, theme);
      if (cached) {
        if (typeof URL.createObjectURL === 'function') {
          this.setLogoPreview(URL.createObjectURL(cached), theme);
        }
        this.logoStates.update((states) => ({ ...states, [theme]: 'ready' }));
        return;
      }
      try {
        const logo = await this.service.getLogo(tenant.accessToken, tenant.membership.tenantId, theme, false);
        if (this.destroyRef.destroyed || this.tenant() !== tenant || request !== this.logoRequests[theme]) return;
        if (typeof URL.createObjectURL === 'function') {
          this.setLogoPreview(URL.createObjectURL(logo), theme);
        }
        this.logoStates.update((states) => ({ ...states, [theme]: 'ready' }));
      } catch (error) {
        if (this.destroyRef.destroyed || this.tenant() !== tenant || request !== this.logoRequests[theme]) return;
        const missing = error instanceof HttpErrorResponse && error.status === 404;
        this.logoStates.update((states) => ({ ...states, [theme]: missing ? 'missing' : 'error' }));
        if (!missing) this.toast.error(`Não foi possível carregar a logo do modo ${theme === 'LIGHT' ? 'claro' : 'escuro'}.`);
      }
    }));
  }

  private setLogoPreview(url: string, theme: LogoTheme): void {
    if (theme === 'LIGHT') {
      if (this.lightLogoObjectUrl && typeof URL.revokeObjectURL === 'function') URL.revokeObjectURL(this.lightLogoObjectUrl);
      this.lightLogoObjectUrl = url;
      this.lightLogoPreview.set(url);
    } else {
      if (this.darkLogoObjectUrl && typeof URL.revokeObjectURL === 'function') URL.revokeObjectURL(this.darkLogoObjectUrl);
      this.darkLogoObjectUrl = url;
      this.darkLogoPreview.set(url);
    }
  }

  private clearLogoPreview(): void {
    this.logoRequests.LIGHT++;
    this.logoRequests.DARK++;
    if (this.lightLogoObjectUrl && typeof URL.revokeObjectURL === 'function') URL.revokeObjectURL(this.lightLogoObjectUrl);
    if (this.darkLogoObjectUrl && typeof URL.revokeObjectURL === 'function') URL.revokeObjectURL(this.darkLogoObjectUrl);
    this.lightLogoObjectUrl = null;
    this.darkLogoObjectUrl = null;
    this.lightLogoPreview.set(null);
    this.darkLogoPreview.set(null);
    this.logoStates.set({ LIGHT: 'loading', DARK: 'loading' });
  }

  private async perform(message: string, action: (token: string, tenantId: string, current: () => boolean) => Promise<void>): Promise<void> {
    const tenant = this.tenant();
    if (!tenant || this.saving()) return;
    this.saving.set(true);
    try {
      await action(tenant.accessToken, tenant.membership.tenantId, () => !this.destroyRef.destroyed && this.tenant() === tenant);
      if (!this.destroyRef.destroyed && this.tenant() === tenant) this.toast.success(message);
    } catch (error) {
      if (!this.destroyRef.destroyed && this.tenant() === tenant) {
        const detail = error instanceof HttpErrorResponse && typeof error.error?.detail === 'string'
          ? error.error.detail : 'Não foi possível salvar. Tente novamente.';
        this.toast.error(detail);
      }
    } finally {
      if (!this.destroyRef.destroyed && this.tenant() === tenant) this.saving.set(false);
    }
  }
}

function initialTab(value: string | null): Tab {
  return TABS.includes(value as Tab) ? (value as Tab) : 'church';
}

function toPayload(service: RegularService): RegularServicePayload {
  return {
    id: service.id, name: service.name, weekday: service.weekday, startsAt: service.startsAt.slice(0, 5), active: service.active,
    hasMessage: service.hasMessage, inSchedule: service.inSchedule,
  };
}
