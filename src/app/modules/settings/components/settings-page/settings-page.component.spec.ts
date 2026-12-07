import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { TenantContextService } from '../../../../core/tenant/services/tenant-context.service';
import { ToastService } from '../../../../core/ui/toast.service';
import { SettingsService } from '../../services/settings.service';
import { SettingsPageComponent } from './settings-page.component';
import { TenantDashboardService } from '../../../dashboard/services/tenant-dashboard.service';
import { ScheduleService } from '../../../schedule/services/schedule.service';

describe('SettingsPageComponent', () => {
  const church = { name: 'Igreja Central', document: null, timezone: 'America/Sao_Paulo' };
  const preferences = {
    weekStartsOn: 0,
    allowFutureDates: false,
    payableWindowDays: 7,
    payableAlertDays: 3,
    attachmentMaxMb: 5,
    attachmentMaxFiles: 3,
    cascadeReopen: false,
  };
  const service = {
    getChurch: vi.fn(),
    getPreferences: vi.fn(),
    getFees: vi.fn(),
    getLogo: vi.fn(),
    listCatalog: vi.fn(),
    saveChurch: vi.fn(),
    savePreferences: vi.fn(),
    uploadLogo: vi.fn(),
    updateCatalog: vi.fn(),
    createCatalog: vi.fn(),
    deleteCatalog: vi.fn(),
    saveFees: vi.fn(),
    requestCancellation: vi.fn(),
    withdrawCancellation: vi.fn(),
    lookupZipCode: vi.fn(),
  };
  const toast = { success: vi.fn(), error: vi.fn() };
  const dashboard = { getSummary: vi.fn(), updateCard: vi.fn() };
  const schedule = { listRegularServices: vi.fn(), replaceRegularServices: vi.fn() };
  let fixture: ComponentFixture<SettingsPageComponent>;
  let element: HTMLElement;

  function click(text: string): void {
    const button = [...element.querySelectorAll('button')].find(
      (item) =>
        item.textContent?.trim() === text ||
        item.getAttribute('aria-label')?.startsWith(text + ' '),
    );
    expect(button).toBeDefined();
    button!.click();
    fixture.detectChanges();
  }

  beforeEach(async () => {
    vi.clearAllMocks();
    service.getChurch.mockReset().mockResolvedValue(church);
    service.getPreferences.mockReset().mockResolvedValue(structuredClone(preferences));
    service.getFees.mockReset().mockResolvedValue([]);
    service.getLogo.mockReset().mockRejectedValue(new HttpErrorResponse({ status: 404 }));
    service.listCatalog.mockReset().mockResolvedValue([]);
    service.saveChurch.mockReset().mockResolvedValue(church);
    service.uploadLogo.mockReset().mockResolvedValue(undefined);
    service.requestCancellation.mockReset();
    schedule.listRegularServices.mockReset().mockResolvedValue([
      { id: 's1', name: 'Culto de doutrina', weekday: 3, startsAt: '19:30', active: true, hasMessage: true, inSchedule: true, sortOrder: 0 },
    ]);
    schedule.replaceRegularServices.mockReset().mockImplementation((_token, _tenant, services) =>
      Promise.resolve(services.map((item: object, index: number) => ({ id: `n${index}`, sortOrder: index, ...item }))),
    );
    dashboard.getSummary
      .mockReset()
      .mockResolvedValue({ customCard: { contributionTypeId: null } });
    dashboard.updateCard.mockReset().mockResolvedValue(undefined);
    TestBed.configureTestingModule({
      imports: [SettingsPageComponent],
      providers: [
        provideRouter([]),
        { provide: SettingsService, useValue: service },
        { provide: TenantDashboardService, useValue: dashboard },
        { provide: ScheduleService, useValue: schedule },
        { provide: ToastService, useValue: toast },
      ],
    });
    TestBed.inject(TenantContextService).current.set({
      accessToken: 'token',
      userId: 'user',
      canSwitchChurch: false,
      membership: {
        tenantId: 'tenant',
        slug: 'igreja',
        name: 'Igreja',
        status: 'ACTIVE',
        roles: ['TENANT_ADMIN'],
      },
    });
    fixture = TestBed.createComponent(SettingsPageComponent);
    element = fixture.nativeElement;
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(element.querySelector('[name="name"]')).not.toBeNull();
    });
  });

  it('loads settings and submits church data with tenant context', async () => {
    expect(service.listCatalog).toHaveBeenCalledTimes(6);
    expect(service.listCatalog.mock.calls.map((call) => call[2])).toEqual([
      'member-types',
      'contribution-types',
      'receipt-methods',
      'payment-methods',
      'expense-categories',
      'ministries',
    ]);
    expect(element.querySelector<HTMLInputElement>('[name="name"]')?.value).toBe(church.name);
    expect(element.querySelector('[name="timezone"]')).toBeNull();
    element
      .querySelector('form')!
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await fixture.whenStable();
    expect(service.saveChurch).toHaveBeenCalledWith('token', 'tenant', {
      name: church.name,
      document: church.document,
      zipCode: null,
      street: null,
      number: null,
      complement: null,
      neighborhood: null,
      city: null,
      state: null,
      pastorName: null,
      phone: null,
      email: null,
    });
    expect(toast.success).toHaveBeenCalled();
  });

  async function type(name: string, value: string): Promise<void> {
    const input = element.querySelector<HTMLInputElement | HTMLSelectElement>(`[name="${name}"]`)!;
    if (input instanceof HTMLSelectElement)
      input.selectedIndex = [...input.options].findIndex((option) => option.text.trim() === value);
    else input.value = value;
    input.dispatchEvent(new Event(input instanceof HTMLSelectElement ? 'change' : 'input'));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }
  const field = (name: string) => element.querySelector<HTMLInputElement>(`[name="${name}"]`)!;
  const submitButton = () =>
    [...element.querySelectorAll<HTMLButtonElement>('button[type="submit"]')].find((button) =>
      button.textContent?.includes('Salvar dados'),
    )!;

  it('edits the document header: address in parts, pastor, phone and e-mail (CEP and phone saved as digits)', async () => {
    expect(element.textContent).toContain('Informações gerais');
    await type('zipCode', '4281128');
    expect(field('zipCode').value).toBe('42811-28');
    expect(service.lookupZipCode).not.toHaveBeenCalled();
    await type('street', ' Rua Marechal Floriano ');
    await type('neighborhood', 'Parafuso');
    await type('city', 'Camaçari');
    await type('state', 'BA');
    await type('pastorName', 'Pr. Fulano');
    await type('phone', '71981215544');
    expect(field('phone').value).toBe('(71) 9 8121-5544');
    await type('email', 'sem-arroba');
    expect(submitButton().disabled).toBe(true);
    await type('email', 'igreja@example.test');
    expect(submitButton().disabled).toBe(true); // CEP incompleto
    service.lookupZipCode.mockResolvedValue(null);
    await type('zipCode', '42811280');
    await vi.waitFor(() => expect(element.textContent).toContain('CEP não encontrado.'));
    expect(submitButton().disabled).toBe(false);
    element
      .querySelector('form')!
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await fixture.whenStable();
    expect(service.saveChurch).toHaveBeenCalledWith('token', 'tenant', {
      name: church.name,
      document: church.document,
      zipCode: '42811280',
      street: 'Rua Marechal Floriano',
      number: null,
      complement: null,
      neighborhood: 'Parafuso',
      city: 'Camaçari',
      state: 'BA',
      pastorName: 'Pr. Fulano',
      phone: '71981215544',
      email: 'igreja@example.test',
    });
  });

  it('fills street, neighborhood, city and state from the CEP and shows saved digits with masks', async () => {
    service.lookupZipCode.mockResolvedValue({
      street: 'Rua Marechal Floriano',
      neighborhood: 'Parafuso',
      city: 'Camaçari',
      state: 'BA',
    });
    await type('zipCode', '42811280');
    expect(service.lookupZipCode).toHaveBeenCalledWith('42811280');
    await vi.waitFor(() => expect(field('street').value).toBe('Rua Marechal Floriano'));
    fixture.detectChanges();
    await fixture.whenStable();
    expect(field('neighborhood').value).toBe('Parafuso');
    expect(field('city').value).toBe('Camaçari');
    expect(
      element
        .querySelector<HTMLSelectElement>('[name="state"]')!
        .selectedOptions[0].textContent?.trim(),
    ).toBe('BA');

    service.getChurch.mockResolvedValue({
      ...church,
      document: '34326413000182',
      zipCode: '42811280',
      phone: '7133334444',
    });
    await fixture.componentInstance['load']();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(field('document').value).toBe('34.326.413/0001-82');
    expect(field('zipCode').value).toBe('42811-280');
    expect(field('phone').value).toBe('(71) 3333-4444');
  });

  it('explains what the export contains according to the members option', async () => {
    const note = () => element.querySelector('.export-note')!.textContent!.replace(/\s+/g, ' ');
    const checkbox = element.querySelector<HTMLInputElement>('[name="exportIncludeMembers"]')!;
    expect(checkbox.checked).toBe(true);
    expect(note()).toContain('inclui a aba de membros e o nome do contribuinte');

    checkbox.click();
    fixture.detectChanges();
    expect(note()).toContain('sem a aba de membros e sem o nome do contribuinte');

    const exportData = vi.fn().mockRejectedValue(new Error('offline'));
    (service as Record<string, unknown>)['exportData'] = exportData;
    click('Exportar para Excel');
    await vi.waitFor(() => expect(exportData).toHaveBeenCalledWith('token', 'tenant', false));
  });

  it('registers the cancellation request on the church record instead of messaging the platform', async () => {
    service.requestCancellation.mockResolvedValue({
      ...church,
      cancelRequest: {
        requestedAt: '2026-12-03T15:00:00.000Z',
        reason: 'Mudança de endereço & reorganização',
        requestedBy: 'Ana',
      },
    });
    click('Solicitar encerramento');
    await fixture.whenStable();
    const textarea = element.querySelector<HTMLTextAreaElement>('[name="cancellationReason"]')!;
    textarea.value = '  Mudança de endereço & reorganização ';
    textarea.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(element.querySelector('a[href*="wa.me"]')).toBeNull();

    click('Registrar pedido');
    await vi.waitFor(() =>
      expect(service.requestCancellation).toHaveBeenCalledWith(
        'token',
        'tenant',
        'Mudança de endereço & reorganização',
      ),
    );
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(element.querySelector('.cancellation-registered')?.textContent).toContain(
        'Pedido de cancelamento registrado',
      );
    });
    expect(element.querySelector('.cancellation-registered')!.textContent).toContain('por Ana');
    expect(toast.success).toHaveBeenCalledWith('Pedido de cancelamento registrado.');
  });

  it('requires a cancellation reason before registering the request', async () => {
    click('Solicitar encerramento');
    await fixture.whenStable();
    const textarea = element.querySelector<HTMLTextAreaElement>('[name="cancellationReason"]')!;
    textarea.value = '  abc  ';
    textarea.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    expect(
      [...element.querySelectorAll('button')].find(
        (button) => button.textContent?.trim() === 'Registrar pedido',
      )?.disabled,
    ).toBe(true);
    expect(service.requestCancellation).not.toHaveBeenCalled();
  });

  it('shows an existing request and lets the admin withdraw it', async () => {
    service.getChurch.mockResolvedValue({
      ...church,
      cancelRequest: {
        requestedAt: '2026-12-03T15:00:00.000Z',
        reason: 'Fusão com outra igreja',
        requestedBy: null,
      },
    });
    service.withdrawCancellation.mockResolvedValue({ ...church, cancelRequest: null });
    await fixture.componentInstance['load']();
    fixture.detectChanges();
    expect(element.querySelector('.cancellation-registered')?.textContent).toContain(
      'Fusão com outra igreja',
    );
    click('Retirar pedido');
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(element.querySelector('.cancellation-registered')).toBeNull();
    });
    expect(service.withdrawCancellation).toHaveBeenCalledWith('token', 'tenant');
  });

  it('saves the dashboard indicator in preferences and restores the default', async () => {
    service.listCatalog.mockImplementation((_token, _tenant, kind) =>
      Promise.resolve(
        kind === 'contribution-types'
          ? [{ id: 'type-1', description: 'Missões', active: true, usageCount: 0 }]
          : [],
      ),
    );
    const context = TestBed.inject(TenantContextService);
    context.current.set({ ...context.current()! });
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(element.querySelector('[name="name"]')).not.toBeNull();
    });
    click('Preferências');
    await fixture.whenStable();
    fixture.detectChanges();

    const select = element.querySelector<HTMLSelectElement>('[name="dashboardCard"]')!;
    expect(select.value).toBe('');
    select.value = 'type-1';
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(dashboard.updateCard).not.toHaveBeenCalled();
    click('Salvar indicador');
    await vi.waitFor(() =>
      expect(dashboard.updateCard).toHaveBeenCalledWith('token', 'tenant', 'type-1'),
    );
    await fixture.whenStable();
    fixture.detectChanges();
    expect(toast.success).toHaveBeenCalledWith('Indicador atualizado para toda a igreja.');

    select.value = '';
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    click('Salvar indicador');
    await vi.waitFor(() =>
      expect(dashboard.updateCard).toHaveBeenCalledWith('token', 'tenant', null),
    );
  });

  it('shows the current inactive type and reports a failed save', async () => {
    dashboard.getSummary.mockResolvedValue({ customCard: { contributionTypeId: 'inactive' } });
    service.listCatalog.mockImplementation((_token, _tenant, kind) =>
      Promise.resolve(
        kind === 'contribution-types'
          ? [{ id: 'inactive', description: 'Missões', active: false, usageCount: 1 }]
          : [],
      ),
    );
    const context = TestBed.inject(TenantContextService);
    context.current.set({ ...context.current()! });
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(element.querySelector('[name="name"]')).not.toBeNull();
    });
    click('Preferências');
    await fixture.whenStable();
    fixture.detectChanges();
    const select = element.querySelector<HTMLSelectElement>('[name="dashboardCard"]')!;
    expect(select.value).toBe('inactive');
    expect(select.selectedOptions[0].disabled).toBe(true);
    dashboard.updateCard.mockRejectedValueOnce(new Error('Unavailable'));
    select.value = '';
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    click('Salvar indicador');
    await vi.waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith('Não foi possível salvar. Tente novamente.'),
    );
    expect(toast.success).not.toHaveBeenCalled();
  });

  it('allows retrying a failed dashboard indicator load', async () => {
    dashboard.getSummary.mockRejectedValueOnce(new Error('Unavailable'));
    const context = TestBed.inject(TenantContextService);
    context.current.set({ ...context.current()! });
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(element.querySelector('[name="name"]')).not.toBeNull();
    });
    click('Preferências');
    expect(element.textContent).toContain('Não foi possível carregar o indicador do painel.');
    click('Tentar novamente');
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(element.querySelector('[name="dashboardCard"]')).not.toBeNull();
    });
  });

  it('ignores a dashboard indicator response from a previous church', async () => {
    let resolveOld!: (value: { customCard: { contributionTypeId: string | null } }) => void;
    dashboard.getSummary.mockImplementation((_token, tenant) =>
      tenant === 'old'
        ? new Promise((resolve) => {
            resolveOld = resolve;
          })
        : Promise.resolve({ customCard: { contributionTypeId: 'type-2' } }),
    );
    service.listCatalog.mockImplementation((_token, _tenant, kind) =>
      Promise.resolve(
        kind === 'contribution-types'
          ? [{ id: 'type-2', description: 'Dízimo', active: true, usageCount: 0 }]
          : [],
      ),
    );
    const context = TestBed.inject(TenantContextService);
    const original = context.current()!;
    context.current.set({ ...original, membership: { ...original.membership, tenantId: 'old' } });
    fixture.detectChanges();
    await vi.waitFor(() => expect(resolveOld).toBeDefined());
    context.current.set({ ...original, membership: { ...original.membership, tenantId: 'new' } });
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(element.querySelector('[name="name"]')).not.toBeNull();
    });
    click('Preferências');
    await fixture.whenStable();
    resolveOld({ customCard: { contributionTypeId: null } });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(element.querySelector<HTMLSelectElement>('[name="dashboardCard"]')?.value).toBe(
      'type-2',
    );
  });

  it('uploads a valid logo and refreshes the layout; rejects invalid files', async () => {
    const input = element.querySelector<HTMLInputElement>('input[type=file]')!;
    Object.defineProperty(input, 'files', {
      configurable: true,
      value: [new File(['bad'], 'bad.txt', { type: 'text/plain' })],
    });
    input.dispatchEvent(new Event('change'));
    expect(service.uploadLogo).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalled();
    const file = new File(['image'], 'logo.png', { type: 'image/png' });
    Object.defineProperty(input, 'files', { configurable: true, value: [file] });
    input.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    expect(service.uploadLogo).toHaveBeenCalledWith('token', 'tenant', file, 'LIGHT');
    expect(TestBed.inject(TenantContextService).logoVersion()).toBe(1);
  });

  it('previews the default Eklesis logos when the church has no logos', async () => {
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(
        element.querySelector('img[alt="Logo padrão Eklesis no modo claro"]')?.getAttribute('src'),
      ).toBe('/eklesis-horizontal.svg');
      expect(
        element.querySelector('img[alt="Logo padrão Eklesis no modo escuro"]')?.getAttribute('src'),
      ).toBe('/eklesis-negativo.svg');
    });
  });

  it('loads the dark church logo even if the light logo is already cached', async () => {
    const context = TestBed.inject(TenantContextService);
    const oldCreate = Object.getOwnPropertyDescriptor(URL, 'createObjectURL');
    const oldRevoke = Object.getOwnPropertyDescriptor(URL, 'revokeObjectURL');
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      value: vi.fn().mockReturnValueOnce('blob:light').mockReturnValueOnce('blob:dark'),
    });
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: vi.fn() });
    try {
      context.cacheLogo('tenant', 'LIGHT', new Blob(['light']));
      service.getLogo.mockResolvedValue(new Blob(['dark']));
      context.current.set({ ...context.current()! });
      fixture.detectChanges();
      await vi.waitFor(() => {
        fixture.detectChanges();
        expect(
          element.querySelector('img[alt="Prévia da logo no modo escuro"]')?.getAttribute('src'),
        ).toBe('blob:dark');
      });
      expect(service.getLogo).toHaveBeenCalledWith('token', 'tenant', 'DARK', false);
    } finally {
      fixture.destroy();
      if (oldCreate) Object.defineProperty(URL, 'createObjectURL', oldCreate);
      else Reflect.deleteProperty(URL, 'createObjectURL');
      if (oldRevoke) Object.defineProperty(URL, 'revokeObjectURL', oldRevoke);
      else Reflect.deleteProperty(URL, 'revokeObjectURL');
    }
  });

  it('distinguishes both logos and does not let an old preview overwrite an upload', async () => {
    let resolveOld!: (value: Blob) => void;
    service.getLogo.mockImplementation((_token, _tenant, theme) =>
      theme === 'LIGHT'
        ? new Promise<Blob>((resolve) => {
            resolveOld = resolve;
          })
        : Promise.reject(new HttpErrorResponse({ status: 404 })),
    );
    const oldCreate = Object.getOwnPropertyDescriptor(URL, 'createObjectURL');
    const oldRevoke = Object.getOwnPropertyDescriptor(URL, 'revokeObjectURL');
    const create = vi.fn().mockReturnValueOnce('blob:light').mockReturnValueOnce('blob:dark');
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: create });
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: vi.fn() });
    try {
      const context = TestBed.inject(TenantContextService);
      context.current.set({ ...context.current()! });
      fixture.detectChanges();
      await vi.waitFor(() => expect(resolveOld).toBeDefined());
      await vi.waitFor(() => {
        fixture.detectChanges();
        expect(element.textContent).toContain('Carregando logo clara...');
      });
      expect(service.getLogo).toHaveBeenCalledWith('token', 'tenant', 'DARK', false);
      const [light, dark] = element.querySelectorAll<HTMLInputElement>('input[type=file]');
      const lightFile = new File(['light'], 'light.png', { type: 'image/png' });
      Object.defineProperty(light, 'files', { configurable: true, value: [lightFile] });
      light.dispatchEvent(new Event('change'));
      await vi.waitFor(() =>
        expect(service.uploadLogo).toHaveBeenCalledWith('token', 'tenant', lightFile, 'LIGHT'),
      );
      await fixture.whenStable();
      resolveOld(new Blob(['old']));
      await Promise.resolve();
      fixture.detectChanges();
      expect(
        element
          .querySelector('img[alt="Prévia da logo clara no modo escuro"]')
          ?.getAttribute('src'),
      ).toBe('blob:light');
      expect(create).toHaveBeenCalledTimes(1);
      const darkFile = new File(['dark'], 'dark.png', { type: 'image/png' });
      Object.defineProperty(dark, 'files', { configurable: true, value: [darkFile] });
      dark.dispatchEvent(new Event('change'));
      await vi.waitFor(() => {
        fixture.detectChanges();
        expect(
          element.querySelector('img[alt="Prévia da logo no modo escuro"]')?.getAttribute('src'),
        ).toBe('blob:dark');
      });
      expect(service.uploadLogo).toHaveBeenCalledWith('token', 'tenant', darkFile, 'DARK');
      expect(element.textContent).not.toContain('Sem logo escura: a logo clara será usada.');
    } finally {
      fixture.destroy();
      if (oldCreate) Object.defineProperty(URL, 'createObjectURL', oldCreate);
      else Reflect.deleteProperty(URL, 'createObjectURL');
      if (oldRevoke) Object.defineProperty(URL, 'revokeObjectURL', oldRevoke);
      else Reflect.deleteProperty(URL, 'revokeObjectURL');
    }
  });

  it('requires confirmation before changing classification of a used catalog item', async () => {
    const item = { id: 'item', description: 'Pix', active: true, kind: 'PIX', usageCount: 2 };
    service.listCatalog.mockImplementation((_token, _tenant, kind) =>
      Promise.resolve(kind === 'payment-methods' ? [item] : []),
    );
    TestBed.inject(TenantContextService).logoVersion.update((version) => version + 1);
    const context = TestBed.inject(TenantContextService);
    context.current.set({ ...context.current()! });
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(element.querySelector('[name="name"]')).not.toBeNull();
    });
    click('Catálogos');
    const select = element.querySelector<HTMLSelectElement>('.catalog-toolbar select')!;
    select.value = 'payment-methods';
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    click('Editar');
    await fixture.whenStable();
    fixture.detectChanges();
    const kind = element.querySelector<HTMLSelectElement>('[name="kind"]')!;
    kind.value = 'CASH';
    kind.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    await fixture.whenStable();
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    element
      .querySelector<HTMLFormElement>('.editor')!
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    expect(confirm).toHaveBeenCalled();
    expect(service.updateCatalog).not.toHaveBeenCalled();
    confirm.mockRestore();
  });

  it('discards an old church response after switching tenants', async () => {
    let resolveOld!: (value: typeof church) => void;
    service.getChurch.mockImplementation((_token, tenant) =>
      tenant === 'old'
        ? new Promise<typeof church>((resolve) => {
            resolveOld = resolve;
          })
        : Promise.resolve({ ...church, name: 'Outra igreja' }),
    );
    const context = TestBed.inject(TenantContextService);
    const original = context.current()!;
    context.current.set({ ...original, membership: { ...original.membership, tenantId: 'old' } });
    fixture.detectChanges();
    await vi.waitFor(() => expect(resolveOld).toBeDefined());
    context.current.set({ ...original, membership: { ...original.membership, tenantId: 'new' } });
    fixture.detectChanges();
    resolveOld({ ...church, name: 'Antiga' });
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(element.querySelector<HTMLInputElement>('[name="name"]')?.value).toBe('Outra igreja');
    });
  });
  it('edits the regular services (weekday and time) used by the monthly schedule', async () => {
    expect(schedule.listRegularServices).toHaveBeenCalledWith('token', 'tenant');
    click('Cultos');
    await vi.waitFor(() => expect(element.querySelector('[name="serviceName0"]')).not.toBeNull());
    expect(field('serviceName0').value).toBe('Culto de doutrina');
    expect(element.querySelector<HTMLSelectElement>('[name="serviceWeekday0"]')!.selectedOptions[0].text).toBe('Quarta-feira');
    click('Adicionar culto');
    await fixture.whenStable();
    fixture.detectChanges();
    await type('serviceName1', ' Culto da família ');
    await type('serviceWeekday1', 'Domingo');
    await type('serviceTime1', '18:00');
    element.querySelector<HTMLInputElement>('[name="serviceMessage1"]')!.click();
    fixture.detectChanges();
    // fora da escala, "Tem mensagem" não se aplica
    element.querySelector<HTMLInputElement>('[name="serviceInSchedule1"]')!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(element.querySelector<HTMLInputElement>('[name="serviceMessage1"]')!.disabled).toBe(true);
    [...element.querySelectorAll<HTMLButtonElement>('.regular-service')[1].querySelectorAll('button')].find((item) => item.textContent?.trim() === 'Subir')!.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(field('serviceName0').value).toBe(' Culto da família ');
    const form = [...element.querySelectorAll('form')].find((item) => item.textContent?.includes('Salvar cultos'))!;
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await vi.waitFor(() => expect(schedule.replaceRegularServices).toHaveBeenCalled());
    expect(schedule.replaceRegularServices).toHaveBeenCalledWith('token', 'tenant', [
      { name: 'Culto da família', weekday: 0, startsAt: '18:00', active: true, hasMessage: false, inSchedule: false },
      { id: 's1', name: 'Culto de doutrina', weekday: 3, startsAt: '19:30', active: true, hasMessage: true, inSchedule: true },
    ]);
  });

  it('blocks two regular services on the same weekday and time', async () => {
    click('Cultos');
    await vi.waitFor(() => expect(element.querySelector('[name="serviceName0"]')).not.toBeNull());
    click('Adicionar culto');
    await fixture.whenStable();
    fixture.detectChanges();
    await type('serviceName1', 'Outro culto');
    await type('serviceTime1', '19:30');
    const form = [...element.querySelectorAll('form')].find((item) => item.textContent?.includes('Salvar cultos'))!;
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await fixture.whenStable();
    expect(toast.error).toHaveBeenCalledWith('Há dois cultos no mesmo dia e horário.');
    expect(schedule.replaceRegularServices).not.toHaveBeenCalled();
  });
});
