import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { TenantContextService } from '../../../../core/tenant/services/tenant-context.service';
import { ToastService } from '../../../../core/ui/toast.service';
import { ScheduleMonth } from '../../models/schedule';
import { ScheduleService } from '../../services/schedule.service';
import { SchedulePageComponent } from './schedule-page.component';

describe('SchedulePageComponent', () => {
  const month = (): ScheduleMonth => ({
    year: 2026, month: 12, version: 2, notes: 'Encontro das organizações: sexta-feira', updatedAt: null,
    services: [
      { date: '2026-12-02', regularServiceId: 'wed', name: 'Culto de doutrina', startsAt: '19:30', hasMessage: true, tag: null, leader: 'Dc. Pedro', speaker: null },
      { date: '2026-12-06', regularServiceId: 'sun-am', name: 'Culto da manhã', startsAt: '09:00', hasMessage: true, tag: null, leader: null, speaker: null },
      { date: '2026-12-06', regularServiceId: 'sun-pm', name: 'Culto da noite', startsAt: '18:00', hasMessage: true, tag: null, leader: null, speaker: null },
    ],
    events: [{
      id: 'e1', date: '2026-12-12', startsAt: null, title: 'Cantata de Natal', ministryId: 'm1', ministry: 'Ministério de louvor',
    }],
    reminders: [{ id: 'r1', title: 'Trazer alimentos', ministryId: null, ministry: null }],
    ministries: [{ id: 'm1', description: 'Ministério de louvor', active: true }, { id: 'm2', description: 'Missões', active: true }],
    suggestions: ['Dc. Pedro', 'Pr. Márcio'],
  });
  const service = { getMonth: vi.fn(), saveMonth: vi.fn(), report: vi.fn() };
  const toast = { success: vi.fn(), error: vi.fn() };
  let fixture: ComponentFixture<SchedulePageComponent>;
  let element: HTMLElement;

  async function setup(roles: string[], query = '?month=2026-12'): Promise<void> {
    TestBed.configureTestingModule({
      imports: [SchedulePageComponent],
      providers: [
        provideRouter([{ path: '**', component: SchedulePageComponent }]),
        { provide: ScheduleService, useValue: service },
        { provide: ToastService, useValue: toast },
      ],
    });
    TestBed.inject(TenantContextService).current.set({
      accessToken: 'token', userId: 'user', canSwitchChurch: false,
      membership: { tenantId: 'tenant', slug: 'igreja', name: 'Igreja', status: 'ACTIVE', roles },
    });
    const router = TestBed.inject(await import('@angular/router').then((module) => module.Router));
    await router.navigateByUrl(`/tenant/igreja/schedule${query}`);
    fixture = TestBed.createComponent(SchedulePageComponent);
    element = fixture.nativeElement;
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(element.textContent).toContain('Cultos regulares');
    });
  }

  async function type(name: string, value: string): Promise<void> {
    const input = element.querySelector<HTMLInputElement | HTMLSelectElement>(`[name="${name}"]`)!;
    if (input instanceof HTMLSelectElement) input.selectedIndex = [...input.options].findIndex((option) => option.text.trim() === value);
    else input.value = value;
    input.dispatchEvent(new Event(input instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  async function add(label: string): Promise<void> {
    button(label)!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  const button = (text: string) => [...element.querySelectorAll<HTMLButtonElement>('button')].find((item) => item.textContent?.trim() === text);

  beforeEach(() => {
    vi.clearAllMocks();
    service.getMonth.mockReset().mockResolvedValue(month());
    service.saveMonth.mockReset().mockImplementation(() => Promise.resolve({ ...month(), version: 3 }));
    service.report.mockReset();
  });

  it('groups the regular services by date and saves only the filled ones with the events', async () => {
    await setup(['RELIGIOUS_EDUCATION']);
    expect(service.getMonth).toHaveBeenCalledWith('token', 'tenant', 2026, 12);
    expect(element.textContent).toContain('Dezembro de 2026');
    expect(element.textContent).toContain('02/12 · Quarta-feira');
    expect(element.textContent).toContain('06/12 · Domingo');
    expect(element.querySelectorAll('#schedule-names option')).toHaveLength(2);
    expect(button('Salvar escala')!.disabled).toBe(true);

    await type('tag-2026-12-06-0', 'EBD');
    await type('leader-2026-12-06-0', ' Pb. João ');
    await type('speaker-2026-12-06-1', 'Pr. Márcio');
    expect(element.textContent).toContain('Alterações não salvas');
    await add('Adicionar atividade');
    const key = element.querySelectorAll<HTMLInputElement>('.event-row input[type="date"]')[1].name.replace('date-', '');
    await type(`date-${key}`, '2026-12-31');
    await type(`time-${key}`, '22:00');
    await type(`title-${key}`, 'Culto de virada');
    await type(`ministry-${key}`, 'Missões');
    await add('Adicionar lembrete');
    const reminder = element.querySelectorAll<HTMLInputElement>('.reminder-row input')[1].name.replace('reminder-title-', '');
    await type(`reminder-title-${reminder}`, ' Reunião de planejamento ');
    await type(`reminder-ministry-${reminder}`, 'Ministério de louvor');

    button('Salvar escala')!.click();
    await vi.waitFor(() => expect(service.saveMonth).toHaveBeenCalled());
    expect(service.saveMonth).toHaveBeenCalledWith('token', 'tenant', 2026, 12, {
      version: 2,
      notes: 'Encontro das organizações: sexta-feira',
      services: [
        { date: '2026-12-02', regularServiceId: 'wed', tag: null, leader: 'Dc. Pedro', speaker: null },
        { date: '2026-12-06', regularServiceId: 'sun-am', tag: 'EBD', leader: 'Pb. João', speaker: null },
        { date: '2026-12-06', regularServiceId: 'sun-pm', tag: null, leader: null, speaker: 'Pr. Márcio' },
      ],
      events: [
        { date: '2026-12-12', startsAt: null, title: 'Cantata de Natal', ministryId: 'm1' },
        { date: '2026-12-31', startsAt: '22:00', title: 'Culto de virada', ministryId: 'm2' },
      ],
      reminders: [
        { title: 'Trazer alimentos', ministryId: null },
        { title: 'Reunião de planejamento', ministryId: 'm1' },
      ],
    });
    await vi.waitFor(() => expect(toast.success).toHaveBeenCalledWith('Escala do mês salva.'));
  });

  it('requires a date inside the month for activities and a description for reminders; the responsible is optional', async () => {
    await setup(['TENANT_ADMIN']);
    await add('Adicionar atividade');
    const key = element.querySelectorAll<HTMLInputElement>('.event-row input[type="date"]')[1].name.replace('date-', '');
    await type(`title-${key}`, 'Vigília');
    await type(`date-${key}`, '2027-01-02');
    button('Salvar escala')!.click();
    fixture.detectChanges();
    expect(element.textContent).toContain('Informe uma data de Dezembro de 2026');
    await type(`date-${key}`, '2026-12-18');
    await add('Adicionar lembrete');
    button('Salvar escala')!.click();
    fixture.detectChanges();
    expect(element.textContent).toContain('Informe a descrição de todos os lembretes.');
    expect(service.saveMonth).not.toHaveBeenCalled();
    [...element.querySelectorAll<HTMLButtonElement>('.reminder-row button')].at(-1)!.click();
    fixture.detectChanges();
    button('Salvar escala')!.click();
    await vi.waitFor(() => expect(service.saveMonth).toHaveBeenCalled());
    expect(service.saveMonth.mock.calls[0][4].events.at(-1)).toEqual({ date: '2026-12-18', startsAt: null, title: 'Vigília', ministryId: null });
  });

  it('shows the conflict message when someone else saved the month first', async () => {
    service.saveMonth.mockRejectedValue(new HttpErrorResponse({
      status: 409, error: { code: 'STALE_VERSION', detail: 'A escala deste mês foi alterada por outra pessoa. Recarregue para continuar.' },
    }));
    await setup(['RELIGIOUS_EDUCATION']);
    await type('notes', 'Novo aviso');
    button('Salvar escala')!.click();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(element.querySelector('[role="alert"]')?.textContent).toContain('alterada por outra pessoa');
    });
  });

  it('is read-only for the treasurer, who can still download the PDF', async () => {
    service.report.mockResolvedValue(new Blob(['%PDF'], { type: 'application/pdf' }));
    const createObjectURL = vi.fn(() => 'blob:pdf');
    Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() });
    await setup(['TREASURER']);
    expect(button('Salvar escala')).toBeUndefined();
    expect(button('Adicionar atividade')).toBeUndefined();
    expect(button('Adicionar lembrete')).toBeUndefined();
    expect(element.querySelector('fieldset')!.disabled).toBe(true);
    button('Baixar PDF')!.click();
    await vi.waitFor(() => expect(createObjectURL).toHaveBeenCalled());
    expect(service.report).toHaveBeenCalledWith('token', 'tenant', 2026, 12);
  });

  it('moves between months and points the admin to the settings when there are no regular services', async () => {
    service.getMonth.mockResolvedValue({ ...month(), services: [], events: [] });
    await setup(['TENANT_ADMIN']);
    expect(element.textContent).toContain('Defina os dias e horários dos cultos em Configurações › Cultos.');
    element.querySelector<HTMLButtonElement>('button[aria-label="Próximo mês"]')!.click();
    await vi.waitFor(() => expect(service.getMonth).toHaveBeenLastCalledWith('token', 'tenant', 2027, 1));
    element.querySelector<HTMLButtonElement>('button[aria-label="Mês anterior"]')!.click();
    element.querySelector<HTMLButtonElement>('button[aria-label="Mês anterior"]')!.click();
    await vi.waitFor(() => expect(service.getMonth).toHaveBeenLastCalledWith('token', 'tenant', 2026, 11));
  });

  it('hides the message field of a service without message and never sends a speaker for it', async () => {
    const data = month();
    data.services[0] = { ...data.services[0], hasMessage: false, speaker: 'Antigo' };
    service.getMonth.mockResolvedValue(data);
    await setup(['RELIGIOUS_EDUCATION']);
    expect(element.querySelector('[name="speaker-2026-12-02-0"]')).toBeNull();
    expect(element.querySelector('[name="leader-2026-12-02-0"]')).not.toBeNull();
    expect(element.textContent).toContain('Sem mensagem');
    expect(element.querySelector('[name="speaker-2026-12-06-0"]')).not.toBeNull();
    await type('tag-2026-12-02-0', 'CEIA');
    button('Salvar escala')!.click();
    await vi.waitFor(() => expect(service.saveMonth).toHaveBeenCalled());
    expect(service.saveMonth.mock.calls[0][4].services[0]).toEqual({
      date: '2026-12-02', regularServiceId: 'wed', tag: 'CEIA', leader: 'Dc. Pedro', speaker: null,
    });
  });
});
