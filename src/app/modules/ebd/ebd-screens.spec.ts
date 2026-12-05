import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, Routes, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { vi } from 'vitest';
import { TenantContextService } from '../../core/tenant/services/tenant-context.service';
import { isEbdOnly, canEditEbdStudentMember, canManageEbd, canReadEbd, canReadEbdNotes, canWriteEbdNotes } from '../../core/tenant/tenant-access';
import { ToastService } from '../../core/ui/toast.service';
import { ClassPageComponent } from './components/class-page/class-page.component';
import { EbdPageComponent } from './components/ebd-page/ebd-page.component';
import { LessonPageComponent } from './components/lesson-page/lesson-page.component';
import { ageAt } from './components/student-form/student-form.component';
import { StudentPageComponent } from './components/student-page/student-page.component';
import { ClassCard, EbdPeriod, LessonDetail, StudentDetail } from './models/ebd';
import { EbdService, ebdError, formatPct } from './services/ebd.service';

const EBD_ROUTES: Routes = [{
  path: 'tenant/:slug/ebd',
  children: [
    { path: '', pathMatch: 'full', component: EbdPageComponent },
    { path: 'classes/:classId', component: ClassPageComponent },
    { path: 'lessons/:lessonId', component: LessonPageComponent },
    { path: 'students/:studentId', component: StudentPageComponent },
  ],
}];

const PERIOD: EbdPeriod = {
  id: 'p1', name: '1º trimestre', startsOn: '2026-01-01', endsOn: '2026-03-31', status: 'ACTIVE', notes: null, closedAt: null, students: 3, lessonsHeld: 4,
};

function card(overrides: Partial<ClassCard> = {}): ClassCard {
  return {
    id: 'c1', name: 'Adultos', kind: 'AGE', description: null, minAge: 18, maxAge: null, room: '2', active: true,
    teachers: [{ memberId: 'm1', name: 'Ana', role: 'TEACHER', hasAccess: true }], students: 12, lessonsHeld: 4, attendancePct: 82.5, alerts: 1,
    nextLesson: { id: 'l9', date: '2026-02-08', title: 'Fé' }, mine: true, ...overrides,
  };
}

function lesson(overrides: Partial<LessonDetail> = {}): LessonDetail {
  return {
    id: 'l1', classId: 'c1', className: 'Adultos', periodId: 'p1', periodName: '1º trimestre', periodClosed: false, lessonDate: '2026-01-11',
    number: 2, title: 'A graça', theme: null, bibleText: 'Ef 2.8', content: null, status: 'HELD', cancelReason: null,
    taughtBy: { memberId: 'm1', name: 'Ana' }, visitorsCount: 0, attendanceClosed: false, attendance: { present: 0, absent: 0, justified: 0 },
    version: 1,
    roster: [
      { studentId: 's1', name: 'Maria', status: null, note: null, recent: ['ABSENT', 'ABSENT'] },
      { studentId: 's2', name: 'José', status: null, note: null, recent: [] },
    ],
    ...overrides,
  };
}

function student(overrides: Partial<StudentDetail> = {}): StudentDetail {
  return {
    id: 's1', kind: 'CHILD', memberId: null, memberName: null, name: 'Pedrinho', ownName: 'Pedrinho', birthDate: '2018-05-01', age: 8, minor: true,
    phone: null, guardian: { name: 'Maria', phone: '71 9999', memberId: null, memberName: null, consentAt: '2026-01-02T10:00:00Z' },
    status: 'ACTIVE', notes: null,
    enrollments: [{ id: 'e1', classId: 'c2', className: 'Juniores', periodId: 'p1', periodName: '1º trimestre', periodClosed: false,
      status: 'ACTIVE', enrolledOn: '2026-01-04', leftOn: null }],
    ...overrides,
  };
}

