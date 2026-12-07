import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../../environments/environment';
import { ScheduleService, calendarFileName, churchInitials, scheduleError } from './schedule.service';

describe('ScheduleService', () => {
  let service: ScheduleService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(ScheduleService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('reads and saves the month with the church headers', async () => {
    const read = service.getMonth('token', 'tenant', 2026, 12);
    const get = http.expectOne(`${environment.apiUrl}/schedule/2026/12`);
    expect(get.request.headers.get('Authorization')).toBe('Bearer token');
    expect(get.request.headers.get('X-Tenant-Id')).toBe('tenant');
    get.flush({ year: 2026, month: 12 });
    await expect(read).resolves.toMatchObject({ month: 12 });

    const payload = { version: 0, notes: null, services: [], events: [], reminders: [] };
    const save = service.saveMonth('token', 'tenant', 2026, 12, payload);
    const put = http.expectOne(`${environment.apiUrl}/schedule/2026/12`);
    expect(put.request.method).toBe('PUT');
    expect(put.request.body).toEqual(payload);
    put.flush({ version: 1 });
    await save;

    const pdf = service.report('token', 'tenant', 2026, 12);
    const report = http.expectOne(`${environment.apiUrl}/schedule/2026/12/report`);
    expect(report.request.responseType).toBe('blob');
    report.flush(new Blob(['%PDF'], { type: 'application/pdf' }));
    await pdf;
  });

  it('reads and replaces the regular services', async () => {
    const list = service.listRegularServices('token', 'tenant');
    http.expectOne(`${environment.apiUrl}/settings/regular-services`).flush([]);
    await list;
    const services = [{ name: 'Culto', weekday: 3, startsAt: '19:30', active: true, hasMessage: false, inSchedule: true }];
    const replace = service.replaceRegularServices('token', 'tenant', services);
    const put = http.expectOne(`${environment.apiUrl}/settings/regular-services`);
    expect(put.request.method).toBe('PUT');
    expect(put.request.body).toEqual({ services });
    put.flush([]);
    await replace;
  });

  it('uses the API detail for schedule rules and a generic message otherwise', () => {
    const stale = new HttpErrorResponse({ status: 409, error: { code: 'STALE_VERSION', detail: 'Alterada por outra pessoa.' } });
    expect(scheduleError(stale)).toBe('Alterada por outra pessoa.');
    expect(scheduleError(new HttpErrorResponse({ status: 403 }))).toBe('Você não tem permissão para esta ação.');
    expect(scheduleError(new Error('x'), 'Falhou.')).toBe('Falhou.');
  });

  it('names the PDF like the title, with the church initials', () => {
    expect(churchInitials('Igreja Batista Getsêmani')).toBe('IBG');
    expect(churchInitials('Primeira Igreja Batista em Camaçari')).toBe('PIBC');
    expect(calendarFileName('Igreja Batista Getsêmani', 2026, 12)).toBe('Calendário de Atividades IBG – DEZEMBRO-2026.pdf');
  });
});