function serviceMock() {
  return {
    listPeriods: vi.fn().mockResolvedValue([PERIOD]), createPeriod: vi.fn(), updatePeriod: vi.fn(), periodAction: vi.fn(),
    listClasses: vi.fn().mockResolvedValue({ period: PERIOD, settings: { absenceAlertMin: 3 }, classes: [card()] }),
    getSettings: vi.fn().mockResolvedValue({ absenceAlertMin: 3 }), updateSettings: vi.fn(), getClass: vi.fn(), createClass: vi.fn(), updateClass: vi.fn(),
    setTeachers: vi.fn(), teacherOptions: vi.fn(), classSummary: vi.fn(), listStudents: vi.fn(), getStudent: vi.fn(), createStudent: vi.fn(),
    updateStudent: vi.fn(), studentProgress: vi.fn(), lookupMembers: vi.fn(), enroll: vi.fn(), transfer: vi.fn(), withdraw: vi.fn(),
    listLessons: vi.fn(), getLesson: vi.fn(), createLesson: vi.fn(), updateLesson: vi.fn(), holdLesson: vi.fn(), cancelLesson: vi.fn(),
    saveAttendance: vi.fn(), absenceAlerts: vi.fn().mockResolvedValue([]), listNotes: vi.fn(), createNote: vi.fn(), updateNote: vi.fn(), removeNote: vi.fn(),
    getStudentMember: vi.fn(), updateStudentMember: vi.fn(),
  };
}

async function render(url: string, service: ReturnType<typeof serviceMock>, roles: string[]) {
  const toast = { error: vi.fn(), success: vi.fn(), warning: vi.fn() };
  TestBed.configureTestingModule({
    providers: [
      provideRouter(EBD_ROUTES),
      { provide: EbdService, useValue: service },
      { provide: ToastService, useValue: toast },
      { provide: TenantContextService, useValue: { current: signal({
        accessToken: 'token', userId: 'u1', canSwitchChurch: false,
        membership: { tenantId: 'tenant', slug: 'graca', name: 'Igreja da Graça', status: 'ACTIVE', roles },
      }) } },
    ],
  });
  const harness = await RouterTestingHarness.create();
  const component = await harness.navigateByUrl(url);
  await harness.fixture.whenStable();
  harness.detectChanges();
  return { harness, toast, host: harness.routeNativeElement as HTMLElement, component: component as unknown as Record<string, any> };
}

const auth = { token: 'token', tenantId: 'tenant' };
const button = (root: ParentNode, text: string) =>
  [...root.querySelectorAll<HTMLButtonElement>('button')].find((item) => `${item.textContent} ${item.getAttribute('aria-label') ?? ''}`.includes(text))!;

describe('EBD', () => {
  let service: ReturnType<typeof serviceMock>;
  let showModal: typeof HTMLDialogElement.prototype.showModal;
  let close: typeof HTMLDialogElement.prototype.close;

  beforeEach(() => {
    service = serviceMock();
    showModal = HTMLDialogElement.prototype.showModal;
    close = HTMLDialogElement.prototype.close;
    HTMLDialogElement.prototype.showModal = vi.fn(function (this: HTMLDialogElement) { this.setAttribute('open', ''); });
    HTMLDialogElement.prototype.close = vi.fn(function (this: HTMLDialogElement) { this.removeAttribute('open'); });
  });
  afterEach(() => {
    HTMLDialogElement.prototype.showModal = showModal;
    HTMLDialogElement.prototype.close = close;
  });

  it('mirrors the permission matrix and sends EBD-only users straight to the EBD', () => {
    expect(isEbdOnly({ roles: ['EBD_TEACHER'] })).toBe(true);
    expect(isEbdOnly({ roles: ['EBD_TEACHER', 'SECRETARY'] })).toBe(false);
    expect(canReadEbd({ roles: ['TREASURER'] })).toBe(false);
    expect(canReadEbd({ roles: ['PRESIDENT'] })).toBe(true);
    expect(canManageEbd({ roles: ['EBD_TEACHER'] })).toBe(false);
    expect(canEditEbdStudentMember({ roles: ['EBD_SUPERINTENDENT'] })).toBe(true);
    expect(canEditEbdStudentMember({ roles: ['EBD_TEACHER', 'PRESIDENT'] })).toBe(false);
    expect(canWriteEbdNotes({ roles: ['SECRETARY'] })).toBe(false);
    expect(canReadEbdNotes({ roles: ['PRESIDENT'] })).toBe(true);
    // a igreja pode ajustar o acesso: valem as permissões devolvidas pelo /me
    expect(isEbdOnly({ roles: ['SECRETARY'], permissions: ['ebd:read', 'ebd:report'] })).toBe(true);
    expect(canManageEbd({ roles: ['SECRETARY'], permissions: ['ebd:read', 'ebd:manage'] })).toBe(true);
    expect(canReadEbd({ roles: ['PRESIDENT'], permissions: ['dashboard:read'] })).toBe(false);
    expect(formatPct(50)).toBe('50,0%');
    expect(formatPct(null)).toBe('—');
    expect(ageAt('2010-06-15', '2028-06-14')).toBe(17);
    expect(ageAt('2010-06-15', '2028-06-15')).toBe(18);
    expect(ebdError(new HttpErrorResponse({ status: 422, error: { code: 'EBD_ATTENDANCE_INCOMPLETE', detail: 'Falta marcar alunos.' } }))).toBe('Falta marcar alunos.');
    expect(ebdError(new HttpErrorResponse({ status: 404, error: { code: 'EBD_CLASS_NOT_FOUND' } }))).toBe('Registro não encontrado ou fora das suas classes.');
  });

  it('shows a teacher only their classes, without management actions', async () => {
    const { host } = await render('/tenant/graca/ebd', service, ['EBD_TEACHER']);
    expect(service.listClasses).toHaveBeenCalledWith(auth, null);
    expect(host.querySelector('.tabs')!.textContent).toContain('Minhas classes');
    expect(host.querySelector('.tabs')!.textContent).not.toContain('Períodos');
    expect(host.querySelector('.heading-actions')).toBeNull();
    const cardEl = host.querySelector('.card')!;
    expect(cardEl.textContent).toContain('Adultos');
    expect(cardEl.textContent).toContain('82,5%');
    expect(cardEl.textContent).toContain('1 em alerta');
    expect(cardEl.querySelector('a')!.getAttribute('href')).toBe('/tenant/graca/ebd/classes/c1');
    expect(cardEl.querySelector('.next')!.getAttribute('href')).toBe('/tenant/graca/ebd/lessons/l9');
  });

  it('lists absence alerts with a contact for the follow-up', async () => {
    service.absenceAlerts.mockResolvedValue([{ studentId: 's1', name: 'Pedrinho', classId: 'c2', className: 'Juniores', absenceStreak: 4,
      lastPresentOn: '2026-01-04', phone: null, guardianName: 'Maria', guardianPhone: '71 9999' }]);
    service.updateSettings.mockResolvedValue({ absenceAlertMin: 2 });
    const { host, component, toast } = await render('/tenant/graca/ebd?tab=alerts', service, ['EBD_SUPERINTENDENT']);
    expect(service.absenceAlerts).toHaveBeenCalledWith(auth);
    expect(host.querySelector('.intro')!.textContent).toContain('Alunos com 3 ou mais');
    component['alertMinInput'].setValue(25);
    await component['saveAlertMin']();
    expect(toast.warning).toHaveBeenCalledWith('Use um número de 1 a 20.');
    component['alertMinInput'].setValue(2);
    await component['saveAlertMin']();
    expect(service.updateSettings).toHaveBeenCalledWith(auth, { absenceAlertMin: 2 });
    expect(component['alertMin']()).toBe(2);
    const row = host.querySelector('tbody tr')!;
    expect(row.textContent).toContain('Pedrinho');
    expect(row.textContent).toContain('4');
    expect(row.textContent).toContain('Maria: (71) 9999');
  });

  it('creates and closes periods with a reason when reopening', async () => {
    service.periodAction.mockResolvedValue({ ...PERIOD, status: 'CLOSED' });
    const { host, harness, component, toast } = await render('/tenant/graca/ebd?tab=periods', service, ['TENANT_ADMIN']);
    harness.detectChanges();
    const row = host.querySelector('tbody tr')!;
    expect(row.textContent).toContain('Em andamento');
    button(row, 'Encerrar').click();
    harness.detectChanges();
    await component['confirmPeriodAction']();
    expect(service.periodAction).toHaveBeenCalledWith(auth, 'p1', 'close', null);

    component['askPeriodAction']({ ...PERIOD, status: 'CLOSED' }, 'reopen');
    await component['confirmPeriodAction']();
    expect(toast.warning).toHaveBeenCalledWith('Informe o motivo da reabertura (ao menos 5 letras).');
    component['reason'].setValue('Correção de chamada');
    await component['confirmPeriodAction']();
    expect(service.periodAction).toHaveBeenLastCalledWith(auth, 'p1', 'reopen', 'Correção de chamada');
  });

  it('starts the attendance unmarked, toggles with a tap and finalizes the rest as absent after confirming', async () => {
    service.getLesson.mockResolvedValue(lesson());
    service.saveAttendance.mockResolvedValue(lesson({ attendanceClosed: true,
      roster: [{ studentId: 's1', name: 'Maria', status: 'ABSENT', note: 'viajou', recent: [] }, { studentId: 's2', name: 'José', status: 'PRESENT', note: null, recent: [] }] }));
    const { host, harness, component, toast } = await render('/tenant/graca/ebd/lessons/l1', service, ['EBD_TEACHER']);
    const rows = host.querySelectorAll('.roster li');
    expect(rows[0].textContent).toContain('Marcar');
    expect(host.querySelector('.attendance .panel-head')!.textContent).toContain('2 sem marcação');
    expect(rows[0].querySelectorAll('.dot').length).toBe(2);
    const student = rows[0].querySelector('button.student') as HTMLButtonElement;
    student.click();
    harness.detectChanges();
    expect(host.querySelector('.roster li')!.textContent).toContain('Presente');
    student.click();
    harness.detectChanges();
    expect(host.querySelector('.roster li')!.textContent).toContain('Falta');
    component['setNote']('s1', 'viajou');
    component['changeVisitors'](2);
    button(host, 'Finalizar chamada').click();
    harness.detectChanges();
    const dialog = host.ownerDocument.querySelector('dialog[open]')!;
    expect(dialog.textContent).toContain('1 aluno está sem marcação e entrará como falta');
    expect(service.saveAttendance).not.toHaveBeenCalled();
    dialog.querySelector<HTMLButtonElement>('button.confirm')!.click();
    await vi.waitFor(() => expect(service.saveAttendance).toHaveBeenCalledWith(auth, 'l1', {
      items: [{ studentId: 's1', status: 'ABSENT', note: 'viajou' }],
      visitorsCount: 2, finalize: true,
    }));
    await vi.waitFor(() => expect(toast.success).toHaveBeenCalledWith('Chamada finalizada.'));
    harness.detectChanges();
    expect(host.textContent).toContain('Salvar correções');
  });

  it('marks the remaining students as present in one tap', async () => {
    service.getLesson.mockResolvedValue(lesson());
    service.saveAttendance.mockResolvedValue(lesson({ attendanceClosed: true }));
    const { host, harness, component } = await render('/tenant/graca/ebd/lessons/l1', service, ['EBD_TEACHER']);
    (host.querySelector('button.student') as HTMLButtonElement).click();
    (host.querySelector('button.student') as HTMLButtonElement).click();
    harness.detectChanges();
    button(host, 'Marcar os restantes como presentes').click();
    harness.detectChanges();
    expect(component['counts']()).toEqual({ PRESENT: 1, ABSENT: 1, JUSTIFIED: 0, UNMARKED: 0 });
    button(host, 'Finalizar chamada').click();
    await vi.waitFor(() => expect(service.saveAttendance).toHaveBeenCalledWith(auth, 'l1', expect.objectContaining({
      items: [{ studentId: 's1', status: 'ABSENT', note: null }, { studentId: 's2', status: 'PRESENT', note: null }], finalize: true,
    })));
  });

  it('lets only the superintendent move students in and out of a special class', async () => {
    service.getClass.mockResolvedValue(card({ id: 'c1', name: 'Novos convertidos', kind: 'SPECIAL', minAge: null }));
    service.classSummary.mockResolvedValue({ periodId: 'p1', students: [
      { studentId: 's1', name: 'Maria', enrollmentId: 'e1', enrollmentStatus: 'ACTIVE', enrolledOn: '2026-01-04', leftOn: null, lessonsHeld: 0,
        present: 0, justified: 0, absent: 0, attendancePct: null, absenceStreak: 0, lastPresentOn: null },
    ] });
    service.listLessons.mockResolvedValue({ periodId: 'p1', data: [] });
    // quem gerencia a EBD sem ser superintendente (aqui, o administrador)
    const secretary = await render('/tenant/graca/ebd/classes/c1', service, ['TENANT_ADMIN']);
    await vi.waitFor(() => { secretary.harness.detectChanges(); expect(secretary.host.querySelector('tbody tr')).not.toBeNull(); });
    expect(secretary.host.textContent).toContain('Classe especial: só o superintendente');
    expect(button(secretary.host.querySelector('.panel-head')!, 'Matricular aluno')).toBeUndefined();
    expect(button(secretary.host.querySelector('tbody')!, 'Transferir')).toBeUndefined();
    expect(button(secretary.host.querySelector('tbody')!, 'Registrar saída')).toBeDefined();
    TestBed.resetTestingModule();

    service.listClasses.mockResolvedValue({ period: PERIOD, settings: { absenceAlertMin: 3 }, classes: [
      card({ id: 'c1', kind: 'SPECIAL' }), card({ id: 'c2', name: 'Jovens', minAge: 12, maxAge: 17 }), card({ id: 'c3', name: 'Outra especial', kind: 'SPECIAL' }),
    ] });
    const superintendent = await render('/tenant/graca/ebd/classes/c1', service, ['EBD_SUPERINTENDENT']);
    await vi.waitFor(() => { superintendent.harness.detectChanges(); expect(button(superintendent.host.querySelector('.panel-head')!, 'Matricular aluno')).toBeDefined(); });
    await superintendent.component['askEnrollmentAction'](
      { studentId: 's1', name: 'Maria', enrollmentId: 'e1', enrollmentStatus: 'ACTIVE' }, 'transfer');
    expect(superintendent.component['otherClasses']().map((item: ClassCard) => superintendent.component['classLabel'](item)))
      .toEqual(['Jovens · 12 a 17 anos', 'Outra especial · especial']);
  });

  it('records a student leaving the class with an optional comment and shows it among former students', async () => {
    service.getClass.mockResolvedValue(card());
    service.classSummary.mockResolvedValue({ periodId: 'p1', students: [
      { studentId: 's1', name: 'Maria', enrollmentId: 'e1', enrollmentStatus: 'ACTIVE', enrolledOn: '2026-01-04', leftOn: null, lessonsHeld: 0,
        present: 0, justified: 0, absent: 0, attendancePct: null, absenceStreak: 0, lastPresentOn: null },
      { studentId: 's2', name: 'João', enrollmentId: 'e2', enrollmentStatus: 'WITHDRAWN', enrolledOn: '2026-01-04', leftOn: '2026-02-01',
        leftNote: 'Mudou de cidade', lessonsHeld: 0, present: 0, justified: 0, absent: 0, attendancePct: null, absenceStreak: 0, lastPresentOn: null },
    ] });
    service.listLessons.mockResolvedValue({ periodId: 'p1', data: [] });
    service.withdraw.mockResolvedValue({ id: 'e1' });
    const { host, component, harness } = await render('/tenant/graca/ebd/classes/c1', service, ['EBD_SUPERINTENDENT']);
    await vi.waitFor(() => { harness.detectChanges(); expect(host.querySelector('.former')).not.toBeNull(); });
    expect(host.querySelector('.former')!.textContent).toContain('Mudou de cidade');

    await component['askEnrollmentAction']({ studentId: 's1', name: 'Maria', enrollmentId: 'e1', enrollmentStatus: 'ACTIVE' }, 'withdraw');
    harness.detectChanges();
    expect(document.body.textContent).toContain('Comentário (opcional)');
    component['actionDate'].setValue('2026-02-08');
    component['actionNote'].setValue('Passou a frequentar outra congregação');
    await component['confirmEnrollmentAction']();
    expect(service.withdraw).toHaveBeenCalledWith(auth, 'e1', '2026-02-08', 'Passou a frequentar outra congregação');

    // o comentário é limpo a cada abertura
    await component['askEnrollmentAction']({ studentId: 's1', name: 'Maria', enrollmentId: 'e1', enrollmentStatus: 'ACTIVE' }, 'withdraw');
    expect(component['actionNote'].value).toBe('');
  });

  it('asks to mark a planned lesson as held and keeps attendance read-only in a closed period', async () => {
    service.getLesson.mockResolvedValueOnce(lesson({ status: 'PLANNED', lessonDate: '2020-01-05' }));
    service.holdLesson.mockResolvedValue(lesson());
    const first = await render('/tenant/graca/ebd/lessons/l1', service, ['EBD_TEACHER']);
    expect(first.host.textContent).toContain('Marque a aula como realizada');
    button(first.host, 'Marcar como realizada').click();
    await vi.waitFor(() => expect(service.holdLesson).toHaveBeenCalledWith(auth, 'l1'));
    TestBed.resetTestingModule();

    service.getLesson.mockResolvedValue(lesson({ periodClosed: true, attendanceClosed: true }));
    const closed = await render('/tenant/graca/ebd/lessons/l1', service, ['EBD_TEACHER']);
    expect(closed.host.querySelector('.sticky-actions')).toBeNull();
    expect((closed.host.querySelector('button.student') as HTMLButtonElement).disabled).toBe(true);
  });

  it('shows the class students with attendance and creates a lesson', async () => {
    service.getClass.mockResolvedValue(card());
    service.classSummary.mockResolvedValue({ periodId: 'p1', students: [
      { studentId: 's1', name: 'Maria', enrollmentId: 'e1', enrollmentStatus: 'ACTIVE', enrolledOn: '2026-01-04', leftOn: null, lessonsHeld: 4,
        present: 2, justified: 0, absent: 2, attendancePct: 50, absenceStreak: 3, lastPresentOn: '2026-01-11' },
    ] });
    service.listLessons.mockResolvedValue({ periodId: 'p1', data: [lesson({ attendanceClosed: false })] });
    service.createLesson.mockResolvedValue(lesson({ id: 'l2' }));
    const { host, component, harness } = await render('/tenant/graca/ebd/classes/c1', service, ['EBD_SUPERINTENDENT']);
    await vi.waitFor(() => { harness.detectChanges(); expect(host.querySelector('tbody tr')).not.toBeNull(); });
    const row = host.querySelector('tbody tr')!;
    expect(row.textContent).toContain('50,0%');
    expect(row.querySelector('.alert-text')!.textContent).toContain('3');
    expect(host.querySelector('.lessons')!.textContent).toContain('Chamada pendente');
    component['lessonForm'].patchValue({ lessonDate: '2026-01-18', number: 3, title: ' Esperança ' });
    await component['createLesson']();
    expect(service.createLesson).toHaveBeenCalledWith(auth, {
      classId: 'c1', periodId: 'p1', lessonDate: '2026-01-18', number: 3, title: 'Esperança', theme: null, bibleText: null, content: null,
    });
    await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe('/tenant/graca/ebd/lessons/l2'));
  });

  it('registers a child (under 12) with guardian and consent, separate from visitors', async () => {
    service.createStudent.mockResolvedValue(student());
    service.listStudents.mockResolvedValue({ data: [], meta: { page: 1, pageSize: 20, total: 0 } });
    const { host, component, harness, toast } = await render('/tenant/graca/ebd?tab=students', service, ['TENANT_ADMIN']);
    harness.detectChanges();
    expect(button(host, 'Novo visitante')).toBeDefined();
    expect(button(host, 'Nova criança')).toBeDefined();
    expect(button(host, 'Novo aluno')).toBeUndefined();
    component['newStudent']('CHILD');
    const form = (component as any).studentForm();
    expect(form.title()).toBe('Nova criança');
    form.form.patchValue({ name: 'Pedrinho' });
    await form.save();
    expect(toast.warning).toHaveBeenCalledWith('Informe a data de nascimento da criança.');
    form.form.patchValue({ birthDate: '2010-05-01' });
    await form.save();
    expect(toast.warning).toHaveBeenCalledWith('Criança é quem tem menos de 12 anos. A partir dos 12, cadastre como visitante.');
    form.form.patchValue({ birthDate: '2018-05-01' });
    await form.save();
    expect(toast.warning).toHaveBeenCalledWith('Informe o responsável pela criança e registre o consentimento dele.');
    form.form.patchValue({ guardianName: 'Maria', guardianPhone: '71 9999', guardianConsent: true });
    await form.save();
    expect(service.createStudent).toHaveBeenCalledWith(auth, expect.objectContaining({
      kind: 'CHILD', name: 'Pedrinho', birthDate: '2018-05-01', guardianName: 'Maria', guardianPhone: '71 9999', guardianConsent: true,
    }));
    await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe('/tenant/graca/ebd/students/s1'));
  });

  it('registers a visitor without guardian and sends a child under 12 to the child form', async () => {
    service.createStudent.mockResolvedValue(student({ kind: 'VISITOR', name: 'Carlos', ownName: 'Carlos', minor: false, age: 30 }));
    service.listStudents.mockResolvedValue({ data: [], meta: { page: 1, pageSize: 20, total: 0 } });
    const { component, toast } = await render('/tenant/graca/ebd?tab=students', service, ['TENANT_ADMIN']);
    component['newStudent']('VISITOR');
    const form = (component as any).studentForm();
    expect(form.title()).toBe('Novo visitante');
    form.form.patchValue({ name: 'Joãozinho', birthDate: '2019-01-01' });
    await form.save();
    expect(toast.warning).toHaveBeenCalledWith('Menor de 12 anos é cadastrado como criança, com o responsável.');
    form.form.patchValue({ name: 'Carlos', birthDate: '' });
    await form.save();
    expect(service.createStudent).toHaveBeenCalledWith(auth, expect.objectContaining({
      kind: 'VISITOR', name: 'Carlos', birthDate: null, guardianName: null, guardianMemberId: null, guardianConsent: false,
    }));
  });

  it('picks class teachers among members, with or without system access', async () => {
    service.getClass.mockResolvedValue(card());
    service.classSummary.mockResolvedValue({ periodId: 'p1', students: [] });
    service.listLessons.mockResolvedValue({ periodId: 'p1', data: [] });
    service.teacherOptions.mockResolvedValue([
      { memberId: 'm1', name: 'Ana', roles: ['EBD_TEACHER'], hasAccess: true },
      { memberId: 'm2', name: 'José Lima', roles: [], hasAccess: false },
      { memberId: 'm3', name: 'Márcia', roles: [], hasAccess: false },
    ]);
    service.setTeachers.mockResolvedValue(card());
    const { host, component, harness } = await render('/tenant/graca/ebd/classes/c1', service, ['EBD_SUPERINTENDENT']);
    await vi.waitFor(() => { harness.detectChanges(); expect(button(host, 'Professores')).toBeDefined(); });
    await component['openTeachers']();
    harness.detectChanges();
    expect(document.body.textContent).toContain('não precisa entrar no sistema');
    expect(document.body.textContent).toContain('Sem acesso ao sistema');
    component['teacherFilter'].set('jose');
    expect(component['visibleTeacherOptions']().map((item: { name: string }) => item.name)).toEqual(['Ana', 'José Lima']);
    component['toggleTeacher']('m2', true);
    component['setTeacherRole']('m2', 'ASSISTANT');
    await component['saveTeachers']();
    expect(service.setTeachers).toHaveBeenCalledWith(auth, 'c1', [{ memberId: 'm1', role: 'TEACHER' }, { memberId: 'm2', role: 'ASSISTANT' }]);
  });

  it('filters the student list by type', async () => {
    service.listStudents.mockResolvedValue({ data: [], meta: { page: 1, pageSize: 20, total: 0 } });
    const { component } = await render('/tenant/graca/ebd?tab=students', service, ['TENANT_ADMIN']);
    await component['filterStudents']('CHILD');
    expect(service.listStudents).toHaveBeenLastCalledWith(auth, expect.objectContaining({ kind: 'CHILD', page: 1 }));
  });

  it('shows the student progress and notes; a teacher writes a note', async () => {
    service.getStudent.mockResolvedValue(student());
    service.studentProgress.mockResolvedValue({
      periods: [{ periodId: 'p1', periodName: '1º trimestre', classId: 'c2', className: 'Juniores', lessonsHeld: 4, present: 2, justified: 1,
        absent: 1, attendancePct: 66.7, absenceStreak: 0, lastPresentOn: '2026-01-25' }],
      timeline: [{ lessonId: 'l1', date: '2026-01-25', title: null, className: 'Juniores', status: 'PRESENT', note: null }],
    });
    service.listNotes.mockResolvedValue([{ id: 'n1', kind: 'PASTORAL', note: 'Família em oração.', notedOn: '2026-01-20', class: { id: 'c2', name: 'Juniores' },
      author: { membershipId: 'm1', name: 'Ana' }, mine: true, createdAt: '', updatedAt: '', version: 1 }]);
    service.createNote.mockResolvedValue({ id: 'n2' });
    const { host, component, harness } = await render('/tenant/graca/ebd/students/s1', service, ['EBD_TEACHER']);
    await vi.waitFor(() => { harness.detectChanges(); expect(host.querySelector('.notes')).not.toBeNull(); });
    expect(host.querySelector('tbody')!.textContent).toContain('66,7%');
    expect(host.querySelector('.timeline a')!.getAttribute('href')).toBe('/tenant/graca/ebd/lessons/l1');
    expect(host.querySelector('.notes')!.textContent).toContain('Família em oração.');
    expect(host.textContent).toContain('Registrado em 02/01/2026');
    component['noteForm'].setValue({ kind: 'FOLLOW_UP', note: ' Ligar para a mãe ' });
    await component['saveNote']();
    expect(service.createNote).toHaveBeenCalledWith(auth, 's1', { kind: 'FOLLOW_UP', note: 'Ligar para a mãe' });
    expect(service.listNotes).toHaveBeenCalledTimes(2);
  });

  it('shows the EBD read-only and without notes to the secretary', async () => {
    service.getStudent.mockResolvedValue(student());
    service.studentProgress.mockResolvedValue({ periods: [], timeline: [] });
    const { host, harness } = await render('/tenant/graca/ebd/students/s1', service, ['SECRETARY']);
    await vi.waitFor(() => { harness.detectChanges(); expect(host.textContent).toContain('Pedrinho'); });
    expect(service.listNotes).not.toHaveBeenCalled();
    expect(host.textContent).not.toContain('Anotações');
    expect(host.textContent).not.toContain('Editar aluno');
  });

  it('lets the superintendent update the basic data of a member student', async () => {
    const memberStudent = student({ kind: 'MEMBER', memberId: 'mb1', memberName: 'Washington Silva', name: 'Washington Silva', ownName: null, minor: false, age: 40 });
    service.getStudent.mockResolvedValue(memberStudent);
    service.studentProgress.mockResolvedValue({ periods: [], timeline: [] });
    service.listNotes.mockResolvedValue([]);
    service.getStudentMember.mockResolvedValue({ id: 'mb1', name: 'Washington Silva', birthDate: '1986-03-10', gender: 'Masculino',
      phone: '71981399071', email: null });
    service.updateStudentMember.mockResolvedValue({ ...memberStudent, memberName: 'Washington L. S. Silva', name: 'Washington L. S. Silva' });
    const { host, component, harness, toast } = await render('/tenant/graca/ebd/students/s1', service, ['EBD_SUPERINTENDENT']);
    await vi.waitFor(() => { harness.detectChanges(); expect(host.textContent).toContain('Editar aluno'); });
    component['edit']();
    harness.detectChanges();
    const form = component['studentForm']();
    expect(button(host, 'Alterar cadastro do membro')).toBeDefined();

    await form.editMember();
    harness.detectChanges();
    expect(form.memberForm.controls.phone.value).toBe('(71) 9 8139-9071');
    form.memberForm.patchValue({ name: ' Washington L. S. Silva ', email: 'nao-e-email' });
    await form.saveMember();
    expect(toast.warning).toHaveBeenCalledWith('Confira o e-mail informado.');
    expect(service.updateStudentMember).not.toHaveBeenCalled();

    form.memberForm.patchValue({ email: 'washington@exemplo.com' });
    await form.saveMember();
    expect(service.updateStudentMember).toHaveBeenCalledWith(auth, 's1', {
      name: 'Washington L. S. Silva', birthDate: '1986-03-10', gender: 'Masculino', phone: '(71) 9 8139-9071', email: 'washington@exemplo.com',
    });
    harness.detectChanges();
    expect(host.querySelector('h1')!.textContent).toContain('Washington L. S. Silva');
    expect(form.editing().memberName).toBe('Washington L. S. Silva');
  });

  it('hides the member data editor from a teacher', async () => {
    const memberStudent = student({ kind: 'MEMBER', memberId: 'mb1', memberName: 'Washington Silva', name: 'Washington Silva', ownName: null });
    service.getStudent.mockResolvedValue(memberStudent);
    service.studentProgress.mockResolvedValue({ periods: [], timeline: [] });
    service.listNotes.mockResolvedValue([]);
    const { component, harness, host } = await render('/tenant/graca/ebd/students/s1', service, ['EBD_TEACHER']);
    await vi.waitFor(() => { harness.detectChanges(); expect(host.querySelector('h1')).not.toBeNull(); });
    component['edit']();
    expect(component['studentForm']().editing()?.memberId).toBe('mb1');
    expect(component['studentForm']().canEditMember()).toBe(false);
  });
});
